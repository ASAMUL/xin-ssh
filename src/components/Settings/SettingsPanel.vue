<script setup>
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { openPath } from "@tauri-apps/plugin-opener";
import { useAppStore } from "../../stores/appStore";
import {
  useSettingsStore,
  MONITOR_REFRESH_SECONDS_OPTIONS,
  SSH_KEEPALIVE_SECONDS_OPTIONS,
} from "../../stores/settingsStore";
import { useSettingOptions } from "../../composables/useSettingOption";
import { useUiStore } from "../../stores/uiStore";
import { SESSION_OVERFLOW_BUTTONS } from "../../config/preferenceOptions";
import NavWindowPane from "../NavWindowPane.vue";
import GlassTintSetting from "./GlassTintSetting.vue";
import WallpaperSetting from "./WallpaperSetting.vue";
import TerminalSettings from "./TerminalSettings.vue";
import CompletionSettings from "./CompletionSettings.vue";
import EditorSettings from "./EditorSettings.vue";

const emit = defineEmits(["close"]);
const { t } = useI18n();
const appStore = useAppStore();
const settingsStore = useSettingsStore();
const uiStore = useUiStore();

// 左边分类、右边是这一类的设置（macOS 系统设置的结构）。设置项会越加越多，
// 一整页从上滚到下很快就找不到东西；分好类以后加新项只是往某一页里多放一张卡片
const activeSection = ref("appearance");
const sectionItems = computed(() => [
  { value: "appearance", label: t("settings.appearance"), icon: "i-lucide-palette", slot: "appearance" },
  { value: "terminal", label: t("settings.terminal"), icon: "i-lucide-square-terminal", slot: "terminal" },
  { value: "completion", label: t("settings.completion"), icon: "i-lucide-sparkles", slot: "completion" },
  { value: "editor", label: t("settings.editor"), icon: "i-lucide-file-code-2", slot: "editor" },
  { value: "connection", label: t("settings.connection"), icon: "i-lucide-plug", slot: "connection" },
  { value: "general", label: t("settings.general"), icon: "i-lucide-settings-2", slot: "general" },
]);

const locale = computed({
  get: () => settingsStore.locale,
  set: (value) => settingsStore.setLocale(value),
});

const localeItems = [
  { label: "中文", value: "zh-CN" },
  { label: "English", value: "en-US" },
];

const appearanceMode = computed({
  get: () => settingsStore.appearanceMode,
  set: (value) => settingsStore.setAppearanceMode(value),
});

// 三选一且互斥，用 UTabs 的 pill 变体当分段控件（:content="false" 表示只要标签栏）
const appearanceItems = computed(() => [
  { value: "system", label: t("settings.appearanceSystem"), icon: "i-lucide-monitor-smartphone" },
  { value: "light", label: t("settings.appearanceLight"), icon: "i-lucide-sun" },
  { value: "dark", label: t("settings.appearanceDark"), icon: "i-lucide-moon" },
]);

const sshKeepaliveSeconds = computed({
  get: () => settingsStore.sshKeepaliveSeconds,
  set: (value) => settingsStore.setSshKeepaliveSeconds(value),
});

const keepaliveItems = computed(() =>
  SSH_KEEPALIVE_SECONDS_OPTIONS.map((seconds) => ({
    label:
      seconds === 0
        ? t("settings.keepaliveOff")
        : t("settings.keepaliveSeconds", { seconds }),
    value: seconds,
  })),
);

const monitorRefreshItems = computed(() =>
  MONITOR_REFRESH_SECONDS_OPTIONS.map((seconds) => ({
    label: t("settings.monitorRefreshSeconds", { seconds }),
    value: seconds,
  })),
);

const {
  monitorRefreshSeconds,
  showMonitorSidebar,
  showFileExplorer,
  showFileTree,
  showHiddenFiles,
  followTerminalCwd,
  confirmCloseWindow,
  sessionOverflowButton,
  homeViewMode,
} = useSettingOptions({
  monitorRefreshSeconds: 0,
  showMonitorSidebar: 0,
  showFileExplorer: 0,
  showFileTree: 0,
  showHiddenFiles: 0,
  followTerminalCwd: 0,
  confirmCloseWindow: 0,
  sessionOverflowButton: 0,
  homeViewMode: 0,
});

// 首页连接一览的排布：列表（一行一个，信息最全）或卡片
const homeViewItems = computed(() => [
  { value: "list", label: t("settings.homeViewOptions.list"), icon: "i-lucide-list" },
  { value: "grid", label: t("settings.homeViewOptions.grid"), icon: "i-lucide-layout-grid" },
]);

