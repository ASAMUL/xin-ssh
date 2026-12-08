// 应用只从包的入口拿东西：入口少导出一个、或者导入时就去碰 DOM（测试和服务端渲染里没有 DOM），
// 应用要到运行时才炸。这里在 Node 里直接导入入口，顺带让 Node 把每个源文件的类型都擦一遍
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as vuerre from "../src/index.ts";
import { nuxtUiPreset } from "../src/nuxt-ui.ts";

describe("入口", () => {
  it("没有 DOM 也能导入", () => {
    assert.equal(typeof vuerre.vLiquidGlass, "object");
  });

  it("导出应用要用的全部 API", () => {
    for (const name of [
      "animateLiquidMenus",
      "attachLiquidGlass",
      "autoAttachLiquidGlass",
      "formatKbds",
      "growLiquidMenu",
      "measureBox",
      "prefersReducedMotion",
      "setLiquidGlassStrengthFor",
      "stretchIndicator",
      "trackLiquidGlassPointer",
      "trackLiquidGlassPress",
      "useLiquidLens",
    ] as const) {
      assert.equal(typeof vuerre[name], "function", name);
    }
    for (const name of ["vLiquidGlass", "vLiquidStretch", "GLASS_CLEAR", "GLASS_REGULAR", "GLASS_THICK", "LiquidMenu", "LiquidContextMenu"] as const) {
      assert.equal(typeof vuerre[name], "object", name);
    }
    assert.equal(typeof vuerre.supportsLiquidRefraction, "boolean");
    assert.equal(typeof vuerre.liquidIconKey, "symbol");
  });

  it("三档预设都是薄透镜，越厚越糊", () => {
    const { GLASS_CLEAR, GLASS_REGULAR, GLASS_THICK } = vuerre;
    for (const preset of [GLASS_CLEAR, GLASS_REGULAR, GLASS_THICK]) assert.equal(preset.lens, true);
    assert.ok(GLASS_CLEAR.blur! < GLASS_REGULAR.blur! && GLASS_REGULAR.blur! < GLASS_THICK.blur!);
  });
});

describe("Nuxt UI 预设", () => {
  it("弹出层都挂上玻璃类", () => {
    assert.match(nuxtUiPreset.dropdownMenu.slots.content, /\bliquid-menu\b/);
    assert.match(nuxtUiPreset.contextMenu.slots.content, /\bliquid-menu\b/);
    assert.equal(nuxtUiPreset.modal.slots.content, "liquid-sheet");
    assert.equal(nuxtUiPreset.tooltip.slots.content, "liquid-tooltip");
  });

  it("菜单行的类名都带 liquid- 前缀，不和应用自己的类撞名", () => {
    for (const value of Object.values(nuxtUiPreset.dropdownMenu.slots)) {
      for (const name of value.split(" ")) assert.ok(name.startsWith("liquid-"), name);
    }
  });
});
