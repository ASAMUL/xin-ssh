<script setup>
import { computed, h, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { Icon } from "@iconify/vue";
import QuickConnectMenu from "./AppShell/QuickConnectMenu.vue";
import SessionBulkCloseDialog from "./SessionBulkCloseDialog.vue";
import SessionTabIndicator from "./SessionTabIndicator.vue";
import { GLASS_CLEAR, LiquidContextMenu, LiquidMenu, stretchIndicator } from "vuerre";
import { useSortableList } from "../composables/useSortableList";
import { useProfileStore } from "../stores/profileStore";
import { useSettingsStore } from "../stores/settingsStore";
import { resolveProfileOsIcon } from "../config/osIcons";
import { resolveShellIcon } from "../config/shellIcons";
import { isDimOnDark } from "../config/iconContrast";
import { isLocalSession } from "../utils/sessionKind";
import { bulkCloseTargets, needsBulkCloseConfirmation } from "../utils/sessionBulkClose";

const props = defineProps({
  sessions: {
    type: Array,
    default: () => [],
  },
  activeSessionId: {
    type: String,
    default: null,
  },
  disabled: { type: Boolean, default: false },
});

const emit = defineEmits(["select-hub", "select", "close", "close-many", "move", "dragging"]);
const { t } = useI18n();
const profileStore = useProfileStore();
const settingsStore = useSettingsStore();

// 标签条自己的选中项，比 activeSessionId 先走一步：点击当场只改标签条（字色、水滴开始滑），
// 等这一帧画出来再通知外面切会话（见 requestSelection）。外面切的（快捷键、首页卡片、新开会话）照常同步进来
const selectedId = ref(props.activeSessionId ?? null);
const isHubActive = computed(() => !selectedId.value);
const isFirstSessionActive = computed(() => Boolean(props.sessions.length && props.sessions[0].id === selectedId.value));

// 标签上带系统图标：同名的生产 / 测试机，一眼靠发行版标就能分开；本地终端挂 shell 的标。
// 两个 resolve 找不到都会退回通用图标，这里不用再兜底。dim：深色玻璃上太暗、要提亮的标（config/iconContrast.js）
const osIcons = computed(() => Object.fromEntries(
  props.sessions.map((session) => {
    const entry = isLocalSession(session)
      ? resolveShellIcon(session.shell)
      : resolveProfileOsIcon(profileStore.profiles.find((profile) => profile.id === session.profileId));
    return [session.id, { ...entry, dim: isDimOnDark(entry.icon) }];
  }),
));

// 「全部会话」列表里的系统标：菜单只认图标名，渲染时带不上「单色跟字色」「深色下提亮」这些处理，
// 这里直接交一个组件过去（样式在 session-tabs.css 末尾，菜单在 portal 里，所以是全局的）
function menuIcon({ icon, mono, dim }) {
  return () => h(Icon, { icon: icon.replace(/^i-/, ""), class: ["session-menu-icon", { mono, dim }] });
}

const navRef = ref(null);
const hubRef = ref(null);
const stripRef = ref(null);
const fadeStart = ref(false);
const fadeEnd = ref(false);
// 标签条是否真的放不下（下方 showOverflowTab 决定要不要把这个能力做成按钮露出来）
const overflowing = ref(false);

// 胶囊尾巴上的「全部会话」按钮：设置里可选 自动 / 一直显示 / 不显示。
// 自动档另外要求「不止一个会话」——只剩一个标签时，列表里也只有它自己，
// 点列表还不如直接点标签；之前关到只剩一个会话时这个按钮还挂在尾巴上，就是这条规则缺了
const showOverflowTab = computed(() => {
  if (!props.sessions.length) return false;
  const mode = settingsStore.sessionOverflowButton;
  if (mode === "always") return true;
  if (mode === "never") return false;
  return overflowing.value && props.sessions.length > 1;
});
const isDragging = ref(false);
const sortingDisabled = computed(() => props.disabled || props.sessions.some((session) => session.isClosing));

// 共享的樱色玻璃水滴几何状态：挂在 .session-tabs 上，在固定首签「连接」与所有会话标签之间弹簧滑动
// 模板里只把它整个交给 SessionTabIndicator、不读字段，改几何时这里就不用重渲染
const indicator = reactive({
  ready: false,
  animate: false,
  x: 0,
  width: 0,
  clipLeft: 0,
  clipRight: 0,
  hidden: false,
});

let resizeObserver = null;
let indicatorFrame = 0;
let selectionFrame = 0;
let selectionTimer = 0;

useSortableList(stripRef, {
  direction: "horizontal",
  draggable: ".session-tab",
  handle: ".session-tab-main",
  ghostClass: "session-sort-ghost",
  chosenClass: "session-sort-chosen",
  disabled: sortingDisabled,
  onStart: () => setDragging(true),
  onEnd: () => setDragging(false),
  onDrop: ({ id, beforeId }) => emit("move", { id, beforeId }),
});

function setDragging(dragging) {
  isDragging.value = dragging;
  emit("dragging", dragging);
  if (!dragging) nextTick(() => syncIndicator({ animate: false }));
}

// 会话绝大多数时候都是已连接，常亮的绿点不带新信息；只在出状况时挂角标，异常才显眼
function hasStatusAlert(session) {
  return session.status !== "connected";
}

function tabLabel(session) {
  return hasStatusAlert(session) ? `${session.name} · ${statusText(session)}` : session.name;
}

// 本地 shell 停了是「已退出」，不是「已断开」
function statusText(session) {
  if (isLocalSession(session) && session.status === "closed") return t("localTerminal.statusExited");
  return t(`monitor.status.${session.status}`);
}

function selectHub() {
  if (!props.disabled && !isDragging.value && selectedId.value) requestSelection(null);
}

function selectSessionTab(session) {
  if (props.disabled || isDragging.value || session.isClosing || session.id === selectedId.value) return;
  requestSelection(session.id);
}

// 先选中、后切换。切会话要换终端画面、刷新概览和文件区，和点击挤在同一帧里做的话，
// 水滴要等这些全做完才开始动，点下去像是没反应。所以点击当场只改标签条、让这一帧先画出来
// （rAF 里再排一个 setTimeout，回调就落在这次绘制之后），再把选择交出去。
// 连点几下时只交最后一次；外面没接受（会话正在关、导航被锁住）就退回真实的选中项
function requestSelection(id) {
  cancelPendingSelection();
  selectedId.value = id;
  selectionFrame = requestAnimationFrame(() => {
    selectionFrame = 0;
    selectionTimer = setTimeout(async () => {
      selectionTimer = 0;
      if (!props.disabled && !isDragging.value) {
        if (id) emit("select", id);
        else emit("select-hub");
      }
      await nextTick();
      selectedId.value = props.activeSessionId ?? null;
    });
  });
}

function cancelPendingSelection() {
  cancelAnimationFrame(selectionFrame);
  clearTimeout(selectionTimer);
  selectionFrame = 0;
  selectionTimer = 0;
}

function closeSessionTab(session) {
  if (!props.disabled && !isDragging.value && !session.isClosing) emit("close", session.id);
}

// 「关闭其他 / 全部会话」：这一批里有还连着的就先弹确认框（列出几个连着、几个是生产机），全是断开的直接关。
// 确认框拿的是打开那一刻的快照：确认前有会话自己断了、关了也没关系，关一个已经不在的会话什么都不做
const bulkCloseOpen = ref(false);
const bulkClose = ref({ mode: "all", keepId: null, sessions: [] });

function requestBulkClose(mode, keep = null) {
  if (props.disabled || isDragging.value) return;
  const sessions = bulkCloseTargets(props.sessions, keep?.id ?? null);
  if (!sessions.length) return;
  bulkClose.value = { mode, keepId: keep?.id ?? null, sessions };
  if (needsBulkCloseConfirmation(sessions)) bulkCloseOpen.value = true;
  else confirmBulkClose();
}

function confirmBulkClose() {
  bulkCloseOpen.value = false;
  const { keepId, sessions } = bulkClose.value;
  if (props.disabled || !sessions.length) return;
  emit("close-many", { ids: sessions.map((session) => session.id), keepId });
}

function handleTabMouseDown(event) {
  if (event.button === 1) event.preventDefault();
}

// 菜单与拖动共用 beforeId 语义，左右移动不依赖会在异步关闭后失效的旧下标。
async function moveSessionTab(sessionId, offset) {
  if (sortingDisabled.value || isDragging.value) return;
  const index = props.sessions.findIndex((session) => session.id === sessionId);
  const target = index + offset;
  if (index < 0 || target < 0 || target >= props.sessions.length) return;
  const beforeId = offset < 0 ? props.sessions[target].id : props.sessions[target + 1]?.id ?? null;
  emit("move", { id: sessionId, beforeId });
  await nextTick();
  if (props.disabled) return;
  // Vue 移动节点可能让按钮失焦，恢复到被移动的标签才能连续用键盘调整顺序。
  const tab = [...(stripRef.value?.children ?? [])].find((element) => element.dataset.sortId === sessionId);
  tab?.querySelector(".session-tab-main")?.focus({ preventScroll: true });
  tab?.scrollIntoView({ inline: "nearest", block: "nearest" });
  syncIndicator({ animate: false });
}

// 拖动手柄不增加可见按钮；菜单提供同样的排序操作，标签两端明确禁用无效方向。
function tabMenuItems(session) {
  const index = props.sessions.findIndex((item) => item.id === session.id);
  return [
    [
      {
        label: t("workspace.moveTabLeft"), icon: "i-lucide-arrow-left",
        disabled: sortingDisabled.value || index <= 0,
        onSelect: () => moveSessionTab(session.id, -1),
      },
      {
        label: t("workspace.moveTabRight"), icon: "i-lucide-arrow-right",
        disabled: sortingDisabled.value || index >= props.sessions.length - 1,
        onSelect: () => moveSessionTab(session.id, 1),
      },
    ],
    [
      { label: t("terminal.closeSession"), icon: "i-lucide-x", onSelect: () => closeSessionTab(session) },
      {
        label: t("workspace.closeOtherSessions"), icon: "i-lucide-copy-x",
        disabled: !bulkCloseTargets(props.sessions, session.id).length,
        onSelect: () => requestBulkClose("others", session),
      },
      {
        label: t("workspace.closeAllSessions"), icon: "i-lucide-circle-x", destructive: true,
        onSelect: () => requestBulkClose("all"),
      },
    ],
  ];
}

// 「全部会话」列表：按标签顺序列出所有会话，点一个就切过去（切过去时标签条会把它滚进视野）；
// 末尾也放一个「关闭全部」，标签多到要翻列表的时候，多半也是想一口气清掉的时候
const overflowMenuItems = computed(() => [
  props.sessions.map((session) => ({
    label: tabLabel(session),
    icon: menuIcon(osIcons.value[session.id]),
    disabled: session.isClosing,
    onSelect: () => selectSessionTab(session),
  })),
  [{ label: t("workspace.closeAllSessions"), icon: "i-lucide-circle-x", destructive: true, onSelect: () => requestBulkClose("all") }],
]);

// Windows 鼠标滚轮默认竖向滚动，悬停在溢出的顶栏标签条上时转成横向滚动，不用按住 Shift
function handleStripWheel(event) {
  const strip = stripRef.value;
  if (!strip || strip.scrollWidth <= strip.clientWidth) return;
  if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
  event.preventDefault();
  strip.scrollLeft += event.deltaY;
}

// 标签溢出时两端渐隐，提示还能横向滚动
function updateOverflowFades() {
  const strip = stripRef.value;
  if (!strip) {
    fadeStart.value = false;
    fadeEnd.value = false;
    overflowing.value = false;
    return;
  }

  fadeStart.value = strip.scrollLeft > 2;
  fadeEnd.value = strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 2;
  // 按钮出来会让标签条窄一截，只会更挤；按钮收起来是因为放得下了，放回去那一截也还放得下——两头都稳，不会来回闪
  overflowing.value = strip.scrollWidth > strip.clientWidth + 2;
}

// 用 offsetLeft / offsetWidth 计算水滴落点，避免新标签入场缩放（transform）或按下回弹污染几何测量；
// 处于滚动标签区时按滚动窗口裁剪水滴，防止横向滚动把水滴叠到固定的「连接」首签上面
function syncIndicator({ animate = false, stretch = false } = {}) {
  const nav = navRef.value;
  if (!nav) return;

  if (isHubActive.value) {
    const hub = hubRef.value;
    if (!hub) return;
    const nextX = hub.offsetLeft;
    const nextWidth = hub.offsetWidth;
    if (!animate && indicator.ready && nextX === indicator.x && nextWidth === indicator.width
      && indicator.clipLeft === 0 && indicator.clipRight === 0 && !indicator.hidden) {
      return;
    }
    indicator.animate = animate && indicator.ready;
    indicator.x = nextX;
    indicator.width = nextWidth;
    indicator.clipLeft = 0;
    indicator.clipRight = 0;
    indicator.hidden = false;
    indicator.ready = true;
    if (stretch) stretchIndicator(nav);
    return;
  }

  const strip = stripRef.value;
  const activeTab = strip?.querySelector('[data-active="true"]');
  if (!strip || !activeTab) return;

  const x = strip.offsetLeft + activeTab.offsetLeft - strip.scrollLeft;
  const width = activeTab.offsetWidth;
  // .tabs-strip 四周负外边距 4px + 内边距 4px 给投影留余地，真实可视边界向内缩回 4px
  const visibleLeft = strip.offsetLeft + 4;
  const visibleRight = strip.offsetLeft + strip.clientWidth - 4;
  const clipLeft = animate ? 0 : Math.max(0, visibleLeft - x);
  const clipRight = animate ? 0 : Math.max(0, x + width - visibleRight);
  const hidden = !animate && clipLeft + clipRight >= width;

  // 新开标签导致外框变宽触发 ResizeObserver 时，如果目标位置没变就不打断正在播放的弹簧滑动
  if (!animate && indicator.ready && x === indicator.x && width === indicator.width
    && clipLeft === indicator.clipLeft && clipRight === indicator.clipRight && hidden === indicator.hidden) {
    return;
  }

  indicator.animate = animate && indicator.ready;
  indicator.x = x;
  indicator.width = width;
  indicator.clipLeft = clipLeft;
  indicator.clipRight = clipRight;
  indicator.hidden = hidden;
  indicator.ready = true;
  if (stretch) stretchIndicator(nav);
}

function handleStripScroll() {
  updateOverflowFades();
  if (!isHubActive.value && !isDragging.value) {
    syncIndicator({ animate: false });
  }
}

// 切到视口外的标签时先把滚动位置一步对齐，再让水滴直接滑向最终位置，避免滚动动画和弹簧滑块互相打架。
// 对齐后标签停在离边缘 scroll-padding 的地方（见 session-tabs.css）：要是贴着边，下一帧的 scroll 事件
// 会算出一截裁剪，和刚设好的不一样，syncIndicator 就会把正在播的弹簧当场停掉
function scrollActiveTabIntoView() {
  if (!selectedId.value || !stripRef.value) return;
  const activeTab = stripRef.value.querySelector('[data-active="true"]');
  activeTab?.scrollIntoView({ inline: "nearest", block: "nearest", behavior: "instant" });
}

// 水滴的落点和宽度要跟着三样东西走：胶囊外框（窗口缩放）、标签条（开关标签）、当前标签自身——
// 标签条溢出以后外框就不再变了，可当前标签照样会变宽变窄（标成生产机多出徽标、字体晚加载完）。
// 当前标签一换就得重新挂，所以每次都清空重挂；重挂时每个目标会先回调一次，落点没变的那次直接返回
function observeLayout() {
  resizeObserver ??= new ResizeObserver(() => {
    updateOverflowFades();
    cancelAnimationFrame(indicatorFrame);
    indicatorFrame = requestAnimationFrame(() => syncIndicator({ animate: false }));
  });
  resizeObserver.disconnect();
  const activeTab = stripRef.value?.querySelector('[data-active="true"]');
  for (const element of [navRef.value, stripRef.value, activeTab]) {
    if (element) resizeObserver.observe(element);
  }
}

onMounted(() => {
  scrollActiveTabIntoView();
  updateOverflowFades();
  syncIndicator({ animate: false });
  observeLayout();
});

onBeforeUnmount(() => {
  cancelAnimationFrame(indicatorFrame);
  cancelPendingSelection();
  resizeObserver?.disconnect();
  setDragging(false);
});

// 自己点的那次早就选中了，外面跟上来时值相同，什么都不会发生
watch(() => props.activeSessionId, (id) => {
  selectedId.value = id ?? null;
});

watch(
  () => [
    props.sessions.map((session) => `${session.id}:${session.name}`).join(","),
    selectedId.value ?? "",
  ],
  async ([, nextActive], [, prevActive] = ["", ""]) => {
    await nextTick();
    observeLayout();
    const activeChanged = nextActive !== prevActive;
    if (activeChanged && nextActive) scrollActiveTabIntoView();
    updateOverflowFades();
    syncIndicator({ animate: activeChanged, stretch: activeChanged });
  },
);
</script>

<template>
  <!-- 固定首签「连接」与会话标签共处一颗透明玻璃胶囊，切换首页与工作区时樱色水滴直接在轨道上弹簧滑动 -->
  <div class="session-tabs-group" @mousedown.stop>
    <nav
      ref="navRef"
      v-liquid-glass="GLASS_CLEAR"
      class="session-tabs liquid-glass liquid-glass--clear"
      :class="{ 'is-dragging': isDragging }"
      :aria-label="t('workspace.openSessions')"
    >
      <SessionTabIndicator :state="indicator" />

      <button
        ref="hubRef"
        type="button"
        class="session-hub-tab"
        :class="{ active: isHubActive }"
        :disabled="disabled"
        :aria-pressed="isHubActive"
        :aria-label="t('workspace.connectionHub')"
        :title="t('workspace.connectionHub')"
        @click.stop="selectHub"
      >
        <UIcon name="i-lucide-monitor" class="hub-tab-icon" />
        <span class="tab-title">{{ t("workspace.connectionHub") }}</span>
      </button>

      <span
        v-if="sessions.length"
        class="hub-divider"
        :class="{ hidden: isHubActive || isFirstSessionActive || isDragging }"
        aria-hidden="true"
      ></span>

      <div
        v-if="sessions.length"
        ref="stripRef"
        class="tabs-strip"
        :class="{ 'fade-start': fadeStart, 'fade-end': fadeEnd, 'is-dragging': isDragging }"
        @scroll.passive="handleStripScroll"
        @wheel="handleStripWheel"
      >
        <TransitionGroup name="tab">
          <div
            v-for="session in sessions"
            :key="session.id"
            class="session-tab"
            :class="{
              active: session.id === selectedId,
              closing: session.isClosing,
            }"
            :data-active="session.id === selectedId || null"
            :data-sort-id="session.id"
            :aria-busy="session.isClosing"
            @mousedown="handleTabMouseDown"
            @auxclick.middle.stop.prevent="closeSessionTab(session)"
          >
            <LiquidContextMenu :items="tabMenuItems(session)" :disabled="disabled || session.isClosing || isDragging">
              <div class="session-tab-content">
                <button
                  type="button"
                  class="session-tab-main"
                  :disabled="disabled || session.isClosing"
                  :aria-label="tabLabel(session)"
                  :aria-pressed="session.id === selectedId"
                  :title="tabLabel(session)"
                  @click.stop="selectSessionTab(session)"
                  @keydown.ctrl.shift.left.exact.stop.prevent="moveSessionTab(session.id, -1)"
                  @keydown.ctrl.shift.right.exact.stop.prevent="moveSessionTab(session.id, 1)"
                >
                  <span class="tab-icon" :class="{ mono: osIcons[session.id]?.mono, dim: osIcons[session.id]?.dim }" aria-hidden="true">
                    <UIcon
                      class="tab-os-glyph"
                      :class="{ notched: hasStatusAlert(session) }"
                      :name="osIcons[session.id]?.icon"
                    />
                    <span v-if="hasStatusAlert(session)" class="tab-status" :class="session.status"></span>
                  </span>
                  <span class="tab-title">{{ session.name }}</span>
                  <span v-if="profileStore.isProductionProfile(session.profileId)" class="production-badge">
                    {{ t("profile.productionBadge") }}
                  </span>
                </button>
                <UButton
                  color="neutral" variant="ghost" size="xs" square icon="i-lucide-x"
                  class="tab-close"
                  :ui="{ leadingIcon: 'size-3.5' }"
                  :disabled="disabled || session.isClosing"
                  :loading="session.isClosing"
                  :aria-label="t('terminal.closeSession')"
                  :title="t('terminal.closeSession')"
                  @click.stop="closeSessionTab(session)"
                />
              </div>
            </LiquidContextMenu>
          </div>
        </TransitionGroup>
      </div>

      <span v-if="showOverflowTab" class="overflow-divider" aria-hidden="true"></span>

      <LiquidMenu
        v-if="showOverflowTab"
        :items="overflowMenuItems"
        :content="{ align: 'end' }"
        :disabled="disabled || isDragging"
      >
        <button
          type="button"
          class="session-overflow-tab"
          :aria-label="t('workspace.allSessions', { count: sessions.length })"
          :title="t('workspace.allSessions', { count: sessions.length })"
        >
          <span class="overflow-count">{{ sessions.length }}</span>
          <UIcon name="i-lucide-chevron-down" class="overflow-tab-icon" />
        </button>
      </LiquidMenu>
    </nav>

    <QuickConnectMenu :disabled="disabled || isDragging">
      <template #default="{ open, disabled: triggerDisabled }">
        <UButton
          v-liquid-glass="GLASS_CLEAR"
          class="session-add-button liquid-glass liquid-glass--clear"
          :class="{ open }"
          color="neutral"
          variant="ghost"
          size="lg"
          square
          icon="i-lucide-plus"
          :disabled="triggerDisabled"
          :aria-label="t('quickConnect.open')"
          :title="t('quickConnect.open')"
        />
      </template>
    </QuickConnectMenu>

    <SessionBulkCloseDialog
      v-model:open="bulkCloseOpen"
      :mode="bulkClose.mode"
      :sessions="bulkClose.sessions"
      @confirm="confirmBulkClose"
    />
  </div>
</template>

<style scoped src="../assets/css/session-tabs.css"></style>
