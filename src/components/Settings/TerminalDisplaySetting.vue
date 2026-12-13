<script setup>
import { computed, onBeforeUnmount } from "vue";
import { useI18n } from "vue-i18n";
import { TERMINAL_FONTS, TERMINAL_FONT_SIZES } from "../../config/terminalThemes";
import {
  DEFAULT_TERMINAL_LETTER_SPACING,
  DEFAULT_TERMINAL_LINE_HEIGHT,
  MAX_TERMINAL_LETTER_SPACING,
  MAX_TERMINAL_LINE_HEIGHT,
  MIN_TERMINAL_LETTER_SPACING,
  MIN_TERMINAL_LINE_HEIGHT,
  TERMINAL_LINE_HEIGHT_STEP,
  TERMINAL_SCROLLBACK_OPTIONS,
  normalizeTerminalLetterSpacing,
  normalizeTerminalLineHeight,
} from "../../config/terminalSettings";
import { useSettingsStore } from "../../stores/settingsStore";
import { useUiStore } from "../../stores/uiStore";

// 设置 → 终端 → 排版与缓冲。字体、字号和终端侧栏里的「外观」共用同一份存储，
// 方便用户在打开终端前或集中整理偏好时一次配完；行高和字间距滑块采用先预览、停手防抖落盘的策略，
// 避免拖滑块过程中高频写 settings.json。
const { t, locale } = useI18n();
const settingsStore = useSettingsStore();
const uiStore = useUiStore();

const MIN_LINE_HEIGHT_PERCENT = Math.round(MIN_TERMINAL_LINE_HEIGHT * 100);
const MAX_LINE_HEIGHT_PERCENT = Math.round(MAX_TERMINAL_LINE_HEIGHT * 100);
const LINE_HEIGHT_STEP_PERCENT = Math.round(TERMINAL_LINE_HEIGHT_STEP * 100);
const PERSIST_DELAY_MS = 250;

let pendingLineHeight = null;
let lineHeightTimer = null;
let pendingLetterSpacing = null;
let letterSpacingTimer = null;

const fontFamily = computed({
  get: () => settingsStore.terminalFontFamily,
  set: (value) => settingsStore.setTerminalFontFamily(value).catch((error) => uiStore.setError(error)),
});

const fontSize = computed({
  get: () => settingsStore.terminalFontSize,
  set: (value) => settingsStore.setTerminalFontSize(value).catch((error) => uiStore.setError(error)),
});

const scrollback = computed({
  get: () => settingsStore.terminalScrollback,
  set: (value) => settingsStore.setTerminalScrollback(value),
});

const lineHeight = computed(() => settingsStore.terminalLineHeight);
const letterSpacing = computed(() => settingsStore.terminalLetterSpacing);
const isCustomLineHeight = computed(() => lineHeight.value !== DEFAULT_TERMINAL_LINE_HEIGHT);
const isCustomLetterSpacing = computed(
  () => letterSpacing.value !== DEFAULT_TERMINAL_LETTER_SPACING,
);

const fontItems = TERMINAL_FONTS.map((font) => ({
  label: font.name,
  value: font.name,
}));

const fontSizeItems = TERMINAL_FONT_SIZES.map((size) => ({
  label: `${size} px`,
  value: size,
}));

const scrollbackItems = computed(() => {
  const formatter = new Intl.NumberFormat(locale.value);
  return TERMINAL_SCROLLBACK_OPTIONS.map((lines) => ({
    label: t("settings.scrollbackLines", { lines: formatter.format(lines) }),
    value: lines,
  }));
});

function previewLineHeight(value) {
  const next = normalizeTerminalLineHeight(value);
  pendingLineHeight = next;
  settingsStore.previewSettings({ terminalLineHeight: next });
  clearTimeout(lineHeightTimer);
  lineHeightTimer = setTimeout(flushLineHeightWrite, PERSIST_DELAY_MS);
}

function flushLineHeightWrite() {
  clearTimeout(lineHeightTimer);
  const next = pendingLineHeight;
  pendingLineHeight = null;
  if (next !== null) settingsStore.setTerminalLineHeight(next);
}

