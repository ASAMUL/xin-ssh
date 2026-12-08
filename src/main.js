import "@fontsource-variable/inter";
import "@fontsource-variable/noto-sans-sc";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/700.css";
import "@fontsource/fira-code/400.css";
import "@fontsource/fira-code/700.css";
// Victor Mono 的斜体是手写花体，终端里程序输出的斜体、编辑器里的注释会扭成一串连笔字，像乱码；
// 不加载它的斜体字形，浏览器就把正体斜切成普通斜体
import "@fontsource/victor-mono/400.css";
import "@fontsource/victor-mono/700.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/700.css";
import "@fontsource/geist-mono/400.css";
import "@fontsource/geist-mono/700.css";
import "@fontsource/space-mono/400.css";
import "@fontsource/space-mono/700.css";
import "./assets/css/main.css";

import { Icon, addCollection } from "@iconify/vue";
import lucideIcons from "@iconify-json/lucide/icons.json";
import osIcons from "virtual:os-icons";
import { createApp, h } from "vue";
import { createPinia } from "pinia";
import { createRouter, createWebHashHistory } from "vue-router";
import App from "./App.vue";
import { i18n } from "./i18n";
import { applyAppearanceMode } from "./utils/appearanceMode";
import { suppressNativeContextMenu } from "./utils/nativeContextMenu";
import {
  GLASS_THICK,
  autoAttachLiquidGlass,
  liquidIconKey,
  trackLiquidGlassPointer,
  trackLiquidGlassPress,
  vLiquidGlass,
  vLiquidStretch,
} from "vuerre";
import ui from "@nuxt/ui/vue-plugin";

addCollection(lucideIcons);
// 连接的系统图标（devicon 彩色子集），由 vite.config.js 按 config/osIcons.js 裁剪生成
addCollection(osIcons);

// 运行在 Tauri 里时窗口是透明的（Mica/Acrylic 玻璃），CSS 据此切换到半透明底色；
// 浏览器里跑 dev 时保持不透明底色。
if (window.__TAURI_INTERNALS__) {
  document.documentElement.classList.add("native-glass");
}

// 先按系统偏好上色再挂载：settings.json 是异步读的，不抢在挂载前定调的话，
// 深色用户每次启动都会先闪一下白。拿到存档后 settingsStore.hydrate 会再校准一次。
applyAppearanceMode("system");

// Nuxt UI 的 Vue 插件依赖 vue-router（ULink 等组件需要注入的 router）。
// 应用本身不做页面路由，这里只挂一个空路由满足该依赖，请勿移除。
const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: "/",
      component: {
        render: () => null,
      },
    },
  ],
});

const app = createApp(App);

app.use(createPinia());
app.use(router);
app.use(i18n);
app.use(ui);
// 液态玻璃的高光带与折射层，配合 .liquid-glass 材质类使用（材质见 vuerre/glass.css）
app.directive("liquid-glass", vLiquidGlass);
// 分段切换里的选中水滴换位时拉伸回弹
app.directive("liquid-stretch", vLiquidStretch);
// Vuerre 组件（玻璃菜单）里的图标交给 Iconify 画，和 Nuxt UI 的 UIcon 同一条路：
// 名字去掉 i- 前缀（i-lucide-copy → lucide-copy），图标集是上面 addCollection 注册的离线那份
app.provide(liquidIconKey, (name) => h(Icon, { icon: name.replace(/^i-/, "") }));
app.mount("#app");

suppressNativeContextMenu();
trackLiquidGlassPointer();
// 可点的玻璃按住时鼓起、拖动时被拉长并跟着指针，松手弹回
trackLiquidGlassPress();

// 弹出层才是真正展示玻璃的地方：它们浮在卡片、终端、文件列表上，边缘的弯折最明显。
// 菜单、对话框都是厚档：边缘和控件胶囊一样是薄透镜，背后糊得最重（底色和亮度压缩见 vuerre/glass.css 的弹出层）。
autoAttachLiquidGlass([
  { selector: ".liquid-menu", options: GLASS_THICK },
  // 实底窗口（.solid-sheet，远程编辑器、容器日志）已经不是玻璃，高光线和折射都不挂
  { selector: ".liquid-sheet:not(.solid-sheet)", options: GLASS_THICK },
]);
