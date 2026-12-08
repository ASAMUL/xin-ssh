import { spring } from "motion-v";
import { growTimeline } from "./menu-grow-frame.ts";

// 菜单打开时从锚点那一点长出来（每一帧长什么样见 menu-grow-frame.ts）。
// 玻璃不改尺寸，只用 clip-path 裁出这一帧露出来的那块：改尺寸会让菜单项重新排版、定位重算，
// 折射贴图也得跟着每帧重画；裁剪只是少画一部分，材质、高光、折射都还是长满时那一份。
// 整段弹簧在开场时一次算成关键帧交给浏览器播（Web Animations），不逐帧回 JS。
// 关上走 CSS 动画（styles/menu.css 的 liquid-menu-leave）：Reka 关菜单时会等 CSS 动画放完才卸载，
// JS 动画它看不见，会当场把菜单拿掉。

// Glisse 用刚度 600、阻尼 46，要三百来毫秒才落定；桌面上右键菜单点得勤，用户试下来嫌慢。
// 刚度翻倍、阻尼跟着加，阻尼比还是约 0.95（几乎不回弹，果冻感来自圆滴拉成长方形，不靠过冲），
// 再配合离长满 1.5px 就收尾，大约 200ms 长满
const GROW_SPRING = { stiffness: 1200, damping: 66, mass: 1 };
// 关键帧的采样步长：120Hz 屏上相邻两帧之间也有一个采样点，帧与帧之间线性插值看不出折线
const STEP_MS = 1000 / 120;
// 等定位最多等这么多帧，之后不管有没有放好都开始长：别的组件库没有 Reka 那个「定位完成」的信号，也不至于一直藏着
const PLACEMENT_WAIT_FRAMES = 12;

// 弹簧进度只和弹簧参数有关、和菜单多大无关，第一次打开时采样一次，之后复用
let springProgress: number[] | null = null;

function sampleSpring(): number[] {
  if (springProgress) return springProgress;
  const generator = spring({ keyframes: [0, 1], ...GROW_SPRING });
  const samples: number[] = [];
  for (let time = 0; time <= 1000; time += STEP_MS) {
    const state = generator.next(time);
    samples.push(state.value);
    if (state.done) break;
  }
  springProgress = samples;
  return samples;
}

// Reka 在算好位置之前，给菜单内联一条 animation: none，同时把外层包装挪到屏幕外；算好就撤掉
function isPlaced(element: HTMLElement): boolean {
  return element.style.animation !== "none";
}

// 「放好」还不够，要等位置稳住：右键菜单第一次打开时，Reka 先拿整个触发区域（比如整块终端）当参照定位一次，
// 下一帧才换成指针那一点重新定位（它的「按指针定位」开关是在菜单打开之后才切的）。
// 按第一次的位置读锚点，菜单就会从离指针老远的那个角长出来；之后再右键开关已经切好，所以只有第一次错。
// 外层包装的位移（Reka 写在内联 transform 上）和算出来的 transform-origin 连续两帧一样，才算稳住
function placement(element: HTMLElement): string {
  return `${element.parentElement?.style.transform ?? ""}|${getComputedStyle(element).transformOrigin}`;
}

function measure(element: HTMLElement) {
  const style = getComputedStyle(element);
  // transform-origin 是组件库按锚点算的（Nuxt UI 指向 Reka 的 --reka-*-content-transform-origin），
  // 算出来的计算值已经是相对菜单左上角的 px
  const [x = "0", y = "0"] = style.transformOrigin.split(" ");
  return {
    width: element.offsetWidth,
    height: element.offsetHeight,
    radius: parseFloat(style.borderTopLeftRadius) || 0,
    originX: parseFloat(x) || 0,
    originY: parseFloat(y) || 0,
  };
}

// 正在长的菜单 → 叫停它的函数。模块级的一份：组件自己调 growLiquidMenu、应用又开着 animateLiquidMenus 时，
// 同一块菜单只长一次
const growing = new Map<HTMLElement, () => void>();

const prefersReducedMotion = () =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * 让一块刚挂上的菜单从锚点长出来，返回叫停的函数（长完了再调什么也不做）。
 * 组件在菜单内容挂上时调；用别的组件库的，交给 animateLiquidMenus 盯着页面调。
 * 减少动态效果时什么都不做。
 */
