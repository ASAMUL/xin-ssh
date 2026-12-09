// 「关闭其他 / 全部会话」关哪些、要不要先问：关错一个就是断掉一台机器上正在跑的命令
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { bulkCloseTargets, isLiveSession, needsBulkCloseConfirmation } from "../src/utils/sessionBulkClose.js";

const sessions = [
  { id: "a", status: "connected" },
  { id: "b", status: "error" },
  { id: "c", status: "connecting", isClosing: true },
  { id: "d", status: "authRequired" },
];

describe("关哪些会话", () => {
  it("关闭全部：跳过已经在关的", () => {
    assert.deepEqual(bulkCloseTargets(sessions).map((session) => session.id), ["a", "b", "d"]);
  });

  it("关闭其他：右键的那个留下", () => {
    assert.deepEqual(bulkCloseTargets(sessions, "a").map((session) => session.id), ["b", "d"]);
  });
});

describe("要不要先问一句", () => {
  it("连着或正在连的算「活的」，断开、出错、等密码的不算", () => {
    assert.equal(isLiveSession({ status: "connected" }), true);
    assert.equal(isLiveSession({ status: "connecting" }), true);
    for (const status of ["error", "disconnected", "authRequired", "closed"]) {
      assert.equal(isLiveSession({ status }), false, status);
    }
  });

  it("这一批里有活的才问，全是断开的直接关", () => {
    assert.equal(needsBulkCloseConfirmation(bulkCloseTargets(sessions)), true);
    assert.equal(needsBulkCloseConfirmation(bulkCloseTargets(sessions, "a")), false);
    assert.equal(needsBulkCloseConfirmation([]), false);
  });
});
