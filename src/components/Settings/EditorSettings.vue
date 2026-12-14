<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useSettingOptions } from "../../composables/useSettingOptions";
import { EDITOR_FONT_SIZES, EDITOR_INDENT_SIZES } from "../../config/preferenceOptions";
import { TERMINAL_FONTS } from "../../config/terminalThemes";
import { useSettingsStore } from "../../stores/settingsStore";

const { t } = useI18n();
const settingsStore = useSettingsStore();

const {
  editorFollowTerminalFont,
  editorFontFamily,
  editorFontSize,
  editorIndentSize,
  editorWordWrap,
  editorAutocomplete,
  editorLineNumbers,
  editorHighlightActiveLine,
  editorBracketMatching,
  editorCloseBrackets,
  editorHighlightWhitespace,
} = useSettingOptions([
  "editorFollowTerminalFont",
  "editorFontFamily",
  "editorFontSize",
  "editorIndentSize",
  "editorWordWrap",
  "editorAutocomplete",
  "editorLineNumbers",
  "editorHighlightActiveLine",
  "editorBracketMatching",
  "editorCloseBrackets",
  "editorHighlightWhitespace",
]);

const fontItems = TERMINAL_FONTS.map((font) => ({ label: font.name, value: font.name }));
const fontSizeItems = EDITOR_FONT_SIZES.map((size) => ({ label: `${size} px`, value: size }));
const indentItems = computed(() => EDITOR_INDENT_SIZES.map((size) => ({
  label: t("settings.editorIndentValue", { size }),
  value: size,
})));

// 跟随终端、或者还没单独选过时，下拉里显示的是实际在用的那一款，而不是空着
const fontModel = computed({
  get: () => settingsStore.editorFont,
  set: (value) => { editorFontFamily.value = value; },
});
</script>

<template>
  <section class="form-section">
    <h4 class="form-section-title">{{ t("settings.typography") }}</h4>
    <div class="form-list">
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.editorFollowTerminalFont") }}</span>
        <USwitch v-model="editorFollowTerminalFont" />
      </label>
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("terminal.font") }}</span>
        <USelect
          v-model="fontModel"
          class="settings-select"
          variant="soft"
          size="sm"
          :items="fontItems"
          :disabled="editorFollowTerminalFont"
        />
      </div>
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("terminal.fontSize") }}</span>
        <USelect v-model="editorFontSize" class="settings-select" variant="soft" size="sm" :items="fontSizeItems" />
      </div>
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.editorIndentSize") }}</span>
        <UTabs
          v-model="editorIndentSize"
          v-liquid-stretch="editorIndentSize"
          class="settings-segment"
          variant="pill"
          size="sm"
          :items="indentItems"
          :content="false"
        />
      </div>
    </div>
    <p class="form-section-footer">{{ t("settings.editorTypographyHint") }}</p>
  </section>

  <section class="form-section">
    <h4 class="form-section-title">{{ t("settings.editorDisplay") }}</h4>
    <div class="form-list">
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.editorWordWrap") }}</span>
        <USwitch v-model="editorWordWrap" />
      </label>
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.editorLineNumbers") }}</span>
        <USwitch v-model="editorLineNumbers" />
      </label>
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.editorHighlightActiveLine") }}</span>
        <USwitch v-model="editorHighlightActiveLine" />
      </label>
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.editorBracketMatching") }}</span>
        <USwitch v-model="editorBracketMatching" />
      </label>
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.editorHighlightWhitespace") }}</span>
        <USwitch v-model="editorHighlightWhitespace" />
      </label>
    </div>
  </section>

  <section class="form-section">
    <h4 class="form-section-title">{{ t("settings.editorTyping") }}</h4>
    <div class="form-list">
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.editorAutocomplete") }}</span>
        <USwitch v-model="editorAutocomplete" />
      </label>
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.editorCloseBrackets") }}</span>
        <USwitch v-model="editorCloseBrackets" />
      </label>
    </div>
    <p class="form-section-footer">{{ t("settings.editorTypingHint") }}</p>
  </section>
</template>
