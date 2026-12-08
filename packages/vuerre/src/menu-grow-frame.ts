// 菜单从一滴玻璃里长出来的每一帧：纯函数，拿数据就能测（DOM 和弹簧在 menu-grow.ts）。
// 照 Glisse 的右键菜单：玻璃先是锚点上一滴圆的（直径两个圆角，圆角 20 时就是 40px 的圆），
// 再长成整张卡片；先慢后快（进度的 1.45 次方），圆滴被拉成长方形的那一下就是「果冻」感，弹簧本身几乎不回弹。
// 里面的菜单项等玻璃长到三成才出现：从 0.85 倍放大到原大、从 6px 模糊变清楚，
// 字不会先于玻璃冒出来，也不会被一起压扁。

export interface GrowInput {
  /** 弹簧的进度，0 → 1 */
  t: number;
  width: number;
  height: number;
  radius: number;
  /** 菜单从哪一点长出来（相对菜单左上角的 px）：右键菜单是指针那一点，下拉菜单是挨着按钮的那条边 */
  originX: number;
  originY: number;
}

export interface GrowClip {
  top: number;
  right: number;
  bottom: number;
  left: number;
  radius: number;
}

export interface GrowFrame {
  /** 玻璃这一帧露出来的部分；null 是已经长满、不用裁 */
  clip: GrowClip | null;
  glassOpacity: number;
  contentOpacity: number;
  contentScale: number;
  /** 菜单项的模糊（px），0 是不模糊 */
  contentBlur: number;
}

const GROWTH_CURVE = 1.45;
// 玻璃在头 8% 里就完全显出来：一滴从无到有，而不是一块淡淡的影子慢慢变实
const GLASS_FADE_END = 0.08;
const CONTENT_FADE_START = 0.3;
const CONTENT_FADE_SPAN = 0.4;
const CONTENT_SCALE_FROM = 0.85;
// 菜单项比玻璃早一步到原大（玻璃长到约 77% 时），最后一段只剩玻璃在长、字已经站稳
const CONTENT_SCALE_RATE = 1.3;
const CONTENT_BLUR_PX = 6;

export const GROWN: Readonly<GrowFrame> = Object.freeze({
  clip: null,
  glassOpacity: 1,
  contentOpacity: 1,
  contentScale: 1,
  contentBlur: 0,
});

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export type GrowGeometry = Omit<GrowInput, "t">;

export interface GrowTimeline {
  duration: number;
  glass: Keyframe[];
  content: Keyframe[];
}

// 离长满还差不到这么多像素就直接收尾：弹簧最后一段要磨一百来毫秒才走完这一两个像素，
// 肉眼看不出差别，却让菜单显得迟迟不落定（投影也要等长满才淡进来）
const SNAP_PX = 1.5;

const px = (value: number) => `${Math.round(value * 100) / 100}px`;

function glassKeyframe(frame: GrowFrame, radius: number, offset: number): Keyframe {
  // 长满的那一帧也写成 inset(0 … round r)，不写 none：none 和 inset() 之间插不了值
  const clip = frame.clip ?? { top: 0, right: 0, bottom: 0, left: 0, radius };
  return {
    offset,
    clipPath: `inset(${px(clip.top)} ${px(clip.right)} ${px(clip.bottom)} ${px(clip.left)} round ${px(clip.radius)})`,
    opacity: String(frame.glassOpacity),
  };
}

function contentKeyframe(frame: GrowFrame, offset: number): Keyframe {
  return {
    offset,
    opacity: String(frame.contentOpacity),
    scale: String(frame.contentScale),
    filter: `blur(${px(frame.contentBlur)})`,
  };
}

/**
 * 把按固定步长采样的弹簧进度变成 Web Animations 的关键帧：开场一次算好交给浏览器播，
 * 不再每帧回 JS 改样式——打开菜单那几帧主线程正忙着渲染菜单、算定位、画折射贴图，逐帧改样式会被拖住、一顿一顿的。
 */
export function growTimeline(progress: readonly number[], stepMs: number, geometry: GrowGeometry): GrowTimeline {
  const frames: GrowFrame[] = [];
  for (const t of progress) {
    const frame = growFrame({ t, ...geometry });
    const { clip } = frame;
    const remaining = clip ? Math.max(clip.left + clip.right, clip.top + clip.bottom) : 0;
    if (remaining < SNAP_PX) break;
    frames.push(frame);
  }
  // 一开始就差不到 1.5px（菜单和圆滴一样小）：没什么可长的，duration 为 0，调用方直接跳过
  if (!frames.length) return { duration: 0, glass: [], content: [] };
  frames.push(GROWN);
  const steps = frames.length - 1;
  return {
    duration: steps * stepMs,
    glass: frames.map((frame, index) => glassKeyframe(frame, geometry.radius, index / steps)),
    content: frames.map((frame, index) => contentKeyframe(frame, index / steps)),
  };
}

export function growFrame({ t, width, height, radius, originX, originY }: GrowInput): GrowFrame {
  const progress = clamp(t, 0, 1);
  if (progress >= 1 || width <= 0 || height <= 0) return GROWN;
  // 比圆滴还小的菜单（几乎不会有）就从它自己的大小开始，不会裁出负的尺寸
  const seed = Math.min(2 * radius, width, height);
  const grown = progress ** GROWTH_CURVE;
  const visibleWidth = seed + (width - seed) * grown;
  const visibleHeight = seed + (height - seed) * grown;
  // 锚点在菜单里的相对位置一路不变：锚点在左上角就从左上角长，在顶边正中就从正中往两边长
  const x = clamp(originX, 0, width);
  const y = clamp(originY, 0, height);
  const left = x * (1 - visibleWidth / width);
  const top = y * (1 - visibleHeight / height);
  return {
    clip: {
      top,
      right: width - left - visibleWidth,
      bottom: height - top - visibleHeight,
      left,
      radius: Math.min(radius, visibleWidth / 2, visibleHeight / 2),
    },
    glassOpacity: clamp(progress / GLASS_FADE_END, 0, 1),
    contentOpacity: clamp((progress - CONTENT_FADE_START) / CONTENT_FADE_SPAN, 0, 1),
    contentScale: Math.min(1, CONTENT_SCALE_FROM + (1 - CONTENT_SCALE_FROM) * CONTENT_SCALE_RATE * grown),
    contentBlur: progress < CONTENT_FADE_START ? 0 : CONTENT_BLUR_PX * (1 - grown),
  };
}
