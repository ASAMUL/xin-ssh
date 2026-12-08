// 菜单长出来的样子全在这几个数上：开头是锚点上一滴圆、结尾不留裁剪，字比玻璃晚出来。
// 哪一条坏了，要么菜单从别的角冒出来，要么长满了还裁着一圈（投影永远出不来），要么字先于玻璃闪一下
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { GROWN, growFrame, growTimeline } from "../src/menu-grow-frame.ts";

const MENU = { width: 220, height: 180, radius: 20 };
const close = (actual: number, expected: number, epsilon = 1e-9) => assert.ok(Math.abs(actual - expected) < epsilon, `${actual} ≈ ${expected}`);

describe("growFrame", () => {
  it("开头是锚点上一滴圆：直径两个圆角", () => {
    const { clip } = growFrame({ t: 0, ...MENU, originX: 0, originY: 0 });
    assert.ok(clip);
    close(clip.left, 0);
    close(clip.top, 0);
    close(MENU.width - clip.left - clip.right, 40);
    close(MENU.height - clip.top - clip.bottom, 40);
    close(clip.radius, 20);
  });

  it("锚点在右下角就从右下角长", () => {
    const { clip } = growFrame({ t: 0, ...MENU, originX: MENU.width, originY: MENU.height });
    assert.ok(clip);
    close(clip.right, 0);
    close(clip.bottom, 0);
  });

  it("锚点在顶边正中就从正中往两边长", () => {
    const { clip } = growFrame({ t: 0.5, ...MENU, originX: MENU.width / 2, originY: 0 });
    assert.ok(clip);
    close(clip.left, clip.right);
    close(clip.top, 0);
  });

  it("长满就不再裁，样式全部复原", () => {
    assert.deepEqual(growFrame({ t: 1, ...MENU, originX: 0, originY: 0 }), GROWN);
    assert.equal(growFrame({ t: 1.02, ...MENU, originX: 0, originY: 0 }).clip, null);
  });

  it("越长越大，不会往回缩", () => {
    let previous = 0;
    for (let t = 0; t < 1; t += 0.05) {
      const { clip } = growFrame({ t, ...MENU, originX: 30, originY: 10 });
      assert.ok(clip);
      const area = (MENU.width - clip.left - clip.right) * (MENU.height - clip.top - clip.bottom);
      assert.ok(area >= previous, `t=${t}`);
      previous = area;
    }
  });

  it("玻璃先显出来，菜单项到三成才开始出现，出现前不模糊", () => {
    const early = growFrame({ t: 0.1, ...MENU, originX: 0, originY: 0 });
    assert.equal(early.glassOpacity, 1);
    assert.equal(early.contentOpacity, 0);
    assert.equal(early.contentBlur, 0);
    const middle = growFrame({ t: 0.5, ...MENU, originX: 0, originY: 0 });
    assert.ok(middle.contentOpacity > 0 && middle.contentOpacity < 1);
    assert.ok(middle.contentBlur > 0);
    assert.ok(middle.contentScale > 0.85 && middle.contentScale <= 1);
  });

  it("锚点超出菜单也不会裁出负的尺寸", () => {
    const { clip } = growFrame({ t: 0.3, ...MENU, originX: -50, originY: 999 });
    assert.ok(clip);
    for (const value of [clip.top, clip.right, clip.bottom, clip.left]) assert.ok(value >= -1e-9, String(value));
  });

  it("比圆滴还小、或还没量到尺寸的菜单不出 NaN", () => {
    const tiny = growFrame({ t: 0.4, width: 24, height: 18, radius: 20, originX: 0, originY: 0 });
    assert.ok(tiny.clip);
    for (const value of Object.values(tiny.clip)) assert.ok(Number.isFinite(value));
    assert.deepEqual(growFrame({ t: 0.4, width: 0, height: 0, radius: 20, originX: 0, originY: 0 }), GROWN);
  });
});

describe("growTimeline", () => {
  // 一条从 0 均匀走到 1 的进度：只看关键帧怎么排，不依赖具体弹簧
  const ramp = Array.from({ length: 41 }, (_, index) => index / 40);
  const geometry = { ...MENU, originX: 0, originY: 0 };

  it("第一帧是锚点上的圆滴，最后一帧长满（写成 inset(0) 才能和前面插值）", () => {
    const { glass } = growTimeline(ramp, 10, geometry);
    assert.equal(glass[0].offset, 0);
    assert.equal(glass[0].clipPath, "inset(0px 180px 140px 0px round 20px)");
    assert.equal(glass.at(-1)!.offset, 1);
    assert.equal(glass.at(-1)!.clipPath, "inset(0px 0px 0px 0px round 20px)");
    assert.equal(glass.at(-1)!.opacity, "1");
  });

  it("差不到 1.5px 就收尾：弹簧那条越走越慢的尾巴不播", () => {
    // 像弹簧一样指数逼近 1：最后一长段都只差零点几个像素
    const settling = Array.from({ length: 60 }, (_, index) => 1 - 0.85 ** index);
    const { duration, glass } = growTimeline(settling, 10, geometry);
    assert.ok(duration < (settling.length - 1) * 10, `${duration}`);
    assert.equal(duration, (glass.length - 1) * 10);
  });

  it("关键帧的 offset 从 0 到 1 递增，玻璃和菜单项一一对应", () => {
    const { glass, content } = growTimeline(ramp, 10, geometry);
    assert.equal(glass.length, content.length);
    for (let index = 1; index < glass.length; index += 1) {
      assert.ok((glass[index].offset as number) > (glass[index - 1].offset as number));
      assert.equal(glass[index].offset, content[index].offset);
    }
  });

  it("菜单项长满时不模糊、原大、不透明", () => {
    const { content } = growTimeline(ramp, 10, geometry);
    assert.deepEqual(
      { ...content.at(-1)!, offset: undefined },
      { offset: undefined, opacity: "1", scale: "1", filter: "blur(0px)" },
    );
  });

  it("菜单和圆滴一样小：没什么可长的，时长为 0", () => {
    const timeline = growTimeline(ramp, 10, { width: 40, height: 40, radius: 20, originX: 0, originY: 0 });
    assert.equal(timeline.duration, 0);
  });
});
