<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { openPath } from "@tauri-apps/plugin-opener";
import { useSettingOptions } from "../../composables/useSettingOptions";
import { SESSION_OVERFLOW_BUTTONS } from "../../config/preferenceOptions";
import { useAppStore } from "../../stores/appStore";
import { useSettingsStore } from "../../stores/settingsStore";
import { useUiStore } from "../../stores/uiStore";

const { t } = useI18n();
const appStore = useAppStore();
const settingsStore = useSettingsStore();
const uiStore = useUiStore();

const {
  restoreSessionsOnStartup,
  confirmCloseWindow,
  homeViewMode,
  sessionOverflowButton,
  showMonitorSidebar,
  showFileExplorer,
  showFileTree,
  showHiddenFiles,
  followTerminalCwd,
} = useSettingOptions([
  "restoreSessionsOnStartup",
  "confirmCloseWindow",
  "homeViewMode",
  "sessionOverflowButton",
  "showMonitorSidebar",
  "showFileExplorer",
  "showFileTree",
  "showHiddenFiles",
  "followTerminalCwd",
]);

const locale = computed({
  get: () => settingsStore.locale,
  set: (value) => settingsStore.setLocale(value).catch((error) => uiStore.setError(error)),
});

const localeItems = [
  { label: "中文", value: "zh-CN" },
  { label: "English", value: "en-US" },
];

const homeViewItems = computed(() => [
  { value: "list", label: t("settings.homeViewOptions.list"), icon: "i-lucide-list" },
  { value: "grid", label: t("settings.homeViewOptions.grid"), icon: "i-lucide-layout-grid" },
]);

const sessionOverflowItems = computed(() => SESSION_OVERFLOW_BUTTONS.map((value) => ({
  label: t(`settings.sessionOverflowOptions.${value}`),
  value,
})));

// 只把路径写在那儿，想去目录里看一眼还得自己复制粘贴；给个按钮直接在文件管理器里打开
async function openWorkspaceDir() {
  try {
    await openPath(appStore.workspaceDir);
  } catch (error) {
    uiStore.setError(error);
  }
}
</script>

<template>
  <section class="form-section">
    <div class="form-list">
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.language") }}</span>
        <USelect v-model="locale" class="settings-select" variant="soft" size="sm" :items="localeItems" />
      </div>
    </div>
  </section>

  <section class="form-section">
    <h4 class="form-section-title">{{ t("settings.startupWindow") }}</h4>
    <div class="form-list">
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.restoreSessionsOnStartup") }}</span>
        <USwitch v-model="restoreSessionsOnStartup" />
      </label>
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.confirmCloseWindow") }}</span>
        <USwitch v-model="confirmCloseWindow" />
      </label>
    </div>
    <p class="form-section-footer">{{ t("settings.startupWindowHint") }}</p>
  </section>

  <section class="form-section">
    <h4 class="form-section-title">{{ t("settings.homeAndTabs") }}</h4>
    <div class="form-list">
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.homeViewMode") }}</span>
        <UTabs
          v-model="homeViewMode"
          v-liquid-stretch="homeViewMode"
          class="settings-segment settings-segment--sm"
          variant="pill"
          size="sm"
          :items="homeViewItems"
          :content="false"
        />
      </div>
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.sessionOverflowButton") }}</span>
        <USelect
          v-model="sessionOverflowButton"
          class="settings-select"
          variant="soft"
          size="sm"
          :items="sessionOverflowItems"
        />
      </div>
    </div>
    <p class="form-section-footer">{{ t("settings.sessionOverflowHint") }}</p>
  </section>

  <section class="form-section">
    <h4 class="form-section-title">{{ t("settings.panels") }}</h4>
    <div class="form-list">
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.panelSidebar") }}</span>
        <USwitch v-model="showMonitorSidebar" />
      </label>
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.panelFiles") }}</span>
        <USwitch v-model="showFileExplorer" />
      </label>
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.panelTree") }}</span>
        <USwitch v-model="showFileTree" />
      </label>
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.showHiddenFiles") }}</span>
        <USwitch v-model="showHiddenFiles" />
      </label>
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.followTerminalCwd") }}</span>
        <USwitch v-model="followTerminalCwd" />
      </label>
    </div>
    <p class="form-section-footer">{{ t("settings.panelsHint") }}</p>
  </section>

  <section class="form-section">
    <h4 class="form-section-title">{{ t("settings.data") }}</h4>
    <div class="form-list">
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.workspaceDir") }}</span>
        <UButton
          color="neutral"
          variant="soft"
          size="sm"
          icon="i-lucide-folder-open"
          :label="t('settings.workspaceDirOpen')"
          :title="t('settings.workspaceDirOpenTitle')"
          :disabled="!appStore.workspaceDir"
          @click="openWorkspaceDir"
        />
      </div>
    </div>
    <p class="form-section-footer workspace-path">{{ appStore.workspaceDir }}</p>
  </section>
</template>
