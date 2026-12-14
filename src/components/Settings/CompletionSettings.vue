<script setup>
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useToast } from "@nuxt/ui/composables";
import SettingSlider from "./SettingSlider.vue";
import { useSettingOptions } from "../../composables/useSettingOptions";
import { SUGGEST_MIN_CHARS_RANGE } from "../../config/preferenceOptions";
import { clearCommandHistory } from "../../services/commandHistory";
import { SLIDER_WRITE_DEBOUNCE_MS } from "../../stores/settingsStore";
import { useUiStore } from "../../stores/uiStore";

const { t } = useI18n();
const uiStore = useUiStore();
const toast = useToast();
const isClearingHistory = ref(false);

const {
  commandSuggestions,
  suggestAcceptTab,
  suggestIgnoreCase,
  suggestFromGlobal,
  suggestFromSnippets,
  commandHistoryEnabled,
} = useSettingOptions([
  "commandSuggestions",
  "suggestAcceptTab",
  "suggestIgnoreCase",
  "suggestFromGlobal",
  "suggestFromSnippets",
  "commandHistoryEnabled",
]);
const { suggestMinChars } = useSettingOptions(["suggestMinChars"], SLIDER_WRITE_DEBOUNCE_MS);

// 联想总开关关着时下面这些都不起作用，包括记录命令（见 TerminalViewport 的 handleCommand）
const isOff = computed(() => !commandSuggestions.value);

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
      <SettingSlider
        v-model="suggestMinChars"
        :label="t('settings.suggestMinChars')"
        :range="SUGGEST_MIN_CHARS_RANGE"
        :display="t('settings.suggestMinCharsValue', { count: suggestMinChars })"
        :disabled="isOff"
      />
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.suggestAcceptTab") }}</span>
        <USwitch v-model="suggestAcceptTab" :disabled="isOff" />
      </label>
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.suggestIgnoreCase") }}</span>
        <USwitch v-model="suggestIgnoreCase" :disabled="isOff" />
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
        <USwitch v-model="suggestFromGlobal" :disabled="isOff" />
      </label>
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.suggestFromSnippets") }}</span>
        <USwitch v-model="suggestFromSnippets" :disabled="isOff" />
      </label>
    </div>
    <p class="form-section-footer">{{ t("settings.suggestSourcesHint") }}</p>
  </section>

  <section class="form-section">
    <h4 class="form-section-title">{{ t("settings.commandHistory") }}</h4>
    <div class="form-list">
      <label class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.commandHistoryEnabled") }}</span>
        <USwitch v-model="commandHistoryEnabled" :disabled="isOff" />
      </label>
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.savedCommands") }}</span>
        <UButton
          color="neutral"
          variant="soft"
          size="sm"
          icon="i-lucide-eraser"
          :label="t('settings.clearCommandHistory')"
          :loading="isClearingHistory"
          @click="clearHistory"
        />
      </div>
    </div>
    <p class="form-section-footer">{{ t("settings.commandHistoryHint") }}</p>
  </section>
</template>
