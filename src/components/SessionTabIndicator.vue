<script setup>
import { computed } from "vue";

// 顶栏会话胶囊里那颗共享的樱色水滴。单独一个组件：滑动、横向滚动时几何会连续地改，
// 写在 SessionTabs 的模板里的话，每改一次整排标签（连同每个标签的右键菜单、关闭按钮）都要重渲染一遍。
// state 由 SessionTabs 量好后原样传进来（同一个 reactive 对象），只有这里读它的字段，改动也只重渲染这里。
// 样式在 session-tabs.css：子组件的根节点同样带父组件的 scoped 属性
const props = defineProps({
  state: { type: Object, required: true },
  production: { type: Boolean, default: false },
});

const style = computed(() => {
  const { x, width, clipLeft, clipRight } = props.state;
  const result = { translate: `${x}px 0`, width: `${width}px` };
  if (clipLeft > 0 || clipRight > 0) {
    result.clipPath = `inset(-4px ${clipRight}px -4px ${clipLeft}px round 999px)`;
  }
  return result;
});
</script>

<template>
  <span
    class="tab-indicator"
    data-slot="indicator"
    :class="{
      ready: state.ready,
      animate: state.animate,
      hidden: state.hidden,
      production,
    }"
    :style="style"
    aria-hidden="true"
  ></span>
</template>
