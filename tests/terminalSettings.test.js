// 终端自定义设置的边界归一化测试：损坏配置、越界值和缺省存档都应安全回落到合法值，
// 防止非法选项传入 xterm.js 导致渲染异常或内存失控。
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_TERMINAL_BELL_STYLE,
  DEFAULT_TERMINAL_CURSOR_STYLE,
  DEFAULT_TERMINAL_LETTER_SPACING,
  DEFAULT_TERMINAL_LINE_HEIGHT,
  DEFAULT_TERMINAL_RIGHT_CLICK_ACTION,
  DEFAULT_TERMINAL_SCROLLBACK,
  TERMINAL_CURSOR_BAR_WIDTH,
  buildTerminalBehaviorOptions,
  normalizeTerminalBellStyle,
  normalizeTerminalCursorStyle,
  normalizeTerminalLetterSpacing,
  normalizeTerminalLineHeight,
  normalizeTerminalRightClickAction,
  normalizeTerminalScrollback,
} from "../src/config/terminalSettings.js";

describe("terminalSettings normalizers", () => {
  it("规范化光标样式并对非法值回落到方块", () => {
    assert.equal(normalizeTerminalCursorStyle("block"), "block");
    assert.equal(normalizeTerminalCursorStyle("bar"), "bar");
    assert.equal(normalizeTerminalCursorStyle("underline"), "underline");
    assert.equal(normalizeTerminalCursorStyle("beam"), DEFAULT_TERMINAL_CURSOR_STYLE);
    assert.equal(normalizeTerminalCursorStyle(null), DEFAULT_TERMINAL_CURSOR_STYLE);
  });

  it("把行高限制在 1.0~1.6 并消除浮点尾巴", () => {
    assert.equal(normalizeTerminalLineHeight(1.24), 1.24);
    assert.equal(normalizeTerminalLineHeight(0.5), 1.0);
    assert.equal(normalizeTerminalLineHeight(2.5), 1.6);
    assert.equal(normalizeTerminalLineHeight(1.1800000000000002), 1.18);
    assert.equal(normalizeTerminalLineHeight("bad"), DEFAULT_TERMINAL_LINE_HEIGHT);
  });

  it("把字间距限制在 0~4 整数像素", () => {
    assert.equal(normalizeTerminalLetterSpacing(0), 0);
    assert.equal(normalizeTerminalLetterSpacing(2.4), 2);
    assert.equal(normalizeTerminalLetterSpacing(-3), 0);
    assert.equal(normalizeTerminalLetterSpacing(12), 4);
    assert.equal(normalizeTerminalLetterSpacing(undefined), DEFAULT_TERMINAL_LETTER_SPACING);
  });

  it("回滚行数只接受既定档位", () => {
    assert.equal(normalizeTerminalScrollback(1000), 1000);
    assert.equal(normalizeTerminalScrollback(50000), 50000);
    assert.equal(normalizeTerminalScrollback(999999), DEFAULT_TERMINAL_SCROLLBACK);
    assert.equal(normalizeTerminalScrollback("invalid"), DEFAULT_TERMINAL_SCROLLBACK);
  });

  it("右键行为与响铃样式只接受合法枚举值", () => {
    assert.equal(normalizeTerminalRightClickAction("paste"), "paste");
    assert.equal(normalizeTerminalRightClickAction("menu"), "menu");
    assert.equal(normalizeTerminalRightClickAction("unknown"), DEFAULT_TERMINAL_RIGHT_CLICK_ACTION);

    assert.equal(normalizeTerminalBellStyle("visual"), "visual");
    assert.equal(normalizeTerminalBellStyle("sound"), "sound");
    assert.equal(normalizeTerminalBellStyle("none"), "none");
    assert.equal(normalizeTerminalBellStyle("beep"), DEFAULT_TERMINAL_BELL_STYLE);
  });
});

describe("buildTerminalBehaviorOptions", () => {
  it("空对象返回与历史硬编码一致的默认配置", () => {
    assert.deepEqual(buildTerminalBehaviorOptions({}), {
      cursorStyle: "block",
      cursorBlink: true,
      cursorWidth: TERMINAL_CURSOR_BAR_WIDTH,
      lineHeight: 1.18,
      letterSpacing: 0,
      scrollback: 8000,
      macOptionIsMeta: false,
    });
  });

  it("保留显式关闭的光标闪烁与自定义排版和缓冲值", () => {
    assert.deepEqual(
      buildTerminalBehaviorOptions({
        terminalCursorStyle: "bar",
        terminalCursorBlink: false,
        terminalLineHeight: 1.36,
        terminalLetterSpacing: 1,
        terminalScrollback: 20000,
        terminalMacOptionIsMeta: true,
      }),
      {
        cursorStyle: "bar",
        cursorBlink: false,
        cursorWidth: TERMINAL_CURSOR_BAR_WIDTH,
        lineHeight: 1.36,
        letterSpacing: 1,
        scrollback: 20000,
        macOptionIsMeta: true,
      },
    );
  });
});
