import { defineComponent, h, type Component, type PropType, type VNodeChild } from "vue";
import {
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuPortal,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  injectDropdownMenuRootContext,
} from "reka-ui";
import { prefersReducedMotion } from "../lens.ts";
import { useIconRenderer } from "./icon.ts";
import { MenuSurface } from "./menu-surface.ts";
import { formatKbds, hasIcons, menuGroups, type MenuEntries, type MenuItem } from "./menu-entries.ts";

// 下拉菜单和右键菜单长得一样、行为也一样，只是 Reka 给的是两套组件（各自的上下文不通用）。
// 把一套打包成 kit，面板按 kit 画，两种菜单共用这一份（Nuxt UI 也是这么做的）
export interface MenuKit {
  Portal: Component;
  Content: Component;
  SubContent: Component;
  Group: Component;
  Item: Component;
  Label: Component;
  Separator: Component;
  Sub: Component;
  SubTrigger: Component;
}

export const DROPDOWN_KIT: MenuKit = {
  Portal: DropdownMenuPortal,
  Content: DropdownMenuContent,
  SubContent: DropdownMenuSubContent,
  Group: DropdownMenuGroup,
  Item: DropdownMenuItem,
  Label: DropdownMenuLabel,
  Separator: DropdownMenuSeparator,
  Sub: DropdownMenuSub,
  SubTrigger: DropdownMenuSubTrigger,
};

export const CONTEXT_KIT: MenuKit = {
  Portal: ContextMenuPortal,
  Content: ContextMenuContent,
  SubContent: ContextMenuSubContent,
  Group: ContextMenuGroup,
  Item: ContextMenuItem,
  Label: ContextMenuLabel,
  Separator: ContextMenuSeparator,
  Sub: ContextMenuSub,
  SubTrigger: ContextMenuSubTrigger,
};

// 子菜单贴着父菜单那一行展开：往外让出一点，再往上提 6px（父菜单四周的内边距），两边第一行的字才对齐
const SUB_CONTENT = { sideOffset: 6, alignOffset: -6, collisionPadding: 8 };

// 子菜单那一行尾巴上的箭头。自己画一个，不指望应用的图标库里有
const chevron = () =>
  h(
    "svg",
    { class: "liquid-menu-item-trailing-icon", viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true" },
    [h("path", { d: "M6 3.5 10.5 8 6 12.5", stroke: "currentColor", "stroke-width": "1.6", "stroke-linecap": "round", "stroke-linejoin": "round" })],
  );

export const MenuPanel: Component = defineComponent({
  name: "LiquidMenuPanel",
  props: {
    kit: { type: Object as PropType<MenuKit>, required: true },
    items: { type: Array as PropType<MenuEntries>, default: () => [] },
    /** 交给 Reka 内容组件的属性（side、align、sideOffset、onCloseAutoFocus……） */
    content: { type: Object as PropType<Record<string, unknown>>, default: () => ({}) },
    sub: { type: Boolean, default: false },
    /** 从下拉菜单的触发按钮里变出来：卡片盖在按钮上打开（只给 LiquidMenu 的第一层） */
    morph: { type: Boolean, default: false },
  },
  setup(props) {
    const renderIcon = useIconRenderer();
    const dropdown = props.morph ? injectDropdownMenuRootContext(null) : null;
    // 盖住按钮要往回退的距离：打开那一刻量按钮的高度。关的时候不重量——
    // 倒放期间卡片还在，这时把偏移改回去，Reka 会把它挪回按钮下面，变回去的那一滴就对不上按钮了
    let overlap = 0;

    const row = (item: MenuItem, iconColumn: boolean, submenu: boolean): VNodeChild[] => [
      iconColumn ? h("span", { class: "liquid-menu-item-icon", "aria-hidden": "true" }, item.icon ? [renderIcon(item.icon)] : []) : null,
      h("span", { class: "liquid-menu-item-label" }, item.label),
      item.kbds?.length ? h("span", { class: "liquid-menu-kbds" }, formatKbds(item.kbds)) : null,
      submenu ? chevron() : null,
    ];

    const entry = (item: MenuItem, index: number, iconColumn: boolean): VNodeChild => {
      const { kit } = props;
      if (item.type === "separator") return h(kit.Separator, { key: index, class: "liquid-menu-separator" });
      if (item.type === "label") return h(kit.Label, { key: index, class: "liquid-menu-label" }, () => item.label);
      const shared = {
        class: "liquid-menu-item",
        disabled: item.disabled,
        // 打字找行用它；没有的话 Reka 读整行的字，会把快捷键提示也算进去
        textValue: item.label,
        "data-destructive": item.destructive ? "" : undefined,
      };
      if (item.children) {
        return h(kit.Sub, { key: index }, () => [
          h(kit.SubTrigger, shared, () => row(item, iconColumn, true)),
          h(MenuPanel, { kit, items: item.children, content: SUB_CONTENT, sub: true }),
        ]);
      }
      return h(kit.Item, { ...shared, key: index, onSelect: (event: Event) => item.onSelect?.(event) }, () =>
        row(item, iconColumn, false),
      );
    };

    return () => {
      const { kit } = props;
      const groups = menuGroups(props.items);
      const iconColumn = hasIcons(groups);
      const Content = props.sub ? kit.SubContent : kit.Content;
      // 减少动态效果时不变形，菜单照常开在按钮下面（content 里给的 sideOffset）
      const morph = Boolean(dropdown) && !prefersReducedMotion();
      let content = props.content;
      if (morph && dropdown) {
        if (dropdown.open.value) overlap = -(dropdown.triggerElement.value?.offsetHeight ?? 0);
        // 往下开时卡片顶边退到按钮顶边；Reka 翻到上面时同一个偏移让卡片底边落在按钮底边
        content = { ...content, sideOffset: overlap };
      }
      return h(kit.Portal, null, () =>
        h(Content, { ...content, class: "liquid-menu liquid-menu-panel" }, () =>
          h(MenuSurface, { morph }, () =>
            groups.map((group, groupIndex) =>
              h(kit.Group, { key: groupIndex, class: "liquid-menu-group" }, () =>
                group.map((item, index) => entry(item, index, iconColumn)),
              ),
            ),
          ),
        ),
      );
    };
  },
});
