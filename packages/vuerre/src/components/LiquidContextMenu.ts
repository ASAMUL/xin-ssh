import { defineComponent, h, type PropType } from "vue";
import { ContextMenuRoot, ContextMenuTrigger } from "reka-ui";
import { CONTEXT_KIT, MenuPanel } from "./menu-panel.ts";
import type { MenuEntries } from "./menu-entries.ts";

// 右键弹出的玻璃菜单。默认插槽放被右键的那块区域（as-child：区域自己就是触发器），
// 菜单从指针那一点的一滴玻璃长出来；触屏上长按也会弹。其余同 LiquidMenu
//
//   <LiquidContextMenu :items="items">
//     <div class="card">…</div>
//   </LiquidContextMenu>

const CONTENT_DEFAULTS = { collisionPadding: 8, loop: true };

export const LiquidContextMenu = defineComponent({
  name: "LiquidContextMenu",
  inheritAttrs: false,
  props: {
    items: { type: Array as PropType<MenuEntries>, default: () => [] },
    /** 交给 Reka 的 ContextMenuContent：alignOffset、onCloseAutoFocus…… */
    content: { type: Object as PropType<Record<string, unknown>>, default: undefined },
    modal: { type: Boolean, default: true },
    /** 关掉以后右键交还给浏览器 / 系统自己的菜单 */
    disabled: { type: Boolean, default: false },
  },
  emits: {
    "update:open": (_open: boolean) => true,
  },
  setup(props, { slots, attrs, emit }) {
    return () =>
      h(
        ContextMenuRoot,
        { modal: props.modal, "onUpdate:open": (open: boolean) => emit("update:open", open) },
        {
          default: () => [
            slots.default ? h(ContextMenuTrigger, { ...attrs, asChild: true, disabled: props.disabled }, () => slots.default?.()) : null,
            h(MenuPanel, { kit: CONTEXT_KIT, items: props.items, content: { ...CONTENT_DEFAULTS, ...props.content } }),
          ],
        },
      );
  },
});
