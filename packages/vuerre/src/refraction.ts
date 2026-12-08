// 液态玻璃的折射层。算法照 kube.io《Liquid Glass in the Browser: Refraction with CSS and SVG》：
// 把玻璃截面当成凸 squircle（Apple 用的就是这种软过渡），按斯涅尔定律算出「离边缘多远 → 光线偏折多少」，
// 把偏折方向编码进位移图的 R/G 通道，交给 SVG feDisplacementMap 去弯折 backdrop。
// 效果是边缘一圈背景被透镜式放大拉弯，中间保持通透——这是 Liquid Glass 和普通磨砂玻璃的根本区别。
//
// 只有 Chromium 支持把 SVG 滤镜用在 backdrop-filter 上（Windows 的 WebView2 属于这一类）；
// macOS / Linux 的 WebKit 不支持，那里保持 CSS 里的模糊玻璃回退，不会坏。

/** 按住时浮起的放大镜：整颗往中心取样放大 zoom 倍，斜面那圈再往里多借 rimShift 像素 */
export interface Magnifier {
  zoom: number;
  rimShift: number;
  maxShift: number;
}

export interface GlassMapOptions {
  width: number;
  height: number;
  radius: number;
  bezel: number;
  displacement?: boolean;
  profile?: "snell" | "lens";
  magnifier?: Magnifier | null;
  dpr?: number;
}

export interface GlassMaps {
  displacementUrl: string | null;
  specularUrl: string;
}

export interface FilterOptions {
  width: number;
  height: number;
  mapUrl: string | null;
  scale: number;
  blur: number;
  saturation: number;
  dispersion?: number;
}

interface PixelCanvas {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  image: ImageData;
}

interface Edge {
  depth: number;
  nx: number;
  ny: number;
}

// userAgentData 还没进 TypeScript 的 DOM 类型
type NavigatorWithBrands = Navigator & { userAgentData?: { brands?: { brand: string }[] } };

const SVG_NS = "http://www.w3.org/2000/svg";
const REFRACTIVE_INDEX = 1.5;
const PROFILE_SAMPLES = 128;

export const supportsLiquidRefraction: boolean = typeof navigator !== "undefined"
  && ((navigator as NavigatorWithBrands).userAgentData?.brands ?? []).some(({ brand }) => brand === "Chromium");

let refractionProfile: number[] | null = null;
let filterHost: SVGSVGElement | null = null;

// 截面 y = ⁴√(1 - (1-x)⁴)，x 从边缘 0 走到斜面内沿 1
function surfaceHeight(x: number): number {
  return (1 - (1 - x) ** 4) ** 0.25;
}

function surfaceSlope(x: number): number {
  const t = 1 - x;
  return t ** 3 / (1 - t ** 4) ** 0.75;
}

// 斜面上每一处的横向偏移只和「离边缘的距离」有关，先算一条归一化的 1D 曲线，逐像素查表
function getRefractionProfile(): number[] {
  if (refractionProfile) return refractionProfile;
  const samples = Array.from({ length: PROFILE_SAMPLES }, (_, index) => {
    const x = (index + 0.5) / PROFILE_SAMPLES;
    const incidence = Math.atan(surfaceSlope(x));
    const refracted = Math.asin(Math.sin(incidence) / REFRACTIVE_INDEX);
    return Math.tan(incidence - refracted) * surfaceHeight(x);
  });
  const maximum = Math.max(...samples);
  refractionProfile = samples.map((value) => value / maximum);
  return refractionProfile;
}

// 同 GLSL 的 smoothstep：两端斜率为 0，高光丝往里收的时候不会在某个像素上突然断掉
function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// 薄透镜截面（鸿蒙 AppleUI 组件的做法）：位移 = 1 - √(1 - x²)，x 从斜面内沿 0 走到外沿 1。
// 弯折几乎全挤在最外一两个像素，斜面以内完全不动——中心看穿、只有一圈「厚边」；
// 上面那条斯涅尔曲线又宽又缓，胶囊几乎整颗都在轻轻晃，看着像隔了层水而不是一块玻璃。
// depth 夹进 [0, bezel]：越界时根号里会出负数，整张位移图跟着变 NaN
function lensMagnitude(depth: number, bezel: number): number {
  const x = 1 - Math.min(1, Math.max(0, depth / bezel));
  return 1 - Math.sqrt(1 - x * x);
}