export function growLiquidMenu(element: HTMLElement): () => void {
  const existing = growing.get(element);
  if (existing) return existing;
  if (prefersReducedMotion()) return () => {};
  // 一挂上就先整块裁掉：定位前还不知道锚点在哪，露出来哪怕一帧都是一整张菜单闪一下。
  // data-growing 期间不画外投影（styles/menu.css），长满后再淡进来，不会啪一下出现
  element.setAttribute("data-growing", "");
  element.style.clipPath = "inset(50%)";
  let parts: HTMLElement[] = [];
  let animations: Animation[] = [];
  let frame = 0;
  let waited = 0;
  let closing: MutationObserver | null = null;

  const release = () => {
    cancelAnimationFrame(frame);
    closing?.disconnect();
    if (growing.get(element) === cancel) growing.delete(element);
  };
  // 长满：动画放完自己退场（不保留终值），元素回到样式表说了算；撤掉 data-growing，投影淡进来
  const finish = () => {
    release();
    element.style.removeProperty("clip-path");
    element.removeAttribute("data-growing");
    for (const part of parts) part.style.removeProperty("transform-origin");
  };
  // 长到一半就被关上：把这一帧的样子钉成内联样式再停掉动画，关闭动画从这个样子淡出去（像 Mac 的菜单）。
  // 不钉的话 Web Animations 的值压在 CSS 动画上面，淡出要等它放完才看得见
  const freeze = () => {
    for (const animation of animations) {
      try {
        animation.commitStyles();
      } catch {
        // 元素已经不在页面上，钉不了也无所谓，它马上就被卸载
      }
      animation.cancel();
    }
    // 缩放中心留着：钉住的 scale 还要以锚点为中心淡出，撤掉就会跳到正中
    release();
  };
  function cancel(): void {
    if (growing.get(element) !== cancel) return;
    for (const animation of animations) animation.cancel();
    finish();
  }
  growing.set(element, cancel);

  const start = () => {
    const geometry = measure(element);
    const timeline = growTimeline(sampleSpring(), STEP_MS, geometry);
    if (!timeline.duration) return finish();
    // 菜单项的缩放以锚点为中心：每个直接子元素按它自己的位置换算一次
    parts = Array.from(element.children).filter((child): child is HTMLElement => child instanceof HTMLElement);
    for (const part of parts) {
      part.style.transformOrigin = `${geometry.originX - part.offsetLeft}px ${geometry.originY - part.offsetTop}px`;
    }
    const options: KeyframeAnimationOptions = { duration: timeline.duration, easing: "linear" };
    animations = [
      element.animate(timeline.glass, options),
      ...parts.map((part) => part.animate(timeline.content, options)),
    ];
    // 动画接管了裁剪，定位前那条整块裁掉的内联样式撤掉，放完不会留下来
    element.style.removeProperty("clip-path");
    closing = new MutationObserver(() => {
      if (element.dataset.state === "closed") freeze();
    });
    closing.observe(element, { attributeFilter: ["data-state"] });
    animations[0].finished.then(finish, () => {
      // 被 freeze 或 cancel 取消：收尾已经在那边做了
    });
  };

  let lastPlacement = "";
  const waitForPlacement = () => {
    // 还没放好就被关上（连点两下右键）：保持整块裁掉，让它跟着关闭动画走掉
    if (!element.isConnected || element.dataset.state === "closed") return release();
    const current = isPlaced(element) ? placement(element) : "";
    if ((current && current === lastPlacement) || ++waited >= PLACEMENT_WAIT_FRAMES) return start();
    lastPlacement = current;
    frame = requestAnimationFrame(waitForPlacement);
  };
  frame = requestAnimationFrame(waitForPlacement);
  return cancel;
}

/**
 * 盯着页面，匹配 selector 的菜单一出现就让它从锚点长出来：给不用 Vuerre 菜单组件、
 * 直接用组件库菜单的（比如 Nuxt UI 预设挂了 liquid-menu-panel 的下拉菜单和右键菜单）。
 */
export function animateLiquidMenus(selector = ".liquid-menu-panel"): () => void {
  const started = new Set<() => void>();

  function scan(node: Node): void {
    if (!(node instanceof Element)) return;
    const found = node.matches(selector) ? [node] : [];
    for (const element of [...found, ...node.querySelectorAll(selector)]) {
      if (element instanceof HTMLElement) started.add(growLiquidMenu(element));
    }
  }

  const observer = new MutationObserver((records) => {
    for (const record of records) record.addedNodes.forEach(scan);
  });
  observer.observe(document.body, { childList: true, subtree: true });

  return () => {
    observer.disconnect();
    for (const cancel of started) cancel();
    started.clear();
  };
}
