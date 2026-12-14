<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import SettingSlider from "./SettingSlider.vue";
import { useSettingOptions } from "../../composables/useSettingOptions";
import {
  RIGHT_CLICK_BEHAVIORS,
  TERMINAL_SCROLL_SPEEDS,
  TERMINAL_SMOOTH_SCROLL_RANGE,
} from "../../config/preferenceOptions";
import { SLIDER_WRITE_DEBOUNCE_MS } from "../../stores/settingsStore";
import { isMac } from "../../utils/platform";
import { playTerminalBellSound } from "../../utils/terminalBell";

// 设置 → 终端 → 交互与提醒：选中、右键、滚轮的习惯和响铃反馈。
// Option 作 Meta 只有 Mac 用得上，别的系统不显示
const { t } = useI18n();
const { copyOnSelect, rightClickBehavior, terminalBell, terminalScrollSpeed, terminalMacOptionIsMeta } = useSettingOptions([
  "copyOnSelect",
  "rightClickBehavior",
  "terminalBell",
  "terminalScrollSpeed",
  "terminalMacOptionIsMeta",
]);
const { terminalSmoothScroll } = useSettingOptions(["terminalSmoothScroll"], SLIDER_WRITE_DEBOUNCE_MS);

const rightClickItems = computed(() => RIGHT_CLICK_BEHAVIORS.map((value) => ({
  label: t(`settings.rightClickOptions.${value}`),
  value,
})));

const bellItems = computed(() => [
  { value: "off", label: t("settings.bellOptions.off"), icon: "i-lucide-bell-off" },
  { value: "visual", label: t("settings.bellOptions.visual"), icon: "i-lucide-sparkles" },
  { value: "sound", label: t("settings.bellOptions.sound"), icon: "i-lucide-volume-2" },
]);

const scrollSpeedItems = computed(() => TERMINAL_SCROLL_SPEEDS.map((value) => ({
  label: t(`settings.scrollSpeedOptions.${value}`),
  value,
})));

const smoothScrollLabel = computed(() => (terminalSmoothScroll.value === 0
  ? t("settings.smoothScrollOff")
  : t("settings.smoothScrollValue", { ms: terminalSmoothScroll.value })));

// 切到提示音时试播一声，当场就能听出音量合不合适
function previewBell(value) {
  if (value === "sound") playTerminalBellSound();
}
</script>

<template>
  <section class="form-section">
    <h4 class="form-section-title">{{ t("settings.interaction") }}</h4>
    <div class="form-list">
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.copyOnSelect") }}</span>
        <USwitch v-model="copyOnSelect" />
      </label>
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.rightClick") }}</span>
        <UTabs
          v-model="rightClickBehavior"
          v-liquid-stretch="rightClickBehavior"
          class="settings-segment"
          variant="pill"
          size="sm"
          :items="rightClickItems"
          :content="false"
        />
      </div>
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.bell") }}</span>
        <UTabs
          v-model="terminalBell"
          v-liquid-stretch="terminalBell"
          class="settings-segment"
          variant="pill"
          size="sm"
          :items="bellItems"
          :content="false"
          @update:model-value="previewBell"
        />
      </div>
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.scrollSpeed") }}</span>
        <UTabs
          v-model="terminalScrollSpeed"
          v-liquid-stretch="terminalScrollSpeed"
          class="settings-segment"
          variant="pill"
          size="sm"
          :items="scrollSpeedItems"
          :content="false"
        />
      </div>
      <SettingSlider
        v-model="terminalSmoothScroll"
        :label="t('settings.smoothScroll')"
        :range="TERMINAL_SMOOTH_SCROLL_RANGE"
        :display="smoothScrollLabel"
      />
      <label v-if="isMac" class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.macOptionIsMeta") }}</span>
        <USwitch v-model="terminalMacOptionIsMeta" />
      </label>
    </div>
    <p class="form-section-footer">{{ t("settings.interactionHint") }}</p>
  </section>
</template>
