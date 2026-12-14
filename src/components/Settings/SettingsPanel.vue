<script setup>
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useSettingsStore } from "../../stores/settingsStore";
import NavWindowPane from "../NavWindowPane.vue";
import CompletionSettings from "./CompletionSettings.vue";
import ConnectionSettings from "./ConnectionSettings.vue";
import EditorSettings from "./EditorSettings.vue";
import GeneralSettings from "./GeneralSettings.vue";
import GlassTintSetting from "./GlassTintSetting.vue";
import TerminalCursorSetting from "./TerminalCursorSetting.vue";
import TerminalInteractionSetting from "./TerminalInteractionSetting.vue";
import TerminalScreenSetting from "./TerminalScreenSetting.vue";
import TerminalTypographySetting from "./TerminalTypographySetting.vue";
import WallpaperSetting from "./WallpaperSetting.vue";

const emit = defineEmits(["close"]);
const { t } = useI18n();
const settingsStore = useSettingsStore();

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
                    class="settings-segment settings-segment--wide"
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
            <TerminalCursorSetting />
            <TerminalTypographySetting />
            <TerminalScreenSetting />
            <TerminalInteractionSetting />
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
            <ConnectionSettings />
          </NavWindowPane>
        </template>

        <template #general>
          <NavWindowPane :title="t('settings.general')">
            <GeneralSettings />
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