// 圆角矩形的 SDF：返回离边缘的内侧距离和指向外侧的法线。
// 圆角必须和 CSS border-radius 一样是正圆弧：12-02 那版混进过超椭圆，菜单、弹窗四角的高光丝
// 落在 border-radius 裁切区外 1.5px，被整段切掉
function roundedRectEdge(px: number, py: number, halfWidth: number, halfHeight: number, radius: number): Edge {
  const qx = Math.abs(px) - (halfWidth - radius);
  const qy = Math.abs(py) - (halfHeight - radius);
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  const cornerDistance = Math.hypot(ox, oy);
  const depth = radius - cornerDistance - Math.min(Math.max(qx, qy), 0);

  let nx = 0;
  let ny = 0;
  if (ox > 0 && oy > 0) {
    nx = ox / cornerDistance;
    ny = oy / cornerDistance;
  } else if (qx > qy) {
    nx = 1;
  } else {
    ny = 1;
  }
  return { depth, nx: nx * (Math.sign(px) || 1), ny: ny * (Math.sign(py) || 1) };
}

// 高光的光源：主光从左上打下来（比 45° 略陡，顶边比左边亮一点），右下是穿过玻璃的回光。
// 早先是一整圈宽光带（宽度按斜面比例、回光给到主光的一半），深色下看着像描了一圈银灰色的边框，
// 浅色下又把整块玻璃刷白——都不像玻璃。真实的 Liquid Glass 只在朝光的圆角弧段亮一道细线，直边上几乎没有，
// 所以下面按朝向的四次方收光：偏离光源方向一点，亮度就掉得很快
const KEY_LIGHT_LEN = Math.hypot(-0.66, -0.75);
const KEY_LIGHT = { x: -0.66 / KEY_LIGHT_LEN, y: -0.75 / KEY_LIGHT_LEN };
const BACK_LIGHT_WEIGHT = 0.44;
// 高光丝的宽度（CSS px，不随斜面变宽）：大玻璃的边也只亮这么细一道，不会随尺寸变成一圈白雾
const SPECULAR_FILAMENT_PX = 1.25;
// 面积超过它的玻璃（整条顶栏、对话框）高光图只按 1× 生成：像素数和 PNG 编码成本都随 dpr² 涨，
// 2× 屏上一张 900×640 对话框的贴图要编码两百多万像素，尺寸一变就得重来一遍；大玻璃的边稍软一点看不出来
const HIDPI_SPECULAR_MAX_AREA = 160_000;

// neutral：位移图整张先铺成中性灰（128 = 零偏移），遍历时斜面以内的平坦区就能直接跳过。
// 直接写像素缓冲，不在画布上 fillRect 再 getImageData 读回来——那一读要等 GPU 把画布同步回内存
function mapCanvas(width: number, height: number, { neutral = false } = {}): PixelCanvas {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("vuerre: 2D canvas is unavailable");
  const image = context.createImageData(width, height);
  if (neutral) {
    const { data } = image;
    data.fill(128);
    for (let alpha = 3; alpha < data.length; alpha += 4) data[alpha] = 255;
  }
  return { canvas, context, image };
}

function toDataUrl({ canvas, context, image }: PixelCanvas): string {
  context.putImageData(image, 0, 0);
  return canvas.toDataURL("image/png");
}

// 高光图该按几倍像素生成。高光丝只有 1px 宽，1× 的图在 2× 屏上被拉伸插值就发虚，所以跟着设备像素比走；
// 按 0.5 一档取整、封顶 2：125% / 175% 这类缩放不各占一份缓存，3× 屏的贴图也不至于大九倍。
// 大玻璃一律 1×，原因见 HIDPI_SPECULAR_MAX_AREA
export function getSpecularDpr(area: number, devicePixelRatio: number = globalThis.devicePixelRatio ?? 1): number {
  if (area > HIDPI_SPECULAR_MAX_AREA) return 1;
  return Math.min(2, Math.max(1, Math.round(devicePixelRatio * 2) / 2));
}

