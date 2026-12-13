// 终端行为与排版偏好：默认值、可选范围与归一化集中在这一处，
// 让 settingsStore、TerminalViewport、设置面板和单元测试共用同一套边界规则，避免前后端或页面各自写死。

export const TERMINAL_CURSOR_STYLES = ["block", "bar", "underline"];
export const DEFAULT_TERMINAL_CURSOR_STYLE = "block";
export const DEFAULT_TERMINAL_CURSOR_BLINK = true;
// xterm 默认竖线光标只有 1px，在 150%/200% 高分屏上太细容易看丢；2px 更醒目且不遮字
export const TERMINAL_CURSOR_BAR_WIDTH = 2;

export const MIN_TERMINAL_LINE_HEIGHT = 1.0;
export const MAX_TERMINAL_LINE_HEIGHT = 1.6;
export const TERMINAL_LINE_HEIGHT_STEP = 0.02;
export const DEFAULT_TERMINAL_LINE_HEIGHT = 1.18;

export const MIN_TERMINAL_LETTER_SPACING = 0;
export const MAX_TERMINAL_LETTER_SPACING = 4;
export const DEFAULT_TERMINAL_LETTER_SPACING = 0;

export const TERMINAL_SCROLLBACK_OPTIONS = [1000, 3000, 8000, 20000, 50000];
export const DEFAULT_TERMINAL_SCROLLBACK = 8000;

export const TERMINAL_RIGHT_CLICK_ACTIONS = ["menu", "paste"];
export const DEFAULT_TERMINAL_RIGHT_CLICK_ACTION = "menu";

export const TERMINAL_BELL_STYLES = ["none", "visual", "sound"];
export const DEFAULT_TERMINAL_BELL_STYLE = "none";

// 防止损坏或手工改坏的 settings.json 把非法光标样式传给 xterm 导致渲染回退或异常
export function normalizeTerminalCursorStyle(value) {
  return TERMINAL_CURSOR_STYLES.includes(value) ? value : DEFAULT_TERMINAL_CURSOR_STYLE;
}

// 行高过大或过小会让终端行数剧烈抖动甚至裁切宽字符；收敛到安全区间并保留两位小数，
// 避免滑块换算（整数百分比 / 100）带入浮点尾巴写进 settings.json
export function normalizeTerminalLineHeight(value) {
  const height = Number(value);
  if (!Number.isFinite(height)) return DEFAULT_TERMINAL_LINE_HEIGHT;
  const clamped = Math.min(MAX_TERMINAL_LINE_HEIGHT, Math.max(MIN_TERMINAL_LINE_HEIGHT, height));
  return Math.round(clamped * 100) / 100;
}

// xterm 的 letterSpacing 只接受整像素；负值在 WebGL 渲染下容易裁切宽字符，因此限制在非负小范围
export function normalizeTerminalLetterSpacing(value) {
  const spacing = Number(value);
  if (!Number.isFinite(spacing)) return DEFAULT_TERMINAL_LETTER_SPACING;
  const clamped = Math.min(
    MAX_TERMINAL_LETTER_SPACING,
    Math.max(MIN_TERMINAL_LETTER_SPACING, Math.round(spacing)),
  );
  return clamped;
}

// 限制在下拉档位内，避免用户手改超大值（如几百万行）把多标签场景的内存打爆
export function normalizeTerminalScrollback(value) {
  const lines = Number(value);
  return TERMINAL_SCROLLBACK_OPTIONS.includes(lines) ? lines : DEFAULT_TERMINAL_SCROLLBACK;
}

// 未识别的右键动作一律回落到右键菜单，避免用户点右键时既没菜单又不知道发生了什么
export function normalizeTerminalRightClickAction(value) {
  return TERMINAL_RIGHT_CLICK_ACTIONS.includes(value)
    ? value
    : DEFAULT_TERMINAL_RIGHT_CLICK_ACTION;
}

// 响铃样式默认静默；异常枚举值回到 none，不意外制造声音或闪烁干扰
export function normalizeTerminalBellStyle(value) {
  return TERMINAL_BELL_STYLES.includes(value) ? value : DEFAULT_TERMINAL_BELL_STYLE;
}

// 统一汇总给 xterm.js 的光标、排版、缓冲与快捷键选项，确保初始化和运行期动态更新口径一致
export function buildTerminalBehaviorOptions(settings = {}) {
  return {
    cursorStyle: normalizeTerminalCursorStyle(settings.terminalCursorStyle),
    cursorBlink: settings.terminalCursorBlink ?? DEFAULT_TERMINAL_CURSOR_BLINK,
    cursorWidth: TERMINAL_CURSOR_BAR_WIDTH,
    lineHeight: normalizeTerminalLineHeight(settings.terminalLineHeight),
    letterSpacing: normalizeTerminalLetterSpacing(settings.terminalLetterSpacing),
    scrollback: normalizeTerminalScrollback(settings.terminalScrollback),
    macOptionIsMeta: Boolean(settings.terminalMacOptionIsMeta),
  };
}
