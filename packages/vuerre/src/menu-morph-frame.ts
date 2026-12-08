// 下拉菜单从触发按钮里变出来的每一帧：纯函数，拿数据就能测（DOM 在 menu-morph.ts）。
// 照 Glisse 的 Menu，它又是对着 iOS 的菜单逐帧量的：按钮先往里收一点，化成一滴往下掉，
// 掉的时候朝按钮那边歪着、靠按钮那头尖，再撑开成整张卡片，圆角最后才收成卡片的圆角。
// 按钮的图标跟着这滴玻璃走一小段就糊掉；菜单项从这滴的顶上、按它的宽度排开，糊着慢慢变清楚。关上原路倒放。
//
// 和 Glisse 不一样的地方：Glisse 每帧真的改玻璃的宽高，折射贴图跟着尺寸重画，所以它得在第一次打开前
// 偷偷把整段动画预演一遍、把每个尺寸的贴图都备好。这里卡片一开场就是长满的尺寸，这一滴是 clip-path 裁出来的
// （和右键菜单的 menu-grow 一样），贴图只画一次，不用预演。
// 裁出来的这一滴没有自己的高光边（卡片的高光贴着卡片的边），另拿一个跟着它变形的空 span 画一圈边。

// iOS 菜单打开时逐帧读出来的三条曲线（数值照搬 Glisse），弹簧进度每走 1/20 一个点：
// 这滴的顶边比按钮顶边低了多少（占最远那一下的比例）
const FALL = [0, 0.02, 0.07, 0.13, 0.21, 0.3, 0.38, 0.47, 0.56, 0.65, 0.73, 0.82, 0.89, 0.95, 0.99, 1, 0.98, 0.92, 0.78, 0.5, 0];
// 靠外的那条边往里收了多少（占按钮大小的比例，乘 0.41 之前）
const INSET = [0, 0.07, 0.24, 0.46, 0.69, 0.88, 1, 0.98, 0.89, 0.8, 0.72, 0.64, 0.57, 0.52, 0.42, 0.31, 0.21, 0.1, 0, 0, 0];
// 歪了多少度
const TILT = [0, 0.4, 0.8, 4.5, 9.5, 11.1, 10.1, 8.4, 6.8, 4.9, 2.9, 1.9, 1.1, 0.2, 0, 0, 0, 0, 0, 0, 0];
const LEAN = Math.max(...TILT);

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

