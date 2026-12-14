import { defineStore } from "pinia";
import { saveSettings } from "../services/workspaceApi";
import { normalizeTerminalBackground } from "../services/backgroundApi";
import { normalizeAppWallpaper } from "../config/appWallpaper";
import { applyAppearanceMode, normalizeAppearanceMode } from "../utils/appearanceMode";
import { applyGlassTint, normalizeGlassTint } from "../utils/glassTint";
import { i18n } from "../i18n";
import { createSerialQueue } from "../utils/serialQueue";
import { useUiStore } from "./uiStore";
import {
  CURSOR_INACTIVE_STYLES,
  CURSOR_STYLES,
  DEFAULT_CURSOR_INACTIVE_STYLE,
  DEFAULT_CURSOR_STYLE,
  DEFAULT_EDITOR_TAB_SIZE,
  DEFAULT_SESSION_OVERFLOW_BUTTON,
  DEFAULT_TERMINAL_BELL,
  DEFAULT_TERMINAL_RENDERER,
  DEFAULT_TERMINAL_SCROLL_SPEED,
  EDITOR_FONT_SIZES,
  EDITOR_TAB_SIZES,
  SESSION_OVERFLOW_BUTTONS,
  SUGGEST_MIN_CHARS_RANGE,
  TERMINAL_BELLS,
  TERMINAL_LETTER_SPACING_RANGE,
  TERMINAL_LINE_HEIGHT_RANGE,
  TERMINAL_MIN_CONTRAST_RANGE,
  TERMINAL_PADDING_RANGE,
  TERMINAL_RENDERERS,
  TERMINAL_SCROLL_SPEEDS,
  TERMINAL_SCROLLBACK_RANGE,
  TERMINAL_SMOOTH_SCROLL_RANGE,
  TERMINAL_TAB_STOP_RANGE,
  asBool,
  clampInteger,
  clampNumber,
  normalizeRightClickBehavior,
  oneOf,
} from "../config/preferenceOptions";
import {
  TERMINAL_FONTS,
  TERMINAL_FONT_SIZES,
  normalizeTerminalAppearance,
  normalizeTerminalMaterial,
  normalizeTerminalThemeId,
} from "../config/terminalThemes";

export const MONITOR_REFRESH_SECONDS_OPTIONS = [2, 5, 10, 30];
const DEFAULT_MONITOR_REFRESH_SECONDS = 5;
// 0 = 禁用 keepalive
export const SSH_KEEPALIVE_SECONDS_OPTIONS = [0, 15, 30, 60, 120];
const DEFAULT_SSH_KEEPALIVE_SECONDS = 30;
const DEFAULT_TERMINAL_FONT_SIZE = 14;
const DEFAULT_MONITOR_PANE_SIZE = 22;
const DEFAULT_FILE_PANE_SIZE = 42;
const DEFAULT_FILE_TREE_SIZE = 22;
const enqueueSettingsWrite = createSerialQueue();
// 拖滑块的防抖计时器：同一个设置项只留最后一次写盘
const optionWriteTimers = new Map();
export const DEFAULT_OPTION_WRITE_DEBOUNCE_MS = 250;

