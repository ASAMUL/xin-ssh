<script setup>
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { RefreshCw } from "@respeak/lucide-motion-vue";
import MotionIcon from "../MotionIcon.vue";
import {
  TERMINAL_FONTS,
  buildEditorTheme,
  getTerminalTheme,
  resolveThemeVariant,
} from "../../config/terminalThemes";
import { useEditorStore } from "../../stores/editorStore";
import { useSettingsStore } from "../../stores/settingsStore";
import { useUiStore } from "../../stores/uiStore";
import { resolvedAppearance } from "../../utils/appearanceMode";
import { errorCode, localizeError } from "../../utils/appError";

const { t, locale } = useI18n();

// CodeMirror 和整套语言包是启动包里最大的一块，而只有真的打开文件时才用得上：
// 拆成异步组件以后，启动时既不用解析也不用执行它，第一次打开文件再从本地磁盘读这一块
// （弹窗本身仍然是同步的，开合的过渡动画不受影响）
const CodeMirrorEditor = defineAsyncComponent(() => import("./CodeMirrorEditor.vue"));
const editorStore = useEditorStore();
const settingsStore = useSettingsStore();
const uiStore = useUiStore();
const editorRef = ref(null);
const editorLanguage = ref("");
const editorCursor = ref({ line: 1, column: 1, selectionLength: 0 });

const editorModalUi = {
  content:
    "solid-sheet remote-editor-modal max-w-[min(1180px,94vw)] sm:max-w-[min(1180px,94vw)] h-[86vh] flex flex-col",
  body: "relative flex-1 min-h-0 p-0 sm:p-0 overflow-hidden flex flex-col",
  footer: "justify-between gap-3",
};

// 编辑器字体默认跟随终端，也可以在设置里单独选一款字 / 一个字号
const editorFontStack = computed(() => {
  const font = TERMINAL_FONTS.find((item) => item.name === settingsStore.editorFontFamilyResolved);
  return (font ?? TERMINAL_FONTS[0]).stack;
});

// 字号走 CSS 变量而不是 CodeMirror 的 theme：换字号只改一个变量，不用重建编辑器
const editorFontSize = computed(() => settingsStore.editorFontSizeResolved);

// 编辑器和终端用同一版调色板：终端主题、终端明暗（跟随应用时看应用明暗）都算进去
const editorTheme = computed(() => buildEditorTheme(resolveThemeVariant(
  getTerminalTheme(settingsStore.terminalTheme),
  settingsStore.terminalAppearance,
  resolvedAppearance.value,
)));

const loadErrorText = computed(() => localizeError(editorStore.loadError));
const saveErrorText = computed(() => localizeError(editorStore.saveError));
// 大小/编码/类型类错误重试也不会成功，只有连接类错误才给重试按钮
const UNRETRYABLE_LOAD_CODES = [
  "file.tooLarge",
  "file.binary",
  "file.notUtf8",
  "remote.isDirectory",
  "remote.notRegularFile",
];
const isLoadRetryable = computed(() => {
  if (!editorStore.loadError) return false;

  return !UNRETRYABLE_LOAD_CODES.includes(errorCode(editorStore.loadError));
});
const savedAtFormatter = computed(
  () =>
    new Intl.DateTimeFormat(locale.value, {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }),
);
const savedAtLabel = computed(() =>
  editorStore.lastSavedAt ? savedAtFormatter.value.format(new Date(editorStore.lastSavedAt)) : "",
);
const editorLanguageLabel = computed(() => editorLanguage.value || t("editor.plainText"));
const editorCursorLabel = computed(() =>
  t("editor.cursorPosition", {
    line: editorCursor.value.line,
    column: editorCursor.value.column,
  }),
);
const editorSelectionLabel = computed(() =>
  t("editor.selectionLength", { count: editorCursor.value.selectionLength }),
);

watch(
  () => editorStore.path,
  () => {
    editorLanguage.value = "";
    editorCursor.value = { line: 1, column: 1, selectionLength: 0 };
  },
);

onMounted(() => {
  editorStore.attachContentReader(() => editorRef.value?.getContent());
  window.addEventListener("keydown", handleWindowKeydown);
});

onBeforeUnmount(() => {
  editorStore.attachContentReader(null);
  window.removeEventListener("keydown", handleWindowKeydown);
});

function save(options = {}) {
  return editorStore.saveCurrentFile(options);
}

function saveAndClose() {
  if (!editorStore.isDirty) {
    editorStore.close();
    return;
  }

  save({ closeAfter: true });
}

function handleWindowKeydown(event) {
  if (!editorStore.isOpen || uiStore.isWindowCloseOpen || event.defaultPrevented) return;

  if ((event.ctrlKey || event.metaKey) && event.key?.toLowerCase() === "s") {
    event.preventDefault();
    save();
    return;
  }

  // 焦点在弹窗其他位置（如底部按钮）时也能用 Ctrl+F 唤起编辑器搜索；
  // 焦点在编辑器内时 CodeMirror 快捷键已 preventDefault，不会走到这里
  if ((event.ctrlKey || event.metaKey) && event.key?.toLowerCase() === "f") {
    event.preventDefault();
    editorRef.value?.openSearch();
    return;
  }

  if (event.key === "Escape") {
    if (editorStore.confirmingClose) {
      editorStore.cancelCloseConfirm();
    } else {
      editorStore.requestClose();
    }
  }
}

// dismissible=false 时 UModal 不会自行关闭，这里兜底外部触发的关闭请求
function handleOpenChange(open) {
  if (!open) editorStore.requestClose();
}

function handleLanguageChange(language) {
  editorLanguage.value = language;
}

