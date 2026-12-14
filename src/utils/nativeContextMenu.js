// 可编辑的地方不在这里强关：输入框的右键由 EditableContextMenu 接管（同一套玻璃菜单 +
// 剪切 / 复制 / 粘贴 / 全选）。万一某个可编辑元素没被接住（比如原生 <select>），
// 留一个系统菜单也比「右键什么都不弹」好。
export const EDITABLE_TARGETS = "input, textarea, select, [contenteditable]:not([contenteditable='false'])";

// WebView 自带的右键菜单里有「刷新」「返回」「打印」，误点「刷新」整个前端重载，所有会话跟着丢。
// 其余地方要么由 LiquidContextMenu（Vuerre，底下是 Reka 的右键菜单）接管，要么什么都不弹。
// 输入框那一条由 App.vue 里的 EditableContextMenu 处理，它挂在 window 的冒泡阶段。
// 挂在 window 的冒泡阶段：Reka 的菜单触发器要等一个微任务才 preventDefault，而浏览器在相邻两个监听器之间
// 会清空微任务，轮到这里时菜单开没开已经看得出来
export function suppressNativeContextMenu() {
  window.addEventListener("contextmenu", (event) => {
    if (event.defaultPrevented) return;
    if (event.target instanceof Element && event.target.closest(EDITABLE_TARGETS)) return;
    event.preventDefault();
  });
}
