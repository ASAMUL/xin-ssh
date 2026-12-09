// 标签右键「关闭其他会话 / 关闭全部会话」的规矩，纯函数，拿数据就能测（界面在 SessionTabs.vue）

// 还连着或正在连的：关掉会断开连接、中断正在跑的命令。断开的、出错的、等密码的关了不丢什么
const LIVE_STATUSES = new Set(["connected", "connecting"]);

export function isLiveSession(session) {
  return LIVE_STATUSES.has(session?.status);
}

// 要关哪些：正在关的跳过（已经在关了，再关一次只是等同一个结果），右键的那个留下（「关闭其他」）
export function bulkCloseTargets(sessions, keepId = null) {
  return sessions.filter((session) => !session.isClosing && session.id !== keepId);
}

// 这一批里有还连着的才问一句；全是断开的就直接关，问了也只是多点一下
export function needsBulkCloseConfirmation(targets) {
  return targets.some(isLiveSession);
}
