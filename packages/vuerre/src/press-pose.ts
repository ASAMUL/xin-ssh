// 按住可点玻璃时的形状：都是纯函数，拿数据就能测（DOM 和弹簧在 press.ts）。
// 照 Glisse 的 press 和 liquid-glass skill：按下鼓起约 1.06 倍；按住拖动时顺着方向被拉长、横向压扁、
// 跟着指针挪一点，越拖阻力越大（橡皮筋），拖多远都有个上限——它是被手指按住的一滴水，不是被拖走的按钮

// 用 type 不用 interface：它要直接交给 Motion 的 animate 当关键帧，那边要求对象能按任意字符串取值，
// 只有 type 定义的对象类型会被当成带隐式索引签名
export type PressPose = {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
};

export interface PressDrag {
  /** 指针离按下那一点的位移（px） */
  dx: number;
  dy: number;
  width: number;
  height: number;
}

// 鼓起的比例按尺寸收：46px 的小钮鼓 1.06 倍，每边多出不到 1.5px；
// 300px 宽的胶囊也鼓 1.06 的话每边多 9px，看着像整条栏弹了一下，所以每边最多多出约 4px
const PRESS_GROWTH = 0.06;
const PRESS_GROWTH_PX = 8;
// 拉长的上限和「拖多远拉到七成多」：拖 60px 拉长约 10%
const STRETCH_MAX = 0.14;
const STRETCH_RANGE_PX = 60;
// 跟着指针挪的上限：短边的三成，封顶 14px
const PULL_RATIO = 0.3;
const PULL_MAX_PX = 14;

export const REST_POSE: Readonly<PressPose> = Object.freeze({ x: 0, y: 0, scaleX: 1, scaleY: 1 });

export function pressScale(width: number, height: number): number {
  const longest = Math.max(width, height, 1);
  return 1 + Math.min(PRESS_GROWTH, PRESS_GROWTH_PX / longest);
}

// tanh 从 0 起几乎是直线、越往后越平，正好是橡皮筋的手感
export function pressPose({ dx, dy, width, height }: PressDrag): PressPose {
  const base = pressScale(width, height);
  const stretchX = STRETCH_MAX * Math.tanh(Math.abs(dx) / STRETCH_RANGE_PX);
  const stretchY = STRETCH_MAX * Math.tanh(Math.abs(dy) / STRETCH_RANGE_PX);
  const pull = Math.min(PULL_MAX_PX, Math.min(width, height) * PULL_RATIO);
  return {
    x: pull > 0 ? pull * Math.tanh(dx / (pull * 3)) : 0,
    y: pull > 0 ? pull * Math.tanh(dy / (pull * 3)) : 0,
    // 顺着拖的方向拉长、另一个方向缩回一半：看着体积差不多不变，像水滴被拉了一下，而不是整个变大
    scaleX: base * (1 + stretchX - stretchY / 2),
    scaleY: base * (1 + stretchY - stretchX / 2),
  };
}

// 按住整块菜单拖动时，菜单跟着指针挪的那一点（照 Glisse）：越拖越拽不动，最多 7px。
// 菜单是一大块要读字的面板，只许它被指针「拽」一下，不能像按钮那样被拉长、鼓起
const MENU_PULL_MAX_PX = 7;
const MENU_PULL_RATE = 0.12;

export function menuPull(distance: number): number {
  return Math.sign(distance) * MENU_PULL_MAX_PX * (1 - Math.exp((-Math.abs(distance) * MENU_PULL_RATE) / MENU_PULL_MAX_PX));
}

// 按下时菜单鼓起的比例：长边多出 5px（不到 200px 的小菜单按 200 算，免得小菜单一按就弹得太明显）
export function menuPressScale(width: number, height: number): number {
  return 1 + 5 / Math.max(width, height, 200);
}
