// 按压形变的手感全靠这几个数：鼓起按尺寸收、拖动有上限、拉长时另一边缩回去。
// 哪一条坏了，要么大胶囊一按整条栏弹起来，要么按钮能被拖着满屏跑
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { REST_POSE, menuPressScale, menuPull, pressPose, pressScale } from "../src/press-pose.ts";

const close = (actual: number, expected: number, epsilon = 1e-9) => assert.ok(Math.abs(actual - expected) < epsilon, `${actual} ≈ ${expected}`);

describe("pressScale", () => {
  it("小按钮鼓 1.06 倍", () => {
    close(pressScale(46, 46), 1.06);
  });

  it("大胶囊每边最多多出 4px", () => {
    const width = 300;
    close((pressScale(width, 46) - 1) * width, 8);
  });
});

describe("pressPose", () => {
  it("刚按下时没有位移、两向同比鼓起", () => {
    const pose = pressPose({ dx: 0, dy: 0, width: 46, height: 46 });
    assert.equal(pose.x, 0);
    assert.equal(pose.y, 0);
    close(pose.scaleX, pressScale(46, 46));
    close(pose.scaleY, pressScale(46, 46));
  });

  it("横着拖：横向拉长、纵向缩回，跟着指针往同一边挪", () => {
    const pose = pressPose({ dx: 40, dy: 0, width: 46, height: 46 });
    const base = pressScale(46, 46);
    assert.ok(pose.scaleX > base);
    assert.ok(pose.scaleY < base);
    assert.ok(pose.x > 0);
    assert.equal(pose.y, 0);
  });

  it("拖多远都有上限：位移不过 14px、拉长不过 14%", () => {
    const pose = pressPose({ dx: -5000, dy: 5000, width: 200, height: 200 });
    assert.ok(Math.abs(pose.x) <= 14);
    assert.ok(Math.abs(pose.y) <= 14);
    const base = pressScale(200, 200);
    assert.ok(pose.scaleX <= base * 1.14 + 1e-9);
    assert.ok(pose.scaleY <= base * 1.14 + 1e-9);
  });

  it("还没量到尺寸（0×0）也不出 NaN", () => {
    const pose = pressPose({ dx: 10, dy: 10, width: 0, height: 0 });
    for (const value of Object.values(pose)) assert.ok(Number.isFinite(value));
  });

  it("松手的目标就是原样", () => {
    assert.deepEqual({ ...REST_POSE }, { x: 0, y: 0, scaleX: 1, scaleY: 1 });
  });
});

describe("menuPull", () => {
  it("往哪边拖就往哪边挪，越拖越拽不动，最多 7px", () => {
    assert.ok(menuPull(20) > 0 && menuPull(-20) < 0);
    close(menuPull(-20), -menuPull(20));
    assert.ok(menuPull(40) - menuPull(20) < menuPull(20));
    assert.ok(menuPull(10_000) <= 7);
    assert.equal(menuPull(0), 0);
  });
});

describe("menuPressScale", () => {
  it("长边多出 5px，小菜单按 200px 算", () => {
    close((menuPressScale(400, 300) - 1) * 400, 5);
    close(menuPressScale(120, 80), 1 + 5 / 200);
  });
});
