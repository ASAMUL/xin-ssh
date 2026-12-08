import { growLiquidMenu } from "./menu-grow.ts";
import {
  CLOSE_SPRING,
  OPEN_SPRING,
  canMorph,
  morphTimeline,
  springSamples,
  type MorphGeometry,
  type MorphTimeline,
} from "./menu-morph-frame.ts";
import { whenPlaced } from "./menu-placement.ts";

// 下拉菜单从触发按钮里变出来（每一帧长什么样见 menu-morph-frame.ts）。
// 和右键菜单的 menu-grow 一个路子：卡片按长满的尺寸摆好，用 clip-path 裁出这一帧的那一滴，
// 整段弹簧开场一次算成关键帧交给浏览器播。多出来的几样：按钮淡出（卡片盖在它上面，透过玻璃看得见），
// 按钮图标的副本跟着这一滴走，这一滴自己的边，还有关上时原路倒放。

// 关键帧的采样步长：120Hz 屏上相邻两帧之间也有一个采样点
const STEP_MS = 1000 / 120;
// 关上那段多留两步再让 Reka 卸载：CSS 动画和 Web Animations 不一定同一帧起步，别让最后一两帧被截掉
const LEAVE_MARGIN_STEPS = 2;

export interface MorphParts {
  /** 跟着这一滴变形、画它那一圈边的空元素（卡片的直接子元素） */
  drop: HTMLElement;
  /** 放按钮图标副本的元素（卡片的直接子元素） */
  glyph: HTMLElement;
  /** 菜单项那一层 */
  content: HTMLElement;
}

// 关上的时长只和弹簧有关：从静止出发的线性弹簧，冲过 0 的时刻和从哪儿出发无关。算一次
let leaveMs: number | null = null;

function leaveDuration(): number {
  if (leaveMs === null) {
    const steps = springSamples(CLOSE_SPRING, 1, 0, STEP_MS).findIndex((t) => t <= 0);
    leaveMs = (steps + LEAVE_MARGIN_STEPS) * STEP_MS;
  }
  return leaveMs;
}

const prefersReducedMotion = () =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

// 卡片和按钮对齐的那条边。Reka（floating-ui）的 start / end 跟着文字方向走，从右往左排时 end 是左边
function holdOf(card: HTMLElement): number {
  const rtl = getComputedStyle(card).direction === "rtl";
  if (card.dataset.align === "start") return rtl ? 1 : 0;
  if (card.dataset.align === "end") return rtl ? 0 : 1;
  return 0.5;
}

function measure(card: HTMLElement, trigger: HTMLElement, content: HTMLElement): MorphGeometry {
  // 用 getBoundingClientRect 不用 offsetWidth：裁剪按卡片自己的 CSS 像素算，取整差的半像素会让落定那一帧跳一下。
  // 这时卡片还没被转、没被按住，量出来的就是它本来的框
  const box = card.getBoundingClientRect();
  const at = trigger.getBoundingClientRect();
  return {
    width: box.width,
    height: box.height,
    radius: parseFloat(getComputedStyle(card).borderTopLeftRadius) || 0,
    trigger: { left: at.left - box.left, top: at.top - box.top, width: at.width, height: at.height },
    side: card.dataset.side === "top" ? "top" : "bottom",
    hold: holdOf(card),
    content: { left: content.offsetLeft, top: content.offsetTop },
    specular: parseFloat(getComputedStyle(card, "::after").opacity) || 0,
  };
}

// 按钮图标的副本，摆在它在按钮里的原位：图标不一定在按钮正中（状态栏那种图标加文字的按钮）
function copyIcon(trigger: HTMLElement, glyph: HTMLElement): void {
  const icon = trigger.querySelector("svg");
  if (!icon) return;
  const at = trigger.getBoundingClientRect();
  const size = icon.getBoundingClientRect();
  const copy = icon.cloneNode(true) as SVGElement;
  copy.removeAttribute("id");
  Object.assign(copy.style, {
    position: "absolute",
    left: `${size.left - at.left}px`,
    top: `${size.top - at.top}px`,
    width: `${size.width}px`,
    height: `${size.height}px`,
  });
  glyph.style.width = `${at.width}px`;
  glyph.style.height = `${at.height}px`;
  glyph.style.color = getComputedStyle(trigger).color;
  glyph.replaceChildren(copy);
}

