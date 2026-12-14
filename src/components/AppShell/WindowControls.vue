<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useUiStore } from "../../stores/uiStore";

// 只给 Windows / Linux 用：macOS 走系统原生红绿灯（见 tauri.macos.conf.json）
const { t } = useI18n();
const uiStore = useUiStore();
const appWindow = window.__TAURI_INTERNALS__ ? getCurrentWindow() : null;

// 最大化以后按钮要变成「还原」的样子（两个叠起来的方框），所以得知道窗口当前是不是最大化。
// Tauri 没有单独的「最大化」事件，只能：改完之后主动问一次 + 每次尺寸变化再问一次
// （双击标题栏最大化走的也是尺寸变化那条路）
const isMaximized = ref(false);
let unlistenResized = null;
let unlistenScale = null;
let disposed = false;
let resizeTimer = 0;

// 图形尺寸跟着系统 DPI 走，不再写死 10px。
// Windows 标题栏的这几个符号是按「10 个设备无关像素」画的；这里先乘上缩放换到设备像素、
// 四舍五入成整数，再换回 CSS px —— 100% 是 10px，125% 落在 10.4px、150% 回到 10px，
// 描边始终落在整设备像素上，不会出现半像素导致发虚。换显示器时 scaleFactor 会变，跟着重算
const GLYPH_DIPS = 10;
const scaleFactor = ref(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1);
const glyphSize = computed(() => {
  const scale = scaleFactor.value > 0 ? scaleFactor.value : 1;
  return `${Math.round(GLYPH_DIPS * scale) / scale}px`;
});

async function readScaleFactor() {
  if (!appWindow?.scaleFactor) return;
  try {
    const scale = await appWindow.scaleFactor();
    if (scale > 0) scaleFactor.value = scale;
  } catch (error) {
    console.warn("[Xin SSH] window scale factor unavailable", error);
  }
}

async function readMaximized() {
  if (!appWindow) return;
  try {
    isMaximized.value = await appWindow.isMaximized();
  } catch (error) {
    // 权限缺失或窗口正在销毁时读不到状态：图标留在原样，不影响其余操作
    console.warn("[Xin SSH] window maximize state unavailable", error);
  }
}

// 拖窗口边缘时 resize 事件一秒能来几十次，每次问一遍 IPC 太浪费；
// 攒到停手再问一次，够跟上「双击标题栏最大化」这类操作
function scheduleReadMaximized() {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    resizeTimer = 0;
    readMaximized();
  }, 120);
}

onMounted(async () => {
  await readMaximized();
  await readScaleFactor();
  if (!appWindow) return;

  const unlisten = await appWindow.onResized(() => {
    scheduleReadMaximized();
  });
  if (disposed) unlisten();
  else unlistenResized = unlisten;

  // 窗口拖到另一块缩放不同的显示器上时，图形尺寸要跟着换
  const scaleListener = await appWindow.onScaleChanged(({ payload }) => {
    if (payload?.scaleFactor > 0) scaleFactor.value = payload.scaleFactor;
  });
  if (disposed) scaleListener();
  else unlistenScale = scaleListener;
});

onBeforeUnmount(() => {
  disposed = true;
  clearTimeout(resizeTimer);
  unlistenResized?.();
  unlistenResized = null;
  unlistenScale?.();
  unlistenScale = null;
});

async function minimizeWindow() {
  await appWindow?.minimize();
}

async function toggleMaximizeWindow() {
  await appWindow?.toggleMaximize();
  // 尺寸事件稍后才到，先问一次，按钮点下去当场就换图标
  await readMaximized();
}

// 关闭走应用层确认（未保存文件 / 传输中任务），不直接关窗
function closeWindow() {
  if (appWindow) uiStore.requestWindowClose();
}
</script>

<template>
  <!-- 三颗按钮的图形是自己画的矢量，不用图标库：Windows 标题栏的这几个符号是 10×10 的
       细线（1px 描边），图标库的版本线条更粗、圆角更大，凑在一起就和系统窗口不一样了 -->
  <div class="window-controls" :style="{ '--caption-glyph': glyphSize }" @mousedown.stop>
    <button
      type="button"
      class="window-control minimize"
      :aria-label="t('window.minimize')"
      @click.stop="minimizeWindow"
    >
      <svg class="window-glyph" viewBox="0 0 10 10" aria-hidden="true">
        <path d="M0 5h10" />
      </svg>
    </button>
    <button
      type="button"
      class="window-control maximize"
      :aria-label="t(isMaximized ? 'window.restore' : 'window.maximize')"
      :aria-pressed="isMaximized"
      @click.stop="toggleMaximizeWindow"
    >
      <!-- 最大化：一个方框；最大化之后换成「还原」：左下完整方框 + 右上被挡住一角的方框 -->
      <svg v-if="!isMaximized" class="window-glyph" viewBox="0 0 10 10" aria-hidden="true">
        <rect x="0.5" y="0.5" width="9" height="9" />
      </svg>
      <svg v-else class="window-glyph" viewBox="0 0 10 10" aria-hidden="true">
        <rect x="0.5" y="2.5" width="7" height="7" />
        <path d="M2.5 2.5V0.5h7v7h-2" />
      </svg>
    </button>
    <button
      type="button"
      class="window-control close"
      :aria-label="t('window.close')"
      @click.stop="closeWindow"
    >
      <svg class="window-glyph" viewBox="0 0 10 10" aria-hidden="true">
        <path d="M0.5 0.5l9 9M9.5 0.5l-9 9" />
      </svg>
    </button>
  </div>
</template>

<style scoped src="../../assets/css/window-controls.css"></style>
