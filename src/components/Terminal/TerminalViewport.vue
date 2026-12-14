<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useTimeoutFn } from "@vueuse/core";
import { FitAddon } from "@xterm/addon-fit";
import { SearchAddon } from "@xterm/addon-search";
import { Unicode11Addon } from "@xterm/addon-unicode11";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { WebglAddon } from "@xterm/addon-webgl";
import { Terminal } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import { openUrl } from "@tauri-apps/plugin-opener";
import TerminalSearchPanel from "./TerminalSearchPanel.vue";
import { buildSearchDecorations, buildXtermTheme, resolveTerminalTextOptions } from "../../config/terminalThemes";
import { resolveTerminalScrollSensitivity } from "../../config/preferenceOptions";
import { loadCommandHistory, recordCommand, suggestCommand } from "../../services/commandHistory";
import { resolveRemoteHome } from "../../services/workspaceApi";
import { useTerminalGuard } from "../../composables/useTerminalGuard";
import { useTerminalLinks } from "../../composables/useTerminalLinks";
import { createCommandMarks } from "../../utils/commandMarks";
import { createCommandSuggest } from "../../utils/commandSuggest";
import { createTerminalCwd } from "../../utils/terminalCwd";
import { historySearchCommand } from "../../utils/dangerousCommands";
import { registerTerminalLinks } from "../../utils/terminalLinkProvider";
import { parseShellPrompt, readTerminalRow } from "../../utils/shellPrompt";
import { forgetWebgl, touchWebgl } from "../../utils/webglPool";
import { useSessionStore } from "../../stores/sessionStore";
import { useSettingsStore } from "../../stores/settingsStore";
import { useSnippetStore } from "../../stores/snippetStore";
import { useUiStore } from "../../stores/uiStore";
import { isLocalSession } from "../../utils/sessionKind";

const props = defineProps({
  sessionId: { type: String, required: true },
  revision: { type: Number, required: true },
  active: { type: Boolean, default: false },
  // 已按明暗解析好的那一版调色板（resolveThemeVariant 的结果）
  theme: { type: Object, required: true },
  material: { type: String, required: true },
  fontFamily: { type: String, required: true },
  fontSize: { type: Number, required: true },
});

const sessionStore = useSessionStore();
const settingsStore = useSettingsStore();
const snippetStore = useSnippetStore();
const uiStore = useUiStore();
const terminalGuard = useTerminalGuard();
const terminalLinks = useTerminalLinks();
const { t } = useI18n();
// 链接上的修饰键在 Mac 上是 ⌘
const LINK_MODIFIER = /Mac/i.test(navigator.platform) ? "⌘" : "Ctrl";
// URL 指向这些主机时，说的是服务器自己，不是本机
const LOOPBACK_HOSTS = new Set(["localhost", "0.0.0.0", "[::1]", "[::]"]);
// 行列数只在调大小时有用（排 vim / tmux 的版面），停手一秒就收起，不常驻
const SIZE_HINT_MS = 1000;
// 刚挂载、刚切回来时 fit 会顺手校正一次尺寸，字体加载完还会再量一次；那不是用户在调大小，不报
const SIZE_HINT_QUIET_MS = 600;
// 拖选时 selectionChange 会连发很多次，停下来再复制，拖动过程中不要一直写剪贴板
const COPY_ON_SELECT_DELAY_MS = 160;
// 画面闪烁型响铃亮多久
const BELL_FLASH_MS = 180;
const session = computed(() => sessionStore.findSession(props.sessionId));
// 后台终端仍需向原会话回复光标/设备查询；不能因不可见而关闭整个输入通道。
const canSendData = computed(() => session.value?.status === "connected"
  && session.value.terminalRevision === props.revision);
