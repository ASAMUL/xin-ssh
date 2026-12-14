<script setup>
import { computed, defineAsyncComponent, onMounted, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useToast } from "@nuxt/ui/composables";
import { en, zh_cn } from "@nuxt/ui/locale";
// 传输面板只在点开时才有内容，和设置、连接表单一样拆成异步组件，首包少解析一块
const TransferPanel = defineAsyncComponent(() => import("./components/TransferPanel.vue"));
import AppWallpaper from "./components/AppShell/AppWallpaper.vue";
import WindowChrome from "./components/AppShell/WindowChrome.vue";
import WindowCloseGuard from "./components/AppShell/WindowCloseGuard.vue";
import EditableContextMenu from "./components/AppShell/EditableContextMenu.vue";
import AuthenticationDialog from "./components/ConnectionManager/AuthenticationDialog.vue";
import WorkspaceShell from "./components/AppShell/WorkspaceShell.vue";
import { revealTaskInFolder } from "./services/localOpener";
import { useAppStore } from "./stores/appStore";
import { useFileExplorerStore } from "./stores/fileExplorerStore";
import { useFileOperationStore } from "./stores/fileOperationStore";
import { useSessionStore } from "./stores/sessionStore";
import { useTransferStore } from "./stores/transferStore";
import { useTunnelStore } from "./stores/tunnelStore";
import { useUiStore } from "./stores/uiStore";
import { useProfileStore } from "./stores/profileStore";
import { localizeError } from "./utils/appError";
import { parentRemotePath } from "./utils/remotePath";

const { t, locale } = useI18n();
const toast = useToast();
const appStore = useAppStore();
const fileExplorerStore = useFileExplorerStore();
const fileOperationStore = useFileOperationStore();
const sessionStore = useSessionStore();
const transferStore = useTransferStore();
const tunnelStore = useTunnelStore();
const uiStore = useUiStore();
const profileStore = useProfileStore();
const uiLocale = computed(() => (locale.value === "zh-CN" ? zh_cn : en));

function showError(error) {
  toast.add({
    title: t("errors.title"),
    description: localizeError(error),
    color: "error",
    icon: "i-lucide-circle-alert",
    duration: 6000,
  });
}

// 每次消费后清空，让连续发生的相同错误也能再次提示。
watch(
  () => uiStore.error,
  (error) => {
    if (!error) return;
    uiStore.clearError();
    showError(error);
  },
  { flush: "sync" },
);

watch(
  () => appStore.error,
  (error) => {
    if (!error) return;
    appStore.error = null;
    showError(error);
  },
  { flush: "sync" },
);

let credentialCleanupToastId = null;

// 重试动作会关闭旧 toast，每次使用新标识，避免旧通知的延迟销毁删掉新的重试入口。
function showCredentialCleanupToast(error = null) {
  if (credentialCleanupToastId) toast.remove(credentialCleanupToastId);
  credentialCleanupToastId = null;
  if (!profileStore.profilesAwaitingCredentialCleanup.length) return;
  const notification = toast.add({
    title: t("home.credentialCleanup.title"),
    description: error ? localizeError(error) : t("home.credentialCleanup.description"),
    color: "warning",
    icon: "i-lucide-key-round",
    duration: 0,
    actions: [
      {
        label: t("common.retry"),
        icon: "i-lucide-refresh-cw",
        onClick: async () => {
          try {
            await profileStore.retryCredentialCleanup();
          } catch (error) {
            showCredentialCleanupToast(error);
          }
        },
      },
    ],
  });
  credentialCleanupToastId = notification.id;
}

// 删除或改用无本地凭据认证后保留待清理引用，重启后仍能给用户提供重试入口。
watch(
  () => profileStore.profilesAwaitingCredentialCleanup.map((profile) => profile.id).sort().join(","),
  () => showCredentialCleanupToast(),
);

// 压缩解压从右键菜单发起，没有弹窗承接结果：结束时说一声产物在哪，失败时说清原因
watch(
  () => fileOperationStore.finishedSignal,
  (signal) => {
    if (!signal) return;

    fileOperationStore.consumeFinishedSignal();
    const task = fileOperationStore.findTask(signal.taskId);
    if (!task) return;

    if (task.status === "failed") {
      toast.add({
        title: t(`fileOperations.failedTitle.${task.kind}`),
        description: localizeError(task.error),
        color: "error",
        icon: "i-lucide-circle-alert",
        duration: 8000,
      });
      return;
    }

    const resultName = task.resultPath?.split("/").pop();
    toast.add({
      title: t(`fileOperations.doneTitle.${task.kind}`),
      description: resultName
        ? t(`fileOperations.doneResult.${task.kind}`, { name: resultName })
        : t("fileOperations.extractedHere", { path: parentRemotePath(task.paths[0]) }),
      color: "success",
      icon: "i-lucide-circle-check",
      duration: 5000,
    });
  },
);

// 面板关闭时下载完成 → 弹快捷提示，可直接打开本地目录或查看记录
watch(
  () => transferStore.downloadReadySignal,
  (signal) => {
    if (!signal) return;

    transferStore.consumeDownloadReadySignal();
    const task = transferStore.findTask(signal.taskId);
    if (!task) return;

    toast.add({
      title: t("transfers.downloadReadyTitle"),
      description: task.label,
      icon: "i-lucide-circle-check",
      color: "success",
      duration: 6000,
      actions: [
        {
          label: t("transfers.revealInFolder"),
          icon: "i-lucide-folder-open",
          color: "neutral",
          variant: "outline",
          onClick: () => {
            revealTaskInFolder(task).catch((error) => uiStore.setError(error));
          },
        },
        {
          label: t("transfers.viewHistory"),
          color: "neutral",
          variant: "ghost",
          onClick: () => {
            transferStore.panelOpen = true;
          },
        },
      ],
    });
  },
);

onMounted(() => {
  appStore.bootstrap();
  // 终端事件监听挂在应用层：切到连接中心（终端组件卸载）时也不丢会话状态事件
  sessionStore.startListening().catch((error) => uiStore.setError(error));
  transferStore.loadHistory();
  transferStore.startListening().catch((error) => uiStore.setError(error));
  fileExplorerStore.startListening();
  fileOperationStore.startListening().catch((error) => uiStore.setError(error));
  tunnelStore.startListening().catch((error) => uiStore.setError(error));
});
</script>

<template>
  <UApp :locale="uiLocale" :toaster="{ position: 'top-right' }">
    <main class="desktop-window">
      <AppWallpaper />
      <WindowChrome />

      <section class="desktop-content" aria-label="Xin SSH">
        <div v-if="appStore.isLoading" class="startup-state">
          <div class="startup-mark">
            <UIcon name="i-lucide-terminal" />
          </div>
          <p>{{ t("app.loading") }}</p>
        </div>

        <WorkspaceShell v-else />

        <TransferPanel v-if="transferStore.panelOpen" />
      </section>
    </main>
    <AuthenticationDialog />
    <WindowCloseGuard />
    <!-- 输入框（首页搜索、连接表单……）的右键菜单：和终端、文件列表用同一套玻璃菜单，
         挂在应用根部一份，任何输入框都吃得到 -->
    <EditableContextMenu />
  </UApp>
</template>
