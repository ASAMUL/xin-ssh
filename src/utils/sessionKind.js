// 本地终端和 SSH 会话共用一个标签列表。主机、SFTP、系统信息、端口转发只有 SSH 会话才有，
// 用到这些的地方都先问一句「是不是本地」，别去连一台不存在的主机
export const LOCAL_SESSION_KIND = "local";

export function isLocalSession(session) {
  return session?.kind === LOCAL_SESSION_KIND;
}