// 本地还是 SSH 在会话创建时就定了，不会变
const isLocal = isLocalSession(session.value);
const viewportRoot = ref(null);
const terminalMount = ref(null);
// 悬停在路径 / 端口上时的提示：{ text, x, y }，相对终端区域
const linkHint = ref(null);
// 调整大小时浮在终端中间的行列数：{ cols, rows }
const sizeHint = ref(null);
// 响铃的「画面闪烁」：闪一下终端外框，不抢焦点也不改缓冲区
const bellFlashing = ref(false);
const { start: scheduleSizeHintHide } = useTimeoutFn(() => { sizeHint.value = null; }, SIZE_HINT_MS, { immediate: false });
const { start: scheduleBellFlashEnd } = useTimeoutFn(() => { bellFlashing.value = false; }, BELL_FLASH_MS, { immediate: false });
let sizeHintQuietUntil = 0;
const searchAddon = shallowRef(null);
const searchPanel = ref(null);
const isSearchOpen = ref(false);
const searchDecorations = computed(() => buildSearchDecorations(props.theme));
// 片段也是联想的候选：新服务器上什么都没敲过时先由它们顶上；多行脚本没法补进一行里，排除。
// 在设置里关掉片段来源后就不再参与，连列表都不必算
const snippetCommands = computed(() => {
  if (!settingsStore.suggestFromSnippets) return [];
  return snippetStore.activeSnippets
    .map((snippet) => snippet.command)
    .filter((command) => command && !command.includes("\n"));
});
let terminal = null;
let fitAddon = null;
let webglAddon = null;
let webglContextListener = null;
let webglUnavailable = false;
let resizeObserver = null;
let commandMarks = null;
let commandSuggest = null;
let terminalCwd = null;
let detachSink = null;
let linkProvider = null;
let layoutFrame = null;
let disposed = false;
let copyOnSelectTimer = null;
let bellAudioContext = null;
// 上一次真正设到 xterm 上的外观；切回这个终端时外观多半没变，没变就不重设
let appliedAppearance = null;
const webglHolder = { release: releaseWebgl };
const listeners = [];

// 终端行为类设置（光标、行高、回滚、制表位……）：都能在运行时改，改完只需要重新量一次格子尺寸
const behaviourOptions = computed(() => ({
  cursorStyle: settingsStore.cursorStyle,
  cursorBlink: settingsStore.cursorBlink,
  cursorInactiveStyle: settingsStore.cursorInactiveStyle,
  lineHeight: settingsStore.terminalLineHeight,
  letterSpacing: settingsStore.terminalLetterSpacing,
  scrollback: settingsStore.terminalScrollback,
  tabStopWidth: settingsStore.terminalTabStopWidth,
  smoothScrollDuration: settingsStore.terminalSmoothScroll,
  // 滚轮速度：档位换算成 xterm 的灵敏度倍数
  scrollSensitivity: resolveTerminalScrollSensitivity(settingsStore.terminalScrollSpeed),
  // 加粗文字用 bright 色：浅色主题下 bright 是「更深一档」，关掉能让加粗的目录不那么跳
  drawBoldTextInBrightColors: settingsStore.terminalBoldAsBright,
  minimumContrastRatio: textOptions().minimumContrastRatio,
  // 设为「选中单词」时右键由 xterm 自己选词；其余档位不选，免得点一下菜单就多出个选区
  rightClickSelectsWord: settingsStore.rightClickBehavior === "selectWord",
}));

// 主题自带的文字选项（字重、最小对比度），用户手动指定对比度时以用户为准：
// 0 表示「跟随主题」——浅色主题 3、深色主题 1
function textOptions() {
  const options = resolveTerminalTextOptions(props.theme);
  const override = settingsStore.terminalMinimumContrast;
  return override > 0 ? { ...options, minimumContrastRatio: override } : options;
}

