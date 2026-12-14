// 设置的「可选值」和「读档时的兜底」都集中在这里。
//
// 每一项设置在三处出现：后端 models.rs 的字段（决定落盘长什么样）、这里的归一化函数
// （决定读到脏数据 / 旧存档 / 未来的新值时用哪个合法值）、设置窗口里的控件。
// 前端所有读取都走归一化，所以设置页、终端、编辑器拿到的永远是合法值，
// 不需要各自再判断一次「这个值是不是认识的」。

// —— 终端光标 ——
// block 方块 / underline 下划线 / bar 竖线，和 xterm 的 cursorStyle 同名
export const CURSOR_STYLES = ["block", "underline", "bar"];
export const DEFAULT_CURSOR_STYLE = "block";
// 终端失去焦点时的光标：outline 空心框，其余同 cursorStyle，none 不画
export const CURSOR_INACTIVE_STYLES = ["outline", "block", "underline", "bar", "none"];
export const DEFAULT_CURSOR_INACTIVE_STYLE = "outline";

// —— 终端行为 ——
export const TERMINAL_BELLS = ["off", "visual", "sound"];
export const DEFAULT_TERMINAL_BELL = "off";
// auto：优先 WebGL，拿不到上下文就回退 DOM；dom：强制 CPU 渲染，老显卡 / 虚拟机更稳
export const TERMINAL_RENDERERS = ["auto", "webgl", "dom"];
export const DEFAULT_TERMINAL_RENDERER = "auto";
// menu 弹出右键菜单 / copyPaste 有选中就复制、没选中就粘贴 / selectWord 选中光标下的词
export const RIGHT_CLICK_BEHAVIORS = ["menu", "copyPaste", "selectWord"];
export const DEFAULT_RIGHT_CLICK_BEHAVIOR = "menu";
// 这个档位一开始叫 paste（只会粘贴），后来按用户要求改成「选中复制、未选中粘贴」，
// 值也一起改名；老存档里的 paste 读进来折算成新值，不至于悄悄退回菜单
const LEGACY_RIGHT_CLICK_BEHAVIORS = { paste: "copyPaste" };

// 顶栏胶囊右端的「全部会话」按钮：
// auto 只在标签真的放不下、而且不止一个会话时出现；always 一直留着；never 只留标签
export const SESSION_OVERFLOW_BUTTONS = ["auto", "always", "never"];
export const DEFAULT_SESSION_OVERFLOW_BUTTON = "auto";

// —— 编辑器 ——
export const EDITOR_TAB_SIZES = [2, 4, 8];
export const DEFAULT_EDITOR_TAB_SIZE = 4;
export const EDITOR_FONT_SIZES = [11, 12, 13, 14, 15, 16, 18, 20];
// 「跟随终端」在编辑器字号里用 0 表示，同后端的语义
export const EDITOR_FONT_FOLLOW = 0;

// —— 数值范围的唯一出处：设置页的滑块和读档归一化用的是同一份 ——
export const TERMINAL_LINE_HEIGHT_RANGE = { min: 1, max: 2, step: 0.02, fallback: 1.18 };
export const TERMINAL_LETTER_SPACING_RANGE = { min: -2, max: 6, step: 1, fallback: 0 };
export const TERMINAL_SCROLLBACK_RANGE = { min: 1000, max: 50000, step: 1000, fallback: 8000 };
export const TERMINAL_TAB_STOP_RANGE = { min: 2, max: 16, step: 2, fallback: 8 };
export const TERMINAL_SMOOTH_SCROLL_RANGE = { min: 0, max: 400, step: 20, fallback: 0 };
export const SUGGEST_MIN_CHARS_RANGE = { min: 1, max: 5, step: 1, fallback: 1 };
export const TERMINAL_FONT_SIZE_RANGE = { min: 10, max: 28, step: 1, fallback: 14 };
export const TERMINAL_PADDING_RANGE = { min: 0, max: 32, step: 1, fallback: 16 };
// 0 = 跟随主题（浅色主题 3、深色主题 1）
export const TERMINAL_MIN_CONTRAST_RANGE = { min: 0, max: 7, step: 0.5, fallback: 0 };

// —— 滚轮速度 ——
// 档位 → xterm 的 scrollSensitivity（一行滚多少像素的倍数）
export const TERMINAL_SCROLL_SPEEDS = ["slow", "normal", "fast"];
export const DEFAULT_TERMINAL_SCROLL_SPEED = "normal";
export const TERMINAL_SCROLL_SENSITIVITY = { slow: 0.6, normal: 1, fast: 1.8 };
export function resolveTerminalScrollSensitivity(speed) {
  return TERMINAL_SCROLL_SENSITIVITY[oneOf(speed, TERMINAL_SCROLL_SPEEDS, DEFAULT_TERMINAL_SCROLL_SPEED)];
}

// —— 首页连接列表样式 ——
export const HOME_VIEW_MODES = ["list", "grid"];
export const DEFAULT_HOME_VIEW_MODE = "list";

// 认识的值原样返回，其余一律落到兜底值
export function oneOf(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback;
}

export function normalizeRightClickBehavior(value) {
  return oneOf(
    LEGACY_RIGHT_CLICK_BEHAVIORS[value] ?? value,
    RIGHT_CLICK_BEHAVIORS,
    DEFAULT_RIGHT_CLICK_BEHAVIOR,
  );
}

// 开关：只有明确的布尔值才算数，缺字段时用默认值（不能直接 Boolean(undefined)）
export function asBool(value, fallback) {
  return typeof value === "boolean" ? value : fallback;
}

// 数字：先转成数字，再夹到范围内并对齐步长；NaN / null / 空串落到兜底值
export function clampNumber(value, { min, max, step = 1, fallback }) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;

  const snapped = Math.round((number - min) / step) * step + min;
  return Math.min(max, Math.max(min, Number(snapped.toFixed(4))));
}

// 整数版，给 u16 / u32 这类字段用
export function clampInteger(value, range) {
  return Math.round(clampNumber(value, range));
}