// 顶栏胶囊右端那个按钮：标签多到放不下时才会出现，也可以强制常驻或彻底关掉
const sessionOverflowItems = computed(() =>
  SESSION_OVERFLOW_BUTTONS.map((value) => ({
    label: t(`settings.sessionOverflowOptions.${value}`),
    value,
  })),
);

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
  <div class="modal-backdrop">
    <section class="settings-window liquid-sheet" :aria-label="t('settings.title')">
      <UTabs
        v-model="activeSection"
        class="nav-window-tabs"
        orientation="vertical"
        variant="pill"
        :items="sectionItems"
        :ui="{
          root: 'items-stretch gap-0',
          list: 'nav-window-nav',
          trigger: 'nav-window-item',
          indicator: 'nav-window-indicator',
          content: 'nav-window-pane',
        }"
      >
        <template #list-leading>
          <h2 class="nav-window-title">{{ t("settings.title") }}</h2>
        </template>

        <template #appearance>
          <NavWindowPane :title="t('settings.appearance')">
            <section class="form-section">
              <div class="form-list">
                <div class="form-row form-row-split">
                  <span class="form-row-label">{{ t("settings.colorScheme") }}</span>
                  <UTabs
                    v-model="appearanceMode"
                    v-liquid-stretch="appearanceMode"
                    class="appearance-switch"
                    variant="pill"
                    size="sm"
                    :items="appearanceItems"
                    :content="false"
                  />
                </div>
              </div>
              <p class="form-section-footer">{{ t("settings.appearanceHint") }}</p>
            </section>
            <GlassTintSetting />
            <WallpaperSetting />
          </NavWindowPane>
        </template>

        <template #terminal>
          <NavWindowPane :title="t('settings.terminal')">
            <section class="form-section">
              <p class="form-section-footer">{{ t("settings.terminalLookHint") }}</p>
            </section>
            <TerminalSettings />
          </NavWindowPane>
        </template>

        <template #completion>
          <NavWindowPane :title="t('settings.completion')">
            <CompletionSettings />
          </NavWindowPane>
        </template>

        <template #editor>
          <NavWindowPane :title="t('settings.editor')">
            <EditorSettings />
          </NavWindowPane>
        </template>

        <template #connection>
          <NavWindowPane :title="t('settings.connection')">
            <section class="form-section">
              <div class="form-list">
                <div class="form-row form-row-split">
                  <span class="form-row-label">{{ t("settings.keepalive") }}</span>
                  <USelect
                    v-model="sshKeepaliveSeconds"
                    class="settings-select"
                    variant="soft"
                    size="sm"
                    :items="keepaliveItems"
                  />
                </div>
                <div class="form-row form-row-split">
                  <span class="form-row-label">{{ t("settings.monitorRefresh") }}</span>
                  <USelect
                    v-model="monitorRefreshSeconds"
                    class="settings-select"
                    variant="soft"
                    size="sm"
                    :items="monitorRefreshItems"
                  />
                </div>
              </div>
              <p class="form-section-footer">{{ t("settings.keepaliveHint") }}</p>
            </section>
            <section class="form-section">
              <p class="form-section-footer">{{ t("settings.monitorRefreshHint") }}</p>
            </section>
          </NavWindowPane>
        </template>

        <template #general>
          <NavWindowPane :title="t('settings.general')">
            <section class="form-section">
              <div class="form-list">
                <div class="form-row form-row-split">
                  <span class="form-row-label">{{ t("settings.language") }}</span>
                  <USelect v-model="locale" class="settings-select" variant="soft" size="sm" :items="localeItems" />
                </div>
                <label class="form-row form-row-split">
                  <span class="form-row-label">{{ t("settings.confirmCloseWindow") }}</span>
                  <USwitch v-model="confirmCloseWindow" />
                </label>
              </div>
              <p class="form-section-footer">{{ t("settings.confirmCloseWindowHint") }}</p>
            </section>

            <section class="form-section">
              <h4 class="form-section-title">{{ t("settings.layout") }}</h4>
              <div class="form-list">
                <div class="form-row form-row-split">
                  <span class="form-row-label">{{ t("settings.homeViewMode") }}</span>
                  <UTabs
                    v-model="homeViewMode"
                    class="settings-segment"
                    variant="pill"
                    size="sm"
                    :items="homeViewItems"
                    :content="false"
                  />
                </div>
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
                  <span class="form-row-label">{{ t("settings.hiddenFiles") }}</span>
                  <USwitch v-model="showHiddenFiles" />
                </label>
                <label class="form-row form-row-split">
                  <span class="form-row-label">{{ t("settings.followCwd") }}</span>
                  <USwitch v-model="followTerminalCwd" />
                </label>
              </div>
              <p class="form-section-footer">{{ t("settings.layoutHint") }}</p>
            </section>

            <section class="form-section">
              <h4 class="form-section-title">{{ t("settings.sessionTabs") }}</h4>
              <div class="form-list">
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
          </NavWindowPane>
        </template>
      </UTabs>

      <UButton
        class="nav-window-close"
        color="neutral"
        variant="ghost"
        square
        icon="i-lucide-x"
        :aria-label="t('settings.close')"
        @click="emit('close')"
      />
    </section>
  </div>
</template>

<style scoped src="../../assets/css/settings-window.css"></style>