// 实例只在会话关闭、清屏或重连时销毁；隐藏期间仍解析输出，保留光标和 alternate screen。
onMounted(() => {
  terminal = new Terminal({
    allowProposedApi: true,
    allowTransparency: true,
    fontFamily: props.fontFamily,
    fontSize: props.fontSize,
    ...textOptions(),
    // 光标、行高、回滚、制表位这些都来自设置，见 behaviourOptions
    ...behaviourOptions.value,
    cols: session.value?.terminalColumns ?? 120,
    rows: session.value?.terminalRows ?? 32,
    disableStdin: !canSendData.value,
    theme: buildXtermTheme(props.theme, props.material),
  });
  fitAddon = new FitAddon();
  searchAddon.value = new SearchAddon();
  terminal.loadAddon(fitAddon);
  terminal.loadAddon(searchAddon.value);
  terminal.loadAddon(new Unicode11Addon());
  terminal.unicode.activeVersion = "11";
  terminal.loadAddon(new WebLinksAddon(openTerminalLink));
  terminal.open(terminalMount.value);
  // 路径链接和终端目录都靠 SFTP 去服务器上查，只有 SSH 会话用得上；本地终端里的网址照常能点
  if (!isLocal) {
    linkProvider = registerTerminalLinks(terminal, {
      activate: activateLink,
      hover: showLinkHint,
      leave: () => { linkHint.value = null; },
    });
    // 终端目录跟着这个终端实例走：重连会换一个新终端，旧的目录记录随之作废
    terminalCwd = createTerminalCwd(terminal, {
      loginUser: session.value?.username ?? null,
      resolveLoginHome: () => resolveRemoteHome(props.sessionId),
      onChange: (cwd, { navigate }) => sessionStore.updateTerminalCwd(props.sessionId, props.revision, cwd, { navigate }),
    });
  }
  commandMarks = createCommandMarks(terminal, {
    onCommand: handleCommand,
    onPrompt: (prompt) => terminalCwd?.handlePrompt(prompt),
    knownUsers: () => [session.value?.username].filter(Boolean),
  });
  commandMarks.setTheme(props.theme);
  commandSuggest = createCommandSuggest(terminal, {
    suggest: (input) => suggestCommand(session.value?.profileId ?? null, input, {
      snippets: snippetCommands.value,
      includeGlobal: settingsStore.suggestFromGlobal,
      includeSnippets: settingsStore.suggestFromSnippets,
      ignoreCase: settingsStore.suggestIgnoreCase,
    }),
  });
  commandSuggest.setTheme(props.theme);
  commandSuggest.setEnabled(settingsStore.commandSuggestions);
  commandSuggest.setMinChars(settingsStore.suggestMinChars);
  loadCommandHistory();
  if (settingsStore.commandSuggestions) ensureSnippetsLoaded();
  terminal.attachCustomKeyEventHandler(handleTerminalKey);
  // 捕获阶段：赶在 xterm 自己的粘贴处理之前，生产机上多行粘贴先确认
  terminalMount.value.addEventListener("paste", guardPaste, true);
  listeners.push(
    terminal.onData((data) => {
      if (canSendData.value) {
        commandMarks.handleInput(data);
        commandSuggest.handleInput(data);
        sessionStore.sendSessionTerminalInput(props.sessionId, data).catch((error) => uiStore.setError(error));
      }
    }),
    terminal.onResize(({ cols, rows }) => {
      if (session.value?.terminalRevision === props.revision) {
        sessionStore.resizeSessionTerminal(props.sessionId, cols, rows);
      }
      showSizeHint(cols, rows);
    }),
    // 选中即复制：拖选的时候 selectionChange 会连发，停手后再写一次剪贴板
    terminal.onSelectionChange(scheduleCopyOnSelect),
    terminal.onBell(ringBell),
  );
  sizeHintQuietUntil = performance.now() + SIZE_HINT_QUIET_MS;
  detachSink = sessionStore.attachTerminalSink(props.sessionId, props.revision, (data) => terminal.write(data));
  resizeObserver = new ResizeObserver(scheduleLayout);
  resizeObserver.observe(terminalMount.value);
  updateAppearance();
  document.fonts?.ready.then(scheduleLayout);
});

onBeforeUnmount(() => {
  disposed = true;
  cancelAnimationFrame(layoutFrame);
  clearTimeout(copyOnSelectTimer);
  // 关会话时把音频上下文一起放掉，别让标签页里留一个常驻的音频线程
  bellAudioContext?.close().catch(() => {});
  bellAudioContext = null;
  terminalMount.value?.removeEventListener("paste", guardPaste, true);
  detachSink?.();
  linkProvider?.dispose();
  resizeObserver?.disconnect();
  listeners.forEach((listener) => listener.dispose());
  releaseWebgl();
  commandMarks?.dispose();
  commandSuggest?.dispose();
  terminalCwd?.dispose();
  terminal?.dispose();
});

