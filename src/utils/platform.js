// 单元测试在 Node 里跑，没有 WebView 的 navigator，所以要容得下它不存在
export const isMac = /Mac/i.test(globalThis.navigator?.platform ?? "");
