import { defineStore } from "pinia";
import { saveSettings } from "../services/workspaceApi";
import { normalizeTerminalBackground } from "../services/backgroundApi";
import { normalizeAppWallpaper } from "../config/appWallpaper";
import { applyAppearanceMode, normalizeAppearanceMode } from "../utils/appearanceMode";
import { applyGlassTint, normalizeGlassTint } from "../utils/glassTint";
import { i18n } from "../i18n";
import { createSerialQueue } from "../utils/serialQueue";
import { useUiStore } from "./uiStore";
import { DEFAULT_MONITOR_REFRESH_SECONDS, SETTING_NORMALIZERS } from "../config/preferenceOptions";
import {
  normalizeTerminalAppearance,
  normalizeTerminalMaterial,
  normalizeTerminalThemeId,
} from "../config/terminalThemes";

const DEFAULT_MONITOR_PANE_SIZE = 22;
const DEFAULT_FILE_PANE_SIZE = 42;
const DEFAULT_FILE_TREE_SIZE = 22;
const enqueueSettingsWrite = createSerialQueue();
// 拖滑块时每格都立刻预览，停手这么久才写一次 settings.json
export const SLIDER_WRITE_DEBOUNCE_MS = 250;
// 防抖中的写盘，按设置项分开计时：先后拖两个滑块，前一个不能被后一个顶掉
const optionWriteTimers = new Map();

// getter 返回归一化后的值：设置页、终端、编辑器拿到的永远是合法值
const optionGetters = Object.fromEntries(
  Object.entries(SETTING_NORMALIZERS).map(([key, normalize]) => [
    key,
    (state) => normalize(state.settings?.[key]),
  ]),
);

