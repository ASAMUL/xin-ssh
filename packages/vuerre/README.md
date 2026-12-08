# Vuerre

*Vue + verre, French for glass. Say it like "vair".*

Liquid glass for Vue: the edge of the glass bends what's behind it like a lens, a thin specular rim catches the light along its curves, and the glass swells and stretches under the pointer on a spring.

Vuerre is a skin first. It puts glass on plain elements or on the components of whichever UI library you already use, and ships a preset for [Nuxt UI](https://ui.nuxt.com). On top of that come glass components built on [Reka UI](https://reka-ui.com), which takes care of keyboard, focus and accessibility.

> **Status: early (0.0.x).** Extracted from a desktop app where it runs in production. Expect the API to change before 1.0.

## What's in it

- **`v-liquid-glass`**: draws a refraction map and a specular rim for each element's own size and corner radius, and redraws them when it resizes.
- **Three materials**, as Apple splits them:
  - `.liquid-glass--clear`: no fill, no blur. For controls floating over pictures.
  - `.liquid-glass--regular`: light blur, with the backdrop's brightness kept in a readable range. For bars with text on them.
  - The thick material for popups: `.liquid-menu`, `.liquid-tooltip`, `.liquid-sheet` and `.liquid-scrim`.
- **`trackLiquidGlassPress()`**: every clickable glass element swells when pressed, stretches and follows a drag with rubber-band resistance, and springs back on release.
- **`trackLiquidGlassPointer()`**: a soft glow that follows the pointer across glass.
- **`autoAttachLiquidGlass()`**: adds refraction to glass that a library renders into a portal, such as menus and dialogs.
- **`animateLiquidMenus()`**: menus open as a drop of glass at the pointer, or at the edge of their trigger, and grow into the card while the items come into focus.
- **`useLiquidLens()`**: the magnifying lens that lifts out of a segmented control while it's held.
- **`LiquidMenu` and `LiquidContextMenu`**: glass menus with one highlight that slides between rows and a card that gives a little under a press-and-drag. A `LiquidMenu` opens over its button and morphs out of it, as menus do on iOS; a context menu grows out of a drop at the pointer.

## Install

```sh
pnpm add vuerre motion-v reka-ui
```

`vue` 3.5+, `motion-v` and `reka-ui` are peer dependencies: the springs run on Motion, and the components are built on Reka.

## Use

```js
import { createApp } from "vue";
import { trackLiquidGlassPointer, trackLiquidGlassPress, vLiquidGlass } from "vuerre";
import "vuerre/glass.css";
import App from "./App.vue";

createApp(App).directive("liquid-glass", vLiquidGlass).mount("#app");
trackLiquidGlassPointer();
trackLiquidGlassPress();
```

```vue
<script setup>
import { GLASS_CLEAR } from "vuerre";
</script>

<template>
  <button v-liquid-glass="GLASS_CLEAR" class="liquid-glass liquid-glass--clear">Play</button>
</template>
```

Glass needs something behind it. Over a flat page it reads as a faint outline, so put it over a picture, a video or scrolling content.

### Menus

```css
@import "vuerre/glass.css";
@import "vuerre/menu.css";
```

```vue
<script setup>
import { LiquidContextMenu, LiquidMenu } from "vuerre";

const items = [
  [
    { label: "Copy", icon: "i-lucide-copy", kbds: ["meta", "c"], onSelect: copy },
    { label: "Move to", icon: "i-lucide-folder", children: [{ label: "Archive", onSelect: archive }] },
  ],
  [{ label: "Delete", icon: "i-lucide-trash-2", destructive: true, onSelect: remove }],
];
</script>

<template>
  <LiquidMenu :items="items" :content="{ align: 'end' }">
    <button class="liquid-glass liquid-glass--clear">More</button>
  </LiquidMenu>

  <LiquidContextMenu :items="items">
    <div class="card">Right-click me</div>
  </LiquidContextMenu>
</template>
```

`items` is a list of items, or a list of groups with a line between them. An item can have a `label`, an `icon`, `kbds`, `destructive`, `disabled`, `children` (a submenu), `type: "label"` or `type: "separator"`, and `onSelect`. `content` is passed to Reka's menu content (`side`, `align`, `onCloseAutoFocus`, …).

A `LiquidMenu` covers its button while it's open: the button draws in, falls away as a drop leaning back towards where it was, and fills out into the card; closing runs it back. It lines up with the button's edge given by `align`, and rises from the button's foot instead when there's no room below. Set `:morph="false"` to open it below the button instead. The menu also opens below the button when it opens to the side or you give it a `sideOffset`, and when the user prefers reduced motion.

Icons given as names are drawn by whatever you provide, so Vuerre doesn't tie you to an icon set:

```js
import { Icon } from "@iconify/vue";
import { liquidIconKey } from "vuerre";

app.provide(liquidIconKey, (name) => h(Icon, { icon: name.replace(/^i-/, "") }));
```

Without one, a name is used as a class, which suits UnoCSS or Tailwind icon classes. You can also pass a component as `icon`.

### With Nuxt UI

```js
// vite.config.js
import ui from "@nuxt/ui/vite";
import { nuxtUiPreset } from "vuerre/nuxt-ui";

export default {
  plugins: [ui({ ui: { ...nuxtUiPreset } })],
};
```

```css
@import "tailwindcss";
@import "@nuxt/ui";
@import "vuerre/glass.css";
@import "vuerre/menu.css";
@import "vuerre/nuxt-ui.css";
```

```js
import { GLASS_THICK, animateLiquidMenus, autoAttachLiquidGlass } from "vuerre";

autoAttachLiquidGlass([
  { selector: ".liquid-menu", options: GLASS_THICK },
  { selector: ".liquid-sheet", options: GLASS_THICK },
]);
animateLiquidMenus();
```

Menus, popovers, selects, tooltips, toasts and modals then become glass, and dropdown and context menu rows share one size. Dropdown and context menus grow out of a drop of glass when they open, and fade back toward it when they close.

## Theming

Set these on `:root` to connect the glass to your design tokens:

| Variable | Default | What it does |
|---|---|---|
| `--lg-tint` | `0` | From 0, clearest, to 1, the thickest fill (iOS's Clear ↔ Tinted) |
| `--lg-shadow-rgb` | `16 16 24` | Colour of shadows and the scrim |
| `--lg-ink-rgb` | `28 28 32` | Colour of the hairline outline in light mode |
| `--lg-accent-rgb` | `0 122 255` | Keyboard focus ring |
| `--lg-sheet-radius` | `22px` | Corner radius of dialogs |

Dark mode follows a `.dark` class on an ancestor, the Tailwind and Nuxt UI convention.

## Browser support

The refraction uses SVG filters inside `backdrop-filter`, which only Chromium supports: Chrome, Edge and WebView2. Safari, other WebKit browsers and Firefox get the frosted fallback with the same rim and press.

## Thanks

- The refraction approach follows kube.io's [Liquid Glass in the Browser: Refraction with CSS and SVG](https://kube.io/blog/liquid-glass-css-svg/).
- The thin-lens profile follows the HarmonyOS AppleUI components.
- The menu material and the feel of the press were tuned against [Glisse](https://github.com/0kzh/glisse) (MIT).

## License

MIT