// 一次调用产出两张图，都从同一条圆角矩形 SDF 和法线来：
// - 位移图（CSS 像素）：折射用，交给 SVG feDisplacementMap（只有 Chromium 需要）；
// - 高光图（dpr 倍像素）：贴着外沿的一道细光——法线朝向光源的圆角弧段最亮，直边淡出；朝光的弧段里侧再垫一层几像素的薄光。
//   1px 亮边是整圈一样亮的，这道光有明暗走向，看着才是「光打在玻璃上」；做成普通背景图，所有内核都能用。
// magnifier 不为空时是一颗放大镜（按住分段控件时浮起的那颗）：整颗往中心取样把底下放大 zoom 倍，
// 斜面那圈再额外往里借 rimShift 像素，边缘弯得更狠——iOS 26 标签栏透镜「中间放大、越靠边越弯」的样子。
// 两份位移叠起来按 maxShift 归一化，滤镜的 scale 取它的两倍
function createGlassMaps({
  width, height, radius, bezel, displacement, profile, magnifier, dpr,
}: Required<GlassMapOptions>): GlassMaps {
  const halfWidth = width / 2;
  const halfHeight = height / 2;
  const snellProfile = profile === "lens" ? null : getRefractionProfile();

  let displacementMap: PixelCanvas | null = null;
  if (displacement) {
    // 斜面以内的平坦区位移为零，铺好中性灰就不用逐像素算 SDF——对话框几百像素见方，大半面积都在这里。
    // 放大镜整颗都在往中心取样，不能跳
    displacementMap = mapCanvas(width, height, { neutral: !magnifier });
    const data = displacementMap.image.data;
    const safeMargin = Math.max(bezel, radius) + 1;
    const innerW = Math.max(0, halfWidth - safeMargin);
    const innerH = Math.max(0, halfHeight - safeMargin);

    for (let y = 0; y < height; y += 1) {
      const cy = y + 0.5 - halfHeight;
      const inInnerY = !magnifier && Math.abs(cy) < innerH;
      for (let x = 0; x < width; x += 1) {
        const cx = x + 0.5 - halfWidth;
        if (inInnerY && Math.abs(cx) < innerW) continue;
        const { depth, nx, ny } = roundedRectEdge(cx, cy, halfWidth, halfHeight, radius);
        const offset = (y * width + x) * 4;
        const onBezel = depth > 0 && depth < bezel;
        let dx = 0;
        let dy = 0;
        if (onBezel) {
          const magnitude = snellProfile
            ? snellProfile[Math.min(PROFILE_SAMPLES - 1, Math.floor((depth / bezel) * PROFILE_SAMPLES))]
            : lensMagnitude(depth, bezel);
          // 往内侧取样：边缘像素显示的是更靠里的背景，看起来就是凸透镜把边缘放大了
          dx = -nx * magnitude;
          dy = -ny * magnitude;
        }
        if (magnifier && depth > 0) {
          const zoomPull = 1 - 1 / magnifier.zoom;
          dx = (-cx * zoomPull + dx * magnifier.rimShift) / magnifier.maxShift;
          dy = (-cy * zoomPull + dy * magnifier.rimShift) / magnifier.maxShift;
        }
        data[offset] = 128 + dx * 127;
        data[offset + 1] = 128 + dy * 127;
        data[offset + 2] = 128;
        data[offset + 3] = 255;
      }
    }
  }

  // 高光只落在离外沿几像素以内，和位移图一样跳过中间那一大块
  const specWidth = Math.max(1, Math.round(width * dpr));
  const specHeight = Math.max(1, Math.round(height * dpr));
  const specularMap = mapCanvas(specWidth, specHeight);
  const specData = specularMap.image.data;
  const glowWidth = Math.min(4.2, Math.max(2.6, bezel * 0.45));
  const maxSpecDepth = Math.max(glowWidth, SPECULAR_FILAMENT_PX);
  const specMargin = Math.max(maxSpecDepth, radius) + 1;
  const specInnerW = Math.max(0, halfWidth - specMargin);
  const specInnerH = Math.max(0, halfHeight - specMargin);

  for (let sy = 0; sy < specHeight; sy += 1) {
    const cy = (sy + 0.5) / dpr - halfHeight;
    const inInnerY = Math.abs(cy) < specInnerH;
    for (let sx = 0; sx < specWidth; sx += 1) {
      const cx = (sx + 0.5) / dpr - halfWidth;
      if (inInnerY && Math.abs(cx) < specInnerW) continue;
      const { depth, nx, ny } = roundedRectEdge(cx, cy, halfWidth, halfHeight, radius);
      if (depth <= 0 || depth >= maxSpecDepth) continue;

      const facing = nx * KEY_LIGHT.x + ny * KEY_LIGHT.y;
      const dLit = Math.max(0, facing);
      const dReb = Math.max(0, -facing);
      const dLit2 = dLit * dLit;
      const dReb2 = dReb * dReb;
      const lit = dLit2 * dLit2;
      const rebound = BACK_LIGHT_WEIGHT * dReb2 * dReb2 * Math.sqrt(dReb);
      const specDir = lit + rebound;

      // 高光丝 + 里侧薄光，最外一个设备像素按覆盖比例淡出当抗锯齿。
      // 高光丝在背光处留 3% 的底：整圈轮廓不断，又亮不到描出一圈银边；
      // 薄光乘的是朝向权重，只跟着朝光的弧段走，系数比高光丝低一个量级——整圈都亮就又成了白雾
      const edgeAa = Math.min(1, depth * dpr);
      const rimSharp = 1 - smoothstep(0.15, SPECULAR_FILAMENT_PX, depth);
      const rg = 1 - Math.min(1, depth / glowWidth);
      const rimGlow = rg * rg * rg;

      const sharpPart = (0.03 + 0.97 * specDir) * rimSharp;
      const glowPart = 0.13 * specDir * rimGlow;
      const intensity = Math.min(1, (sharpPart + glowPart) * edgeAa);

      const offset = (sy * specWidth + sx) * 4;
      specData[offset] = 255;
      specData[offset + 1] = 255;
      specData[offset + 2] = 255;
      specData[offset + 3] = Math.round(intensity * 255);
    }
  }

  return {
    displacementUrl: displacementMap ? toDataUrl(displacementMap) : null,
    specularUrl: toDataUrl(specularMap),
  };
}

