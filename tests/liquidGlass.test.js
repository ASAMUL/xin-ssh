// 高光图的倍率直接决定贴图像素数和缓存键：倍率档位一多，同尺寸的玻璃就各占一份缓存；
// 大玻璃一旦按 2× 生成，对话框改尺寸时每次都要编码几百万像素
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getSpecularDpr } from "../src/utils/liquidGlass.js";

const CAPSULE_AREA = 46 * 46;
const DIALOG_AREA = 900 * 640;

describe("getSpecularDpr", () => {
  it("控件尺寸的玻璃按 0.5 一档取整", () => {
    assert.equal(getSpecularDpr(CAPSULE_AREA, 1), 1);
    assert.equal(getSpecularDpr(CAPSULE_AREA, 1.25), 1.5);
    assert.equal(getSpecularDpr(CAPSULE_AREA, 1.5), 1.5);
    assert.equal(getSpecularDpr(CAPSULE_AREA, 1.75), 2);
  });

  it("封顶 2×、最低 1×", () => {
    assert.equal(getSpecularDpr(CAPSULE_AREA, 3), 2);
    assert.equal(getSpecularDpr(CAPSULE_AREA, 0.8), 1);
  });

  it("大玻璃在高分屏上也只按 1× 生成", () => {
    assert.equal(getSpecularDpr(DIALOG_AREA, 2), 1);
    assert.equal(getSpecularDpr(160_000, 2), 2);
    assert.equal(getSpecularDpr(160_001, 2), 1);
  });
});
