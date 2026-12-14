// 右键菜单对「能输入的地方」要做的几件事，统一成一套操作：
//   { canEdit, hasSelection, hasText, canCopy }  打开菜单那一刻的状态，决定哪些项能点
//   focus / undo / redo / selectAll / selectedText / insert
// 普通输入框的做法在这里；代码编辑器有自己的撤销历史和选区，由它自己登记一份（registerEditable）。
const registered = new WeakMap();

// 元素被移除后 WeakMap 自己会放手，不需要注销
export function registerEditable(element, editable) {
  registered.set(element, editable);
}

// 认不出的（原生 <select>、没登记过的 contenteditable）返回 null，把右键留给系统菜单
export function resolveEditable(element) {
  if (registered.has(element)) return registered.get(element);
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) return textControl(element);
  return null;
}

function textControl(element) {
  const focus = () => element.focus({ preventScroll: true });
  // 走 execCommand 而不是直接改 value：这样会触发 input 事件，v-model 跟得上，
  // 也和亲手打字进同一条撤销历史。它只对有焦点的元素起作用，所以每次先把焦点要回来
  const run = (command, text) => {
    focus();
    document.execCommand(command, false, text);
  };

  return {
    read: () => ({
      canEdit: !element.readOnly && !element.disabled,
      hasSelection: Boolean(selectedText(element)),
      hasText: element.value.length > 0,
      // 浏览器不让复制密码框里的内容，菜单也别摆一个点了没反应的「复制」
      canCopy: element.type !== "password",
    }),
    focus,
    undo: () => run("undo"),
    redo: () => run("redo"),
    selectAll: () => {
      focus();
      element.select();
    },
    selectedText: () => selectedText(element),
    insert: (text) => (text ? run("insertText", text) : run("delete")),
  };
}

// type=number / email 这类输入框不给 selectionStart，退回去问页面当前选中了什么
function selectedText(element) {
  if (element.selectionStart === null) {
    return document.activeElement === element ? String(window.getSelection()) : "";
  }
  return element.value.slice(element.selectionStart, element.selectionEnd);
}
