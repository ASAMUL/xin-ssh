<script setup>
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { resolveShellIcon } from "../../config/shellIcons";
import { localShellLabel, useLocalShellStore } from "../../stores/localShellStore";
import { useProfileStore } from "../../stores/profileStore";
import { useSessionStore } from "../../stores/sessionStore";
import { useUiStore } from "../../stores/uiStore";

const RECENT_LIMIT = 5;
const props = defineProps({
  disabled: { type: Boolean, default: false },
  // all：标签条的加号，SSH 连接和本地 shell 一起列；local：首页的本地终端按钮，只列 shell
  scope: { type: String, default: "all", validator: (value) => ["all", "local"].includes(value) },
});

const { t } = useI18n();
const profileStore = useProfileStore();
const sessionStore = useSessionStore();
const localShellStore = useLocalShellStore();
const uiStore = useUiStore();

const open = ref(false);
watch(() => props.disabled, (disabled) => {
  if (disabled) open.value = false;
});
// 每次打开都重新探测：刚装的 pwsh、新装的 WSL 发行版马上就能出现。挂载时先探一次，第一次打开不用等
watch(open, (isOpen) => {
  if (isOpen) localShellStore.refresh();
});
onMounted(() => {
  if (!localShellStore.hasLoaded) localShellStore.refresh();
});

const includesProfiles = computed(() => props.scope === "all");
// profileId -> 聚合会话状态（多终端时取“最好”的一个），给列表项的状态点上色
const sessionStatusByProfile = computed(() => sessionStore.statusByProfile);
const hasProfiles = computed(() => includesProfiles.value && profileStore.activeProfiles.length > 0);
const hasItems = computed(() => hasProfiles.value || localShellStore.shells.length > 0);
// 第一次探测还没回来时转圈，不能先亮出「什么都没有」的空状态
const isDetectingShells = computed(() => !localShellStore.hasLoaded);
const emptyState = computed(() => {
  if (hasItems.value) return { icon: "i-lucide-search-x", title: t("quickConnect.noMatches"), hint: "" };
  if (!includesProfiles.value) return { icon: "i-lucide-terminal", title: t("quickConnect.noShells"), hint: "" };
  return { icon: "i-lucide-server-off", title: t("quickConnect.empty"), hint: t("quickConnect.emptyHint") };
});

const groups = computed(() => {
  const sections = [];
  const recentItems = includesProfiles.value ? recentEntries() : [];
  if (recentItems.length > 0) {
    sections.push({ id: "recent", label: t("quickConnect.recent"), items: recentItems });
  }

  // shell 只有三五个，排在 SSH 分组前面也挤不到谁；默认 shell 在第一个，没有「最近」时回车直接开它
  if (localShellStore.shells.length > 0) {
    sections.push({
      id: "local-shells",
      label: t("quickConnect.localShells"),
      items: localShellStore.shells.map(shellToItem),
    });
  }

  if (!includesProfiles.value) return sections;
  for (const { group, profiles } of profileStore.profilesByGroup) {
    if (profiles.length === 0) continue;

    sections.push({
      id: group.id,
      label: groupLabel(group),
      items: profiles.map(profileToItem),
    });
  }

  return sections;
});

// 最近用过的 SSH 连接和本地 shell 按时间混排：常开什么，什么就在最上面
function recentEntries() {
  const profiles = profileStore.recentProfiles.slice(0, RECENT_LIMIT).map((profile) => ({
    usedAt: Number(profile.lastConnectedAt),
    item: profileToItem(profile),
  }));
  const shells = localShellStore.recentShells.slice(0, RECENT_LIMIT).map((shell) => ({
    usedAt: Number(localShellStore.lastUsedAt[shell.id]),
    item: shellToItem(shell),
  }));
  return [...profiles, ...shells]
    .sort((left, right) => right.usedAt - left.usedAt)
    .slice(0, RECENT_LIMIT)
    .map(({ item }) => item);
}

function groupLabel(group) {
  if (group.name !== "Ungrouped") return group.name;

  // 用户没有自建分组时，默认组直接叫“全部连接”更符合直觉
  const visibleGroups = profileStore.profilesByGroup.filter((entry) => entry.profiles.length > 0);
  return visibleGroups.length > 1 ? t("sidebar.ungrouped") : t("quickConnect.all");
}

