// 菜单数据怎么变成一组组的行、快捷键怎么写：分组错了会多出孤零零的分隔线，
// 图标列判断错了字就对不齐，快捷键写错了 Windows 上会出现一排 Mac 符号
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatKbds, hasIcons, menuGroups } from "../src/components/menu-entries.ts";

describe("menuGroups", () => {
  it("一维数组是一组", () => {
    const items = [{ label: "复制" }, { label: "粘贴" }];
    assert.deepEqual(menuGroups(items), [items]);
  });

  it("二维数组原样分组，空组去掉", () => {
    const first = [{ label: "复制" }];
    const second = [{ label: "删除", destructive: true }];
    assert.deepEqual(menuGroups([first, [], second]), [first, second]);
  });

  it("没有菜单项就没有组", () => {
    assert.deepEqual(menuGroups([]), []);
    assert.deepEqual(menuGroups(undefined), []);
  });
});

describe("hasIcons", () => {
  it("有一项带图标就留出图标列", () => {
    assert.equal(hasIcons([[{ label: "复制" }], [{ label: "删除", icon: "i-lucide-trash" }]]), true);
  });

  it("小标题、分隔线上的图标不算", () => {
    assert.equal(hasIcons([[{ type: "label", label: "分组", icon: "i-lucide-folder" }, { label: "复制" }]]), false);
  });
});

describe("formatKbds", () => {
  it("Mac 上连成符号", () => {
    assert.equal(formatKbds(["ctrl", "shift", "f"], true), "⌃⇧F");
    assert.equal(formatKbds(["meta", "c"], true), "⌘C");
  });

  it("其他系统用加号连，Command 对应 Ctrl", () => {
    assert.equal(formatKbds(["ctrl", "shift", "f"], false), "Ctrl+Shift+F");
    assert.equal(formatKbds(["meta", "v"], false), "Ctrl+V");
  });

  it("不认识的长键名原样保留，单个字母大写", () => {
    assert.equal(formatKbds(["F5"], false), "F5");
    assert.equal(formatKbds(["alt", "x"], false), "Alt+X");
  });
});
