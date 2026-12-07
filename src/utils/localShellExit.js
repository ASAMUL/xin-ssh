// 本地 shell 退出后标签怎么处理，照 Windows Terminal 的「正常退出才关」：
//   close：退出码 0（敲了 exit、Ctrl+D），用户就是想关，直接关标签
//   notice：非 0 或拿不到退出码，多半是出错或被杀，留着标签给人看最后的输出，提示退出码
//   none：标签是用户自己关的（client），不用再做什么
export function localShellExitOutcome({ reason, exitCode } = {}) {
  if (reason !== "exited") return { action: "none" };
  if (exitCode === 0) return { action: "close" };
  return { action: "notice", code: Number.isInteger(exitCode) ? exitCode : null };
}
