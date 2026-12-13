import { isMac } from "./platform.js";

// 选中自动复制：松开左键时，把这次拖选（或双击、三击）出来的文字写进剪贴板。
//
// 不靠 xterm 的 onSelectionChange 判断「有没有新选区」：再次拖选同一段文字时起止没变，它不会触发，
// 用户以为又复制了一次，粘出来的却是别处的内容。所以只看这次按下是不是在选文字、松手时有没有选区。
export function createCopyOnSelect(terminal, element, {
  isEnabled,
  writeText,
  mac = isMac,
  windowTarget = window,
}) {
  let isSelecting = false;
  let copiedText = null;

  function handleMouseDown(event) {
    isSelecting = startsSelection(terminal, event, mac);
  }

  async function handleMouseUp(event) {
    if (event.button !== 0 || !isSelecting) return;
    isSelecting = false;
    const text = isEnabled() ? terminal.getSelection() : "";
    if (!text) return;
    try {
      await writeText(text);
      copiedText = text;
    } catch (error) {
      console.warn("[Xin SSH] copy on select failed", error);
    }
  }

  // 按住 Shift 在 tmux / vim 里强制选字时，xterm 会拦住 mousedown 的冒泡，只有捕获阶段收得到
  element.addEventListener("mousedown", handleMouseDown, true);
  // 挂在 window 上，拖出终端边缘再松手也算数
  windowTarget.addEventListener("mouseup", handleMouseUp);
  // 换了选区（比如查找跳到下一处、菜单里全选），之前那次复制就不能再算在它头上
  const selectionListener = terminal.onSelectionChange(() => { copiedText = null; });

  return {
    // 眼前这段选区是不是已经自动复制过了。写剪贴板失败不算，这时 Ctrl+C 还得能手动复制
    hasCopiedSelection: () => isEnabled() && copiedText !== null && terminal.getSelection() === copiedText,
    dispose() {
      element.removeEventListener("mousedown", handleMouseDown, true);
      windowTarget.removeEventListener("mouseup", handleMouseUp);
      selectionListener.dispose();
    },
  };
}

// 这次按下会不会开始选文字，规则和 xterm 的 SelectionService 保持一致
function startsSelection(terminal, event, mac) {
  if (event.button !== 0) return false;
  // Mac 上 Ctrl+点按就是右键，xterm 会顺手选中光标下的单词；那不是用户在选字，不能盖掉剪贴板
  if (mac && event.ctrlKey) return false;
  // 拖滚动条时原来的选区还在，不该再复制一遍
  if (event.target?.closest?.(".scrollbar")) return false;
  if (terminal.modes.mouseTrackingMode === "none") return true;
  // 程序开了鼠标模式时点击归它，只有强制选择的组合键才是在选文字
  return mac
    ? Boolean(event.altKey && terminal.options.macOptionClickForcesSelection)
    : event.shiftKey;
}
