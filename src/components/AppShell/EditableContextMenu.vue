<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from "vue";
import { useI18n } from "vue-i18n";
import { readText } from "@tauri-apps/plugin-clipboard-manager";
import { LiquidMenu } from "vuerre";
import { useUiStore } from "../../stores/uiStore";
import { resolveEditable } from "../../utils/editableTarget";
import { EDITABLE_TARGETS } from "../../utils/nativeContextMenu";
import { isMac } from "../../utils/platform";

// 文本框里的右键菜单。
//
// 以前输入框留的是 WebView 自带的菜单（打印、刷新都在里面），只有终端、文件列表这些地方
// 换成软件的玻璃菜单，两边观感是割裂的。这里在 window 的冒泡阶段接住「输入框上的右键」，
// 用一个看不见的锚点把 Vuerre 的玻璃菜单开在指针那一点——外观、动画和别处的菜单完全一致。
//
// 为什么放在冒泡阶段：终端 / 文件面板 / 会话标签自己都有 LiquidContextMenu（Reka 的触发器会
// 先 preventDefault），这里看到已处理就跳过，不会和它们抢。真正的输入框没人管，才轮到这里。

const { t } = useI18n();
const uiStore = useUiStore();

const open = ref(false);
// 每次右键换一个 key，让菜单重新挂载：它的 portal 在挂载时就在 <body> 末尾占好了位置，
// 应用根部这一份比弹窗挂得早，不重挂的话会被后打开的弹窗整个盖住
const openCount = ref(0);
const position = ref({ x: 0, y: 0 });
const target = shallowRef(null);
const state = ref({ canEdit: false, hasSelection: false, hasText: false, canCopy: false });

// 顺序和系统给文本框的菜单一致：先撤销 / 重做，再剪切 / 复制 / 粘贴，最后全选
const menuItems = computed(() => {
  const { canEdit, hasSelection, hasText, canCopy } = state.value;
  return [
    [
      item("undo", "i-lucide-undo-2", ["meta", "z"], canEdit),
      item("redo", "i-lucide-redo-2", isMac ? ["meta", "shift", "z"] : ["ctrl", "y"], canEdit),
    ],
    [
      item("cut", "i-lucide-scissors", ["meta", "x"], canEdit && canCopy && hasSelection),
      item("copy", "i-lucide-copy", ["meta", "c"], canCopy && hasSelection),
      item("paste", "i-lucide-clipboard-paste", ["meta", "v"], canEdit),
    ],
    [item("selectAll", "i-lucide-text-select", ["meta", "a"], hasText)],
  ];
});

const COMMANDS = {
  undo: (editable) => editable.undo(),
  redo: (editable) => editable.redo(),
  selectAll: (editable) => editable.selectAll(),
  copy: (editable) => navigator.clipboard.writeText(editable.selectedText()),
  // 先确认写进了剪贴板再删，写失败时文字还在原处
  cut: async (editable) => {
    await navigator.clipboard.writeText(editable.selectedText());
    editable.insert("");
  },
  paste,
};

function item(command, icon, kbds, enabled) {
  return { label: t(`common.${command}`), icon, kbds, disabled: !enabled, onSelect: () => run(command) };
}

async function run(command) {
  try {
    await COMMANDS[command](target.value);
  } catch (error) {
    uiStore.setError(error);
  }
}

// 剪贴板里是图片或者空的时候插件会报错；和快捷键粘贴一样，什么都不做就好
async function paste(editable) {
  let text = "";
  try {
    text = await readText();
  } catch (error) {
    console.warn("[Xin SSH] clipboard has no text to paste", error);
  }
  if (text) editable.insert(text);
}

function handleContextMenu(event) {
  if (event.defaultPrevented) return;
  const element = event.target instanceof Element ? event.target.closest(EDITABLE_TARGETS) : null;
  const editable = element && resolveEditable(element);
  if (!editable) return;

  event.preventDefault();
  target.value = editable;
  state.value = editable.read();
  position.value = { x: event.clientX, y: event.clientY };
  openCount.value += 1;
  open.value = true;
}

// Reka 关菜单时会把焦点还给触发器，这里的触发器只是个看不见的锚点；焦点该回到刚才那个输入框
function restoreFocus(event) {
  event.preventDefault();
  target.value?.focus();
}

onMounted(() => window.addEventListener("contextmenu", handleContextMenu));
onBeforeUnmount(() => window.removeEventListener("contextmenu", handleContextMenu));
</script>

<template>
  <LiquidMenu
    v-if="target"
    :key="openCount"
    v-model:open="open"
    :items="menuItems"
    :morph="false"
    :content="{ side: 'bottom', align: 'start', sideOffset: 2, onCloseAutoFocus: restoreFocus }"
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