function profileToItem(profile) {
  return {
    label: profile.name,
    suffix: profileAddress(profile),
    chip: { color: statusColor(sessionStatusByProfile.value[profile.id]) },
    onSelect: () => openProfile(profile),
  };
}

// 右边灰字放程序路径：装了两个 pwsh、两个 Git Bash 时全靠它分清
function shellToItem(shell) {
  return {
    label: localShellLabel(shell),
    suffix: shell.path,
    icon: resolveShellIcon(shell).icon,
    onSelect: () => openShell(shell),
  };
}

function profileAddress(profile) {
  const address = `${profile.username}@${profile.host}`;
  return Number(profile.port) === 22 ? address : `${address}:${profile.port}`;
}

// 未打开=灰点；已打开会话沿用状态色（绿=已连接、黄=连接中、红=出错、蓝=待认证/已断开）
function statusColor(status) {
  if (!status) return "neutral";
  if (status === "connected") return "success";
  if (status === "connecting") return "warning";
  if (status === "error") return "error";
  return "info";
}

function openProfile(profile) {
  if (props.disabled) return;
  open.value = false;
  // 加号 = 总是新开一个终端（Windows Terminal 心理模型）；切换已有会话用顶栏 tab
  sessionStore.openProfileSession(profile, { forceNew: true });
}

function openShell(shell) {
  if (props.disabled) return;
  open.value = false;
  sessionStore.openLocalSession(shell);
}

function createConnection() {
  if (props.disabled) return;
  open.value = false;
  uiStore.openConnectionForm();
}
</script>

<template>
  <UPopover
    v-model:open="open"
    :content="{ side: 'bottom', align: scope === 'local' ? 'end' : 'start', sideOffset: 10, collisionPadding: 12 }"
    :ui="{ content: 'quick-connect-popover' }"
  >
    <!-- 触发器可替换：首页工具栏放的是一颗玻璃按钮，标签条上是这个加号 -->
    <slot :open="open" :disabled="disabled">
      <UButton
        class="quick-connect-trigger"
        :class="{ open }"
        color="neutral"
        variant="ghost"
        size="sm"
        icon="i-lucide-plus"
        :disabled="disabled"
        :aria-label="t('quickConnect.open')"
        :title="t('quickConnect.open')"
      />
    </slot>

    <template #content>
      <UCommandPalette
        size="sm"
        :groups="groups"
        :loading="isDetectingShells"
        :placeholder="t(includesProfiles ? 'quickConnect.placeholder' : 'quickConnect.shellPlaceholder')"
      >
        <template #empty>
          <div class="quick-connect-empty">
            <UIcon :name="emptyState.icon" />
            <p>{{ emptyState.title }}</p>
            <span v-if="emptyState.hint">{{ emptyState.hint }}</span>
          </div>
        </template>

        <template v-if="includesProfiles" #footer>
          <UButton
            class="quick-connect-create"
            color="neutral"
            variant="ghost"
            size="sm"
            icon="i-lucide-plus"
            block
            :ui="{ base: 'justify-start' }"
            @click="createConnection"
          >
            {{ t("quickConnect.create") }}
          </UButton>
        </template>
      </UCommandPalette>
    </template>
  </UPopover>
</template>

<style scoped>
/* 加号：平时安静的幽灵按钮，弹层打开时变成和选中标签同一颗透明玻璃水滴——
   两者并排在同一条玻璃胶囊里，必须是同一种材质。 */
.quick-connect-trigger {
  width: 34px;
  height: 34px;
  justify-content: center;
  color: var(--xin-text-muted);
  border: 1px solid transparent;
  border-radius: 10px;
  transition:
    background 160ms ease,
    color 160ms ease,
    border-color 160ms ease,
    box-shadow 160ms ease,
    transform 240ms cubic-bezier(0.32, 0.72, 0.24, 1);
}

.quick-connect-trigger:hover {
  color: var(--xin-text);
  background: rgb(var(--xin-fill-rgb) / 0.42);
}

.quick-connect-trigger:active {
  transform: scale(0.94);
}

.quick-connect-trigger.open {
  color: var(--xin-accent-strong);
  background: var(--lg-droplet-clear);
  box-shadow: var(--lg-droplet-clear-shadow);
}

@media (prefers-reduced-motion: reduce) {
  .quick-connect-trigger:active {
    transform: none;
  }
}
</style>