// 每一项「普通」设置只在这里声明一次：怎么归一化、默认值是什么。
// 下面的 getters 由这张表生成，写法是 setOption(key, value)，设置页不用为每一项手写 getter/setter。
// 特殊项（字体族、字号、主题……）有自己的归一化函数，仍在下面单独声明。
const OPTION_DEFINITIONS = {
  cursorStyle: {
    normalize: (value) => oneOf(value, CURSOR_STYLES, DEFAULT_CURSOR_STYLE),
  },
  cursorBlink: {
    normalize: (value) => asBool(value, true),
  },
  cursorInactiveStyle: {
    normalize: (value) => oneOf(value, CURSOR_INACTIVE_STYLES, DEFAULT_CURSOR_INACTIVE_STYLE),
  },
  terminalLineHeight: {
    normalize: (value) => clampNumber(value, TERMINAL_LINE_HEIGHT_RANGE),
  },
  terminalLetterSpacing: {
    normalize: (value) => clampInteger(value, TERMINAL_LETTER_SPACING_RANGE),
  },
  terminalScrollback: {
    normalize: (value) => clampInteger(value, TERMINAL_SCROLLBACK_RANGE),
  },
  terminalTabStopWidth: {
    normalize: (value) => clampInteger(value, TERMINAL_TAB_STOP_RANGE),
  },
  terminalSmoothScroll: {
    normalize: (value) => clampInteger(value, TERMINAL_SMOOTH_SCROLL_RANGE),
  },
  terminalBell: {
    normalize: (value) => oneOf(value, TERMINAL_BELLS, DEFAULT_TERMINAL_BELL),
  },
  terminalRenderer: {
    normalize: (value) => oneOf(value, TERMINAL_RENDERERS, DEFAULT_TERMINAL_RENDERER),
  },
  copyOnSelect: {
    normalize: (value) => asBool(value, false),
  },
  rightClickBehavior: {
    normalize: (value) => normalizeRightClickBehavior(value),
  },
  suggestMinChars: {
    normalize: (value) => clampInteger(value, SUGGEST_MIN_CHARS_RANGE),
  },
  suggestIgnoreCase: {
    normalize: (value) => asBool(value, false),
  },
  suggestAcceptTab: {
    normalize: (value) => asBool(value, false),
  },
  suggestFromSnippets: {
    normalize: (value) => asBool(value, true),
  },
  suggestFromGlobal: {
    normalize: (value) => asBool(value, true),
  },
  commandHistoryEnabled: {
    normalize: (value) => asBool(value, true),
  },
  editorFollowTerminalFont: {
    normalize: (value) => asBool(value, true),
  },
  // 空字符串 = 跟随终端字体；认不出的字体名也当作跟随
  editorFontFamily: {
    normalize: (value) =>
      (TERMINAL_FONTS.some((font) => font.name === value) ? value : ""),
  },
  // 0 = 跟随终端字号
  editorFontSize: {
    normalize: (value) => {
      const size = Number(value) || 0;
      return EDITOR_FONT_SIZES.includes(size) ? size : 0;
    },
  },
  editorTabSize: {
    normalize: (value) => {
      const size = Number(value);
      return EDITOR_TAB_SIZES.includes(size) ? size : DEFAULT_EDITOR_TAB_SIZE;
    },
  },
  editorWordWrap: {
    normalize: (value) => asBool(value, true),
  },
  editorAutocomplete: {
    normalize: (value) => asBool(value, true),
  },
  editorLineNumbers: {
    normalize: (value) => asBool(value, true),
  },
  editorHighlightActiveLine: {
    normalize: (value) => asBool(value, true),
  },
  editorBracketMatching: {
    normalize: (value) => asBool(value, true),
  },
  confirmCloseWindow: {
    normalize: (value) => asBool(value, true),
  },
  sessionOverflowButton: {
    normalize: (value) =>
      oneOf(value, SESSION_OVERFLOW_BUTTONS, DEFAULT_SESSION_OVERFLOW_BUTTON),
  },
  terminalPadding: {
    normalize: (value) => clampInteger(value, TERMINAL_PADDING_RANGE),
  },
  terminalMinimumContrast: {
    normalize: (value) => clampNumber(value, TERMINAL_MIN_CONTRAST_RANGE),
  },
  terminalBoldAsBright: {
    normalize: (value) => asBool(value, true),
  },
  terminalScrollSpeed: {
    normalize: (value) =>
      oneOf(value, TERMINAL_SCROLL_SPEEDS, DEFAULT_TERMINAL_SCROLL_SPEED),
  },
  editorCloseBrackets: {
    normalize: (value) => asBool(value, true),
  },
  editorHighlightWhitespace: {
    normalize: (value) => asBool(value, false),
  },
};

// getter 直接返回归一化后的值：设置页、终端、编辑器拿到的永远是合法值
function optionGetters() {
  return Object.fromEntries(
    Object.entries(OPTION_DEFINITIONS).map(([key, definition]) => [
      key,
      (state) => definition.normalize(state.settings?.[key]),
    ]),
  );
}

