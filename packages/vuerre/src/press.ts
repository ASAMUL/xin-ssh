import { animate } from "motion-v";
import { REST_POSE, pressPose } from "./press-pose.ts";

// 页面上所有可点的玻璃共用一套按压手感（形状怎么变见 press-pose.ts）。
// 不做成指令：玻璃按钮散在各处，很多是组件库的按钮组件，挨个挂容易漏；
// 文档上挂一个 pointerdown 做委托，按住的时候才去监听 move / up，平时没有任何开销
const PRESSABLE = ":is(button, a, [role='button']).liquid-glass";

// 用 Motion 的弹簧而不是 CSS 过渡：拖动时目标每帧都在变，弹簧带着当前速度追过去；
// CSS 过渡每换一次目标都从头开始，拖起来一顿一顿的。参数照 liquid-glass skill（约 320ms、阻尼 0.6，
// Motion 的 bounce = 1 - 阻尼比）。拖动时跟得更紧，不然手停了玻璃还在晃；松手软一点，看得出回弹
const PRESS_SPRING = { type: "spring", visualDuration: 0.32, bounce: 0.4 } as const;
const FOLLOW_SPRING = { type: "spring", visualDuration: 0.18, bounce: 0.15 } as const;
const RELEASE_SPRING = { type: "spring", visualDuration: 0.42, bounce: 0.45 } as const;

interface Pressed {
  element: HTMLElement;
  pointerId: number;
  startX: number;
  startY: number;
  width: number;
  height: number;
}

export function trackLiquidGlassPress(): () => void {
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let pressed: Pressed | null = null;
  let latest: PointerEvent | null = null;
  let frame = 0;

  function handlePointerDown(event: PointerEvent): void {
    if (event.button !== 0 || !event.isPrimary || reducedMotion.matches) return;
    const element = event.target instanceof Element ? event.target.closest<HTMLElement>(PRESSABLE) : null;
    if (!element || element.matches(":disabled, [aria-disabled='true']")) return;
    release();
    // 尺寸只在按下时量一次：拖动中每帧去读会逼浏览器重排，而按住期间玻璃的尺寸不会变
    pressed = {
      element,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      width: element.offsetWidth,
      height: element.offsetHeight,
    };
    animate(element, pressPose({ dx: 0, dy: 0, width: pressed.width, height: pressed.height }), PRESS_SPRING);
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    window.addEventListener("blur", release);
  }

  // 一帧最多追一次目标：高回报率鼠标一帧能来好几个 move，每个都新起一段弹簧没有意义
  function handlePointerMove(event: PointerEvent): void {
    if (!pressed || event.pointerId !== pressed.pointerId) return;
    latest = event;
    if (!frame) frame = requestAnimationFrame(follow);
  }

  function follow(): void {
    frame = 0;
    if (!pressed || !latest) return;
    const { element, startX, startY, width, height } = pressed;
    const pose = pressPose({ dx: latest.clientX - startX, dy: latest.clientY - startY, width, height });
    animate(element, pose, FOLLOW_SPRING);
  }

  function release(): void {
    if (!pressed) return;
    const { element } = pressed;
    pressed = null;
    latest = null;
    cancelAnimationFrame(frame);
    frame = 0;
    window.removeEventListener("pointermove", handlePointerMove);
    window.removeEventListener("pointerup", release);
    window.removeEventListener("pointercancel", release);
    window.removeEventListener("blur", release);
    // 停稳后摘掉内联 transform，元素回到样式表说了算；回弹途中又被按住时由新的那次接管，这里不去清
    animate(element, { ...REST_POSE }, RELEASE_SPRING).then(() => {
      if (pressed?.element !== element) element.style.removeProperty("transform");
    });
  }

  document.addEventListener("pointerdown", handlePointerDown, { passive: true });
  return () => {
    release();
    document.removeEventListener("pointerdown", handlePointerDown);
  };
}
