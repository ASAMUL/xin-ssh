<script setup>
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useToast } from "@nuxt/ui/composables";
import { clearCommandHistory } from "../../services/commandHistory";
import { useSettingOptions } from "../../composables/useSettingOption";
import { useSettingsStore, DEFAULT_OPTION_WRITE_DEBOUNCE_MS } from "../../stores/settingsStore";
import { useUiStore } from "../../stores/uiStore";
import { SUGGEST_MIN_CHARS_RANGE } from "../../config/preferenceOptions";

const { t } = useI18n();
const settingsStore = useSettingsStore();
const uiStore = useUiStore();
const toast = useToast();
const isClearingHistory = ref(false);

const {
  suggestMinChars,
  suggestAcceptTab,
  suggestIgnoreCase,
  suggestFromSnippets,
  suggestFromGlobal,
  commandHistoryEnabled,
} = useSettingOptions({
  suggestMinChars: DEFAULT_OPTION_WRITE_DEBOUNCE_MS,
  suggestAcceptTab: 0,
  suggestIgnoreCase: 0,
  suggestFromSnippets: 0,
  suggestFromGlobal: 0,
  commandHistoryEnabled: 0,
});

const commandSuggestions = computed({
  get: () => settingsStore.commandSuggestions,
  set: (value) => settingsStore.setCommandSuggestions(value),
});

const minCharsLabel = computed(() =>
  t("settings.suggestMinCharsValue", { count: suggestMinChars.value }),
);

async function clearHistory() {
  isClearingHistory.value = true;
  try {
    await clearCommandHistory();
    toast.add({ title: t("settings.commandHistoryCleared"), color: "success", icon: "i-lucide-check" });
  } catch (error) {
    uiStore.setError(error);
  } finally {
    isClearingHistory.value = false;
  }
}
</script>

<template>
  <section class="form-section">
    <div class="form-list">
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.commandSuggestions") }}</span>
        <USwitch v-model="commandSuggestions" />
      </label>
    </div>
    <p class="form-section-footer">{{ t("settings.commandSuggestionsHint") }}</p>
  </section>

  <section class="form-section">
    <h4 class="form-section-title">{{ t("settings.suggestTrigger") }}</h4>
    <div class="form-list">
      <div class="form-row form-row-block">
        <div class="settings-slider-row">
          <div class="settings-slider-head">
            <span class="form-row-label">{{ t("settings.suggestMinChars") }}</span>
            <span class="settings-slider-value">{{ minCharsLabel }}</span>
          </div>
          <USlider
            v-model="suggestMinChars"
            :min="SUGGEST_MIN_CHARS_RANGE.min"
            :max="SUGGEST_MIN_CHARS_RANGE.max"
            :step="SUGGEST_MIN_CHARS_RANGE.step"
            size="sm"
            :disabled="!settingsStore.commandSuggestions"
          />
        </div>
      </div>
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.suggestAcceptTab") }}</span>
        <USwitch v-model="suggestAcceptTab" :disabled="!settingsStore.commandSuggestions" />
      </label>
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.suggestIgnoreCase") }}</span>
        <USwitch v-model="suggestIgnoreCase" :disabled="!settingsStore.commandSuggestions" />
      </label>
    </div>
    <p class="form-section-footer">{{ t("settings.suggestTriggerHint") }}</p>
  </section>

  <section class="form-section">
    <h4 class="form-section-title">{{ t("settings.suggestSources") }}</h4>
    <div class="form-list">
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.suggestFromProfile") }}</span>
        <span class="settings-readonly-value">{{ t("settings.alwaysOn") }}</span>
      </div>
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.suggestFromGlobal") }}</span>
        <USwitch v-model="suggestFromGlobal" :disabled="!settingsStore.commandSuggestions" />
      </label>
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.suggestFromSnippets") }}</span>
        <USwitch v-model="suggestFromSnippets" :disabled="!settingsStore.commandSuggestions" />
      </label>
    </div>
    <p class="form-section-footer">{{ t("settings.suggestSourcesHint") }}</p>
  </section>

  <section class="form-section">
    <h4 class="form-section-title">{{ t("settings.commandHistory") }}</h4>
    <div class="form-list">
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.commandHistoryEnabled") }}</span>
        <USwitch v-model="commandHistoryEnabled" />
      </label>
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.clearCommandHistory") }}</span>
        <UButton
          color="neutral"
          variant="soft"
          size="sm"
          icon="i-lucide-eraser"
          :label="t('settings.clearCommandHistoryButton')"
          :loading="isClearingHistory"
          @click="clearHistory"
        />
      </div>
    </div>
    <p class="form-section-footer">{{ t("settings.commandHistoryHint") }}</p>
  </section>
</template>
