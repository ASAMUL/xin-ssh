import { h, inject, type Component, type InjectionKey, type VNodeChild } from "vue";

// 组件里的图标怎么画由应用决定：Vuerre 不绑任何图标库。应用在根上 provide 一个「名字 → 图标」的函数，
// 比如 Nuxt UI 的项目交给 @iconify/vue：app.provide(liquidIconKey, (name) => h(Icon, { icon: name.replace(/^i-/, "") }))。
// 没提供时把名字当类名画一个空 span，配合 UnoCSS / Tailwind 的图标类也能用。
export type IconRenderer = (name: string) => VNodeChild;

export const liquidIconKey: InjectionKey<IconRenderer> = Symbol("vuerre-icon");

export function useIconRenderer(): (icon: string | Component) => VNodeChild {
  const render = inject(liquidIconKey, null);
  return (icon) => {
    if (typeof icon !== "string") return h(icon);
    return render ? render(icon) : h("span", { class: icon, "aria-hidden": "true" });
  };
}
