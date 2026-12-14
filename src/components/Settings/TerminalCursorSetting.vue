<script setup>
import { computed, ref } from "vue";
import { useDevicePixelRatio, useElementSize } from "@vueuse/core";
import { useI18n } from "vue-i18n";
import {
  getTerminalTheme,
  resolveTerminalFontStack,
  resolveThemeVariant,
} from "../../config/terminalThemes";
import { CURSOR_INACTIVE_STYLES, CURSOR_STYLES } from "../../config/preferenceOptions";
import { useSettingOptions } from "../../composables/useSettingOptions";
import { useSettingsStore } from "../../stores/settingsStore";
import { resolvedAppearance } from "../../utils/appearanceMode";

// 设置 → 终端 → 光标。除了切换样式与闪烁，顶部放一块按当前终端主题与排版渲染的实时预览，
// 即便用户是从首页打开设置（背后没有活跃终端），也能当场看到方块 / 竖线 / 下划线及排版微调的实际观感。
const { t } = useI18n();
const settingsStore = useSettingsStore();

const { cursorStyle, cursorBlink, cursorInactiveStyle } = useSettingOptions([
  "cursorStyle",
  "cursorBlink",
  "cursorInactiveStyle",
]);

const cursorStyleItems = computed(() => CURSOR_STYLES.map((value) => ({
  value,
  label: t(`settings.cursorStyleOptions.${value}`),
})));

const cursorInactiveItems = computed(() => CURSOR_INACTIVE_STYLES.map((value) => ({
  value,
  label: t(`settings.cursorInactiveOptions.${value}`),
})));

// xterm 的行高倍率乘的是字体自身的字高，CSS 的 line-height 乘的是字号，直接套用会比真终端挤一截。
// 所以量一个字的自然高度再乘；字体加载完、换字体或字号时它会自己重新量
const glyphProbe = ref(null);
const { height: glyphHeight } = useElementSize(glyphProbe);
// xterm 的字间距按物理像素算，高分屏上要折回 CSS 像素
const { pixelRatio } = useDevicePixelRatio();

const previewStyle = computed(() => {
  const theme = getTerminalTheme(settingsStore.terminalTheme);
  const variant = resolveThemeVariant(
    theme,
    settingsStore.terminalAppearance,
    resolvedAppearance.value,
  );
  const { xterm } = variant;
  return {
    "--preview-bg": xterm.background,
    "--preview-fg": xterm.foreground,
    "--preview-green": xterm.green,
    "--preview-blue": xterm.blue,
    "--preview-muted": xterm.brightBlack,
    "--preview-cursor": xterm.cursor,
    "--preview-font": resolveTerminalFontStack(settingsStore.terminalFontFamily),
    "--preview-size": `${settingsStore.terminalFontSize}px`,
    "--preview-line-height": glyphHeight.value
      ? `${glyphHeight.value * settingsStore.terminalLineHeight}px`
      : "normal",
    "--preview-letter-spacing": `${settingsStore.terminalLetterSpacing / pixelRatio.value}px`,
  };
});
</script>

<template>
  <section class="form-section">
    <h4 class="form-section-title">{{ t("settings.cursor") }}</h4>
    <div class="form-list">
      <div class="form-row form-row-block">
        <div class="terminal-cursor-preview" :style="previewStyle" aria-hidden="true">
          <span ref="glyphProbe" class="preview-probe">W</span>
          <div class="preview-row">
            <span class="preview-prompt">➜</span>
            <span class="preview-dir">~</span>
            <span class="preview-cmd">ls -la</span>
            <span class="preview-muted">docs/ scripts/</span>
          </div>
          <div class="preview-row">
            <span class="preview-prompt">➜</span>
            <span class="preview-dir">~</span>
            <span class="preview-cmd">ssh prod</span>
            <span class="preview-cursor-slot">
              <span
                class="preview-cursor"
                :class="[`is-${cursorStyle}`, { 'is-blinking': cursorBlink }]"
              ></span>
            </span>
          </div>
        </div>
      </div>

      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.cursorStyle") }}</span>
        <UTabs
          v-model="cursorStyle"
          v-liquid-stretch="cursorStyle"
          class="settings-segment"
          variant="pill"
          size="sm"
          :items="cursorStyleItems"
          :content="false"
        >
          <template #leading="{ item }">
            <span class="cursor-glyph" :class="`cursor-glyph--${item.value}`" aria-hidden="true"></span>
          </template>
        </UTabs>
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
</template>

<style scoped src="../../assets/css/settings-terminal-cursor.css"></style>
