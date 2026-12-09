<script setup>
import { useI18n } from "vue-i18n";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Settings } from "@respeak/lucide-motion-vue";
import FileOperationPanel from "../FileOperationPanel.vue";
import MotionIcon from "../MotionIcon.vue";
import SessionTabs from "../SessionTabs.vue";
import { GLASS_CLEAR } from "vuerre";
import WindowControls from "./WindowControls.vue";
import brandAvatar from "../../assets/brand/xin-avatar.png";
import { useAppStore } from "../../stores/appStore";
import { useSessionStore } from "../../stores/sessionStore";
import { useTransferStore } from "../../stores/transferStore";
import { useUiStore } from "../../stores/uiStore";
import { useSessionTabShortcuts } from "../../composables/useSessionTabShortcuts";
import { useWorkspaceNavigationLock } from "../../composables/useWorkspaceNavigationLock";

const { t } = useI18n();
const appStore = useAppStore();
const sessionStore = useSessionStore();
const transferStore = useTransferStore();
const uiStore = useUiStore();
const navigationLocked = useWorkspaceNavigationLock();
// 顶栏从启动起就常驻：快捷键挂这里，连接页也能 Ctrl+数字 跳进会话，启动期间也能吞掉 Ctrl+W
useSessionTabShortcuts({ disabled: () => navigationLocked.value || uiStore.isDraggingSessionTab });
const appWindow = window.__TAURI_INTERNALS__ ? getCurrentWindow() : null;
const platform = navigator.userAgentData?.platform ?? navigator.platform ?? "";
const isMac = platform.toLowerCase().includes("mac");

// 顶栏空白区域负责拖动原生窗口，跳过所有可交互控件避免抢点击或打断标签拖拽
async function startWindowDrag(event) {
  if (event.button !== 0 || event.target.closest("button, a, [role='tab']")) return;
  if (!appWindow) return;

  try {
    await appWindow.startDragging();
  } catch (error) {
    console.warn("Failed to start window drag", error);
  }
}
</script>

<template>
  <header class="window-chrome" @mousedown="startWindowDrag">
    <div class="window-chrome-start">
      <span v-if="isMac" class="window-traffic-light-space" aria-hidden="true"></span>
      <div class="window-brand">
        <span class="window-brand-avatar">
          <img :src="brandAvatar" alt="" draggable="false" />
        </span>
        <span class="window-brand-name">{{ t("app.name") }}</span>
      </div>
    </div>

    <div v-if="!appStore.isLoading" class="window-chrome-tabs">
      <SessionTabs
        :sessions="sessionStore.sessions"
        :active-session-id="sessionStore.activeSessionId"
        :disabled="navigationLocked"
        @select-hub="sessionStore.showConnectionHub"
        @select="sessionStore.selectSession"
        @close="sessionStore.closeSession"
        @close-many="({ ids, keepId }) => sessionStore.closeSessions(ids, { keepId })"
        @move="({ id, beforeId }) => sessionStore.moveSession(id, beforeId)"
        @dragging="uiStore.setDraggingSessionTab"
      />
    </div>
    <div v-else></div>

    <div class="window-chrome-end">
      <!-- 弹层（文件操作面板、提示）都经 portal 挂到 body，不会被这颗胶囊的 backdrop-filter 关住 -->
      <div
        v-if="!appStore.isLoading"
        v-liquid-glass="GLASS_CLEAR"
        class="window-tools liquid-glass liquid-glass--clear"
        @mousedown.stop
      >
        <FileOperationPanel />
        <UChip
          :show="transferStore.summary.activeCount > 0"
          :text="transferStore.summary.activeCount"
          size="3xs"
          color="primary"
          inset
        >
          <UButton
            color="neutral"
            variant="ghost"
            icon="i-lucide-arrow-down-up"
            :label="t('transfers.short')"
            :class="{ 'transfer-entry-active': transferStore.panelOpen }"
            :aria-label="t('transfers.togglePanel')"
            :title="t('transfers.togglePanel')"
            @click.stop="transferStore.togglePanel"
          />
        </UChip>
        <UButton
          color="neutral"
          variant="ghost"
          icon="i-lucide-settings"
          :label="t('app.settings')"
          @click.stop="uiStore.openSettings"
        >
          <template #leading="{ ui }">
            <MotionIcon :icon="Settings" animation="lucide-animated" hover :class="ui.leadingIcon()" />
          </template>
        </UButton>
      </div>
      <WindowControls v-if="!isMac" />
    </div>
  </header>
</template>

<style scoped src="../../assets/css/window-chrome.css"></style>
