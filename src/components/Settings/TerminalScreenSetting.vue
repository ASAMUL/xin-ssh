<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useSettingOptions } from "../../composables/useSettingOptions";
import {
  TERMINAL_CONTRAST_OPTIONS,
  TERMINAL_RENDERERS,
  TERMINAL_SCROLLBACK_OPTIONS,
  TERMINAL_TAB_STOP_WIDTHS,
} from "../../config/preferenceOptions";

// 设置 → 终端 → 画面与缓冲：颜色怎么显示、能往回翻多远、用什么方式画
const { t, locale } = useI18n();
const {
  terminalMinimumContrast,
  terminalBoldAsBright,
  terminalTabStopWidth,
  terminalScrollback,
  terminalRenderer,
} = useSettingOptions([
  "terminalMinimumContrast",
  "terminalBoldAsBright",
  "terminalTabStopWidth",
  "terminalScrollback",
  "terminalRenderer",
]);

// 0 和 1 不是真的比例：一个是交给主题，一个是原样显示
const CONTRAST_LABEL_KEYS = { 0: "settings.contrastFollowTheme", 1: "settings.contrastOff" };
const contrastItems = computed(() => TERMINAL_CONTRAST_OPTIONS.map((value) => ({
  label: CONTRAST_LABEL_KEYS[value] ? t(CONTRAST_LABEL_KEYS[value]) : `${value} : 1`,
  value,
})));

const tabStopItems = TERMINAL_TAB_STOP_WIDTHS.map((width) => ({ label: String(width), value: width }));

const scrollbackItems = computed(() => {
  const formatter = new Intl.NumberFormat(locale.value);
  return TERMINAL_SCROLLBACK_OPTIONS.map((lines) => ({
    label: t("settings.scrollbackLines", { lines: formatter.format(lines) }),
    value: lines,
  }));
});

const rendererItems = computed(() => TERMINAL_RENDERERS.map((value) => ({
  label: t(`settings.rendererOptions.${value}`),
  value,
})));
</script>

<template>
  <section class="form-section">
    <h4 class="form-section-title">{{ t("settings.terminalScreen") }}</h4>
    <div class="form-list">
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.scrollback") }}</span>
        <USelect v-model="terminalScrollback" class="settings-select" variant="soft" size="sm" :items="scrollbackItems" />
      </div>
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.minimumContrast") }}</span>
        <USelect
          v-model="terminalMinimumContrast"
          class="settings-select"
          variant="soft"
          size="sm"
          :items="contrastItems"
        />
      </div>
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.boldAsBright") }}</span>
        <USwitch v-model="terminalBoldAsBright" />
      </label>
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.tabStopWidth") }}</span>
        <UTabs
          v-model="terminalTabStopWidth"
          v-liquid-stretch="terminalTabStopWidth"
          class="settings-segment settings-segment--sm"
          variant="pill"
          size="sm"
          :items="tabStopItems"
          :content="false"
        />
      </div>
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.renderer") }}</span>
        <UTabs
          v-model="terminalRenderer"
          v-liquid-stretch="terminalRenderer"
          class="settings-segment settings-segment--sm"
          variant="pill"
          size="sm"
          :items="rendererItems"
          :content="false"
        />
      </div>
    </div>
    <p class="form-section-footer">{{ t("settings.terminalScreenHint") }}</p>
  </section>
</template>
