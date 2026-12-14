<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useSettingOptions } from "../../composables/useSettingOption";
import { DEFAULT_OPTION_WRITE_DEBOUNCE_MS } from "../../stores/settingsStore";
import {
  RIGHT_CLICK_BEHAVIORS,
  TERMINAL_BELLS,
  TERMINAL_LETTER_SPACING_RANGE,
  TERMINAL_LINE_HEIGHT_RANGE,
  TERMINAL_MIN_CONTRAST_RANGE,
  TERMINAL_PADDING_RANGE,
  TERMINAL_RENDERERS,
  TERMINAL_SCROLL_SPEEDS,
  TERMINAL_SCROLLBACK_RANGE,
  TERMINAL_SMOOTH_SCROLL_RANGE,
  TERMINAL_TAB_STOP_RANGE,
} from "../../config/preferenceOptions";

const { t } = useI18n();

// 滑块每动一格都要立刻看到效果，所以只防抖写盘，不防抖预览
const {
  cursorStyle,
  cursorBlink,
  cursorInactiveStyle,
  terminalLineHeight,
  terminalLetterSpacing,
  terminalScrollback,
  terminalTabStopWidth,
  terminalSmoothScroll,
  terminalBell,
  terminalRenderer,
  terminalPadding,
  terminalMinimumContrast,
  terminalBoldAsBright,
  terminalScrollSpeed,
  copyOnSelect,
  rightClickBehavior,
} = useSettingOptions({
  cursorStyle: 0,
  cursorBlink: 0,
  cursorInactiveStyle: 0,
  terminalLineHeight: DEFAULT_OPTION_WRITE_DEBOUNCE_MS,
  terminalLetterSpacing: DEFAULT_OPTION_WRITE_DEBOUNCE_MS,
  terminalScrollback: DEFAULT_OPTION_WRITE_DEBOUNCE_MS,
  terminalTabStopWidth: DEFAULT_OPTION_WRITE_DEBOUNCE_MS,
  terminalSmoothScroll: DEFAULT_OPTION_WRITE_DEBOUNCE_MS,
  terminalBell: 0,
  terminalRenderer: 0,
  terminalPadding: DEFAULT_OPTION_WRITE_DEBOUNCE_MS,
  terminalMinimumContrast: DEFAULT_OPTION_WRITE_DEBOUNCE_MS,
  terminalBoldAsBright: 0,
  terminalScrollSpeed: 0,
  copyOnSelect: 0,
  rightClickBehavior: 0,
});

// 光标形状：三个选项都是形状，配图标比文字更快认
const cursorStyleItems = computed(() => [
  { value: "block", label: t("settings.cursorBlock"), icon: "i-lucide-square" },
  { value: "underline", label: t("settings.cursorUnderline"), icon: "i-lucide-minus" },
  { value: "bar", label: t("settings.cursorBar"), icon: "i-lucide-text-cursor" },
]);

const cursorInactiveItems = computed(() =>
  [ "outline", "block", "underline", "bar", "none" ].map((value) => ({
    label: t(`settings.cursorInactiveOptions.${value}`),
    value,
  })),
);

const rightClickItems = computed(() =>
  RIGHT_CLICK_BEHAVIORS.map((value) => ({
    label: t(`settings.rightClickOptions.${value}`),
    value,
  })),
);

const bellItems = computed(() =>
  TERMINAL_BELLS.map((value) => ({
    label: t(`settings.bellOptions.${value}`),
    value,
  })),
);

const rendererItems = computed(() => [
  { value: "auto", label: t("settings.rendererAuto"), icon: "i-lucide-sparkles" },
  { value: "webgl", label: "WebGL", icon: "i-lucide-cpu" },
  { value: "dom", label: "DOM", icon: "i-lucide-type" },
].filter((item) => TERMINAL_RENDERERS.includes(item.value)));

const lineHeightLabel = computed(() => terminalLineHeight.value.toFixed(2));
const letterSpacingLabel = computed(() => `${terminalLetterSpacing.value}px`);
const scrollbackLabel = computed(() =>
  t("settings.scrollbackValue", { lines: terminalScrollback.value.toLocaleString() }),
);
const smoothScrollLabel = computed(() => (terminalSmoothScroll.value === 0
  ? t("settings.smoothScrollOff")
  : t("settings.smoothScrollValue", { ms: terminalSmoothScroll.value })));
const paddingLabel = computed(() => `${terminalPadding.value}px`);
const minContrastLabel = computed(() => (terminalMinimumContrast.value === 0
  ? t("settings.minContrastAuto")
  : terminalMinimumContrast.value.toFixed(1)));
const scrollSpeedItems = computed(() =>
  TERMINAL_SCROLL_SPEEDS.map((value) => ({
    label: t(`settings.scrollSpeedOptions.${value}`),
    value,
  })),
);
</script>

