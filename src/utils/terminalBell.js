// 终端 BEL 提示音：xterm 6 已移除内置响铃实现，只派发 onBell 事件。
// 用浏览器原生 Web Audio 合成一声短促柔和的正弦提示音，不需要额外音频文件，
// 并做节流，避免在行首长按退格或连按 Tab 时把声音叠成刺耳蜂鸣。
const BELL_COOLDOWN_MS = 160;
const BELL_FREQUENCY_HZ = 880;
const BELL_DURATION_SEC = 0.095;
const BELL_PEAK_GAIN = 0.06;

let audioContext = null;
let lastBellAt = 0;

function resolveAudioContext() {
  if (typeof window === "undefined") return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!audioContext) audioContext = new AudioCtx();
  return audioContext;
}

// 仅在音频上下文可用时发声；某些平台策略下首次调用若被挂起则先恢复再播放，失败静默忽略，不打断终端输入
export function playTerminalBellSound() {
  const now = performance.now();
  if (now - lastBellAt < BELL_COOLDOWN_MS) return;
  lastBellAt = now;

  try {
    const context = resolveAudioContext();
    if (!context) return;
    if (context.state === "suspended") {
      context.resume().catch(() => {});
    }

    const start = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(BELL_FREQUENCY_HZ, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(BELL_PEAK_GAIN, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + BELL_DURATION_SEC);

    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + BELL_DURATION_SEC + 0.01);
  } catch {
    // 音频设备不可用或受沙箱策略限制时静默跳过，避免每次响铃弹错误提示
  }
}
