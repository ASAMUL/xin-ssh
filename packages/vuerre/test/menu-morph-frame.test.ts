// 下拉菜单从按钮里变出来的样子全在这几个数上：开头和按钮严丝合缝、结尾和卡片严丝合缝，中间朝按钮那边歪，
// 关上冲过起点就收。哪一条坏了，要么一开就从按钮旁边跳出一块，要么落定那一下跳一截，要么关上拖着不走
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CLOSE_SPRING,
  OPEN_SPRING,
  canMorph,
  morphFrame,
  morphTimeline,
  springSamples,
  type MorphGeometry,
} from "../src/menu-morph-frame.ts";

const STEP = 1000 / 120;
// 右对齐、往下开：40px 的圆按钮落在 220×180 卡片的右上角（Glisse 的样子）
const CARD: MorphGeometry = {
  width: 220,
  height: 180,
  radius: 20,
  trigger: { left: 180, top: 0, width: 40, height: 40 },
  side: "bottom",
  hold: 1,
  content: { left: 0, top: 0 },
  specular: 0.8,
};
const close = (actual: number, expected: number, epsilon = 1e-6) =>
  assert.ok(Math.abs(actual - expected) < epsilon, `${actual} ≈ ${expected}`);

describe("morphFrame", () => {
  it("开头就是按钮：同一个位置、同样大，圆的，玻璃还没出来、按钮还在", () => {
    const { drop, glassOpacity, triggerOpacity, lean } = morphFrame(0, CARD);
    close(drop.left, 180);
    close(drop.top, 0);
    close(drop.width, 40);
    close(drop.height, 40);
    close(drop.corner, 20);
    close(glassOpacity, 0);
    close(triggerOpacity, 1);
    close(lean, 0);
  });

  it("结尾就是卡片：铺满、卡片的圆角、不歪，字到原大", () => {
    const { drop, lean, landed, content } = morphFrame(1, CARD);
    close(drop.left, 0);
    close(drop.top, 0);
    close(drop.width, 220);
    close(drop.height, 180);
    close(drop.corner, 20);
    close(drop.upper, 20);
    close(drop.lower, 20);
    close(lean, 0);
    close(landed, 1);
    close(content.scale, 1);
    close(content.x, 0);
    close(content.y, 0);
  });

  it("按钮在别的地方（被窗口边挤开）也是从按钮出发、落到卡片上", () => {
    const shifted = { ...CARD, trigger: { left: 150, top: 0, width: 40, height: 40 } };
    close(morphFrame(0, shifted).drop.left, 150);
    close(morphFrame(1, shifted).drop.left, 0);
  });

  it("右对齐往下掉朝右歪，左对齐反过来，往上升再反过来，正中不歪", () => {
    const at = 0.25;
    assert.ok(morphFrame(at, CARD).lean > 5);
    assert.ok(morphFrame(at, { ...CARD, hold: 0, trigger: { ...CARD.trigger, left: 0 } }).lean < -5);
    assert.ok(morphFrame(at, { ...CARD, side: "top", trigger: { ...CARD.trigger, top: 140 } }).lean < -5);
    close(morphFrame(at, { ...CARD, hold: 0.5, trigger: { ...CARD.trigger, left: 90 } }).lean, 0);
  });

  it("往下掉时靠按钮那头（上头）尖，往上升时下头尖", () => {
    const down = morphFrame(0.25, CARD).drop;
    assert.ok(down.upper > down.lower);
    const up = morphFrame(0.25, { ...CARD, side: "top", trigger: { ...CARD.trigger, top: 140 } }).drop;
    assert.ok(up.lower > up.upper);
  });

  it("往上升从按钮底边出发，一路不出卡片底", () => {
    const rising = { ...CARD, side: "top" as const, trigger: { ...CARD.trigger, top: 140 } };
    for (let t = 0; t <= 1; t += 0.05) {
      const { drop } = morphFrame(t, rising);
      assert.ok(drop.top + drop.height <= 180 + 1e-6, `t=${t} 出了卡片底`);
    }
    close(morphFrame(0, rising).drop.top, 140);
  });

  it("宽扁的按钮（图标加文字）开头也是按钮的样子，不先变成一个大圆", () => {
    const wide = { ...CARD, hold: 0, side: "top" as const, trigger: { left: 0, top: 156, width: 72, height: 24 } };
    const { drop } = morphFrame(0, wide);
    close(drop.width, 72);
    close(drop.height, 24);
    close(drop.corner, 12);
  });

  it("字比玻璃晚出来；关上时字比打开时淡得早", () => {
    close(morphFrame(0.2, CARD).content.opacity, 0);
    assert.ok(morphFrame(0.6, CARD).content.opacity > morphFrame(0.6, CARD, true).content.opacity);
  });

  it("按钮在头 8% 里淡掉，玻璃同时显出来", () => {
    const frame = morphFrame(0.04, CARD);
    close(frame.triggerOpacity + frame.glassOpacity, 1);
    close(morphFrame(0.08, CARD).triggerOpacity, 0);
  });
});

