import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { completionKeys, findCommand } from "../src/utils/commandMatch.js";

describe("findCommand", () => {
  const profile = ["git status", "cd Documents/Work"];
  const global = ["git stash", "docker ps"];

  it("按来源的先后找，前一个来源有就不看后面的", () => {
    assert.equal(findCommand([profile, global], "git sta"), "git status");
    assert.equal(findCommand([null, global], "git sta"), "git stash");
    assert.equal(findCommand([profile, global], "docker"), "docker ps");
  });

  it("已经敲完整条时不再提示", () => {
    assert.equal(findCommand([["ls"]], "ls"), null);
    assert.equal(findCommand([["ls"]], ""), null);
  });

  it("默认区分大小写，打开忽略大小写才放宽", () => {
    assert.equal(findCommand([profile], "cd doc"), null);
    assert.equal(findCommand([profile], "cd doc", { ignoreCase: true }), "cd Documents/Work");
  });

  it("忽略大小写时，大小写完全一致的仍然优先", () => {
    assert.equal(findCommand([["CD Desktop"], ["cd docs"]], "cd d", { ignoreCase: true }), "cd docs");
  });
});

describe("completionKeys", () => {
  // 按终端的规则回放按键，看最后留在命令行上的是什么
  const replay = (input, keys) => [...keys].reduce(
    (line, key) => (key === "\x7f" ? [...line].slice(0, -1).join("") : line + key),
    input,
  );

  it("大小写一致时只补剩下那截，不多发退格", () => {
    assert.equal(completionKeys("git st", "git status"), "atus");
  });

  it("大小写不一致时改成记录里的写法", () => {
    const keys = completionKeys("cd doc", "cd Documents/Work");
    assert.equal(replay("cd doc", keys), "cd Documents/Work");
    assert.equal(keys.startsWith("\x7f\x7f\x7fD"), true);
    assert.equal(replay("Git st", completionKeys("Git st", "git status")), "git status");
  });

  it("退格按字符数算，不按 UTF-16 长度", () => {
    const keys = completionKeys("echo A😀中", "echo a😀中文");
    assert.equal(replay("echo A😀中", keys), "echo a😀中文");
  });
});
