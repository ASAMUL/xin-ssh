<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useSettingOptions } from "../../composables/useSettingOptions";
import { MONITOR_REFRESH_SECONDS_OPTIONS, SSH_KEEPALIVE_SECONDS_OPTIONS } from "../../config/preferenceOptions";

const { t } = useI18n();
const { sshKeepaliveSeconds, monitorRefreshSeconds } = useSettingOptions([
  "sshKeepaliveSeconds",
  "monitorRefreshSeconds",
]);

const keepaliveItems = computed(() => SSH_KEEPALIVE_SECONDS_OPTIONS.map((seconds) => ({
  label: seconds === 0 ? t("settings.keepaliveOff") : t("settings.seconds", { seconds }),
  value: seconds,
})));

const monitorRefreshItems = computed(() => MONITOR_REFRESH_SECONDS_OPTIONS.map((seconds) => ({
  label: t("settings.seconds", { seconds }),
  value: seconds,
})));
</script>

<template>
  <section class="form-section">
    <div class="form-list">
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.keepalive") }}</span>
        <USelect v-model="sshKeepaliveSeconds" class="settings-select" variant="soft" size="sm" :items="keepaliveItems" />
      </div>
    </div>
    <p class="form-section-footer">{{ t("settings.keepaliveHint") }}</p>
  </section>

  <section class="form-section">
    <div class="form-list">
      <div class="form-row form-row-split">
        <span class="form-row-label">{{ t("settings.monitorRefresh") }}</span>
        <USelect
          v-model="monitorRefreshSeconds"
          class="settings-select"
          variant="soft"
          size="sm"
          :items="monitorRefreshItems"
        />
      </div>
    </div>
    <p class="form-section-footer">{{ t("settings.monitorRefreshHint") }}</p>
  </section>
</template>
