import type { Directive } from "vue";
import {
  getGlassMaps,
  getSpecularDpr,
  removeLiquidGlassFilter,
  setLiquidGlassStrength,
  supportsLiquidRefraction,
  upsertLiquidGlassFilter,
  type Magnifier,
} from "./refraction.ts";

// v-liquid-glass 负责「按尺寸生成」的两层：
// - 高光线：贴着外沿、只在朝光的圆角弧段亮的一道细光，写进 --lg-specular，由 .liquid-glass::after 画出来（所有内核都有）；
// - 折射：位移图 + backdrop-filter（只有 Chromium / WebView2）。
// 材质本身（通透底色、描边、投影）由 .liquid-glass 类提供——类写在模板里，
// 指令不去增删 class，组件重渲染改 class 时不会把材质冲掉。

export interface LiquidGlassOptions {
  /** 斜面宽度（px）；默认取圆角的 0.8，胶囊就是整条边都在折射 */
  bezel?: number | null;
  /** 最大偏折像素：越大边缘弯得越狠。胶囊控件 14~20 比较像 iOS */
  scale?: number;
  blur?: number;
  saturation?: number;
  /** 色散强度：R / B 通道比 G 少弯 / 多弯的比例，0 关闭 */
  dispersion?: number;
  /** 薄透镜：弯折只挤在最外一圈，bezel / scale 由尺寸推出来 */
  lens?: boolean;
  /** 放大倍数（> 1 开启）：整颗玻璃变成放大镜 */
  magnify?: number;
  /** false = 只要高光线，不做折射，底下退回 CSS 的 backdrop 模糊 */
  refraction?: boolean;
}

type ResolvedOptions = Required<LiquidGlassOptions>;

interface Geometry {
  width: number;
  height: number;
  radius: number;
}

export interface AutoAttachRule {
  selector: string;
  options?: Readonly<LiquidGlassOptions>;
}

const DEFAULTS: ResolvedOptions = {
  bezel: null,
  scale: 18,
  blur: 2.5,
  saturation: 1.5,
  // 曾给到 0.07，压在樱色水滴、终端彩字上时边缘析出的彩边太明显，会被当成玻璃描了一圈颜色
  dispersion: 0.024,
  // 三档材质都开它（见下面的 GLASS_* 预设）
  lens: false,
  // 给按住分段控件时浮起的透镜用
  magnify: 0,
  // 关掉折射给「几乎整块都被不透明内容盖住」的大玻璃用：折射全花在看不见的地方，而里面内容一变整块滤镜都要重算
  refraction: true,
};

// 三档材质的折射参数，和 styles/glass.css 的 .liquid-glass--clear / --regular、弹出层的 .liquid-menu 等配对用
// （底色、亮度压缩在那边）。边缘统一用薄透镜，大小玻璃的边看着一样厚。
// 越往后上面的字越多：背后糊得越重，饱和度和色散也逐档收——鲜艳的底色和彩边会跟字抢视线
export const GLASS_CLEAR: Readonly<LiquidGlassOptions> = { lens: true, blur: 0, saturation: 1.5, dispersion: 0.032 };
export const GLASS_REGULAR: Readonly<LiquidGlassOptions> = { lens: true, blur: 6, saturation: 1.48, dispersion: 0.022 };
export const GLASS_THICK: Readonly<LiquidGlassOptions> = { lens: true, blur: 12, saturation: 1.4, dispersion: 0.016 };

// 色散要把位移做三遍，成本随面积涨；整条顶栏、大对话框底下本来也没有高对比的边缘可析出彩边，只给控件尺寸的玻璃开
const DISPERSION_MAX_AREA = 160_000;
// 薄透镜的比例最早照鸿蒙 AppleUI（斜面 = 短边一半的 24%、偏折 = 斜面宽 2 倍、封顶 10px），
// 现在是 28% / 1.85 倍 / 封顶 11px：46px 的胶囊斜面约 6.4px、最外沿往里借 12px 的背景。
// 比例别再往上加：36px 的小胶囊斜面已有 5px，再宽就伸到文字底下，字跟着被弯。
// 封顶是因为菜单、对话框的短边有几百像素，照比例斜面会宽到二三十像素，边上整圈被拉花；
// 控件尺寸的玻璃（短边 78px 以内）碰不到这个顶
const LENS_BEZEL_RATIO = 0.28;
const LENS_BEZEL_MAX = 11;
const LENS_SHIFT_RATIO = 1.85;
// 放大镜的边比静止的玻璃厚：斜面占短边一半的 35%，边上再往里多借 1.2 倍斜面宽，
// 胶囊的上下沿被折进透镜里，成两道弧（参考图里标签栏的边线就是这么弯进去的）
const MAGNIFY_BEZEL_RATIO = 0.35;
const MAGNIFY_RIM_RATIO = 1.2;

