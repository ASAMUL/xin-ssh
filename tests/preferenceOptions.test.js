// 设置项归一化：损坏配置、越界值和缺省存档都应安全回落到合法值，
// 防止非法选项传进 xterm / CodeMirror 导致渲染异常或内存失控。
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  SETTING_NORMALIZERS,
  TERMINAL_LETTER_SPACING_RANGE,
  TERMINAL_LINE_HEIGHT_RANGE,
  buildTerminalBehaviorOptions,
  clampNumber,
  resolveEditorTabWidth,
  resolveMinimumContrast,
} from "../src/config/preferenceOptions.js";

const read = (settings) => Object.fromEntries(
  Object.entries(SETTING_NORMALIZERS).map(([key, normalize]) => [key, normalize(settings[key])]),
);

describe("SETTING_NORMALIZERS", () => {
  // 后端 save_settings 只收 WorkspaceSettings 里有的字段，前端多登记一个就会报 Unknown setting、存不上
  it("每一项都能在后端的 WorkspaceSettings 里找到同名字段", () => {
    const models = readFileSync(new URL("../src-tauri/src/models.rs", import.meta.url), "utf8");
    const struct = models.slice(models.indexOf("pub struct WorkspaceSettings"), models.indexOf("impl Default for WorkspaceSettings"));
    const fields = new Set([...struct.matchAll(/^\s*pub (\w+):/gm)].map(([, name]) => name));
    const missing = Object.keys(SETTING_NORMALIZERS)
      .filter((key) => !fields.has(key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)));
    assert.deepEqual(missing, []);
  });

  it("缺字段的老存档保持加设置之前的样子", () => {
    const settings = read({});
    assert.equal(settings.cursorStyle, "block");
    assert.equal(settings.cursorBlink, true);
    assert.equal(settings.terminalLineHeight, 1.18);
    assert.equal(settings.terminalScrollback, 8000);
    assert.equal(settings.terminalBell, "off");
    assert.equal(settings.copyOnSelect, false);
    assert.equal(settings.rightClickBehavior, "menu");
    assert.equal(settings.editorFontSize, 13);
    assert.equal(settings.editorIndentSize, 2);
    assert.equal(settings.editorWordWrap, false);
    assert.equal(settings.restoreSessionsOnStartup, true);
  });

  it("不认识的取值回落到默认", () => {
    const settings = read({
      cursorStyle: "beam",
      cursorBlink: "yes",
      terminalFontSize: 999,
      terminalFontFamily: "Comic Sans",
      terminalScrollback: 5_000_000,
      terminalRenderer: "webgl",
      rightClickBehavior: null,
      editorFontFamily: "Comic Sans",
      sshKeepaliveSeconds: -1,
    });
    assert.equal(settings.cursorStyle, "block");
    assert.equal(settings.cursorBlink, true);
    assert.equal(settings.terminalFontSize, 14);
    assert.equal(settings.terminalFontFamily, "Cascadia Code");
    assert.equal(settings.terminalScrollback, 8000);
    assert.equal(settings.terminalRenderer, "auto");
    assert.equal(settings.rightClickBehavior, "menu");
    assert.equal(settings.editorFontFamily, "");
    assert.equal(settings.sshKeepaliveSeconds, 30);
  });

  it("保留用户明确选过的值，包括关掉的开关和 0", () => {
    const settings = read({ cursorBlink: false, sshKeepaliveSeconds: 0, terminalPadding: 0, terminalMinimumContrast: 4.5 });
    assert.equal(settings.cursorBlink, false);
    assert.equal(settings.sshKeepaliveSeconds, 0);
    assert.equal(settings.terminalPadding, 0);
    assert.equal(settings.terminalMinimumContrast, 4.5);
  });
});

describe("clampNumber", () => {
  it("夹到范围内、对齐步长，不留浮点尾巴", () => {
    assert.equal(clampNumber(1.1800000000000002, TERMINAL_LINE_HEIGHT_RANGE), 1.18);
    assert.equal(clampNumber(0.5, TERMINAL_LINE_HEIGHT_RANGE), 1);
    assert.equal(clampNumber(9, TERMINAL_LINE_HEIGHT_RANGE), 2);
    assert.equal(clampNumber(-3, TERMINAL_LETTER_SPACING_RANGE), 0);
    assert.equal(clampNumber(2.4, TERMINAL_LETTER_SPACING_RANGE), 2);
  });

  it("缺失、空串、非数字用兜底值，而不是被当成 0 夹到最小", () => {
    for (const value of [undefined, null, "", "bad", NaN]) {
      assert.equal(clampNumber(value, TERMINAL_LINE_HEIGHT_RANGE), 1.18);
    }
  });
});

describe("buildTerminalBehaviorOptions", () => {
  it("把设置换算成 xterm 的选项", () => {
    const options = buildTerminalBehaviorOptions(read({ cursorStyle: "bar", cursorBlink: false, terminalScrollSpeed: "fast" }), false);
    assert.equal(options.cursorStyle, "bar");
    assert.equal(options.cursorBlink, false);
    assert.equal(options.scrollSensitivity, 1.8);
    assert.equal(options.tabStopWidth, 8);
  });

  // 调小回滚行数会当场裁掉已打开终端的旧输出，必须由 TerminalViewport 单独处理
  it("不包含回滚行数", () => {
    assert.equal("scrollback" in buildTerminalBehaviorOptions(read({}), false), false);
  });

  it("右键选词：选了「选中单词」，或者 Mac 上弹菜单之前", () => {
    const selectsWord = (rightClickBehavior, mac) =>
      buildTerminalBehaviorOptions(read({ rightClickBehavior }), mac).rightClickSelectsWord;
    assert.equal(selectsWord("selectWord", false), true);
    assert.equal(selectsWord("menu", false), false);
    assert.equal(selectsWord("menu", true), true);
    // 右键就是想粘贴，先选中一个词会变成复制
    assert.equal(selectsWord("copyPaste", true), false);
  });
});

it("最小对比度：0 跟随主题，其余以用户为准", () => {
  assert.equal(resolveMinimumContrast(3, 0), 3);
  assert.equal(resolveMinimumContrast(3, 1), 1);
  assert.equal(resolveMinimumContrast(1, 4.5), 4.5);
});

it("编辑器制表符至少显示 4 格宽", () => {
  assert.equal(resolveEditorTabWidth(2), 4);
  assert.equal(resolveEditorTabWidth(8), 8);
});
