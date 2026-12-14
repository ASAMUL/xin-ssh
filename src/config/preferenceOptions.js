// 设置的「可选值」和「读档时的兜底」都集中在这里。
//
// 每一项设置在三处出现：后端 models.rs 的字段（决定落盘长什么样）、这里的归一化函数
// （决定读到脏数据 / 旧存档 / 未来的新值时用哪个合法值）、设置窗口里的控件。
// 前端所有读取都走归一化，所以设置页、终端、编辑器拿到的永远是合法值，
// 不需要各自再判断一次「这个值是不是认识的」。

// 带 .js 扩展名：单元测试在 Node 里直接导入这个文件
import { isMac } from "../utils/platform.js";
import { TERMINAL_FONTS, TERMINAL_FONT_SIZES } from "./terminalThemes.js";

// —— 终端光标 ——
// 和 xterm 的 cursorStyle 同名
export const CURSOR_STYLES = ["block", "bar", "underline"];
// 终端失去焦点时的光标：outline 空心框，none 不画，其余同上
export const CURSOR_INACTIVE_STYLES = ["outline", "block", "bar", "underline", "none"];
// xterm 默认竖线光标只有 1px，在 150% / 200% 高分屏上太细容易看丢；2px 更醒目且不遮字
const CURSOR_BAR_WIDTH = 2;

// —— 终端排版 ——
// 数值范围只在这里定义一次，设置页的滑块和读档归一化用的是同一份
export const TERMINAL_LINE_HEIGHT_RANGE = { min: 1, max: 2, step: 0.02, fallback: 1.18 };
// 不给负值：WebGL 按格子裁字，收紧以后中文的右边会被切掉
export const TERMINAL_LETTER_SPACING_RANGE = { min: 0, max: 4, step: 1, fallback: 0 };
export const TERMINAL_PADDING_RANGE = { min: 0, max: 32, step: 1, fallback: 16 };
// 只给固定几档而不用滑块：调大立刻作用到已打开的终端、调小不会（见 TerminalViewport），
// 拖滑块会一路扫过大值，等于每次都把内存上限顶到最高
export const TERMINAL_SCROLLBACK_OPTIONS = [1000, 3000, 8000, 20000, 50000];
const DEFAULT_TERMINAL_SCROLLBACK = 8000;
export const TERMINAL_TAB_STOP_WIDTHS = [2, 4, 8];
const DEFAULT_TERMINAL_TAB_STOP_WIDTH = 8;
// 0 = 跟随主题（浅色 3、深色 1），1 = 不调整颜色；3 / 4.5 / 7 是 WCAG 的三条线
export const TERMINAL_CONTRAST_OPTIONS = [0, 1, 3, 4.5, 7];
const FOLLOW_THEME_CONTRAST = 0;

// —— 终端行为 ——
export const TERMINAL_BELLS = ["off", "visual", "sound"];
// auto：优先 WebGL，拿不到上下文就回退 DOM；dom：强制 CPU 渲染，老显卡 / 虚拟机更稳
export const TERMINAL_RENDERERS = ["auto", "dom"];
// menu 弹出右键菜单 / copyPaste 有选中就复制、没选中就粘贴 / selectWord 选中光标下的词
export const RIGHT_CLICK_BEHAVIORS = ["menu", "copyPaste", "selectWord"];
export const TERMINAL_SMOOTH_SCROLL_RANGE = { min: 0, max: 400, step: 20, fallback: 0 };
// 档位 → xterm 的 scrollSensitivity（滚轮一格滚多少的倍数）
const SCROLL_SENSITIVITY = { slow: 0.6, normal: 1, fast: 1.8 };
export const TERMINAL_SCROLL_SPEEDS = Object.keys(SCROLL_SENSITIVITY);

// —— 命令联想 ——
export const SUGGEST_MIN_CHARS_RANGE = { min: 1, max: 5, step: 1, fallback: 1 };

// —— 编辑器 ——
export const EDITOR_INDENT_SIZES = [2, 4, 8];
const DEFAULT_EDITOR_INDENT_SIZE = 2;
export const EDITOR_FONT_SIZES = [11, 12, 13, 14, 15, 16, 18, 20];
const DEFAULT_EDITOR_FONT_SIZE = 13;