// 这几项已经有自己的 getter（要跟主题、明暗、布局联动），所以不进 OPTION_DEFINITIONS，
// 只登记归一化函数，让 setOption 也能改它们——设置页里每个开关都走同一条写盘路径。
const EXTRA_OPTION_NORMALIZERS = {
  commandSuggestions: (value) => asBool(value, true),
  followTerminalCwd: (value) => asBool(value, true),
  showMonitorSidebar: (value) => asBool(value, true),
  showFileExplorer: (value) => asBool(value, true),
  showFileTree: (value) => asBool(value, true),
  showHiddenFiles: (value) => asBool(value, true),
  homeViewMode: (value) => (value === "grid" ? "grid" : "list"),
  monitorRefreshSeconds: (value) => normalizeMonitorRefreshSeconds(value),
  terminalFontFamily: (value) => normalizeTerminalFontFamily(value),
  terminalFontSize: (value) => normalizeTerminalFontSize(value),
  terminalTheme: (value) => normalizeTerminalThemeId(value),
  terminalAppearance: (value) => normalizeTerminalAppearance(value),
  terminalMaterial: (value) => normalizeTerminalMaterial(value),
  appearanceMode: (value) => normalizeAppearanceMode(value),
  glassTint: (value) => normalizeGlassTint(value),
};

function findOptionNormalizer(key) {
  return OPTION_DEFINITIONS[key]?.normalize ?? EXTRA_OPTION_NORMALIZERS[key] ?? null;
}

