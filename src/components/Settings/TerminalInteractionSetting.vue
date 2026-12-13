<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useSettingsStore } from "../../stores/settingsStore";
import { isMac } from "../../utils/platform";
import { playTerminalBellSound } from "../../utils/terminalBell";

// 设置 → 终端 → 交互与提醒。覆盖 SSH 用户最高频的鼠标与提醒习惯：
// 选中即复制、右键菜单 vs 直接粘贴、响铃反馈，以及 Option-as-Meta（只有 Mac 有 Option 键，别的系统不显示）。
const { t } = useI18n();
const settingsStore = useSettingsStore();

const copyOnSelect = computed({
  get: () => settingsStore.terminalCopyOnSelect,
  set: (value) => settingsStore.setTerminalCopyOnSelect(value),
});

const rightClickAction = computed({
  get: () => settingsStore.terminalRightClickAction,
  set: (value) => settingsStore.setTerminalRightClickAction(value),
});

const bellStyle = computed({
  get: () => settingsStore.terminalBellStyle,
  set: (value) => {
    settingsStore.setTerminalBellStyle(value);
    // 切到提示音时试播一声，用户能当场听出音量与音色是否合心意
    if (value === "sound") playTerminalBellSound();
  },
});

const macOptionIsMeta = computed({
  get: () => settingsStore.terminalMacOptionIsMeta,
  set: (value) => settingsStore.setTerminalMacOptionIsMeta(value),
});

const rightClickItems = computed(() => [
  { value: "menu", label: t("settings.rightClickMenu"), icon: "i-lucide-menu" },
  { value: "paste", label: t("settings.rightClickPaste"), icon: "i-lucide-clipboard-paste" },
]);

const bellItems = computed(() => [
  { value: "none", label: t("settings.bellOff"), icon: "i-lucide-bell-off" },
  { value: "visual", label: t("settings.bellVisual"), icon: "i-lucide-sparkles" },
  { value: "sound", label: t("settings.bellSound"), icon: "i-lucide-volume-2" },
]);
</script>

<template>
  <section class="form-section">
    <h4 class="form-section-title">{{ t("settings.terminalInteraction") }}</h4>
    <div class="form-list">
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.copyOnSelect") }}</span>
        <USwitch v-model="copyOnSelect" />
      </label>

      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.rightClickAction") }}</span>
        <UTabs
          v-model="rightClickAction"
          v-liquid-stretch="rightClickAction"
          class="settings-segment settings-segment--sm"
          variant="pill"
          size="sm"
          :items="rightClickItems"
          :content="false"
        />
      </div>

      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.bellStyle") }}</span>
        <UTabs
          v-model="bellStyle"
          v-liquid-stretch="bellStyle"
          class="settings-segment"
          variant="pill"
          size="sm"
          :items="bellItems"
          :content="false"
        />
      </div>

      <label v-if="isMac" class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.macOptionIsMeta") }}</span>
        <USwitch v-model="macOptionIsMeta" />
      </label>
    </div>
    <p class="form-section-footer">{{ t("settings.terminalInteractionHint") }}</p>
  </section>
</template>