let sequence = 0;

// 所有玻璃共用一个 ResizeObserver，尺寸直接取回调给的 borderBoxSize。
// 以前是每块玻璃在 requestAnimationFrame 里自己读 offsetWidth：页面刚切换、布局还脏着的时候，
// 这一读会逼浏览器当场把整页重排一遍，几块玻璃读写交错还会反复重排（控制台里的 Forced reflow）。
// ResizeObserver 回调在浏览器自己排完版之后才调用，这时读尺寸、读计算样式都不会再触发重排；
// 先把这一轮所有玻璃都量完，再统一生成贴图、写样式。
// borderBoxSize 和 offsetWidth 一样不受 transform 影响，按下时的缩放不会让贴图重算。
// 第一块玻璃出现时才建：模块在没有 DOM 的地方（测试、服务端渲染）也能安全导入
const surfaces = new Map<Element, LiquidGlassSurface>();
let resizeObserver: ResizeObserver | null = null;

function observeSize(element: Element): void {
  if (!resizeObserver) {
    resizeObserver = new ResizeObserver((entries) => {
      const measured: [LiquidGlassSurface, Geometry][] = [];
      for (const entry of entries) {
        const surface = surfaces.get(entry.target);
        const box = entry.borderBoxSize?.[0];
        if (!surface || !box) continue;
        const width = Math.round(box.inlineSize);
        const height = Math.round(box.blockSize);
        // 被隐藏（display: none）时尺寸是 0：留着上一次的贴图，重新显示且尺寸没变时什么都不用做
        if (!width || !height) continue;
        const radius = parseFloat(getComputedStyle(entry.target).borderTopLeftRadius) || 0;
        measured.push([surface, { width, height, radius }]);
      }
      for (const [surface, geometry] of measured) surface.render(geometry);
    });
    watchDevicePixelRatio();
  }
  resizeObserver.observe(element);
}

// 高光图按设备像素比生成，可窗口拖到缩放比不同的显示器上时 CSS 尺寸不变，上面的 ResizeObserver 不会响。
// 盯住「当前 dpr」这条 resolution 媒体查询，一变就让所有玻璃按已知几何重渲一遍
// （签名里带着 dpr，量化后没变的玻璃什么都不做），再换成新 dpr 的查询接着盯
function watchDevicePixelRatio(): void {
  if (typeof matchMedia !== "function") return;
  matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener("change", () => {
    for (const surface of surfaces.values()) {
      if (surface.geometry) surface.render(surface.geometry);
    }
    watchDevicePixelRatio();
  }, { once: true });
}

class LiquidGlassSurface {
  element: HTMLElement;
  id: string;
  signature = "";
  geometry: Geometry | null = null;
  options: ResolvedOptions;

  constructor(element: HTMLElement, options?: Readonly<LiquidGlassOptions>) {
    this.element = element;
    this.id = `vuerre-glass-${++sequence}`;
    this.options = { ...DEFAULTS, ...options };
    surfaces.set(element, this);
    observeSize(element);
  }

  // 模板每次重渲染都会传进一个新的选项对象，值没变就不用重算
  update(options?: Readonly<LiquidGlassOptions>): void {
    const next: ResolvedOptions = { ...DEFAULTS, ...options };
    const keys = Object.keys(next) as (keyof ResolvedOptions)[];
    if (keys.every((key) => next[key] === this.options[key])) return;
    this.options = next;
    if (this.geometry) this.render(this.geometry);
  }