export const useSettingsStore = defineStore("settings", {
  state: () => ({
    settings: null,
    workspaceDir: null,
  }),
  getters: {
    ...optionGetters(),
    locale: (state) => state.settings?.locale ?? "zh-CN",
    monitorRefreshSeconds: (state) =>
      normalizeMonitorRefreshSeconds(state.settings?.monitorRefreshSeconds),
    sshKeepaliveSeconds: (state) =>
      normalizeSshKeepaliveSeconds(state.settings?.sshKeepaliveSeconds),
    // 老存档里可能还是已下线的主题 id，读的时候折算成现在的家族
    terminalTheme: (state) => normalizeTerminalThemeId(state.settings?.terminalTheme),
    terminalAppearance: (state) => normalizeTerminalAppearance(state.settings?.terminalAppearance),
    terminalMaterial: (state) => normalizeTerminalMaterial(state.settings?.terminalMaterial),
    commandSuggestions: (state) => state.settings?.commandSuggestions ?? true,
    followTerminalCwd: (state) => state.settings?.followTerminalCwd ?? true,
    terminalFontFamily: (state) =>
      normalizeTerminalFontFamily(state.settings?.terminalFontFamily),
    terminalFontSize: (state) => normalizeTerminalFontSize(state.settings?.terminalFontSize),
    // 编辑器实际用的字体 / 字号：跟随终端时直接用终端那一份，否则用自己选的那一款
    // （认不出 / 没选就退回终端字体）。设置页里改的是上面那对原始值。
    editorFontFamilyResolved: (state) => normalizeTerminalFontFamily(
      (asBool(state.settings?.editorFollowTerminalFont, true)
        ? ""
        : state.settings?.editorFontFamily) || state.settings?.terminalFontFamily,
    ),
    editorFontSizeResolved: (state) => {
      const size = Number(state.settings?.editorFontSize) || 0;
      if (asBool(state.settings?.editorFollowTerminalFont, true) || !size) {
        return normalizeTerminalFontSize(state.settings?.terminalFontSize);
      }
      return EDITOR_FONT_SIZES.includes(size) ? size : DEFAULT_TERMINAL_FONT_SIZE;
    },
    showMonitorSidebar: (state) => state.settings?.showMonitorSidebar ?? true,
    showFileExplorer: (state) => state.settings?.showFileExplorer ?? true,
    showFileTree: (state) => state.settings?.showFileTree ?? true,
    showHiddenFiles: (state) => state.settings?.showHiddenFiles ?? true,
    monitorPaneSize: (state) =>
      normalizePaneSize(state.settings?.monitorPaneSize, DEFAULT_MONITOR_PANE_SIZE),
    filePaneSize: (state) =>
      normalizePaneSize(state.settings?.filePaneSize, DEFAULT_FILE_PANE_SIZE),
    fileTreeSize: (state) =>
      normalizePaneSize(state.settings?.fileTreeSize, DEFAULT_FILE_TREE_SIZE),
    // 默认列表：主机是纯文字记录，一行正好装下；卡片视图保留给喜欢的人手动切
    homeViewMode: (state) =>
      state.settings?.homeViewMode === "grid" ? "grid" : "list",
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
    applySettingsPatch(partial) {
      return this.patchSettings(partial).catch((error) => {
        console.warn("[Xin SSH] settings patch failed", error);
        useUiStore().setError(error);
        return null;
      });
    },
    // 设置项的通用写法：归一化 → 立即生效 → 落盘（可防抖）。
    // 拖滑块时传 debounceMs，界面每动一格都跟手，但不会每一格都写一次 settings.json。
    setOption(key, value, debounceMs = 0) {
      const normalize = findOptionNormalizer(key);
      if (!normalize) {
        console.warn("[Xin SSH] unknown setting", key);
        return Promise.resolve(null);
      }
      const normalized = normalize(value);
      clearTimeout(optionWriteTimers.get(key));
      optionWriteTimers.delete(key);
      this.previewSettings({ [key]: normalized });
      if (!this.workspaceDir) return Promise.resolve(normalized);
      if (!debounceMs) return this.patchSettings({ [key]: normalized });

      optionWriteTimers.set(key, setTimeout(() => {
        optionWriteTimers.delete(key);
        this.patchSettings({ [key]: normalized }).catch((error) => {
          console.warn("[Xin SSH] settings patch failed", error);
          useUiStore().setError(error);
        });
      }, debounceMs));
      return Promise.resolve(normalized);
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
      return this.applySettingsPatch({
        homeViewMode: homeViewMode === "grid" ? "grid" : "list",
      });
    },
    setLocale(locale) {
      return this.patchSettings({ locale });
    },
    setMonitorRefreshSeconds(seconds) {
      return this.patchSettings({
        monitorRefreshSeconds: normalizeMonitorRefreshSeconds(seconds),
      });
    },
    setSshKeepaliveSeconds(seconds) {
      return this.patchSettings({
        sshKeepaliveSeconds: normalizeSshKeepaliveSeconds(seconds),
      });
    },
    setTerminalTheme(terminalTheme) {
      return this.patchSettings({ terminalTheme });
    },
    setTerminalFontFamily(terminalFontFamily) {
      return this.patchSettings({
        terminalFontFamily: normalizeTerminalFontFamily(terminalFontFamily),
      });
    },
    setTerminalFontSize(terminalFontSize) {
      return this.patchSettings({
        terminalFontSize: normalizeTerminalFontSize(terminalFontSize),
      });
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
    setCommandSuggestions(commandSuggestions) {
      return this.applySettingsPatch({ commandSuggestions: Boolean(commandSuggestions) });
    },
    setFollowTerminalCwd(followTerminalCwd) {
      return this.applySettingsPatch({ followTerminalCwd: Boolean(followTerminalCwd) });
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

function normalizeMonitorRefreshSeconds(value) {
  const seconds = Number(value);
  if (MONITOR_REFRESH_SECONDS_OPTIONS.includes(seconds)) {
    return seconds;
  }

  return DEFAULT_MONITOR_REFRESH_SECONDS;
}

function normalizeSshKeepaliveSeconds(value) {
  const seconds = Number(value);
  if (SSH_KEEPALIVE_SECONDS_OPTIONS.includes(seconds)) {
    return seconds;
  }

  return DEFAULT_SSH_KEEPALIVE_SECONDS;
}

function normalizeTerminalFontFamily(value) {
  const font = TERMINAL_FONTS.find((item) => item.name === value);
  return (font ?? TERMINAL_FONTS[0]).name;
}

function normalizeTerminalFontSize(value) {
  const size = Number(value);
  if (TERMINAL_FONT_SIZES.includes(size)) {
    return size;
  }

  return DEFAULT_TERMINAL_FONT_SIZE;
}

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
