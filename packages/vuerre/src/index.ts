// Vuerre：Vue 的液态玻璃。玻璃是一层「皮」——折射、高光线、按压弹簧和材质 CSS，
// 不带任何交互组件，套在原生元素或任意组件库的组件上都行。
// 样式单独引入（vuerre/glass.css；用 Nuxt UI 的再加 vuerre/nuxt-ui.css 和 vuerre/nuxt-ui 的预设）。
export {
  GLASS_CLEAR,
  GLASS_REGULAR,
  GLASS_THICK,
  autoAttachLiquidGlass,
  setLiquidGlassStrengthFor,
  stretchIndicator,
  trackLiquidGlassPointer,
  vLiquidGlass,
  vLiquidStretch,
  type AutoAttachRule,
  type LiquidGlassOptions,
} from "./glass.ts";
export { supportsLiquidRefraction } from "./refraction.ts";
export { trackLiquidGlassPress } from "./press.ts";
export { animateLiquidMenus } from "./menu-grow.ts";
export {
  measureBox,
  prefersReducedMotion,
  useLiquidLens,
  type LensBox,
  type LiquidLensOptions,
} from "./lens.ts";
