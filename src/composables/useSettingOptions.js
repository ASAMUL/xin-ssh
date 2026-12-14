import { computed } from "vue";
import { useSettingsStore } from "../stores/settingsStore";

// 把 settingsStore 里的几项设置包成能直接 v-model 的 computed，同名返回：
//   const { cursorStyle, cursorBlink } = useSettingOptions(["cursorStyle", "cursorBlink"]);
// 读到的是归一化后的值，写回去时也归一化。滑块传 debounceMs：拖的时候界面跟手，停手才写一次盘
export function useSettingOptions(keys, debounceMs = 0) {
  const settingsStore = useSettingsStore();

  return Object.fromEntries(keys.map((key) => [
    key,
    computed({
      get: () => settingsStore[key],
      set: (value) => settingsStore.setOption(key, value, debounceMs),
    }),
  ]));
}