export const useSettingsStore = defineStore("settings", {
  state: () => ({
    settings: null,
    workspaceDir: null,
  }),
  getters: {
    ...optionGetters,
    locale: (state) => state.settings?.locale ?? "zh-CN",
    // 老存档里可能还是已下线的主题 id，读的时候折算成现在的家族
    terminalTheme: (state) => normalizeTerminalThemeId(state.settings?.terminalTheme),
    terminalAppearance: (state) => normalizeTerminalAppearance(state.settings?.terminalAppearance),
    terminalMaterial: (state) => normalizeTerminalMaterial(state.settings?.terminalMaterial),
    // 编辑器实际用的字体：跟随终端，或者还没单独选过，就用终端那一款
    editorFont() {
      return (!this.editorFollowTerminalFont && this.editorFontFamily) || this.terminalFontFamily;
    },
    monitorPaneSize: (state) =>
      normalizePaneSize(state.settings?.monitorPaneSize, DEFAULT_MONITOR_PANE_SIZE),
    filePaneSize: (state) =>
      normalizePaneSize(state.settings?.filePaneSize, DEFAULT_FILE_PANE_SIZE),
    fileTreeSize: (state) =>
      normalizePaneSize(state.settings?.fileTreeSize, DEFAULT_FILE_TREE_SIZE),
    terminalBackground: (state) => normalizeTerminalBackground(state.settings?.terminalBackground),
    appearanceMode: (state) => normalizeAppearanceMode(state.settings?.appearanceMode),
    glassTint: (state) => normalizeGlassTint(state.settings?.glassTint),
    // 永远是完整对象：某一档没换过就是 null（= 内置图），没有「无壁纸」这个状态
    appWallpaper: (state) => normalizeAppWallpaper(state.settings?.appWallpaper),
    sessionRestore: (state) => normalizeSessionRestore(state.settings?.sessionRestore),
  },
  actions: {
    hydrate(settings, workspaceDir = this.workspaceDir) {
      this.workspaceDir = workspaceDir;
      this.settings = {
        monitorRefreshSeconds: DEFAULT_MONITOR_REFRESH_SECONDS,
        ...settings,
      };
      if (settings?.locale) {
        i18n.global.locale.value = settings.locale;
      }
      // 明暗模式挂在 <html> 上，不属于 Vue 的响应式范围，得在这里显式落一次；
      // 启动时 main.js 已按系统偏好画过，这里是拿到用户存的档后校准。
      applyAppearanceMode(this.appearanceMode);
      applyGlassTint(this.glassTint);
    },
    previewSettings(partial) {
      if (!this.settings) {
        this.hydrate(partial);
        return;
      }
      Object.assign(this.settings, partial);
      if (partial.locale) i18n.global.locale.value = partial.locale;
      // 滑块预览很频繁，只有模式变化才需要同步原生窗口主题。
      if (Object.hasOwn(partial, "appearanceMode")) applyAppearanceMode(this.appearanceMode);
      if (Object.hasOwn(partial, "glassTint")) applyGlassTint(this.glassTint);
    },
    // 内存立即采用最新输入；响应只确认落盘，不能拿旧响应覆盖之后的预览或修改。
    async patchSettings(partial, workspaceDir = this.workspaceDir) {
      if (workspaceDir !== this.workspaceDir) {
        throw { code: "workspace.changed", message: "Workspace changed before saving" };
      }
      const patch = { ...partial };
      if (Object.hasOwn(patch, "terminalBackground")) {
        patch.terminalBackground = normalizeTerminalBackground(patch.terminalBackground);
      }
      if (Object.hasOwn(patch, "appWallpaper")) {
        patch.appWallpaper = normalizeAppWallpaper(patch.appWallpaper);
      }
      this.previewSettings(patch);
      if (!workspaceDir) return null;

      return enqueueSettingsWrite(() => saveSettings(patch, workspaceDir));
    },
    // 布局/外观类偏好：先改内存立即生效，持久化失败不回滚（下次启动回落到旧值）
    applySettingsPatch(partial, workspaceDir = this.workspaceDir) {
      return this.patchSettings(partial, workspaceDir).catch((error) => {
        console.warn("[Xin SSH] settings patch failed", error);
        useUiStore().setError(error);
        return null;
      });
    },
    // SETTING_NORMALIZERS 里那些普通设置的统一写法：归一化 → 立即生效 → 落盘。
    // 滑块传 debounceMs，界面每动一格都跟手，但不会每一格都写一次 settings.json
    setOption(key, value, debounceMs = 0) {
      const patch = { [key]: SETTING_NORMALIZERS[key](value) };
      clearTimeout(optionWriteTimers.get(key));
      optionWriteTimers.delete(key);
      if (!debounceMs) return this.applySettingsPatch(patch);

      this.previewSettings(patch);
      // 等待期间可能换了工作区，这一笔仍然只属于拖滑块时的那个
      const workspaceDir = this.workspaceDir;
      optionWriteTimers.set(key, setTimeout(() => {
        optionWriteTimers.delete(key);
        this.applySettingsPatch(patch, workspaceDir);
      }, debounceMs));
      return Promise.resolve();
    },
    toggleMonitorSidebar() {
      return this.applySettingsPatch({ showMonitorSidebar: !this.showMonitorSidebar });
    },
    toggleFileExplorer() {
      return this.applySettingsPatch({ showFileExplorer: !this.showFileExplorer });
    },
    toggleFileTree() {
      return this.applySettingsPatch({ showFileTree: !this.showFileTree });
    },
    toggleHiddenFiles() {
      return this.applySettingsPatch({ showHiddenFiles: !this.showHiddenFiles });
    },
    setHomeViewMode(homeViewMode) {
      return this.setOption("homeViewMode", homeViewMode);
    },
    setLocale(locale) {
      return this.patchSettings({ locale });
    },
    setMonitorRefreshSeconds(seconds) {
      return this.setOption("monitorRefreshSeconds", seconds);
    },
    setTerminalTheme(terminalTheme) {
      return this.patchSettings({ terminalTheme });
    },
    // 全局终端背景图；单个连接可在外观面板里覆盖成自己的一张
    setTerminalBackground(terminalBackground, workspaceDir = this.workspaceDir) {
      return this.patchSettings({ terminalBackground }, workspaceDir);
    },
    // 先落 DOM 再持久化：切换要立刻可见，存盘失败也不该把界面卡在旧模式
    setAppearanceMode(appearanceMode) {
      const mode = normalizeAppearanceMode(appearanceMode);
      return this.applySettingsPatch({ appearanceMode: mode });
    },
    setGlassTint(glassTint) {
      return this.applySettingsPatch({ glassTint: normalizeGlassTint(glassTint) });
    },
    // 某一档设回 null 就是恢复内置图；整个壁纸不能清空，见 config/appWallpaper.js
    setAppWallpaper(appWallpaper) {
      return this.patchSettings({ appWallpaper });
    },
  },
});

function normalizePaneSize(value, fallback) {
  const size = Number(value);
  if (!Number.isFinite(size) || size <= 0 || size >= 100) {
    return fallback;
  }

  return size;
}

function normalizeSessionRestore(value) {
  if (!value || !Array.isArray(value.sessions)) {
    return { sessions: [], activeIndex: null, activeProfileId: null, activeLabelIndex: null };
  }
  const sessions = value.sessions
    .filter((entry) => entry && typeof entry.profileId === "string" && entry.profileId.trim())
    .map((entry) => ({
      profileId: entry.profileId,
      remotePath: typeof entry.remotePath === "string" ? entry.remotePath : null,
      labelIndex: Number.isInteger(entry.labelIndex) && entry.labelIndex > 0 ? entry.labelIndex : null,
    }));
  const activeIndex = Number.isInteger(value.activeIndex) && value.activeIndex >= 0
    && value.activeIndex < sessions.length ? value.activeIndex : null;
  return {
    sessions,
    activeIndex,
    activeProfileId: typeof value.activeProfileId === "string" ? value.activeProfileId : null,
    activeLabelIndex: Number.isInteger(value.activeLabelIndex) && value.activeLabelIndex > 0
      ? value.activeLabelIndex : null,
  };
}
