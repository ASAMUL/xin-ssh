<script setup>
import { computed, defineAsyncComponent } from "vue";
import { Pane, Splitpanes } from "splitpanes";
import ContainerLogWindow from "../ContainerLogs/ContainerLogWindow.vue";
import TerminalGuardDialog from "../Terminal/TerminalGuardDialog.vue";
import TerminalWorkspace from "../Terminal/TerminalWorkspace.vue";
import RemoteFileEditor from "../FileEditor/RemoteFileEditor.vue";
import HomeDashboard from "../Home/HomeDashboard.vue";
import HostMonitorSidebar from "./HostMonitorSidebar.vue";
import WorkspaceStatusBar from "./WorkspaceStatusBar.vue";
import { useSessionStore } from "../../stores/sessionStore";
import { useSettingsStore } from "../../stores/settingsStore";
import { useUiStore } from "../../stores/uiStore";
import { isLocalSession } from "../../utils/sessionKind";

// 这几个都是「点了才开」的弹窗，挂在 v-if 后面：拆成异步组件以后，启动时既不用下载也不用解析它们
// （主包因此小了一截，首屏只留首页、终端和监控）。弹窗自己的进场动画不受影响，只是第一次打开
// 会多一次本地 chunk 读取，通常十几毫秒。
const ConnectionForm = defineAsyncComponent(() => import("../ConnectionManager/ConnectionForm.vue"));
const SettingsPanel = defineAsyncComponent(() => import("../Settings/SettingsPanel.vue"));
const TunnelPanel = defineAsyncComponent(() => import("../Tunnels/TunnelPanel.vue"));

const sessionStore = useSessionStore();
const settingsStore = useSettingsStore();
const uiStore = useUiStore();

const hasActiveSession = computed(() => Boolean(sessionStore.activeSession));
// 沉浸时概览栏整个不渲染（不是只隐藏），splitpanes 才会把宽度全部让给终端；
// 本地终端没有远端主机可看，同样不渲染，但不改用户的开关，切回 SSH 标签时概览还在
const showMonitor = computed(() => settingsStore.showMonitorSidebar && !uiStore.isWorkspaceImmersive
  && !isLocalSession(sessionStore.activeSession));

// 首页 ↔ 工作区切换只给进来的那块面板一段上浮，用 JS 钩子而不是 CSS 过渡类：
// - Vue 的 CSS 过渡在离开时要先强制整页重排一次（好让 leave-from 生效），v-show 还要再等两帧才真正藏掉，
//   这期间两块面板在横排的 flex 里各占半宽——每次切页都多排一遍整页版。没有离开钩子，离开当场就完成；
// - 上浮用 Web Animations 只动 transform，交给合成线程，不和同一时刻切终端、刷新面板的主线程工作抢帧；
// - 不做淡入：opacity < 1 的祖先是 backdrop root，里面的玻璃在过渡期间看不到壁纸，结束那一刻会突然变一下
const VIEW_RISE_KEYFRAMES = [{ transform: "translateY(5px)" }, { transform: "none" }];

function riseIntoView(element) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  element.animate(VIEW_RISE_KEYFRAMES, { duration: 220, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
}

// splitpanes 拖拽结束才落盘；兼容事件载荷为数组或 { panes } 两种形态
function persistMonitorPaneSize(event) {
  const panes = Array.isArray(event) ? event : event?.panes ?? [];
  if (!showMonitor.value || panes.length < 2) return;

  settingsStore.applySettingsPatch({ monitorPaneSize: panes[0].size });
}
</script>

<template>
  <section class="workspace-layout" :class="{ 'connection-hub-layout': !hasActiveSession }">
    <Transition :css="false" @enter="riseIntoView">
      <div
        v-if="sessionStore.sessions.length"
        v-show="hasActiveSession"
        class="workspace-stage"
        :class="{ immersive: uiStore.isWorkspaceImmersive }"
      >
        <Splitpanes class="xin-split workspace-split" @resized="persistMonitorPaneSize">
          <Pane
            v-if="showMonitor"
            key="monitor"
            :size="settingsStore.monitorPaneSize"
            min-size="14"
            max-size="44"
          >
            <HostMonitorSidebar />
          </Pane>
          <Pane key="terminal" :size="showMonitor ? 100 - settingsStore.monitorPaneSize : 100">
            <TerminalWorkspace />
          </Pane>
        </Splitpanes>

        <WorkspaceStatusBar v-if="!uiStore.isWorkspaceImmersive" />
      </div>
    </Transition>

    <!-- 首页常驻、只切显隐：用 v-if 的话每次从工作区点回「连接」都要重建整页卡片、
         重算样式布局、重新生成玻璃的位移图，切换时能卡上半秒 -->
    <Transition :css="false" @enter="riseIntoView">
      <section v-show="!hasActiveSession" class="workspace-main">
        <HomeDashboard />
      </section>
    </Transition>

    <ConnectionForm
      v-if="uiStore.isConnectionFormOpen"
      :profile-id="uiStore.editingProfileId"
      @close="uiStore.closeConnectionForm"
    />
    <SettingsPanel v-if="uiStore.isSettingsOpen" @close="uiStore.closeSettings" />
    <TunnelPanel v-if="uiStore.isTunnelPanelOpen" @close="uiStore.closeTunnelPanel" />
    <RemoteFileEditor />
    <ContainerLogWindow />
    <TerminalGuardDialog />
  </section>
</template>

<style scoped src="../../assets/css/workspace-shell.css"></style>
