<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useProfileStore } from "../stores/profileStore";
import { isLiveSession } from "../utils/sessionBulkClose";

// 一次关好几个会话前的确认（标签右键「关闭其他 / 全部」）。单个关闭不问（悬停 240ms 才亮出关闭键已经防了误点），
// 一次关一批就不一样了：断开的连接、中断的命令都撤不回，生产机混在里面更要点出来
const props = defineProps({
  open: { type: Boolean, default: false },
  /** 要关的会话（打开确认那一刻的快照） */
  sessions: { type: Array, default: () => [] },
  /** all：全部；others：除了右键的那个 */
  mode: { type: String, default: "all" },
});

const emit = defineEmits(["update:open", "confirm"]);
const { t } = useI18n();
const profileStore = useProfileStore();

const title = computed(() => t(
  props.mode === "others" ? "workspace.bulkClose.titleOthers" : "workspace.bulkClose.titleAll",
  { count: props.sessions.length },
));
const liveCount = computed(() => props.sessions.filter(isLiveSession).length);
const productionCount = computed(() => props.sessions.filter(
  (session) => profileStore.isProductionProfile(session.profileId),
).length);
</script>

<template>
  <UModal
    :open="open"
    :title="title"
    :description="t('workspace.bulkClose.description')"
    :ui="{ footer: 'justify-end' }"
    @update:open="emit('update:open', $event)"
  >
    <template v-if="liveCount || productionCount" #body>
      <div class="bulk-close-details">
        <UAlert
          v-if="liveCount"
          color="neutral" variant="soft" icon="i-lucide-terminal"
          :title="t('workspace.bulkClose.live', { count: liveCount })"
        />
        <UAlert
          v-if="productionCount"
          color="warning" variant="soft" icon="i-lucide-triangle-alert"
          :title="t('workspace.bulkClose.production', { count: productionCount })"
        />
      </div>
    </template>
    <template #footer>
      <UButton color="neutral" variant="outline" :label="t('common.cancel')" @click="emit('update:open', false)" />
      <UButton
        color="error" variant="soft" icon="i-lucide-x"
        :label="t('workspace.bulkClose.confirm')"
        @click="emit('confirm')"
      />
    </template>
  </UModal>
</template>

<style scoped src="../assets/css/session-bulk-close.css"></style>
