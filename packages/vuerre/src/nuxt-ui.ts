// Nuxt UI v4 的预设：交给 @nuxt/ui/vite 插件的 ui 选项（或 app.config 的 ui），只挂类名、不改结构。
// 所有浮在内容上的弹出层统一换成液态玻璃材质（类定义在 styles/glass.css，
// 未分层规则会压过这些 slot 默认的 bg-default / ring / shadow 工具类）。
//
// 下拉菜单和右键菜单再统一一套行的尺寸（样式在 styles/nuxt-ui.css）：Nuxt UI 的 xs / sm / md 三档 size
// 行高、字号、图标大小各不一样，同一个应用里像三种菜单；这里只挂类名，
// 未分层的规则会压过 size 变体给的 p-1.5 / text-xs / size-4 这些工具类
const MENU_SLOTS = {
  content: "liquid-menu liquid-menu-panel",
  viewport: "liquid-menu-viewport",
  group: "liquid-menu-group",
  label: "liquid-menu-label",
  separator: "liquid-menu-separator",
  item: "liquid-menu-item",
  itemLeadingIcon: "liquid-menu-item-icon",
  itemTrailingIcon: "liquid-menu-item-trailing-icon",
};

// 用法：ui({ ui: { ...nuxtUiPreset, colors: { … } } })。只覆盖这几个组件的 slots，
// 应用要是自己也改这些组件，得自己把两份 slots 合起来
export const nuxtUiPreset = {
  dropdownMenu: { slots: MENU_SLOTS },
  contextMenu: { slots: MENU_SLOTS },
  popover: { slots: { content: "liquid-menu" } },
  select: { slots: { content: "liquid-menu" } },
  selectMenu: { slots: { content: "liquid-menu" } },
  tooltip: { slots: { content: "liquid-tooltip" } },
  toast: { slots: { root: "liquid-menu" } },
  modal: { slots: { content: "liquid-sheet", overlay: "liquid-scrim" } },
};
