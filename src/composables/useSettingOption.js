import { computed } from "vue";
import { useSettingsStore } from "../stores/settingsStore";

// 把 store 上的一项设置包成能直接 v-model 的 computed。
// 设置页里每个控件都是「读归一化后的值、写回去时也归一化」，这一层只负责把两边接起来；
// 滑块这类高频控件传 debounceMs，拖的时候界面跟手，松手前后才写一次盘。
export function useSettingOption(key, { debounceMs = 0 } = {}) {
  const settingsStore = useSettingsStore();

  return computed({
    get: () => settingsStore[key],
    set: (value) => settingsStore.setOption(key, value, debounceMs),
  });
}

// 一次声明一页设置要用的所有项：返回的对象里同名属性可以直接 v-model
export function useSettingOptions(definitions) {
  return Object.fromEntries(
    Object.entries(definitions).map(([key, options]) => [
      key,
      useSettingOption(key, typeof options === "number" ? { debounceMs: options } : options),
    ]),
  );
}