// 贴图只和几何、高光的 dpr 有关：同样尺寸的玻璃（同一排胶囊、每次弹出的同一个菜单、窗口来回缩放）
// 不必每次重画像素、重编码 PNG。Map 按插入顺序迭代，命中时删了重插就是「最近用过」，
// 超出上限从最旧的一头淘汰；一张图几 KB 到几十 KB，48 张封顶。
const MAP_CACHE_LIMIT = 48;
const mapCache = new Map<string, GlassMaps>();

export function getGlassMaps({
  width, height, radius, bezel, displacement = true, profile = "snell", magnifier = null,
  dpr = getSpecularDpr(width * height),
}: GlassMapOptions): GlassMaps {
  const key = [
    width, height, radius, bezel, displacement ? 1 : 0, profile, dpr,
    magnifier ? [magnifier.zoom, magnifier.rimShift, magnifier.maxShift].join("/") : "",
  ].join(":");
  const cached = mapCache.get(key);
  if (cached) {
    mapCache.delete(key);
    mapCache.set(key, cached);
    return cached;
  }

  const maps = createGlassMaps({ width, height, radius, bezel, displacement, profile, magnifier, dpr });
  mapCache.set(key, maps);
  if (mapCache.size > MAP_CACHE_LIMIT) {
    const oldest = mapCache.keys().next().value;
    if (oldest !== undefined) mapCache.delete(oldest);
  }
  return maps;
}

// 滤镜宿主不能 display:none——那样 Chromium 会当滤镜不存在
function ensureFilterHost(): SVGSVGElement {
  if (filterHost?.isConnected) return filterHost;
  const host = document.createElementNS(SVG_NS, "svg");
  host.setAttribute("aria-hidden", "true");
  host.setAttribute("width", "0");
  host.setAttribute("height", "0");
  host.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none";
  document.body.append(host);
  filterHost = host;
  return host;
}

function svgElement(name: string, attributes: Record<string, string | number>): SVGElement {
  const element = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  return element;
}

const CHANNEL_ONLY = {
  R: "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0 1",
  G: "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 0 1",
  B: "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 0 1",
};