function resetLineHeight() {
  clearTimeout(lineHeightTimer);
  pendingLineHeight = null;
  settingsStore.setTerminalLineHeight(DEFAULT_TERMINAL_LINE_HEIGHT);
}

function previewLetterSpacing(value) {
  const next = normalizeTerminalLetterSpacing(value);
  pendingLetterSpacing = next;
  settingsStore.previewSettings({ terminalLetterSpacing: next });
  clearTimeout(letterSpacingTimer);
  letterSpacingTimer = setTimeout(flushLetterSpacingWrite, PERSIST_DELAY_MS);
}

function flushLetterSpacingWrite() {
  clearTimeout(letterSpacingTimer);
  const next = pendingLetterSpacing;
  pendingLetterSpacing = null;
  if (next !== null) settingsStore.setTerminalLetterSpacing(next);
}

function resetLetterSpacing() {
  clearTimeout(letterSpacingTimer);
  pendingLetterSpacing = null;
  settingsStore.setTerminalLetterSpacing(DEFAULT_TERMINAL_LETTER_SPACING);
}

// 关闭设置面板或切走分类时补写防抖中的最后一次拖动值，避免用户刚调完立刻关窗导致设置丢失
onBeforeUnmount(() => {
  flushLineHeightWrite();
  flushLetterSpacingWrite();
});
</script>

<template>
  <section class="form-section">
    <h4 class="form-section-title">{{ t("settings.terminalDisplay") }}</h4>
    <div class="form-list">
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("terminal.font") }}</span>
        <USelect
          v-model="fontFamily"
          class="settings-select settings-select--wide"
          variant="soft"
          size="sm"
          :items="fontItems"
        />
      </div>

      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("terminal.fontSize") }}</span>
        <USelect
          v-model="fontSize"
          class="settings-select"
          variant="soft"
          size="sm"
          :items="fontSizeItems"
        />
      </div>

      <div class="form-row form-row-block">
        <div class="settings-slider-field">
          <div class="settings-slider-head">
            <span class="settings-slider-label">{{ t("settings.lineHeight") }}</span>
            <span class="settings-slider-meta">
              <em class="settings-slider-value">{{ lineHeight.toFixed(2) }}</em>
              <UButton
                v-if="isCustomLineHeight"
                color="neutral"
                variant="ghost"
                size="xs"
                square
                icon="i-lucide-rotate-ccw"
                :aria-label="t('settings.resetDefault')"
                :title="t('settings.resetDefault')"
                @click="resetLineHeight"
              />
            </span>
          </div>
          <USlider
            :model-value="Math.round(lineHeight * 100)"
            :min="MIN_LINE_HEIGHT_PERCENT"
            :max="MAX_LINE_HEIGHT_PERCENT"
            :step="LINE_HEIGHT_STEP_PERCENT"
            size="sm"
            :aria-label="t('settings.lineHeight')"
            @update:model-value="previewLineHeight($event / 100)"
          />
        </div>
      </div>

      <div class="form-row form-row-block">
        <div class="settings-slider-field">
          <div class="settings-slider-head">
            <span class="settings-slider-label">{{ t("settings.letterSpacing") }}</span>
            <span class="settings-slider-meta">
              <em class="settings-slider-value">{{ letterSpacing }} px</em>
              <UButton
                v-if="isCustomLetterSpacing"
                color="neutral"
                variant="ghost"
                size="xs"
                square
                icon="i-lucide-rotate-ccw"
                :aria-label="t('settings.resetDefault')"
                :title="t('settings.resetDefault')"
                @click="resetLetterSpacing"
              />
            </span>
          </div>
          <USlider
            :model-value="letterSpacing"
            :min="MIN_TERMINAL_LETTER_SPACING"
            :max="MAX_TERMINAL_LETTER_SPACING"
            :step="1"
            size="sm"
            :aria-label="t('settings.letterSpacing')"
            @update:model-value="previewLetterSpacing"
          />
        </div>
      </div>

      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.scrollback") }}</span>
        <USelect
          v-model="scrollback"
          class="settings-select"
          variant="soft"
          size="sm"
          :items="scrollbackItems"
        />
      </div>
    </div>
    <p class="form-section-footer">{{ t("settings.terminalDisplayHint") }}</p>
  </section>
</template>