function handleCursorChange(position) {
  editorCursor.value = position;
}
</script>

<template>
  <UModal
    :open="editorStore.isOpen"
    :dismissible="false"
    :close="false"
    :ui="editorModalUi"
    @update:open="handleOpenChange"
  >
    <template #header>
      <div class="remote-editor-header">
        <span class="remote-editor-file-icon">
          <UIcon :name="editorStore.readOnly ? 'i-lucide-file-lock' : 'i-lucide-file-pen-line'" />
        </span>
        <div class="remote-editor-heading">
          <strong class="remote-editor-name">
            {{ editorStore.name }}
            <span
              v-if="editorStore.isDirty"
              class="remote-editor-dirty-dot"
              :title="t('editor.unsavedChanges')"
            ></span>
          </strong>
          <span class="remote-editor-path" :title="editorStore.path">{{ editorStore.path }}</span>
        </div>
        <UButton
          color="neutral"
          variant="ghost"
          square
          icon="i-lucide-x"
          :aria-label="t('editor.close')"
          @click="editorStore.requestClose()"
        />
      </div>
    </template>

    <template #body>
      <div v-if="editorStore.isLoading" class="remote-editor-state">
        <UIcon name="i-lucide-loader-circle" class="spin-icon" />
        <strong>{{ t("editor.loading") }}</strong>
        <span>{{ editorStore.path }}</span>
      </div>

      <div v-else-if="editorStore.loadError" class="remote-editor-state error">
        <UIcon name="i-lucide-circle-alert" />
        <strong>{{ t("editor.loadFailed") }}</strong>
        <span>{{ loadErrorText }}</span>
        <UButton
          v-if="isLoadRetryable"
          color="neutral"
          variant="outline"
          icon="i-lucide-refresh-cw"
          :label="t('editor.retry')"
          @click="editorStore.retryLoad()"
        >
          <template #leading="{ ui }">
            <MotionIcon :icon="RefreshCw" animation="lucide-animated" hover :class="ui.leadingIcon()" />
          </template>
        </UButton>
      </div>

      <template v-else>
        <CodeMirrorEditor
          v-if="editorStore.hasDocument"
          ref="editorRef"
          class="remote-editor-surface"
          :style="[
            editorTheme,
            { fontFamily: editorFontStack, '--xin-editor-font-size': `${editorFontSize}px` },
          ]"
          :content="editorStore.initialContent"
          :filename="editorStore.name"
          :initial-position="editorStore.initialPosition"
          :read-only="editorStore.readOnly"
          @change="editorStore.markDirty()"
          @cursor-change="handleCursorChange"
          @language-change="handleLanguageChange"
          @save="save()"
        />
        <UAlert
          v-if="editorStore.saveError"
          class="remote-editor-save-alert"
          color="error"
          variant="soft"
          icon="i-lucide-circle-alert"
          :title="t('editor.saveFailed')"
          :description="saveErrorText"
        />
      </template>
    </template>

    <template #footer>
      <template v-if="editorStore.confirmingClose">
        <div class="remote-editor-confirm">
          <UIcon name="i-lucide-triangle-alert" />
          <span>{{ t("editor.dirtyCloseHint") }}</span>
        </div>
        <div class="remote-editor-actions">
          <UButton
            color="neutral"
            variant="outline"
            :disabled="editorStore.isSaving"
            :label="t('editor.discardChanges')"
            @click="editorStore.discardAndClose()"
          />
          <UButton
            color="neutral"
            variant="soft"
            :disabled="editorStore.isSaving"
            :label="t('editor.keepEditing')"
            @click="editorStore.cancelCloseConfirm()"
          />
          <UButton
            color="primary"
            icon="i-lucide-save"
            :loading="editorStore.isSaving"
            :label="t('editor.saveAndClose')"
            @click="saveAndClose"
          />
        </div>
      </template>

      <template v-else>
        <div class="remote-editor-meta">
          <div v-if="editorStore.hasDocument" class="remote-editor-status">
            <span class="remote-editor-status-item remote-editor-language">
              <UIcon name="i-lucide-code-2" />
              {{ editorLanguageLabel }}
            </span>
            <span class="remote-editor-status-item">UTF-8</span>
            <span v-if="editorStore.readOnly" class="remote-editor-status-item">
              <UIcon name="i-lucide-lock" />
              {{ t("editor.readOnly") }}
            </span>
            <span class="remote-editor-status-item">{{ editorCursorLabel }}</span>
            <span v-if="editorCursor.selectionLength" class="remote-editor-status-item">
              {{ editorSelectionLabel }}
            </span>
          </div>
          <span v-if="editorStore.isSaving" class="remote-editor-save-state">{{ t("editor.saving") }}</span>
          <span v-else-if="editorStore.isDirty" class="remote-editor-save-state">
            {{ t("editor.unsavedChanges") }}
          </span>
          <span v-else-if="savedAtLabel" class="remote-editor-save-state">
            {{ t("editor.savedAt", { time: savedAtLabel }) }}
          </span>
        </div>
        <div class="remote-editor-actions">
          <UButton
            color="neutral"
            variant="outline"
            :label="t('editor.close')"
            @click="editorStore.requestClose()"
          />
          <UButton
            v-if="!editorStore.readOnly"
            color="primary"
            icon="i-lucide-save"
            :loading="editorStore.isSaving"
            :disabled="!editorStore.hasDocument || !editorStore.isDirty"
            :label="t('editor.save')"
            @click="save()"
          />
        </div>
      </template>
    </template>
  </UModal>
</template>

<style scoped src="../../assets/css/remote-file-editor.css"></style>