// 色散：真实玻璃对蓝光折得比红光狠，边缘会析出一道极淡的彩边。R / G / B 各按不同强度弯一次再拼回去。
// 三个通道先各自压成不透明（colormatrix 在非预乘空间里算，颜色不会被 alpha 压暗）再相加，
// 最后用中间那次的 alpha 裁回去——窗口是透明的（Tauri 里底下是 Mica），直接相加会把半透明的地方加成不透明的暗块。
function dispersedDisplacement({ source, scale, dispersion }: { source: string; scale: number; dispersion: number }): SVGElement[] {
  const pass = (channel: keyof typeof CHANNEL_ONLY, factor: number) => [
    svgElement("feDisplacementMap", {
      in: source,
      in2: "map",
      scale: scale * factor,
      "data-base-scale": scale * factor,
      xChannelSelector: "R",
      yChannelSelector: "G",
      result: `shift${channel}`,
    }),
    svgElement("feColorMatrix", { in: `shift${channel}`, type: "matrix", values: CHANNEL_ONLY[channel], result: `only${channel}` }),
  ];
  return [
    ...pass("R", 1 - dispersion),
    ...pass("G", 1),
    ...pass("B", 1 + dispersion),
    svgElement("feComposite", { in: "onlyR", in2: "onlyG", operator: "arithmetic", k2: 1, k3: 1, result: "rg" }),
    svgElement("feComposite", { in: "rg", in2: "onlyB", operator: "arithmetic", k2: 1, k3: 1, result: "rgb" }),
    svgElement("feComposite", { in: "rgb", in2: "shiftG", operator: "in", result: "refracted" }),
  ];
}

// 先轻模糊再折射：模糊放在折射前，边缘的透镜弯折才保持清晰；blur 为 0 时直接跳过模糊节点，
// 避免透明档和放大镜多走一遍采样而轻微发软。饱和度适度拉高是 Apple 材质「颜色透上来」的那股鲜
export function upsertLiquidGlassFilter(
  id: string,
  { width, height, mapUrl, scale, blur, saturation, dispersion = 0 }: FilterOptions,
): void {
  const host = ensureFilterHost();
  host.querySelector(`#${id}`)?.remove();

  const filter = svgElement("filter", {
    id,
    x: 0,
    y: 0,
    width,
    height,
    filterUnits: "userSpaceOnUse",
    // 位移图必须按原值读取；默认的 linearRGB 会把 128 换算成别的值，整块背景都会偏移
    "color-interpolation-filters": "sRGB",
  });
  const source = blur > 0 ? "blurred" : "SourceGraphic";
  filter.append(
    // 边缘按最外一圈像素延伸：默认往外取到的是透明，模糊一加重，玻璃四周就淡出一圈虚边
    ...(blur > 0
      ? [svgElement("feGaussianBlur", { in: "SourceGraphic", stdDeviation: blur, edgeMode: "duplicate", result: "blurred" })]
      : []),
    svgElement("feImage", {
      href: mapUrl ?? "", x: 0, y: 0, width, height, preserveAspectRatio: "none", result: "map",
    }),
    ...(dispersion > 0
      ? dispersedDisplacement({ source, scale, dispersion })
      : [svgElement("feDisplacementMap", {
        in: source, in2: "map", scale, "data-base-scale": scale, xChannelSelector: "R", yChannelSelector: "G", result: "refracted",
      })]),
    svgElement("feColorMatrix", { in: "refracted", type: "saturate", values: saturation }),
  );
  host.append(filter);
}

// 按比例调折射强度（0 = 不弯，1 = 原样），不重建滤镜：放大镜从水滴里鼓起来时，弯折跟着一起长出来，
// 落回去时退到 0，和底下的水滴无缝衔接。位移是线性的，缩放 scale 等于把放大倍数、边缘弯折、色散一起缩
export function setLiquidGlassStrength(id: string, strength: number): void {
  filterHost?.querySelectorAll<SVGElement>(`#${id} feDisplacementMap`).forEach((element) => {
    element.setAttribute("scale", String(Number(element.dataset.baseScale) * strength));
  });
}

export function removeLiquidGlassFilter(id: string): void {
  filterHost?.querySelector(`#${id}`)?.remove();
}
