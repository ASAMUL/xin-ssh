import { computed, shallowRef, watch } from "vue";
import { resolveTerminalFontStack } from "../config/terminalThemes";
import { useSettingsStore } from "../stores/settingsStore";

const SYSTEM_FONT_STACK = "Consolas, monospace";

// xterm 只在设字体的那一刻量一次字宽，字体晚到了也不会重新量：格子一直按替补字体的大小排，字挤在一起。
// 所以选中的字体加载完才交出去，没加载完时先用系统自带的等宽字体顶着。
export function useTerminalFontStack() {
  const settingsStore = useSettingsStore();
  const selected = computed(() => resolveTerminalFontStack(settingsStore.terminalFontFamily));
  const loaded = shallowRef(isFontLoaded(selected.value) ? selected.value : SYSTEM_FONT_STACK);

  watch(selected, async (stack) => {
    // 加载失败也照样交出去，字体列表里后面还有替补
    await Promise.allSettled(fontFaces(stack).map((face) => document.fonts.load(face)));
    // 加载途中又换了别的字体，以最后选的为准
    if (stack === selected.value) loaded.value = stack;
  }, { immediate: true });

  return loaded;
}

function isFontLoaded(stack) {
  return fontFaces(stack).every((face) => document.fonts.check(face));
}

// 粗体是单独的字体文件，加粗的输出也得一起等。字号不影响加载哪个文件，随便给一个
function fontFaces(stack) {
  return [`16px ${stack}`, `bold 16px ${stack}`];
}
