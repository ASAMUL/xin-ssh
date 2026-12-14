<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useSettingOptions } from "../../composables/useSettingOption";
import { useSettingsStore } from "../../stores/settingsStore";
import { EDITOR_FONT_SIZES, EDITOR_TAB_SIZES } from "../../config/preferenceOptions";
import { TERMINAL_FONTS } from "../../config/terminalThemes";

const { t } = useI18n();
const settingsStore = useSettingsStore();

const {
  editorFollowTerminalFont,
  editorFontFamily,
  editorFontSize,
  editorTabSize,
  editorWordWrap,
  editorAutocomplete,
  editorLineNumbers,
  editorHighlightActiveLine,
  editorBracketMatching,
  editorCloseBrackets,
  editorHighlightWhitespace,
} = useSettingOptions({
  editorFollowTerminalFont: 0,
  editorFontFamily: 0,
  editorFontSize: 0,
  editorTabSize: 0,
  editorWordWrap: 0,
  editorAutocomplete: 0,
  editorLineNumbers: 0,
  editorHighlightActiveLine: 0,
  editorBracketMatching: 0,
  editorCloseBrackets: 0,
  editorHighlightWhitespace: 0,
});

const followTerminal = computed(() => editorFollowTerminalFont.value);

const fontItems = computed(() => [
  ...TERMINAL_FONTS.map((font) => ({ label: font.name, value: font.name })),
]);

const fontSizeItems = computed(() =>
  EDITOR_FONT_SIZES.map((size) => ({ label: String(size), value: size })),
);

// 跟随终端时这两行显示终端当前用的那一套（同时禁用），关掉跟随后显示自己的选择。
// 列表里不再塞一个「跟随终端」选项：上面已经有一个开关，两个入口说同一件事只会互相打架，
// 而且没选过字体时下拉会是空的
const fontModel = computed({
  get: () => (followTerminal.value
    ? settingsStore.terminalFontFamily
    : settingsStore.editorFontFamily || settingsStore.terminalFontFamily),
  set: (value) => { editorFontFamily.value = value; },
});

const sizeModel = computed({
  get: () => (followTerminal.value
    ? settingsStore.terminalFontSize
    : settingsStore.editorFontSize || settingsStore.terminalFontSize),
  set: (value) => { editorFontSize.value = value; },
});

const tabSizeItems = computed(() =>
  EDITOR_TAB_SIZES.map((size) => ({
    label: t("settings.editorTabSizeValue", { size }),
    value: size,
  })),
);
</script>

<template>
  <section class="form-section">
    <h4 class="form-section-title">{{ t("settings.editorTypography") }}</h4>
    <div class="form-list">
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.editorFollowTerminalFont") }}</span>
        <USwitch v-model="editorFollowTerminalFont" />
      </label>
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.editorFontFamily") }}</span>
        <USelect
          v-model="fontModel"
          class="settings-select"
          variant="soft"
          size="sm"
          :items="fontItems"
          :disabled="followTerminal"
        />
      </div>
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.editorFontSize") }}</span>
        <USelect
          v-model="sizeModel"
          class="settings-select"
          variant="soft"
          size="sm"
          :items="fontSizeItems"
          :disabled="followTerminal"
        />
      </div>
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.editorTabSize") }}</span>
        <UTabs
          v-model="editorTabSize"
          class="settings-segment"
          variant="pill"
          size="sm"
          :items="tabSizeItems"
          :content="false"
        />
      </div>
    </div>
    <p class="form-section-footer">{{ t("settings.editorTypographyHint") }}</p>
  </section>

  <section class="form-section">
    <h4 class="form-section-title">{{ t("settings.editorBehaviour") }}</h4>
    <div class="form-list">
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.editorWordWrap") }}</span>
        <USwitch v-model="editorWordWrap" />
      </label>
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.editorAutocomplete") }}</span>
        <USwitch v-model="editorAutocomplete" />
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
        <span class="form-row-label">{{ t("settings.editorCloseBrackets") }}</span>
        <USwitch v-model="editorCloseBrackets" />
      </label>
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.editorHighlightWhitespace") }}</span>
        <USwitch v-model="editorHighlightWhitespace" />
      </label>
    </div>
    <p class="form-section-footer">{{ t("settings.editorAutocompleteHint") }}</p>
  </section>
</template>