  render(geometry: Geometry): void {
    this.geometry = geometry;
    const { width, height } = geometry;
    const radius = Math.min(geometry.radius, width / 2, height / 2);
    const { blur, saturation, lens, magnify } = this.options;
    const refraction = supportsLiquidRefraction && this.options.refraction;
    const dispersion = width * height <= DISPERSION_MAX_AREA ? this.options.dispersion : 0;
    const shortHalf = Math.min(width, height) / 2;
    let bezel: number;
    let scale: number;
    let magnifier: Magnifier | null = null;
    // feDisplacementMap 的最大偏移是 scale 的一半
    if (magnify > 1) {
      bezel = Math.max(2, shortHalf * MAGNIFY_BEZEL_RATIO);
      const rimShift = bezel * MAGNIFY_RIM_RATIO;
      const maxShift = (Math.max(width, height) / 2) * (1 - 1 / magnify) + rimShift;
      magnifier = { zoom: magnify, rimShift, maxShift };
      scale = maxShift * 2;
    } else if (lens) {
      bezel = Math.max(2, Math.min(LENS_BEZEL_MAX, shortHalf * LENS_BEZEL_RATIO));
      scale = bezel * LENS_SHIFT_RATIO * 2;
    } else {
      bezel = Math.max(2, Math.min(this.options.bezel ?? Math.max(radius * 0.8, 8), width / 2, height / 2));
      scale = this.options.scale;
    }
    const profile = lens || magnifier ? "lens" : "snell";
    const dpr = getSpecularDpr(width * height);
    const signature = [width, height, radius, bezel, scale, blur, saturation, dispersion, refraction, profile, dpr].join(":");
    if (signature !== this.signature) {
      this.signature = signature;
      const { displacementUrl, specularUrl } = getGlassMaps({
        width, height, radius, bezel, displacement: refraction, profile, magnifier, dpr,
      });
      this.element.style.setProperty("--lg-specular", `url("${specularUrl}")`);
      if (refraction) {
        upsertLiquidGlassFilter(this.id, {
          width, height, scale, blur, saturation, dispersion, mapUrl: displacementUrl,
        });
      }
    }
    // 内联样式压过 .liquid-glass 里的模糊回退；常规档的亮度压缩（--lg-tone）接在折射后面。
    // 菜单、对话框的 --lg-tone 来自厚档（styles/glass.css 的弹出层）；没挂档位的玻璃靠 var 的兜底
    if (refraction) this.element.style.setProperty("backdrop-filter", `url(#${this.id}) var(--lg-tone, saturate(1))`);
  }

  destroy(): void {
    resizeObserver?.unobserve(this.element);
    surfaces.delete(this.element);
    removeLiquidGlassFilter(this.id);
    this.element.style.removeProperty("backdrop-filter");
    this.element.style.removeProperty("--lg-specular");
  }
}

export const vLiquidGlass: Directive<HTMLElement, Readonly<LiquidGlassOptions> | undefined> = {
  mounted(element, { value }) {
    new LiquidGlassSurface(element, value);
  },
  updated(element, { value }) {
    surfaces.get(element)?.update(value);
  },
  unmounted(element) {
    surfaces.get(element)?.destroy();
  },
};

/**
 * 不经模板、直接给一个元素挂上玻璃的高光线和折射，返回取下的函数。给组件用：
 * 菜单内容经 portal 渲染、根节点还隔着组件库的包装层，挂指令落不到真正那块玻璃上。
 * 已经挂过的（指令或者 autoAttachLiquidGlass）不重复挂，返回的函数也不会去拆别人挂的
 */
export function attachLiquidGlass(element: HTMLElement, options?: Readonly<LiquidGlassOptions>): () => void {
  if (surfaces.has(element)) return () => {};
  const surface = new LiquidGlassSurface(element, options);
  return () => {
    if (surfaces.get(element) === surface) surface.destroy();
  };
}

// 按比例调某块玻璃的折射强度（0 = 不弯，1 = 原样），给放大镜鼓起 / 落下时用；没挂玻璃的元素什么都不做
export function setLiquidGlassStrengthFor(element: Element, strength: number): void {
  const surface = surfaces.get(element);
  if (surface) setLiquidGlassStrength(surface.id, strength);
}

