import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createCopyOnSelect } from "../src/utils/copyOnSelect.js";
import { isMouseRightClick } from "../src/utils/nativeContextMenu.js";

// 只模拟自动复制用得到的那几样：选区文字、鼠标模式、选区变化事件
function setup({ mac = false, mouseTrackingMode = "none", forceOnMac = false } = {}) {
  const element = new EventTarget();
  const windowTarget = new EventTarget();
  const registrations = [];
  const addListener = element.addEventListener.bind(element);
  element.addEventListener = (type, handler, options) => {
    registrations.push({ type, options });
    addListener(type, handler, options);
  };

  const state = { enabled: true, selection: "", failing: false, copied: [], notify: null };
  const terminal = {
    modes: { mouseTrackingMode },
    options: { macOptionClickForcesSelection: forceOnMac },
    getSelection: () => state.selection,
    onSelectionChange: (handler) => {
      state.notify = handler;
      return { dispose: () => { state.notify = null; } };
    },
  };
  const copyOnSelect = createCopyOnSelect(terminal, element, {
    mac,
    windowTarget,
    isEnabled: () => state.enabled,
    writeText: async (text) => {
      if (state.failing) throw new Error("denied");
      state.copied.push(text);
    },
  });

  const fire = (target, type, init) => target.dispatchEvent(Object.assign(new Event(type), { button: 0 }, init));
  // xterm 的选区在 mouseup 冒泡到 window 之前就已经更新好了
  async function drag(text, init = {}, { changed = true } = {}) {
    fire(element, "mousedown", init);
    state.selection = text;
    if (changed) state.notify?.();
    fire(windowTarget, "mouseup", init);
    await new Promise(setImmediate);
  }
  return { state, copyOnSelect, element, registrations, drag };
}

describe("createCopyOnSelect", () => {
  it("松手时复制选中的文字，没选中就不动剪贴板", async () => {
    const { state, drag } = setup();
    await drag("10.0.0.5");
    await drag("");
    assert.deepEqual(state.copied, ["10.0.0.5"]);
  });

  it("再次拖选同一段时 xterm 不发变化事件，也要重新复制", async () => {
    const { state, drag } = setup();
    await drag("10.0.0.5");
    await drag("10.0.0.5", {}, { changed: false });
    assert.deepEqual(state.copied, ["10.0.0.5", "10.0.0.5"]);
  });

  it("在捕获阶段监听按下，xterm 拦住冒泡也收得到", () => {
    const { registrations } = setup();
    assert.deepEqual(registrations, [{ type: "mousedown", options: true }]);
  });

  it("鼠标模式下只有按住 Shift 才算选文字", async () => {
    const { state, drag } = setup({ mouseTrackingMode: "any" });
    await drag("查找留下的选区");
    assert.deepEqual(state.copied, []);
    await drag("强制选中的", { shiftKey: true });
    assert.deepEqual(state.copied, ["强制选中的"]);
  });

  it("Mac 的鼠标模式看 Option 和 xterm 选项，不看 Shift", async () => {
    const { state, drag } = setup({ mac: true, mouseTrackingMode: "any", forceOnMac: true });
    await drag("shift", { shiftKey: true });
    await drag("option", { altKey: true });
    assert.deepEqual(state.copied, ["option"]);
  });

  it("Mac 上 Ctrl+点按是右键，不覆盖剪贴板；别的系统不受影响", async () => {
    const onMac = setup({ mac: true });
    await onMac.drag("光标下的单词", { ctrlKey: true });
    assert.deepEqual(onMac.state.copied, []);

    const elsewhere = setup();
    await elsewhere.drag("word", { ctrlKey: true });
    assert.deepEqual(elsewhere.state.copied, ["word"]);
  });

  it("拖滚动条和按其他键都不会重复复制已有选区", async () => {
    const { state, element, drag } = setup();
    await drag("已有选区", { button: 2 });
    element.closest = (selector) => (selector === ".scrollbar" ? element : null);
    await drag("已有选区");
    assert.deepEqual(state.copied, []);
  });

  it("只有自动复制成功、且还是那段选区时，才把 Ctrl+C 让给中断", async () => {
    const { state, copyOnSelect, drag } = setup();
    assert.equal(copyOnSelect.hasCopiedSelection(), false);
    await drag("tail 的一行");
    assert.equal(copyOnSelect.hasCopiedSelection(), true);

    // 全选或查找换了选区：没有自动复制过，Ctrl+C 还是复制
    state.selection = "全部内容";
    state.notify();
    assert.equal(copyOnSelect.hasCopiedSelection(), false);

    await drag("又一行");
    state.enabled = false;
    assert.equal(copyOnSelect.hasCopiedSelection(), false);
  });

  it("写剪贴板失败不算已复制", async (context) => {
    context.mock.method(console, "warn", () => {});
    const { state, copyOnSelect, drag } = setup();
    state.failing = true;
    await drag("没写进去");
    assert.equal(copyOnSelect.hasCopiedSelection(), false);
  });

  it("关掉设置或销毁之后不再复制", async () => {
    const { state, copyOnSelect, drag } = setup();
    state.enabled = false;
    await drag("设置关着");
    state.enabled = true;
    copyOnSelect.dispose();
    await drag("已经销毁");
    assert.deepEqual(state.copied, []);
  });
});

describe("isMouseRightClick", () => {
  it("只认鼠标右键和 Mac 的 Ctrl+点按，键盘菜单键不算", () => {
    assert.equal(isMouseRightClick({ button: 2, ctrlKey: false }, false), true);
    assert.equal(isMouseRightClick({ button: 0, ctrlKey: true }, true), true);
    assert.equal(isMouseRightClick({ button: 0, ctrlKey: true }, false), false);
    assert.equal(isMouseRightClick({ button: 0, ctrlKey: false }, false), false);
    assert.equal(isMouseRightClick({ button: -1, ctrlKey: false }, true), false);
  });
});