watch(
  () => [settingsStore.commandSuggestions, settingsStore.suggestMinChars],
  ([enabled, minChars]) => {
    commandSuggest?.setEnabled(enabled);
    commandSuggest?.setMinChars(minChars);
    if (enabled) ensureSnippetsLoaded();
  },
);
watch(canSendData, (enabled) => {
  if (!terminal) return;
  terminal.options.disableStdin = !enabled;
  // 握手期间 fit 只更新本地记录，连上后必须再送一次，远端 PTY 才能追上当前尺寸。
  if (enabled) sessionStore.resizeSessionTerminal(props.sessionId, terminal.cols, terminal.rows);
}, { flush: "sync" });
watch(() => props.active, (active) => {
  if (active) {
    sizeHintQuietUntil = performance.now() + SIZE_HINT_QUIET_MS;
    updateAppearance();
  } else {
    closeSearch(false);
    terminal?.blur();
    sizeHint.value = null;
  }
}, { flush: "post" });
watch(() => [props.theme, props.material, props.fontFamily, props.fontSize], updateAppearance);
// 行为类设置直接改 xterm 的运行时选项：不用重建终端，也不用重设主题
watch(behaviourOptions, (next, previous) => {
  if (!terminal || disposed) return;
  Object.assign(terminal.options, next);
  // 行高 / 字间距会改每个格子的大小，得重新量一遍才能对齐
  if (next.lineHeight !== previous?.lineHeight || next.letterSpacing !== previous?.letterSpacing) {
    scheduleLayout();
  }
}, { deep: true });
// 渲染方式：切到 DOM 就丢掉 WebGL 上下文，切回来再按需分配
watch(() => settingsStore.terminalRenderer, () => updateRenderer());
// 内边距改的是 xterm 外框里的留白，可用格数跟着变，必须重新量一次
watch(() => settingsStore.terminalPadding, () => scheduleLayout());

// 隐藏节点的尺寸为零，不能拿来覆盖 PTY 大小；字体完成加载后再量一次可见区域。
function scheduleLayout() {
  if (disposed || !props.active || layoutFrame !== null) return;
  layoutFrame = requestAnimationFrame(() => {
    layoutFrame = null;
    const mount = terminalMount.value;
    if (disposed || !props.active || !mount?.clientWidth || !mount.clientHeight) return;
    fitAddon.fit();
    updateRenderer();
  });
}

// 切换终端时每次都会走到这里。重设主题不便宜：xterm 会清空字形图集整屏重画，
// 命令标记也会把整个回滚区的提示符装饰撤掉重建——所以外观真变了才设。
function updateAppearance() {
  if (!terminal || !props.active || disposed) return;
  const next = [props.theme, props.material, props.fontFamily, props.fontSize];
  if (!appliedAppearance || next.some((value, index) => value !== appliedAppearance[index])) {
    appliedAppearance = next;
    terminal.options.theme = buildXtermTheme(props.theme, props.material);
    commandMarks.setTheme(props.theme);
    commandSuggest.setTheme(props.theme);
    terminal.options.fontFamily = props.fontFamily;
    terminal.options.fontSize = props.fontSize;
    Object.assign(terminal.options, textOptions());
  }
  scheduleLayout();
  document.fonts?.ready.then(scheduleLayout);
}

// WebGL 上下文由 webglPool 统一分配：最近看过的几个终端留着，切回来不用重建
function updateRenderer() {
  if (!props.active) return;
  // 明确选了 DOM：不再创建 WebGL 上下文，适合虚拟机 / 老显卡上出现花屏、残影的场景
  if (settingsStore.terminalRenderer === "dom") {
    if (webglAddon) releaseWebgl();
    return;
  }
  if (webglAddon) {
    touchWebgl(webglHolder);
    return;
  }
  if (webglUnavailable) return;
  let addon = null;
  try {
    addon = new WebglAddon();
    terminal.loadAddon(addon);
    webglAddon = addon;
    touchWebgl(webglHolder);
    webglContextListener = addon.onContextLoss(() => {
      webglUnavailable = true;
      releaseWebgl();
    });
  } catch (error) {
    // WebView/GPU 不支持时终端仍需可用，该实例后续保持 DOM 渲染。
    webglUnavailable = true;
    addon?.dispose();
      console.warn("[Xin SSH] WebGL unavailable, using DOM renderer", error);
  }
}

