// Vuerre：Vue 的液态玻璃。底下是一层「皮」——折射、高光线、按压弹簧和材质 CSS，套在原生元素或任意组件库的组件上都行；
// 上面是搭在 Reka UI 上的玻璃组件（键盘、焦点、无障碍交给 Reka，Vuerre 只管玻璃和手感）。
// 样式单独引入：vuerre/glass.css 是材质，vuerre/menu.css 是菜单；用 Nuxt UI 自带菜单的再加 vuerre/nuxt-ui.css 和 vuerre/nuxt-ui 的预设。
export {
  GLASS_CLEAR,
  GLASS_REGULAR,
  GLASS_THICK,
  attachLiquidGlass,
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
export { animateLiquidMenus, growLiquidMenu } from "./menu-grow.ts";
export { LiquidMenu } from "./components/LiquidMenu.ts";
export { LiquidContextMenu } from "./components/LiquidContextMenu.ts";
export { liquidIconKey, type IconRenderer } from "./components/icon.ts";
export { formatKbds, type MenuEntries, type MenuItem } from "./components/menu-entries.ts";
export {
  measureBox,
  prefersReducedMotion,
  useLiquidLens,
  type LensBox,
  type LiquidLensOptions,
} from "./lens.ts";