// —— 连接与窗口 ——
export const MONITOR_REFRESH_SECONDS_OPTIONS = [2, 5, 10, 30];
export const DEFAULT_MONITOR_REFRESH_SECONDS = 5;
// 0 = 禁用 keepalive
export const SSH_KEEPALIVE_SECONDS_OPTIONS = [0, 15, 30, 60, 120];
const DEFAULT_SSH_KEEPALIVE_SECONDS = 30;
export const HOME_VIEW_MODES = ["list", "grid"];
// 顶栏胶囊右端的「全部会话」按钮：
// auto 只在标签真的放不下、而且不止一个会话时出现；always 一直留着；never 只留标签
export const SESSION_OVERFLOW_BUTTONS = ["auto", "always", "never"];

const DEFAULT_TERMINAL_FONT_SIZE = 14;

// 认识的值原样返回，其余一律落到兜底值
export function oneOf(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback;
}

// 开关：只有明确的布尔值才算数，缺字段时用默认值（不能直接 Boolean(undefined)）
export function asBool(value, fallback) {
  return typeof value === "boolean" ? value : fallback;
}

// 夹到范围内并对齐步长；缺失、空串、非数字都落到兜底值。
// null 和 "" 要单独挡：Number() 会把它们变成 0，再被夹成最小值，看起来像用户自己调到了底
export function clampNumber(value, { min, max, step = 1, fallback }) {
  const number = value === null || value === "" ? NaN : Number(value);
  if (!Number.isFinite(number)) return fallback;

  const snapped = Math.round((number - min) / step) * step + min;
  // 1.18 这样的小数按步长乘回来会带浮点尾巴，不收掉会原样写进 settings.json
  return Math.min(max, Math.max(min, Number(snapped.toFixed(4))));
}

const choice = (allowed, fallback) => (value) => oneOf(value, allowed, fallback);
const numberChoice = (allowed, fallback) => (value) => oneOf(Number(value ?? NaN), allowed, fallback);
const flag = (fallback) => (value) => asBool(value, fallback);
const range = (bounds) => (value) => clampNumber(value, bounds);
const fontName = (fallback) => (value) => (TERMINAL_FONTS.some((font) => font.name === value) ? value : fallback);