function releaseWebgl() {
  forgetWebgl(webglHolder);
  webglContextListener?.dispose();
  webglContextListener = null;
  const addon = webglAddon;
  webglAddon = null;
  addon?.dispose();
}

function showSizeHint(cols, rows) {
  if (performance.now() < sizeHintQuietUntil) return;
  sizeHint.value = { cols, rows };
  scheduleSizeHintHide();
}

function scheduleCopyOnSelect() {
  if (!settingsStore.copyOnSelect) return;
  clearTimeout(copyOnSelectTimer);
  copyOnSelectTimer = setTimeout(copySelectionToClipboard, COPY_ON_SELECT_DELAY_MS);
}

async function copySelectionToClipboard() {
  copyOnSelectTimer = null;
  const selection = terminal?.getSelection();
  if (!selection || disposed) return;
  try {
    await navigator.clipboard.writeText(selection);
  } catch (error) {
    // 窗口没有焦点时系统会拒绝写剪贴板；不该为此弹错误，Ctrl+C 仍然可用
    console.warn("[Xin SSH] copy on select failed", error);
  }
}

// 响铃：服务器发 BEL 时的反馈。闪烁不抢焦点也不改缓冲区；提示音用一段很短的振荡器，
// 不引入音频资源，音量也压得很低
function ringBell() {
  const bell = settingsStore.terminalBell;
  if (bell === "off") return;
  if (bell === "visual") {
    bellFlashing.value = true;
    scheduleBellFlashEnd();
    return;
  }
  playBellSound();
}

function playBellSound() {
  try {
    const AudioContextClass = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContextClass) return;
    bellAudioContext ??= new AudioContextClass();
    const context = bellAudioContext;
    if (context.state === "suspended") context.resume().catch(() => {});
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = 880;
    gain.gain.setValueAtTime(0.06, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.12);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.12);
  } catch (error) {
    console.warn("[Xin SSH] bell sound unavailable", error);
  }
}

function focus() {
  if (props.active && !isSearchOpen.value && session.value?.status !== "authRequired") terminal?.focus();
}

function handleTerminalKey(event) {
  if (!props.active) return false;
  if (event.type === "keydown" && handleExitedShellKey(event)) return false;
  if (event.type === "keydown") commandMarks.noteKeystroke();
  if (event.type === "keydown" && acceptSuggestion(event)) return false;
  if (event.type === "keydown" && guardEnter(event)) return false;
  if (event.type !== "keydown" || !event.ctrlKey || event.altKey || event.metaKey) return true;
  const key = event.key.toLowerCase();
  // Ctrl+↑ / Ctrl+↓ 在执行过的命令之间跳；vim 这类全屏程序里不拦，原样交给它
  if ((key === "arrowup" || key === "arrowdown") && !event.shiftKey
    && commandMarks.jump(key === "arrowup" ? -1 : 1)) {
    event.preventDefault();
    return false;
  }
  if (key === "f" && event.shiftKey) {
    event.preventDefault();
    openSearch();
    return false;
  }
  if (key === "c" && terminal.hasSelection()) {
    event.preventDefault();
    copySelection();
    return false;
  }
  // 保留浏览器的原生 paste 事件，交给 xterm 处理 bracketed paste。
  return key !== "v";
}

// 本地 shell 非正常退出后标签还留着：回车重启、Ctrl+D 关掉，和 Windows Terminal 的习惯一致。
// 这时终端已经不收输入，按键只能在这里接住
function handleExitedShellKey(event) {
  const current = session.value;
  if (!isLocal || current?.status !== "closed" || current.lastDisconnectReason !== "exited") return false;
  if (event.altKey || event.metaKey || event.shiftKey) return false;
  if (!event.ctrlKey && event.key === "Enter") {
    sessionStore.reconnectSession(props.sessionId);
  } else if (event.ctrlKey && event.key.toLowerCase() === "d") {
    sessionStore.closeSession(props.sessionId);
  } else {
    return false;
  }
  event.preventDefault();
  return true;
}