describe("canMorph", () => {
  it("按钮整个在卡片里才变", () => {
    assert.ok(canMorph(CARD));
    assert.ok(!canMorph({ ...CARD, trigger: { left: 0, top: -48, width: 40, height: 40 } }));
    assert.ok(!canMorph({ ...CARD, trigger: { left: 200, top: 0, width: 40, height: 40 } }));
    assert.ok(!canMorph({ ...CARD, trigger: { left: 0, top: 0, width: 0, height: 0 } }));
  });
});

describe("springSamples", () => {
  it("从起点出发、以终点收尾", () => {
    const samples = springSamples(OPEN_SPRING, 0, 1, STEP);
    assert.equal(samples[0], 0);
    assert.equal(samples.at(-1), 1);
  });

  it("关上的弹簧会冲过 0（所以一冲过就收得干脆）", () => {
    assert.ok(springSamples(CLOSE_SPRING, 1, 0, STEP).some((t) => t < 0));
  });

  it("从静止出发，冲过 0 的那一步和从哪儿出发无关", () => {
    const crossing = (from: number) => springSamples(CLOSE_SPRING, from, 0, STEP).findIndex((t) => t <= 0);
    assert.equal(crossing(0.4), crossing(1));
  });
});

describe("morphTimeline", () => {
  it("打开：从按钮开始，最后一帧铺满卡片、不歪，三百来毫秒落定", () => {
    const timeline = morphTimeline(springSamples(OPEN_SPRING, 0, 1, STEP), STEP, CARD, false);
    assert.equal(timeline.progress[0], 0);
    assert.equal(timeline.progress.at(-1), 1);
    assert.ok(timeline.duration > 150 && timeline.duration < 400, `${timeline.duration}ms`);
    const last = timeline.card.at(-1)!;
    assert.equal(last.offset, 1);
    assert.equal(last.clipPath, "inset(0px 0px 0px 0px round 20px 20px 20px 20px / 20px 20px 20px 20px)");
    assert.equal(last.rotate, "0deg");
    assert.equal(timeline.trigger.at(-1)!.opacity, "0");
    assert.equal(timeline.specular.at(-1)!.opacity, "0.8");
  });

  it("每部分关键帧一样多，裁剪的写法一帧到底（none 和 inset() 之间插不了值）", () => {
    const timeline = morphTimeline(springSamples(OPEN_SPRING, 0, 1, STEP), STEP, CARD, false);
    const count = timeline.progress.length;
    for (const part of [timeline.card, timeline.specular, timeline.drop, timeline.glyph, timeline.content, timeline.trigger]) {
      assert.equal(part.length, count);
    }
    for (const frame of timeline.card) assert.match(String(frame.clipPath), /^inset\(.+ round .+ \/ .+\)$/);
  });

  it("关上：最后一帧缩回按钮、玻璃看不见、按钮回来", () => {
    const timeline = morphTimeline(springSamples(CLOSE_SPRING, 1, 0, STEP), STEP, CARD, true);
    assert.equal(timeline.progress.at(-1), 0);
    assert.ok(timeline.progress.every((t) => t >= 0));
    assert.equal(timeline.card.at(-1)!.opacity, "0");
    assert.equal(timeline.trigger.at(-1)!.opacity, "1");
  });

  it("已经在起点就没什么可放：时长 0", () => {
    const timeline = morphTimeline([0], STEP, CARD, true);
    assert.equal(timeline.duration, 0);
    assert.equal(timeline.card.length, 1);
  });
});