function curve(points: readonly number[], at: number): number {
  const index = Math.min(points.length - 2, Math.floor(at * (points.length - 1)));
  return points[index]! + (points[index + 1]! - points[index]!) * (at * (points.length - 1) - index);
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface MorphGeometry {
  /** 卡片长满时的尺寸和圆角 */
  width: number;
  height: number;
  radius: number;
  /** 触发按钮在卡片里的位置（相对卡片左上角）：菜单盖在按钮上打开，按钮落在卡片的一个角上 */
  trigger: Box;
  /** 菜单在按钮哪一侧：bottom 往下掉，top（下面没地方，Reka 翻上去了）从按钮底下往上升 */
  side: "top" | "bottom";
  /** 卡片和按钮对齐的那条边：0 左边（align start）、0.5 正中、1 右边（align end） */
  hold: number;
  /** 菜单项那一层相对卡片的位置（transform-origin 设在它的左上角） */
  content: { left: number; top: number };
  /** 卡片高光层平时的不透明度：落定时高光淡回这个值 */
  specular: number;
}

export interface MorphFrame {
  /** 这一滴：位置、尺寸，水平圆角 corner，上面两个角和下面两个角的竖直圆角 */
  drop: Box & { corner: number; upper: number; lower: number };
  /** 整块歪的角度（度），绕这一滴的中心 */
  lean: number;
  glassOpacity: number;
  triggerOpacity: number;
  /** 0 → 1：圆角收成卡片圆角的那一段，这一滴自己的边淡出、卡片的高光淡进 */
  landed: number;
  glyph: { opacity: number; x: number; y: number; scale: number; blur: number };
  content: { opacity: number; x: number; y: number; scale: number; blur: number };
}

/**
 * 弹簧进度走到 t（0 是还在按钮里，1 是长满）时的样子。leaving 是关上：菜单项比打开时淡得早，先没了字再收玻璃。
 */
export function morphFrame(t: number, g: MorphGeometry, leaving = false): MorphFrame {
  const p = clamp01(t);
  const f = g.trigger;
  const up = g.side === "top";
  // 先往里收到三分之二再长
  const dip = p < 0.4 ? Math.sin((Math.PI * p) / 0.4) ** 2 : 0;
  const grown = clamp01((p - 0.27) / 0.73) ** 1.45;
  const width = f.width * (1 - 0.32 * dip) + (g.width - f.width) * grown;
  const drop = Math.min(1.85 * f.height, 0.3 * Math.max(0, g.height - f.height));
  const fall = drop * curve(FALL, p);
  // 起落的那条边：往下掉从按钮顶边量，往上升从按钮底边量，跟着长大挪到卡片的同一条边
  const baseTop = f.top * (1 - grown);
  const baseBottom = f.top + f.height + (g.height - f.top - f.height) * grown;
  const room = up ? baseBottom - fall : g.height - baseTop - fall;
  // 掉的时候比宽还高一点，拉长成一滴，但不出卡片。Glisse 的按钮是正圆，这里按按钮自己的宽高比换算
  const stretch = 1 + 0.45 * clamp01(p / 0.18) * clamp01((0.9 - p) / 0.4);
  const tall = Math.min(f.height * (width / f.width) * stretch, room);
  const height = Math.max(f.height * (1 - 0.2 * dip) + (g.height - f.height) * grown, tall);
  // 贴着对齐的那条边走：从按钮的那条边挪到卡片的那条边；途中外侧往里收一点
  const inset = 0.41 * Math.min(f.width, f.height) * curve(INSET, p);
  const anchorFrom = f.left + g.hold * f.width;
  const anchor = anchorFrom + (g.hold * g.width - anchorFrom) * grown;
  const left = anchor - g.hold * width + (1 - 2 * g.hold) * inset;
  const top = up ? baseBottom - fall - height : baseTop + fall;
  // 朝按钮那边歪：右对齐往下掉时顺时针，左对齐、往上升时反过来，正中不歪
  const lean = (2 * g.hold - 1) * (up ? -1 : 1) * curve(TILT, p);
  // 胶囊，落定前一小段才收成卡片的圆角；歪着的时候是一滴：靠按钮那头（往下掉是上头）尖
  const round = Math.min(width, height) / 2;
  const landed = clamp01((p - 0.9) / 0.09) ** 2;
  const corner = round + (g.radius - round) * landed;
  const egg = curve(TILT, p) / LEAN;
  const upper = corner + ((up ? 0.38 : 0.62) * height - corner) * egg;
  const lower = corner + ((up ? 0.62 : 0.38) * height - corner) * egg;
  const glassOpacity = clamp01(p / 0.08);
  const x = left + width / 2;
  const y = top + height / 2;
  // 菜单项比这滴玻璃大，直到玻璃长到卡片宽的七成多：从这滴的顶上（往上升是底下）、按它的正中排开，被它裁着
  const scale = g.width ? Math.min(1, (1.3 * width) / g.width) : 1;
  const across = left + (width - g.width * scale) / 2;
  const start = up ? top + height - g.height * scale : top;
  return {
    drop: { left, top, width, height, corner, upper, lower },
    lean,
    glassOpacity,
    triggerOpacity: 1 - glassOpacity,
    landed,
    glyph: {
      opacity: 1 - clamp01((p - 0.06) / 0.16),
      x: x - f.width / 2,
      y: y - f.height / 2,
      scale: width / f.width,
      blur: 5 * clamp01(p / 0.2),
    },
    content: {
      opacity: leaving ? clamp01((p - 0.55) / 0.45) : clamp01((p - 0.3) / 0.4),
      x: across + (scale - 1) * g.content.left,
      y: start + (scale - 1) * g.content.top,
      scale,
      blur: p < 0.3 ? 0 : 6 * (1 - grown),
    },
  };
}

/** 按钮整个落在卡片里才变得出来：裁剪只能裁出卡片范围里的东西（Reka 被窗口边挤得没盖住按钮时，退回普通的长出来） */
export function canMorph(g: Pick<MorphGeometry, "width" | "height" | "trigger">, slack = 2): boolean {
  const f = g.trigger;
  return (
    f.width > 0
    && f.height > 0
    && f.left >= -slack
    && f.top >= -slack
    && f.left + f.width <= g.width + slack
    && f.top + f.height <= g.height + slack
  );
}

export interface SpringParams {
  stiffness: number;
  damping: number;
}

// Glisse 的参数（质量 1）：打开阻尼比约 0.94，几乎不回弹，三百毫秒内落定；
// 关上软得多（阻尼比约 0.7），会冲过起点——冲过的那一刻就算收完，所以收得干脆
export const OPEN_SPRING: SpringParams = { stiffness: 600, damping: 46 };
export const CLOSE_SPRING: SpringParams = { stiffness: 121, damping: 15.4 };

// 从静止的 x、速度 v 往前走 dt 秒，解析解（不累积误差，步长多大都准）
function advance(x: number, v: number, { stiffness: k, damping: c }: SpringParams, dt: number): [number, number] {
  const half = c / 2;
  const discriminant = half * half - k;
  if (Math.abs(discriminant) < 1e-4) {
    const decay = Math.exp(-half * dt);
    const b = v + half * x;
    return [decay * (x + b * dt), decay * (v - half * b * dt)];
  }
  if (discriminant > 0) {
    const root = Math.sqrt(discriminant);
    const r1 = -half + root;
    const r2 = -half - root;
    const a = (v - r2 * x) / (r1 - r2);
    const b = x - a;
    return [a * Math.exp(r1 * dt) + b * Math.exp(r2 * dt), a * r1 * Math.exp(r1 * dt) + b * r2 * Math.exp(r2 * dt)];
  }
  const omega = Math.sqrt(-discriminant);
  const decay = Math.exp(-half * dt);
  const cos = Math.cos(omega * dt);
  const sin = Math.sin(omega * dt);
  return [decay * (x * cos + ((v + half * x) / omega) * sin), decay * (v * cos - ((half * v + k * x) / omega) * sin)];
}

/** 弹簧从 from 静止出发奔向 to，每 stepMs 一个采样，落定（或最多两秒）为止；最后一个就是 to */
export function springSamples(params: SpringParams, from: number, to: number, stepMs: number): number[] {
  const samples = [from];
  let x = from - to;
  let v = 0;
  for (let time = 0; time < 2000; time += stepMs) {
    [x, v] = advance(x, v, params, stepMs / 1000);
    if (Math.abs(x) < 1e-4 && Math.abs(v) < 1e-3) break;
    samples.push(to + x);
  }
  samples.push(to);
  return samples;
}

// 离长满还差不到这么多像素就收尾：弹簧最后一段要磨很久才走完这一两个像素，看不出来却显得迟迟不落定
const SNAP_PX = 1.5;

function settled(frame: MorphFrame, g: MorphGeometry): boolean {
  const { drop } = frame;
  const off = Math.max(
    Math.abs(drop.left),
    Math.abs(drop.top),
    Math.abs(g.width - drop.left - drop.width),
    Math.abs(g.height - drop.top - drop.height),
    Math.abs(drop.corner - g.radius),
    Math.abs(drop.upper - g.radius),
    Math.abs(drop.lower - g.radius),
  );
  return off < SNAP_PX && Math.abs(frame.lean) < 0.1 && frame.content.scale > 0.995;
}

export interface MorphTimeline {
  duration: number;
  /** 每个关键帧对应的弹簧进度：中途反向时从这里查「现在到哪了」 */
  progress: number[];
  card: Keyframe[];
  specular: Keyframe[];
  drop: Keyframe[];
  glyph: Keyframe[];
  content: Keyframe[];
  trigger: Keyframe[];
}

const px = (value: number) => `${Math.round(value * 100) / 100}px`;

function radii({ corner, upper, lower }: MorphFrame["drop"]): string {
  return `${px(corner)} ${px(corner)} ${px(corner)} ${px(corner)} / ${px(upper)} ${px(upper)} ${px(lower)} ${px(lower)}`;
}

function keyframes(frame: MorphFrame, g: MorphGeometry, offset: number) {
  const { drop, glyph, content } = frame;
  // 裁剪框不出卡片（裁到外面也画不出东西），圆角还按这一滴自己的
  const top = Math.max(0, drop.top);
  const left = Math.max(0, drop.left);
  const right = Math.max(0, g.width - drop.left - drop.width);
  const bottom = Math.max(0, g.height - drop.top - drop.height);
  return {
    card: {
      offset,
      clipPath: `inset(${px(top)} ${px(right)} ${px(bottom)} ${px(left)} round ${radii(drop)})`,
      opacity: String(frame.glassOpacity),
      rotate: `${Math.round(frame.lean * 100) / 100}deg`,
      transformOrigin: `${px(drop.left + drop.width / 2)} ${px(drop.top + drop.height / 2)}`,
    },
    specular: { offset, opacity: String(g.specular * frame.landed) },
    drop: {
      offset,
      width: px(drop.width),
      height: px(drop.height),
      translate: `${px(drop.left)} ${px(drop.top)}`,
      borderRadius: radii(drop),
      opacity: String(1 - frame.landed),
    },
    glyph: {
      offset,
      opacity: String(glyph.opacity),
      translate: `${px(glyph.x)} ${px(glyph.y)}`,
      scale: String(glyph.scale),
      filter: `blur(${px(glyph.blur)})`,
    },
    content: {
      offset,
      opacity: String(content.opacity),
      translate: `${px(content.x)} ${px(content.y)}`,
      scale: String(content.scale),
      filter: `blur(${px(content.blur)})`,
    },
    trigger: { offset, opacity: String(frame.triggerOpacity) },
  };
}

/**
 * 把弹簧进度变成各部分的 Web Animations 关键帧，开场一次算好交给浏览器播，不逐帧回 JS（理由同 menu-grow-frame.ts）。
 * 打开：离长满不到 1.5px 就收尾，最后一帧是长满。关上：进度一冲过 0 就收尾，最后一帧是缩回按钮、看不见。
 */
export function morphTimeline(
  samples: readonly number[],
  stepMs: number,
  g: MorphGeometry,
  leaving: boolean,
): MorphTimeline {
  const progress: number[] = [];
  for (const t of samples) {
    if (leaving && t <= 0) break;
    if (!leaving && (t >= 1 || settled(morphFrame(t, g), g))) break;
    progress.push(t);
  }
  progress.push(leaving ? 0 : 1);
  const steps = Math.max(1, progress.length - 1);
  const timeline: MorphTimeline = {
    duration: (progress.length - 1) * stepMs,
    progress,
    card: [],
    specular: [],
    drop: [],
    glyph: [],
    content: [],
    trigger: [],
  };
  progress.forEach((t, index) => {
    const frame = keyframes(morphFrame(t, g, leaving), g, index / steps);
    timeline.card.push(frame.card);
    timeline.specular.push(frame.specular);
    timeline.drop.push(frame.drop);
    timeline.glyph.push(frame.glyph);
    timeline.content.push(frame.content);
    timeline.trigger.push(frame.trigger);
  });
  return timeline;
}
