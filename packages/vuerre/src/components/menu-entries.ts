import type { Component } from "vue";

// 菜单的数据：组件只认这份描述，不认模板里的子组件——菜单项多半是按状态算出来的一张表（选中了几个、能不能粘贴），
// 写成数组比在模板里 v-if 一堆子组件好读。和 Nuxt UI 的 items 同一个形状，从 UDropdownMenu 换过来只改组件名和少数字段。

export interface MenuItem {
  label?: string;
  /** 字符串交给应用提供的图标渲染（见 icon.ts），也可以直接给一个组件 */
  icon?: string | Component;
  /** 快捷键提示，按键名写：["ctrl", "shift", "f"]；Mac 上显示成 ⌃⇧F，其他系统 Ctrl+Shift+F */
  kbds?: string[];
  /** 删除这类动作：字和图标是红的，高亮底还是同一层中性灰（整行红底像报错） */
  destructive?: boolean;
  disabled?: boolean;
  /** label：一行不能点的小标题；separator：组内的一条分隔线 */
  type?: "item" | "label" | "separator";
  /** 有子项就是子菜单 */
  children?: MenuEntries;
  onSelect?: (event: Event) => void;
}

/** 一组菜单项，或者几组（组和组之间自动画分隔线） */
export type MenuEntries = MenuItem[] | MenuItem[][];

export function menuGroups(entries: MenuEntries | undefined): MenuItem[][] {
  if (!entries?.length) return [];
  const groups = Array.isArray(entries[0]) ? (entries as MenuItem[][]) : [entries as MenuItem[]];
  // 按状态拼出来的组可能是空的（某组动作都不适用）：空组不渲染，不然会多出一条孤零零的分隔线
  return groups.filter((group) => group.length > 0);
}

// 像 macOS 的菜单：只要有一项带图标，所有可点的行都留出图标那一列，字从同一条线起
export function hasIcons(groups: MenuItem[][]): boolean {
  return groups.some((group) => group.some((item) => item.type !== "label" && item.type !== "separator" && item.icon != null));
}

const MAC_KEYS: Record<string, string> = {
  meta: "⌘",
  command: "⌘",
  ctrl: "⌃",
  control: "⌃",
  alt: "⌥",
  option: "⌥",
  shift: "⇧",
  enter: "↩",
  backspace: "⌫",
  delete: "⌦",
  escape: "⎋",
  tab: "⇥",
  arrowup: "↑",
  arrowdown: "↓",
  arrowleft: "←",
  arrowright: "→",
};

const OTHER_KEYS: Record<string, string> = {
  // 别的系统没有 Command 键，对应的就是 Ctrl
  meta: "Ctrl",
  command: "Ctrl",
  ctrl: "Ctrl",
  control: "Ctrl",
  alt: "Alt",
  option: "Alt",
  shift: "Shift",
  enter: "Enter",
  backspace: "Backspace",
  delete: "Del",
  escape: "Esc",
  tab: "Tab",
  arrowup: "↑",
  arrowdown: "↓",
  arrowleft: "←",
  arrowright: "→",
};

export const isApplePlatform = (): boolean =>
  typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);

// 快捷键写成系统菜单的样子：Mac 是连在一起的符号（⌃⇧F），其他系统用加号连（Ctrl+Shift+F）
export function formatKbds(keys: readonly string[], apple: boolean = isApplePlatform()): string {
  const names = apple ? MAC_KEYS : OTHER_KEYS;
  const shown = keys.map((key) => names[key.toLowerCase()] ?? (key.length === 1 ? key.toUpperCase() : key));
  return shown.join(apple ? "" : "+");
}