<template>
  <section class="form-section">
    <h4 class="form-section-title">{{ t("settings.cursor") }}</h4>
    <div class="form-list">
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.cursorStyle") }}</span>
        <UTabs
          v-model="cursorStyle"
          class="settings-segment"
          variant="pill"
          size="sm"
          :items="cursorStyleItems"
          :content="false"
        />
      </div>
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.cursorBlink") }}</span>
        <USwitch v-model="cursorBlink" />
      </label>
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.cursorInactive") }}</span>
        <USelect
          v-model="cursorInactiveStyle"
          class="settings-select"
          variant="soft"
          size="sm"
          :items="cursorInactiveItems"
        />
      </div>
    </div>
    <p class="form-section-footer">{{ t("settings.cursorHint") }}</p>
  </section>

  <section class="form-section">
    <h4 class="form-section-title">{{ t("settings.terminalDisplay") }}</h4>
    <div class="form-list">
      <div class="form-row form-row-block">
        <div class="settings-slider-row">
          <div class="settings-slider-head">
            <span class="form-row-label">{{ t("settings.lineHeight") }}</span>
            <span class="settings-slider-value">{{ lineHeightLabel }}</span>
          </div>
          <USlider
            v-model="terminalLineHeight"
            :min="TERMINAL_LINE_HEIGHT_RANGE.min"
            :max="TERMINAL_LINE_HEIGHT_RANGE.max"
            :step="TERMINAL_LINE_HEIGHT_RANGE.step"
            size="sm"
          />
        </div>
      </div>
      <div class="form-row form-row-block">
        <div class="settings-slider-row">
          <div class="settings-slider-head">
            <span class="form-row-label">{{ t("settings.letterSpacing") }}</span>
            <span class="settings-slider-value">{{ letterSpacingLabel }}</span>
          </div>
          <USlider
            v-model="terminalLetterSpacing"
            :min="TERMINAL_LETTER_SPACING_RANGE.min"
            :max="TERMINAL_LETTER_SPACING_RANGE.max"
            :step="TERMINAL_LETTER_SPACING_RANGE.step"
            size="sm"
          />
        </div>
      </div>
      <div class="form-row form-row-block">
        <div class="settings-slider-row">
          <div class="settings-slider-head">
            <span class="form-row-label">{{ t("settings.scrollback") }}</span>
            <span class="settings-slider-value">{{ scrollbackLabel }}</span>
          </div>
          <USlider
            v-model="terminalScrollback"
            :min="TERMINAL_SCROLLBACK_RANGE.min"
            :max="TERMINAL_SCROLLBACK_RANGE.max"
            :step="TERMINAL_SCROLLBACK_RANGE.step"
            size="sm"
          />
        </div>
      </div>
      <div class="form-row form-row-block">
        <div class="settings-slider-row">
          <div class="settings-slider-head">
            <span class="form-row-label">{{ t("settings.tabStopWidth") }}</span>
            <span class="settings-slider-value">{{ terminalTabStopWidth }}</span>
          </div>
          <USlider
            v-model="terminalTabStopWidth"
            :min="TERMINAL_TAB_STOP_RANGE.min"
            :max="TERMINAL_TAB_STOP_RANGE.max"
            :step="TERMINAL_TAB_STOP_RANGE.step"
            size="sm"
          />
        </div>
      </div>
      <div class="form-row form-row-block">
        <div class="settings-slider-row">
          <div class="settings-slider-head">
            <span class="form-row-label">{{ t("settings.terminalPadding") }}</span>
            <span class="settings-slider-value">{{ paddingLabel }}</span>
          </div>
          <USlider
            v-model="terminalPadding"
            :min="TERMINAL_PADDING_RANGE.min"
            :max="TERMINAL_PADDING_RANGE.max"
            :step="TERMINAL_PADDING_RANGE.step"
            size="sm"
          />
        </div>
      </div>
      <div class="form-row form-row-block">
        <div class="settings-slider-row">
          <div class="settings-slider-head">
            <span class="form-row-label">{{ t("settings.minContrast") }}</span>
            <span class="settings-slider-value">{{ minContrastLabel }}</span>
          </div>
          <USlider
            v-model="terminalMinimumContrast"
            :min="TERMINAL_MIN_CONTRAST_RANGE.min"
            :max="TERMINAL_MIN_CONTRAST_RANGE.max"
            :step="TERMINAL_MIN_CONTRAST_RANGE.step"
            size="sm"
          />
        </div>
      </div>
    </div>
    <p class="form-section-footer">{{ t("settings.terminalDisplayHint") }}</p>
  </section>

  <section class="form-section">
    <h4 class="form-section-title">{{ t("settings.terminalBehavior") }}</h4>
    <div class="form-list">
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.copyOnSelect") }}</span>
        <USwitch v-model="copyOnSelect" />
      </label>
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.boldAsBright") }}</span>
        <USwitch v-model="terminalBoldAsBright" />
      </label>
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.rightClick") }}</span>
        <USelect
          v-model="rightClickBehavior"
          class="settings-select"
          variant="soft"
          size="sm"
          :items="rightClickItems"
        />
      </div>
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.bell") }}</span>
        <USelect
          v-model="terminalBell"
          class="settings-select"
          variant="soft"
          size="sm"
          :items="bellItems"
        />
      </div>
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.scrollSpeed") }}</span>
        <USelect
          v-model="terminalScrollSpeed"
          class="settings-select"
          variant="soft"
          size="sm"
          :items="scrollSpeedItems"
        />
      </div>
      <div class="form-row form-row-block">
        <div class="settings-slider-row">
          <div class="settings-slider-head">
            <span class="form-row-label">{{ t("settings.smoothScroll") }}</span>
            <span class="settings-slider-value">{{ smoothScrollLabel }}</span>
          </div>
          <USlider
            v-model="terminalSmoothScroll"
            :min="TERMINAL_SMOOTH_SCROLL_RANGE.min"
            :max="TERMINAL_SMOOTH_SCROLL_RANGE.max"
            :step="TERMINAL_SMOOTH_SCROLL_RANGE.step"
            size="sm"
          />
        </div>
      </div>
    </div>
    <p class="form-section-footer">{{ t("settings.terminalBehaviorHint") }}</p>
  </section>

  <section class="form-section">
    <h4 class="form-section-title">{{ t("settings.performance") }}</h4>
    <div class="form-list">
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.renderer") }}</span>
        <UTabs
          v-model="terminalRenderer"
          class="settings-segment"
          variant="pill"
          size="sm"
          :items="rendererItems"
          :content="false"
        />
      </div>
    </div>
    <p class="form-section-footer">{{ t("settings.rendererHint") }}</p>
  </section>
</template>
