<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

// 设置页的滑块行：标签和当前取值在上，滑块在下。偏离默认值时才出现复位按钮——
// 滑块拖过之后很难凭手感回到原来那一格
const props = defineProps({
  label: { type: String, required: true },
  // { min, max, step, fallback }，见 config/preferenceOptions.js
  range: { type: Object, required: true },
  // 取值的显示文字，单位和小数位由调用方决定
  display: { type: String, required: true },
  disabled: { type: Boolean, default: false },
});
const model = defineModel({ type: Number, required: true });
const { t } = useI18n();
const isCustom = computed(() => model.value !== props.range.fallback);
</script>

<template>
  <div class="form-row form-row-block">
    <div class="settings-slider-field" :class="{ 'is-disabled': disabled }">
      <div class="settings-slider-head">
        <span class="settings-slider-label">{{ label }}</span>
        <span class="settings-slider-meta">
          <em class="settings-slider-value">{{ display }}</em>
          <UButton
            v-if="isCustom && !disabled"
            color="neutral"
            variant="ghost"
            size="xs"
            square
            icon="i-lucide-rotate-ccw"
            :aria-label="t('settings.resetDefault')"
            :title="t('settings.resetDefault')"
            @click="model = range.fallback"
          />
        </span>
      </div>
      <USlider
        v-model="model"
        :min="range.min"
        :max="range.max"
        :step="range.step"
        :disabled="disabled"
        size="sm"
        :aria-label="label"
      />
    </div>
  </div>
</template>