// 弹出层（菜单、弹层、Toast、对话框）多半由组件库经 portal 渲染到 body，模板里挂不了 v-liquid-glass；
// 这里盯着 DOM，带玻璃类的元素一出现就补上高光带和折射层，移除时一并回收滤镜。
// 只看新增的元素节点、判断一次类名，终端/编辑器频繁改 DOM 时开销可以忽略。
export function autoAttachLiquidGlass(rules: readonly AutoAttachRule[]): () => void {
  // 只记自己挂上的：模板里用 v-liquid-glass 挂的玻璃由指令自己回收
  const attachedHere = new Map<HTMLElement, LiquidGlassSurface>();
  const selector = rules.map((rule) => rule.selector).join(",");

  function attach(element: Element): void {
    if (!(element instanceof HTMLElement) || surfaces.has(element)) return;
    const rule = rules.find(({ selector: ruleSelector }) => element.matches(ruleSelector));
    if (rule) attachedHere.set(element, new LiquidGlassSurface(element, rule.options));
  }

  function scan(node: Node): void {
    if (!(node instanceof Element)) return;
    if (node.matches(selector)) attach(node);
    node.querySelectorAll(selector).forEach(attach);
  }

  const observer = new MutationObserver((records) => {
    for (const record of records) record.addedNodes.forEach(scan);
    for (const [element, surface] of attachedHere) {
      if (element.isConnected) continue;
      surface.destroy();
      attachedHere.delete(element);
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  scan(document.body);

  return () => {
    observer.disconnect();
    attachedHere.forEach((surface) => surface.destroy());
    attachedHere.clear();
  };
}

// 鼠标当光源：iOS 靠陀螺仪让玻璃上的光跟着手机转，桌面没有陀螺仪，就让一团柔光跟着指针走。
// 整个文档只挂一个 pointermove、每帧最多写一次坐标，只写进指针正下方那块玻璃；
// 显不显示、多亮由 CSS 决定（styles/glass.css 的 --lg-glow-*），这里不碰样式。
// 玻璃的位置只在指针刚移进来时量一次：点导航按钮时指针正停在玻璃上，
// 每帧都 getBoundingClientRect 的话，切换页面那一帧会被它逼着提前整页重排。滚动、缩放窗口后作废重量。
export function trackLiquidGlassPointer(): () => void {
  let frame = 0;
  let latest: PointerEvent | null = null;
  let hovered: { glass: HTMLElement; rect: DOMRect } | null = null;

  function paint(): void {
    frame = 0;
    if (!latest) return;
    const glass = latest.target instanceof Element ? latest.target.closest<HTMLElement>(".liquid-glass") : null;
    if (!glass) {
      hovered = null;
      return;
    }
    if (hovered?.glass !== glass) hovered = { glass, rect: glass.getBoundingClientRect() };
    const { rect } = hovered;
    glass.style.setProperty("--lg-pointer-x", `${latest.clientX - rect.left}px`);
    glass.style.setProperty("--lg-pointer-y", `${latest.clientY - rect.top}px`);
  }

  function handlePointerMove(event: PointerEvent): void {
    latest = event;
    if (!frame) frame = requestAnimationFrame(paint);
  }

  function forgetPosition(): void {
    hovered = null;
  }

  document.addEventListener("pointermove", handlePointerMove, { passive: true });
  window.addEventListener("scroll", forgetPosition, { capture: true, passive: true });
  window.addEventListener("resize", forgetPosition, { passive: true });
  return () => {
    cancelAnimationFrame(frame);
    document.removeEventListener("pointermove", handlePointerMove);
    window.removeEventListener("scroll", forgetPosition, { capture: true });
    window.removeEventListener("resize", forgetPosition);
  };
}

const reducedMotion = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;

// 选中水滴换位置时被拉长、落定时回弹一下——iOS 26 分段控件里那颗水滴「流过去」的手感。
// UTabs 这类组件上挂指令、值传当前选中项（如 v-liquid-stretch="activeTab"）；自己画水滴的
// 在换位时调 stretchIndicator，水滴上带 data-slot="indicator" 就行。
// 平移本身是各自的 translate + width 过渡，这里只叠一段 scale 动画（独立属性，不和 translate 打架），
// 用 Web Animations 播，不往元素上加类——组件重渲染时不会把动画冲掉。
const STRETCH_KEYFRAMES: Keyframe[] = [
  { scale: "1 1" },
  { scale: "1.14 0.88", offset: 0.32 },
  { scale: "0.97 1.03", offset: 0.68 },
  { scale: "1 1" },
];

export function stretchIndicator(element: Element): void {
  if (reducedMotion?.matches) return;
  element.querySelector('[data-slot="indicator"]')?.animate(STRETCH_KEYFRAMES, {
    duration: 460,
    easing: "ease-out",
  });
}

export const vLiquidStretch: Directive<HTMLElement, unknown> = {
  updated(element, { value, oldValue }) {
    if (value !== oldValue) stretchIndicator(element);
  },
};