// 每一项普通设置只在这里登记一次：键名和后端字段一致，值是它的归一化函数。
// settingsStore 按这张表生成 getter，设置页统一用 setOption(key, value) 写回去。
// 主题、明暗、玻璃、壁纸这些要联动 DOM 或背景图的不在表里，仍在 settingsStore 单独声明
export const SETTING_NORMALIZERS = {
  cursorStyle: choice(CURSOR_STYLES, "block"),
  cursorBlink: flag(true),
  cursorInactiveStyle: choice(CURSOR_INACTIVE_STYLES, "outline"),

  terminalFontFamily: fontName(TERMINAL_FONTS[0].name),
  terminalFontSize: numberChoice(TERMINAL_FONT_SIZES, DEFAULT_TERMINAL_FONT_SIZE),
  terminalLineHeight: range(TERMINAL_LINE_HEIGHT_RANGE),
  terminalLetterSpacing: range(TERMINAL_LETTER_SPACING_RANGE),
  terminalPadding: range(TERMINAL_PADDING_RANGE),
  terminalMinimumContrast: numberChoice(TERMINAL_CONTRAST_OPTIONS, FOLLOW_THEME_CONTRAST),
  terminalBoldAsBright: flag(true),
  terminalScrollback: numberChoice(TERMINAL_SCROLLBACK_OPTIONS, DEFAULT_TERMINAL_SCROLLBACK),
  terminalTabStopWidth: numberChoice(TERMINAL_TAB_STOP_WIDTHS, DEFAULT_TERMINAL_TAB_STOP_WIDTH),

  copyOnSelect: flag(false),
  rightClickBehavior: choice(RIGHT_CLICK_BEHAVIORS, "menu"),
  terminalBell: choice(TERMINAL_BELLS, "off"),
  terminalScrollSpeed: choice(TERMINAL_SCROLL_SPEEDS, "normal"),
  terminalSmoothScroll: range(TERMINAL_SMOOTH_SCROLL_RANGE),
  terminalMacOptionIsMeta: flag(false),
  terminalRenderer: choice(TERMINAL_RENDERERS, "auto"),

  commandSuggestions: flag(true),
  suggestMinChars: range(SUGGEST_MIN_CHARS_RANGE),
  suggestIgnoreCase: flag(false),
  suggestAcceptTab: flag(false),
  suggestFromSnippets: flag(true),
  suggestFromGlobal: flag(true),
  commandHistoryEnabled: flag(true),

  editorFollowTerminalFont: flag(true),
  // 空字符串 = 还没单独选过，用终端那一款
  editorFontFamily: fontName(""),
  editorFontSize: numberChoice(EDITOR_FONT_SIZES, DEFAULT_EDITOR_FONT_SIZE),
  editorIndentSize: numberChoice(EDITOR_INDENT_SIZES, DEFAULT_EDITOR_INDENT_SIZE),
  editorWordWrap: flag(false),
  editorAutocomplete: flag(true),
  editorLineNumbers: flag(true),
  editorHighlightActiveLine: flag(true),
  editorBracketMatching: flag(true),
  editorCloseBrackets: flag(true),
  editorHighlightWhitespace: flag(false),

  monitorRefreshSeconds: numberChoice(MONITOR_REFRESH_SECONDS_OPTIONS, DEFAULT_MONITOR_REFRESH_SECONDS),
  sshKeepaliveSeconds: numberChoice(SSH_KEEPALIVE_SECONDS_OPTIONS, DEFAULT_SSH_KEEPALIVE_SECONDS),

  // 默认列表：主机是纯文字记录，一行正好装下；卡片视图保留给喜欢的人手动切
  homeViewMode: choice(HOME_VIEW_MODES, "list"),
  showMonitorSidebar: flag(true),
  showFileExplorer: flag(true),
  showFileTree: flag(true),
  showHiddenFiles: flag(true),
  followTerminalCwd: flag(true),
  sessionOverflowButton: choice(SESSION_OVERFLOW_BUTTONS, "auto"),
  confirmCloseWindow: flag(true),
  restoreSessionsOnStartup: flag(true),
};

// 能在运行时直接改、又不影响格子尺寸的 xterm 选项。建终端和之后改设置都用这一份，两边口径才一致。
// settings 是 settingsStore（读出来的已经归一化过）
export function buildTerminalBehaviorOptions(settings, mac = isMac) {
  const { rightClickBehavior } = settings;
  return {
    cursorStyle: settings.cursorStyle,
    cursorBlink: settings.cursorBlink,
    cursorInactiveStyle: settings.cursorInactiveStyle,
    cursorWidth: CURSOR_BAR_WIDTH,
    tabStopWidth: settings.terminalTabStopWidth,
    drawBoldTextInBrightColors: settings.terminalBoldAsBright,
    scrollSensitivity: SCROLL_SENSITIVITY[settings.terminalScrollSpeed],
    smoothScrollDuration: settings.terminalSmoothScroll,
    macOptionIsMeta: settings.terminalMacOptionIsMeta,
    // Mac 上弹菜单之前先选中光标下的词是系统习惯，也是 xterm 在 Mac 上的默认值
    rightClickSelectsWord: rightClickBehavior === "selectWord" || (mac && rightClickBehavior === "menu"),
  };
}

// 主题自带的最小对比度，用户单独指定时以用户为准
export function resolveMinimumContrast(themeContrast, preference) {
  return preference === FOLLOW_THEME_CONTRAST ? themeContrast : preference;
}

// 制表符的显示宽度和按 Tab 的缩进分开：缩进 2 格是写 YAML 的习惯，但 Makefile、Go 里的制表符
// 显示成 2 格会太挤，所以至少 4 格，选了 8 格缩进才跟着变宽
export function resolveEditorTabWidth(indentSize) {
  return Math.max(4, indentSize);
}