// → / End（设置里可以再加上 Tab）采纳联想：补上的那截走 terminal.input，
// 和用户亲手键入走同一条路发给服务器
function acceptSuggestion(event) {
  const plain = !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey;
  if (!plain) return false;
  const acceptsTab = settingsStore.suggestAcceptTab && event.key === "Tab";
  if (!acceptsTab && event.key !== "ArrowRight" && event.key !== "End") return false;
  const suffix = commandSuggest.accept();
  if (!suffix) return false;
  event.preventDefault();
  terminal.input(suffix);
  return true;
}

// 生产机上回车之前先读出这一行要执行的命令，命中危险规则就先不发回车，弹确认；
// 点了确认再补发回车，取消就什么都不发，命令留在原处可以改。没命中的回车原样放过去。
// vim / top 这类全屏程序里不拦（那里的回车不是在执行命令），输入法选字时的回车也不拦。
function guardEnter(event) {
  const plain = !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey;
  if (!plain || event.key !== "Enter" || event.isComposing) return false;
  if (!terminalGuard.isProduction(session.value) || terminal.buffer.active.type !== "normal") return false;

  const request = terminalGuard.inspectCommand(session.value, readCommandCandidates());
  if (!request) return false;
  event.preventDefault();
  terminalGuard.confirm(request).then((confirmed) => {
    if (disposed) return;
    if (confirmed && canSendData.value) terminal.input("\r");
    focus();
  });
  return true;
}

// 光标所在这一行要执行的命令（长命令折行时拼回整条）。提示符在哪结束不一定认得准，
// 所以按可信程度给出几种读法，生产机保护任何一种命中都拦：
//   ① 从开始按键的那一格往后读——不管提示符长什么样都准；
//   ② 认得出提示符（发行版默认样式）就去掉提示符；
//   ③ bash 的 Ctrl+R 把整行改写成了搜索框，取冒号后面那段；
//   ④ 整行——在 mysql 客户端里敲 drop database 靠它拦。
function readCommandCandidates() {
  const buffer = terminal.buffer.active;
  let start = buffer.baseY + buffer.cursorY;
  while (start > 0 && buffer.getLine(start)?.isWrapped) start -= 1;

  let text = "";
  let line = start;
  do {
    text += readTerminalRow(buffer, line)?.text ?? "";
    line += 1;
  } while (buffer.getLine(line)?.isWrapped);

  const first = readTerminalRow(buffer, start);
  const prompt = first && parseShellPrompt(first);
  const candidates = [
    commandMarks.readInput(),
    prompt && text.slice(prompt.end + 1),
    historySearchCommand(text),
    text,
  ];
  return [...new Set(candidates.map((command) => command?.trim()).filter(Boolean))];
}

function guardPaste(event) {
  if (!terminalGuard.isProduction(session.value)) return;
  const text = event.clipboardData?.getData("text/plain") ?? "";
  if (!text.includes("\n") && !text.includes("\r")) return;

  event.preventDefault();
  event.stopPropagation();
  pasteText(text);
}

// 右键菜单的粘贴不经过浏览器 paste 事件，生产机的多行确认得和快捷键粘贴共用这一处
function pasteText(text) {
  if (!text || !canSendData.value) return;
  terminalGuard.confirmPaste(session.value, text).then((confirmed) => {
    if (disposed) return;
    // terminal.paste 会按 shell 是否开了括号粘贴模式包好再发，和直接粘贴走同一条路
    if (confirmed && canSendData.value) terminal.paste(text);
    focus();
  });
}

// vim / htop / tmux 开了鼠标模式时右键归它们；按住 Shift 绕过，和 xterm 强制选择文本的约定一致
function capturesRightClick(event) {
  return terminal?.modes.mouseTrackingMode !== "none" && !event.shiftKey;
}

// 历史是联想的数据来源，也是「记录命令历史」开关管的对象：两者各有各的开关
function handleCommand(command) {
  terminalCwd?.handleCommand(command);
  if (settingsStore.commandHistoryEnabled) recordCommand(session.value?.profileId ?? null, command);
}

function ensureSnippetsLoaded() {
  if (!snippetStore.loaded) snippetStore.loadSnippets();
}

async function copySelection() {
  const selection = terminal.getSelection();
  if (!selection) return;
  try {
    await navigator.clipboard.writeText(selection);
    if (!disposed && terminal.getSelection() === selection) terminal.clearSelection();
  } catch (error) {
    uiStore.setError(error);
  }
}

