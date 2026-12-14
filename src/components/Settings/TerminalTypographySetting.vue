<script setup>
import { useI18n } from "vue-i18n";
import SettingSlider from "./SettingSlider.vue";
import { useSettingOptions } from "../../composables/useSettingOptions";
import {
  TERMINAL_LETTER_SPACING_RANGE,
  TERMINAL_LINE_HEIGHT_RANGE,
  TERMINAL_PADDING_RANGE,
} from "../../config/preferenceOptions";
import { TERMINAL_FONTS, TERMINAL_FONT_SIZES } from "../../config/terminalThemes";
import { SLIDER_WRITE_DEBOUNCE_MS } from "../../stores/settingsStore";

// 设置 → 终端 → 排版。字体、字号和终端工具栏里的「外观」共用同一份存储，
// 没打开终端时也能在这里一次配完
const { t } = useI18n();
const { terminalFontFamily, terminalFontSize } = useSettingOptions(["terminalFontFamily", "terminalFontSize"]);
const { terminalLineHeight, terminalLetterSpacing, terminalPadding } = useSettingOptions(
  ["terminalLineHeight", "terminalLetterSpacing", "terminalPadding"],
  SLIDER_WRITE_DEBOUNCE_MS,
);

const fontItems = TERMINAL_FONTS.map((font) => ({ label: font.name, value: font.name }));
const fontSizeItems = TERMINAL_FONT_SIZES.map((size) => ({ label: `${size} px`, value: size }));
</script>

<template>
  <section class="form-section">
    <h4 class="form-section-title">{{ t("settings.typography") }}</h4>
    <div class="form-list">
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("terminal.font") }}</span>
        <USelect v-model="terminalFontFamily" class="settings-select" variant="soft" size="sm" :items="fontItems" />
      </div>
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("terminal.fontSize") }}</span>
        <USelect v-model="terminalFontSize" class="settings-select" variant="soft" size="sm" :items="fontSizeItems" />
      </div>
      <SettingSlider
        v-model="terminalLineHeight"
        :label="t('settings.lineHeight')"
        :range="TERMINAL_LINE_HEIGHT_RANGE"
        :display="terminalLineHeight.toFixed(2)"
      />
      <SettingSlider
        v-model="terminalLetterSpacing"
        :label="t('settings.letterSpacing')"
        :range="TERMINAL_LETTER_SPACING_RANGE"
        :display="`${terminalLetterSpacing} px`"
      />
      <SettingSlider
        v-model="terminalPadding"
        :label="t('settings.terminalPadding')"
        :range="TERMINAL_PADDING_RANGE"
        :display="`${terminalPadding} px`"
      />
    </div>
    <p class="form-section-footer">{{ t("settings.typographyHint") }}</p>
  </section>
</template>
