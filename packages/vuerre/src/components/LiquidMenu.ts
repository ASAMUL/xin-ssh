import { defineComponent, h, type PropType } from "vue";
import { DropdownMenuRoot, DropdownMenuTrigger } from "reka-ui";
import { DROPDOWN_KIT, MenuPanel } from "./menu-panel.ts";
import type { MenuEntries } from "./menu-entries.ts";

// 点按钮弹出的玻璃菜单。默认插槽放触发按钮（as-child：按钮自己就是触发器，不多包一层），
// 菜单像 iOS 那样盖在按钮上，从按钮里变出来（menu-morph.ts）。键盘、焦点、点外面关、子菜单、碰到窗口边翻面，都交给 Reka
//
//   <LiquidMenu :items="items" :content="{ align: 'end' }">
//     <button class="liquid-glass">⋯</button>
//   </LiquidMenu>

// 和 Nuxt UI 的下拉菜单同一套默认：往下开、离按钮 8px、离窗口边至少 8px；方向键到头绕回第一行（像系统菜单）。
// 从按钮里变出来时卡片盖住按钮，离按钮的那 8px 由面板换成负的按钮高度；减少动态效果时不变形，还是这 8px
const CONTENT_DEFAULTS = { side: "bottom", sideOffset: 8, collisionPadding: 8, loop: true };

// 变形是上下方向的（往下掉、往上升）；往左右开的菜单，或者自己定了离按钮多远的，就不盖住按钮，照常长出来
function morphable(content: Record<string, unknown> | undefined): boolean {
  const side = content?.side ?? CONTENT_DEFAULTS.side;
  return (side === "bottom" || side === "top") && content?.sideOffset === undefined;
}

export const LiquidMenu = defineComponent({
  name: "LiquidMenu",
  inheritAttrs: false,
  props: {
    items: { type: Array as PropType<MenuEntries>, default: () => [] },
    /** 交给 Reka 的 DropdownMenuContent：side、align、sideOffset、onCloseAutoFocus…… */
    content: { type: Object as PropType<Record<string, unknown>>, default: undefined },
    // 不传就由菜单自己管开关；要从外面控制就 v-model:open
    open: { type: Boolean, default: undefined },
    defaultOpen: { type: Boolean, default: false },
    modal: { type: Boolean, default: true },
    disabled: { type: Boolean, default: false },
    /** 从按钮里变出来（默认）；false 就开在按钮下面、从挨着按钮的那条边长出来 */
    morph: { type: Boolean, default: true },
  },
  emits: {
    "update:open": (_open: boolean) => true,
  },
  setup(props, { slots, attrs, emit }) {
    return () =>
      h(
        DropdownMenuRoot,
        {
          open: props.open,
          defaultOpen: props.defaultOpen,
          modal: props.modal,
          "onUpdate:open": (open: boolean) => emit("update:open", open),
        },
        {
          default: ({ open }: { open: boolean }) => [
            // class、style 这些落在触发按钮上（菜单本体在 portal 里，挂不到这儿）
            slots.default
              ? h(DropdownMenuTrigger, { ...attrs, asChild: true, disabled: props.disabled }, () => slots.default?.({ open }))
              : null,
            h(MenuPanel, {
              kit: DROPDOWN_KIT,
              items: props.items,
              content: { ...CONTENT_DEFAULTS, ...props.content },
              morph: props.morph && morphable(props.content),
            }),
          ],
        },
      );
  },
});
