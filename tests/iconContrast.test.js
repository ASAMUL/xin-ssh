// 深色下要提亮的系统标名单：名字写错或者标后来不打包了，提亮就悄悄失效，这里守住
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { DIM_ON_DARK_ICONS, isDimOnDark } from "../src/config/iconContrast.js";
import { DEVICON_NAMES } from "../src/config/osIcons.js";
import { SHELL_DEVICON_NAMES } from "../src/config/shellIcons.js";

describe("深色下太暗的系统标", () => {
  it("名单里的标都是真的会打包进来的 devicon", () => {
    const bundled = new Set([...DEVICON_NAMES, ...SHELL_DEVICON_NAMES].map((name) => `i-devicon-${name}`));
    for (const icon of DIM_ON_DARK_ICONS) assert.ok(bundled.has(icon), icon);
  });

  it("只挑出太暗的，颜色够亮的标不动", () => {
    assert.equal(isDimOnDark("i-devicon-debian"), true);
    assert.equal(isDimOnDark("i-devicon-ubuntu"), false);
    assert.equal(isDimOnDark(undefined), false);
  });
});
