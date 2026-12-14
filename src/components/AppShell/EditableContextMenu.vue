<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { readText } from "@tauri-apps/plugin-clipboard-manager";
import { LiquidMenu } from "vuerre";
import { EDITABLE_TARGETS } from "../../utils/nativeContextMenu";

// 文本框里的右键菜单。
//
// 以前输入框留的是 WebView 自带的菜单（打印、刷新都在里面），只有终端、文件列表这些地方
// 换成软件的玻璃菜单，两边观感是割裂的。这里在 window 的冒泡阶段接住「输入框上的右键」，
// 用一个看不见的锚点把 Vuerre 的玻璃菜单开在指针那一点——外观、动画和别处的菜单完全一致。
//
// 为什么放在冒泡阶段：终端 / 文件面板 / 会话标签自己都有 LiquidContextMenu（Reka 的触发器会
// 先 preventDefault），这里看到已处理就跳过，不会和它们抢。真正的输入框没人管，才轮到这里。

const { t } = useI18n();

const open = ref(false);
const position = ref({ x: 0, y: 0 });
const state = ref({ hasSelection: false, canEdit: true, hasText: false });
let target = null;
// input / textarea 用 selectionStart/End；contenteditable 用 DOM 选区，菜单抢焦点后会被清掉，
// 所以要在打开的那一刻把 Range 存下来，执行命令前再放回去
let savedRange = null;
let selection = { start: 0, end: 0 };

const menuItems = computed(() => [
  // 和系统给文本框的菜单保持同一套顺序：先撤销/重做，再剪切/复制/粘贴，最后全选。
  // 不同位置看到的是同一个组件的同一份菜单，内容按「右键的是哪种输入框」变（只读、没选中时对应项禁用）
  [
    {
      label: t("common.undo"),
      icon: "i-lucide-undo-2",
      kbds: ["ctrl", "z"],
      disabled: !state.value.canEdit,
      onSelect: () => run("undo"),
    },
    {
      label: t("common.redo"),
      icon: "i-lucide-redo-2",
      kbds: ["ctrl", "shift", "z"],
      disabled: !state.value.canEdit,
      onSelect: () => run("redo"),
    },
  ],
  [
    {
      label: t("common.cut"),
      icon: "i-lucide-scissors",
      kbds: ["ctrl", "x"],
      disabled: !state.value.canEdit || !state.value.hasSelection,
      onSelect: () => run("cut"),
    },
    {
      label: t("common.copy"),
      icon: "i-lucide-copy",
      kbds: ["ctrl", "c"],
      disabled: !state.value.hasSelection,
      onSelect: () => run("copy"),
    },
    {
      label: t("common.paste"),
      icon: "i-lucide-clipboard-paste",
      kbds: ["ctrl", "v"],
      disabled: !state.value.canEdit,
      onSelect: () => run("paste"),
    },
  ],
  [
    {
      label: t("common.selectAll"),
      icon: "i-lucide-text-select",
      kbds: ["ctrl", "a"],
      disabled: !state.value.hasText,
      onSelect: () => run("selectAll"),
    },
  ],
]);

function isTextControl(element) {
  return element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement;
}

function isEditable(element) {
  return isTextControl(element) || element.isContentEditable;
}

function handleContextMenu(event) {
  if (event.defaultPrevented) return;
  const element = event.target instanceof Element ? event.target.closest(EDITABLE_TARGETS) : null;
  // <select> 走系统自己的菜单，别的可编辑元素才接管
  if (!element || !isEditable(element)) return;

  event.preventDefault();
  target = element;
  if (isTextControl(element)) {
    selection = {
      start: element.selectionStart ?? 0,
      end: element.selectionEnd ?? 0,
    };
    savedRange = null;
  } else {
    const domSelection = window.getSelection();
    savedRange = domSelection?.rangeCount ? domSelection.getRangeAt(0).cloneRange() : null;
    selection = { start: 0, end: 0 };
  }

  const hasSelection = isTextControl(element)
    ? selection.end > selection.start
    : Boolean(savedRange && !savedRange.collapsed && savedRange.toString());
  const value = isTextControl(element) ? element.value : (element.textContent ?? "");
  state.value = {
    hasSelection,
    canEdit: !element.readOnly && !element.disabled,
    hasText: value.length > 0,
  };
  position.value = { x: event.clientX, y: event.clientY };
  open.value = true;
}

// 菜单打开时焦点会被它拿走，选区随之折叠；执行命令前先把焦点和选区放回输入框
function restoreSelection() {
  if (!target) return false;
  target.focus({ preventScroll: true });
  if (isTextControl(target)) {
    try {
      target.setSelectionRange(selection.start, selection.end);
    } catch {
      // type=email / number 这类输入框不支持 setSelectionRange，忽略即可
    }
  } else if (savedRange) {
    const domSelection = window.getSelection();
    domSelection?.removeAllRanges();
    domSelection?.addRange(savedRange);
  }
  return true;
}

function run(command) {
  if (!target) return;
  if (command === "selectAll") {
    target.focus({ preventScroll: true });
    if (isTextControl(target)) target.select();
    else document.execCommand("selectAll");
    return;
  }
  if (command === "paste") {
    // 剪贴板要走插件读（WebView 不允许 execCommand('paste')），拿回来再按「插入文本」写进去，
    // 这样仍然会触发 input 事件，v-model 和撤销历史都跟得上
    readText()
      .then((text) => {
        if (!text || !restoreSelection()) return;
        document.execCommand("insertText", false, text);
      })
      .catch((error) => console.warn("[Xin SSH] clipboard has no text to paste", error));
    return;
  }
  // 撤销 / 重做交给浏览器自己的撤销栈（input、textarea 都由它维护），
  // 这样和 Ctrl+Z 走的是同一条历史，不会把我们插入的文字变成一次「外部改写」
  if (command === "undo" || command === "redo") {
    target.focus({ preventScroll: true });
    document.execCommand(command);
    return;
  }
  if (!restoreSelection()) return;
  document.execCommand(command);
}

// 菜单关掉时把焦点还给输入框；用户点了别处就别抢回来
function handleOpenChange(next) {
  open.value = next;
  if (next) return;
  // 等菜单真正卸载再看焦点：触发那一刻焦点还在菜单里，直接判断会把每次关闭都当成「点了别处」
  nextTick(() => {
    if (!target) return;
    if (document.activeElement && document.activeElement !== document.body) return;
    target.focus({ preventScroll: true });
    if (isTextControl(target)) {
      try {
        target.setSelectionRange(selection.start, selection.end);
      } catch {
        // 同上
      }
    }
  });
}

onMounted(() => window.addEventListener("contextmenu", handleContextMenu));
onBeforeUnmount(() => window.removeEventListener("contextmenu", handleContextMenu));
</script>

<template>
  <LiquidMenu
    :items="menuItems"
    :open="open"
    :morph="false"
    :content="{ side: 'bottom', align: 'start', sideOffset: 2, collisionPadding: 8 }"
    @update:open="handleOpenChange"
  >
    <span
      class="editable-menu-anchor"
      :style="{ left: `${position.x}px`, top: `${position.y}px` }"
      aria-hidden="true"
    ></span>
  </LiquidMenu>
</template>

<style scoped>
/* 菜单的定位锚点：一个停在右键那一点的零尺寸元素。菜单本体在 portal 里，
   这里只负责告诉 Reka「从哪儿长出来」，所以不给它任何可见样式 */
.editable-menu-anchor {
  position: fixed;
  width: 0;
  height: 0;
  pointer-events: none;
}
</style>