// 服务器上打印的 http://localhost:5173 指的是服务器自己：直接在本机打开会连到本机的 5173，
// 所以先把端口转发过来再打开
function openTerminalLink(event, uri) {
  event.preventDefault();
  const url = new URL(uri);
  if (!["http:", "https:"].includes(url.protocol)) return;
  if (LOOPBACK_HOSTS.has(url.hostname) || url.hostname.startsWith("127.")) {
    const port = Number(url.port) || (url.protocol === "https:" ? 443 : 80);
    terminalLinks.openPort(session.value, port, {
      scheme: url.protocol.slice(0, -1),
      path: `${url.pathname}${url.search}${url.hash}`,
    });
    return;
  }
  openUrl(url.href).catch((error) => uiStore.setError(error));
}

function activateLink(link, line) {
  linkHint.value = null;
  if (link.kind === "port") {
    terminalLinks.openPort(session.value, link.port);
    return;
  }
  // 完整路径样式的提示符（user@host:/var/log$）才写得出目录；RHEL 那种只有目录名的说明不了
  const prompt = commandMarks.promptAbove(line);
  terminalLinks.openPath(session.value, link, { promptDir: prompt?.pathStyle === "full" ? prompt.pathText : null });
}

function showLinkHint(link, event) {
  const rect = viewportRoot.value?.getBoundingClientRect();
  if (!rect) return;
  linkHint.value = {
    text: link.kind === "port"
      ? t("terminal.links.forwardHint", { key: LINK_MODIFIER, port: link.port })
      : t("terminal.links.openHint", { key: LINK_MODIFIER }),
    x: event.clientX - rect.left,
    y: event.clientY - rect.top,
  };
}

// 从文件面板拖进来的路径插到光标处：走 paste，shell 开了括号粘贴时原样插入、不会被当成按键执行
function insertText(text) {
  if (!terminal || !text || !canSendData.value) return;
  terminal.paste(text);
  focus();
}

async function openSearch() {
  if (!props.active || disposed) return;
  const selection = terminal?.getSelection()?.trim() ?? "";
  const seed = selection && !selection.includes("\n") && selection.length <= 200 ? selection : "";
  isSearchOpen.value = true;
  await nextTick();
  if (props.active && !disposed && isSearchOpen.value) searchPanel.value?.activate(seed);
}

function closeSearch(refocus = true) {
  if (!isSearchOpen.value) return;
  searchPanel.value?.deactivate();
  isSearchOpen.value = false;
  searchAddon.value?.clearDecorations();
  if (refocus) focus();
}

function toggleSearch() {
  if (isSearchOpen.value) closeSearch();
  else openSearch();
}

defineExpose({
  sessionId: props.sessionId,
  focus,
  openSearch,
  toggleSearch,
  insertText,
  isSearchOpen,
  canSendData,
  hasSelection: () => terminal?.hasSelection() ?? false,
  copySelection,
  pasteText,
  selectAll: () => terminal?.selectAll(),
  capturesRightClick,
});
</script>

<template>
  <div
    ref="viewportRoot"
    v-show="active"
    class="terminal-viewport"
    :class="{ 'bell-flash': bellFlashing }"
    :style="{ '--term-pad': `${settingsStore.terminalPadding}px` }"
    :inert="!active"
    data-terminal-drop
  >
    <div ref="terminalMount" class="terminal-xterm"></div>
    <div v-if="linkHint" class="terminal-link-hint liquid-tooltip" :style="{ left: `${linkHint.x}px`, top: `${linkHint.y}px` }">
      {{ linkHint.text }}
    </div>
    <Transition name="terminal-size-hint">
      <div v-if="sizeHint" class="terminal-size-hint liquid-tooltip">{{ t("terminal.sizeHint", sizeHint) }}</div>
    </Transition>
    <Transition name="terminal-search-pop">
      <TerminalSearchPanel
        v-if="isSearchOpen"
        ref="searchPanel"
        :search-addon="searchAddon"
        :decorations="searchDecorations"
        @click.stop
        @close="closeSearch()"
      />
    </Transition>
  </div>
</template>

<style scoped src="../../assets/css/terminal-viewport.css"></style>
