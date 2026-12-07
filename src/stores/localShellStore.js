import { defineStore } from "pinia";
import { useStorage } from "@vueuse/core";
import { i18n } from "../i18n";
import { listLocalShells } from "../services/localTerminalApi";

// shellId → 上次打开的时间，只给快速连接的「最近」排序用。丢了无所谓，
// 也不该跟着工作区目录走（换个工作区，本机装的 shell 还是那几个），所以放 localStorage
const LAST_USED_STORAGE_KEY = "xin-ssh.local-shells.last-used";

let refreshing = null;

export const useLocalShellStore = defineStore("localShells", {
  state: () => ({
    shells: [],
    hasLoaded: false,
    lastUsedAt: useStorage(LAST_USED_STORAGE_KEY, {}),
  }),
  getters: {
    recentShells: (state) => state.shells
      .filter((shell) => Number(state.lastUsedAt[shell.id]) > 0)
      .sort((left, right) => state.lastUsedAt[right.id] - state.lastUsedAt[left.id]),
  },
  actions: {
    // 每次打开快速连接都重新探测：用户可能刚装了 pwsh 或新的 WSL 发行版。
    // 后端只读注册表和看文件在不在，很快；探测失败就沿用上一次的列表，不打扰用户
    async refresh() {
      if (!refreshing) {
        refreshing = listLocalShells()
          .then((shells) => {
            this.shells = shells;
          })
          .catch((error) => {
            console.warn("[Xin SSH] local shell detection failed", error);
          })
          .finally(() => {
            this.hasLoaded = true;
            refreshing = null;
          });
      }
      return refreshing;
    },
    markUsed(shellId) {
      this.lastUsedAt = { ...this.lastUsedAt, [shellId]: Date.now() };
    },
  },
});

// 后端给的是英文原名；只有「命令提示符」在中文系统里有通行的叫法，其余都是产品名不翻译
export function localShellLabel(shell) {
  if (shell?.kind === "cmd") return i18n.global.t("localTerminal.cmdName");
  if (shell?.kind === "wsl") return i18n.global.t("localTerminal.wslName", { name: shell.name });
  return shell?.name ?? "";
}
