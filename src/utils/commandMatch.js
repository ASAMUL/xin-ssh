// 命令联想里和终端、存储都无关的两步：从历史里挑哪一条、采纳时往服务器发什么。

// 终端里退格键发的字符
const BACKSPACE = "\x7f";

// sources 按优先级排：这台服务器敲过的 → 别的服务器敲过的 → 命令片段；每份都是「最近用过的在前」。
// 忽略大小写时也先按原样找一遍：大小写完全对得上的，总比只是字母相同的更像用户要的那条
export function findCommand(sources, input, { ignoreCase = false } = {}) {
  if (!input) return null;
  const lists = sources.filter(Boolean);
  const search = (matches) => {
    for (const commands of lists) {
      const found = commands.find((command) => command.length > input.length && matches(command));
      if (found) return found;
    }
    return null;
  };

  const exact = search((command) => command.startsWith(input));
  if (exact || !ignoreCase) return exact;
  const needle = input.toLowerCase();
  return search((command) => command.slice(0, input.length).toLowerCase() === needle);
}

// 把已经敲的 input 变成 command 要发的按键。大小写对得上时就是剩下那截；
// 对不上时先退格删到第一个不一样的字符再重打——Linux 的路径和命令分大小写，
// 直接接在后面会拼出 cd documents/Work 这种谁也没敲过的命令
export function completionKeys(input, command) {
  let kept = 0;
  while (kept < input.length && input[kept] === command[kept]) kept += 1;
  return BACKSPACE.repeat([...input.slice(kept)].length) + command.slice(kept);
}
