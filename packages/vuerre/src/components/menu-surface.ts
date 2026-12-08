import { animate } from "motion-v";
import { defineComponent, h, onBeforeUnmount, onMounted, ref } from "vue";
import { GLASS_THICK, attachLiquidGlass } from "../glass.ts";
import { growLiquidMenu } from "../menu-grow.ts";
import { menuPressScale, menuPull } from "../press-pose.ts";

// 菜单卡片里那层可滚动的视口，同时管这张卡片「活着」期间的几件事：玻璃、长出来、滑动的高亮块、按住时的弹性。
// 它渲染在 Reka 的菜单内容里，跟内容同生同灭（Reka 开菜单时挂上、关菜单的动画放完才卸下），
// 所以在这里挂、在这里拆，不用再盯 DOM。

// 高亮块从一行滑到下一行；跨过分隔线、小标题时 Reka 会有一瞬间谁都不高亮，晚一点再藏，
// 块就直接滑过那道缝，不会灭一下再亮（照 Glisse）
const PLATE_HIDE_DELAY_MS = 60;

function slidePlate(viewport: HTMLElement, plate: HTMLElement): () => void {
  let current: HTMLElement | null = null;
  let hideTimer = 0;

  // 有子菜单开着时，Reka 把高亮挪进子菜单，父菜单那一行只剩 data-state="open"：块留在它上面，看得出是从哪儿展开的
  const target = () =>
    viewport.querySelector<HTMLElement>(".liquid-menu-item[data-highlighted]")
    ?? viewport.querySelector<HTMLElement>(".liquid-menu-item[data-state='open']");

  const place = (row: HTMLElement) => {
    window.clearTimeout(hideTimer);
    if (row === current) return;
    const first = !current;
    current = row;
    plate.style.width = `${row.offsetWidth}px`;
    plate.style.height = `${row.offsetHeight}px`;
    // 第一次亮起就地出现、不从左上角滑过来；之后换行才滑
    if (first) plate.style.transition = "none";
    plate.style.translate = `${row.offsetLeft}px ${row.offsetTop}px`;
    plate.style.opacity = "1";
    if (first) {
      void plate.offsetWidth;
      plate.style.removeProperty("transition");
    }
  };

  const hide = () => {
    current = null;
    plate.style.opacity = "0";
  };

  const update = () => {
    const row = target();
    if (row) place(row);
    else {
      window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(hide, PLATE_HIDE_DELAY_MS);
    }
  };

  const observer = new MutationObserver(update);
  observer.observe(viewport, { subtree: true, attributes: true, attributeFilter: ["data-highlighted", "data-state"] });
  return () => {
    observer.disconnect();
    window.clearTimeout(hideTimer);
  };
}

// 按住菜单时整块微微鼓起、跟着指针被拽一点，松手弹回（照 Glisse）。按住拖到另一行松手就选中那一行，
// 这一步 Reka 自己就会：在别处按下、在某一行抬起，算点了那一行
const PRESS_SPRING = { type: "spring", visualDuration: 0.25, bounce: 0.3 } as const;
const FOLLOW_SPRING = { type: "spring", visualDuration: 0.12, bounce: 0 } as const;
const RELEASE_SPRING = { type: "spring", visualDuration: 0.35, bounce: 0.35 } as const;

function flexOnPress(card: HTMLElement): () => void {
  let pressed: { id: number; x: number; y: number } | null = null;
  let latest: PointerEvent | null = null;
  let frame = 0;

  const follow = () => {
    frame = 0;
    if (!pressed || !latest) return;
    animate(card, { x: menuPull(latest.clientX - pressed.x), y: menuPull(latest.clientY - pressed.y) }, FOLLOW_SPRING);
  };

  const move = (event: PointerEvent) => {
    if (event.pointerId !== pressed?.id) return;
    latest = event;
    if (!frame) frame = requestAnimationFrame(follow);
  };

  const release = (event?: Event) => {
    if (event instanceof PointerEvent && event.pointerId !== pressed?.id) return;
    pressed = null;
    latest = null;
    cancelAnimationFrame(frame);
    frame = 0;
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", release);
    window.removeEventListener("pointercancel", release);
    animate(card, { x: 0, y: 0, scale: 1 }, RELEASE_SPRING).then(() => {
      if (!pressed) card.style.removeProperty("transform");
    });
  };

  const down = (event: PointerEvent) => {
    if (!event.isPrimary || event.button !== 0 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    pressed = { id: event.pointerId, x: event.clientX, y: event.clientY };
    animate(card, { scale: menuPressScale(card.offsetWidth, card.offsetHeight) }, PRESS_SPRING);
    // 不抓指针（setPointerCapture）：抓了以后移动事件都落在卡片上，Reka 的菜单行收不到，拖过去就不高亮了
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
  };

  card.addEventListener("pointerdown", down, { passive: true });
  return () => {
    card.removeEventListener("pointerdown", down);
    if (pressed) release();
  };
}

export const MenuSurface = defineComponent({
  name: "LiquidMenuSurface",
  setup(_, { slots }) {
    const viewport = ref<HTMLElement | null>(null);
    const plate = ref<HTMLElement | null>(null);
    const teardown: (() => void)[] = [];

    onMounted(() => {
      const element = viewport.value;
      // 按类名找卡片而不是取父元素：Reka 在内容和插槽之间要是哪天多包一层，父元素就不是那块玻璃了
      const card = element?.closest<HTMLElement>(".liquid-menu-panel");
      if (!element || !card || !plate.value) return;
      teardown.push(
        attachLiquidGlass(card, GLASS_THICK),
        growLiquidMenu(card),
        slidePlate(element, plate.value),
        flexOnPress(card),
      );
    });

    onBeforeUnmount(() => {
      for (const undo of teardown.splice(0)) undo();
    });

    return () =>
      h("div", { ref: viewport, class: "liquid-menu-viewport" }, [
        h("span", { ref: plate, class: "liquid-menu-plate", "aria-hidden": "true" }),
        slots.default?.(),
      ]);
  },
});
