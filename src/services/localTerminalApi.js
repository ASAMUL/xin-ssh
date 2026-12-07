import { invoke } from "@tauri-apps/api/core";

// 本地终端走自己的一组命令：后端注册表和 SSH 终端分开，会话 id 互不相干
export function listLocalShells() {
  return invoke("list_local_shells");
}

export function startLocalTerminal(request) {
  return invoke("start_local_terminal", { request });
}

export function sendLocalTerminalInput(request) {
  return invoke("send_local_terminal_input", { request });
}

export function resizeLocalTerminal(request) {
  return invoke("resize_local_terminal", { request });
}

export function closeLocalTerminal(sessionId) {
  return invoke("close_local_terminal", { sessionId });
}