/**
 * 让一张刚挂上的下拉菜单从它的触发按钮里变出来，关上时变回去；返回收拾的函数（菜单卸载时调）。
 * 卡片要盖在按钮上（按钮整个落在卡片里），盖不住（比如被窗口边挤开了）就退回普通的从锚点长出来。
 * 减少动态效果时什么都不做。
 */
export function morphLiquidMenu(card: HTMLElement, trigger: HTMLElement, parts: MorphParts): () => void {
  if (prefersReducedMotion()) return () => {};
  // 一挂上就先整块裁掉：定位前不知道按钮在卡片哪儿，露出来哪怕一帧都是一整张菜单闪一下
  card.style.clipPath = "inset(50%)";
  let geometry: MorphGeometry | null = null;
  let timeline: MorphTimeline | null = null;
  let animations: Animation[] = [];
  let hideTrigger: Animation | null = null;
  let leaving = false;
  let observer: MutationObserver | null = null;
  let fallback: (() => void) | null = null;

  // 现在弹簧走到哪了：中途反向（开到一半关上、关到一半又打开）从这里接着走，不跳
  const progressNow = (): number => {
    const running = animations[0];
    if (!timeline || !running) return leaving ? 0 : 1;
    const time = typeof running.currentTime === "number" ? running.currentTime : 0;
    return timeline.progress[Math.min(timeline.progress.length - 1, Math.round(time / STEP_MS))] ?? 0;
  };

  // 落定：动画都撤掉（不保留终值），卡片回到样式表说了算——裁剪不撤的话，按住时的弹性和外投影都会被裁掉。
  // 按钮那条留着：菜单开着的时候它一直藏着
  const landed = () => {
    for (const animation of animations) animation.cancel();
    animations = [];
    card.removeAttribute("data-morphing");
  };

  const play = (from: number, closing: boolean) => {
    if (!geometry) return;
    leaving = closing;
    for (const animation of animations) animation.cancel();
    const samples = springSamples(closing ? CLOSE_SPRING : OPEN_SPRING, from, closing ? 0 : 1, STEP_MS);
    const next = morphTimeline(samples, STEP_MS, geometry, closing);
    timeline = next;
    card.setAttribute("data-morphing", "");
    // 关上的终值（缩回按钮、看不见）要留到 Reka 卸载为止，打开的落定后由 landed 撤掉
    const options: KeyframeAnimationOptions = { duration: next.duration, easing: "linear", fill: "forwards" };
    animations = [
      card.animate(next.card, options),
      card.animate(next.specular, { ...options, pseudoElement: "::after" }),
      parts.drop.animate(next.drop, options),
      parts.glyph.animate(next.glyph, options),
      parts.content.animate(next.content, options),
    ];
    hideTrigger?.cancel();
    hideTrigger = trigger.animate(next.trigger, options);
    if (!closing) {
      const first = animations[0]!;
      first.finished.then(() => {
        if (animations[0] === first) landed();
      }, () => {
        // 被反向打断：新的那段接手
      });
    }
  };

  const start = () => {
    const measured = measure(card, trigger, parts.content);
    if (!canMorph(measured)) {
      card.style.removeProperty("clip-path");
      fallback = growLiquidMenu(card);
      return;
    }
    geometry = measured;
    copyIcon(trigger, parts.glyph);
    card.style.setProperty("--liquid-menu-leave-duration", `${leaveDuration()}ms`);
    // data-morph 让关上换成「等倒放」的那条 CSS 动画（styles/menu.css）
    card.setAttribute("data-morph", "");
    parts.content.style.transformOrigin = "0 0";
    play(0, false);
    // 动画接管了裁剪，定位前那条整块裁掉的内联样式撤掉
    card.style.removeProperty("clip-path");
    observer = new MutationObserver(() => {
      const closing = card.dataset.state === "closed";
      if (closing !== leaving) play(progressNow(), closing);
    });
    observer.observe(card, { attributeFilter: ["data-state"] });
  };

  // 还没放好就被关上：保持整块裁掉，跟着普通的关闭动画走掉，按钮一直没藏过
  const stopWaiting = whenPlaced(card, start, () => {});

  return () => {
    stopWaiting();
    observer?.disconnect();
    fallback?.();
    for (const animation of animations) animation.cancel();
    hideTrigger?.cancel();
    card.removeAttribute("data-morphing");
    card.removeAttribute("data-morph");
    card.style.removeProperty("clip-path");
    card.style.removeProperty("--liquid-menu-leave-duration");
    parts.content.style.removeProperty("transform-origin");
    parts.glyph.replaceChildren();
  };
}
