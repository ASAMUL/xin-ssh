// 文件列表右键菜单的骨架：右键落在哪儿，就只出现对那儿有意义的动作。
// 以前不管点在哪，都是「这一项的操作 + 当前目录的操作」一长串（16 项），点在文件上也有上传、新建、刷新，
// 点空白处也有对选中项的下载、删除。现在照 Finder / 资源管理器的习惯分开：
// 点在某一项上只给这一项（或这一批选中项）的操作，点空白处只给当前目录的操作。
// 只用于一项的动作（重命名、复制到、权限……）在多选时直接不出现，而不是灰着占一行。
// 组件拿这些动作名换成带文案、图标、回调的菜单项；这里只管「有哪些、怎么分组」，好测。

const DIRECTORY_ACTIONS = Object.freeze([
  ["uploadFiles", "uploadFolder", "paste"],
  ["newFolder", "newFile"],
  ["refresh"],
]);

const EXTRACT_ACTIONS = Object.freeze({
  gzip: ["extractGzip"],
  archive: ["extractToFolder", "extractHere"],
});

/**
 * @param {object} context
 * @param {{ isDirectory: boolean } | null} context.entry 右键落在的那一项；空白处为 null
 * @param {number} context.count 这次操作作用的项数（右键的那项在多选里时是选中数，否则是 1）
 * @param {"gzip" | "archive" | null} [context.archive] 单个压缩包能怎么解开
 * @returns {string[][]} 分组的动作名，组与组之间画分隔线
 */
export function fileContextMenuLayout({ entry, count, archive = null }) {
  if (!entry) return DIRECTORY_ACTIONS.map((group) => [...group]);
  if (count > 1) return [["download", "compress"], ["delete"]];

  const primary = entry.isDirectory ? ["open", "cdTerminal"] : ["edit", ...(EXTRACT_ACTIONS[archive] ?? [])];
  return [
    [...primary, "download"],
    ["rename", "copyTo", "moveTo", "compress"],
    ["copyPath", "changePermissions"],
    ["delete"],
  ];
}
