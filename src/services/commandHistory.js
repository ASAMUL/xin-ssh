// 命令联想用的历史。只存在本机 IndexedDB：不进可同步的工作区目录，
// 同步工作区、换电脑都不会把谁敲过什么命令带走。
//
// 每条连接一份、全局一份，都是「最近用过的在前」。联想时先找这台服务器上敲过的，
// 再找别的服务器上敲过的，最后找命令片段——新服务器上什么都没敲过时，片段也能先顶上。
import { createStore, del, get, set } from "idb-keyval";
import { createSerialQueue } from "../utils/serialQueue";

const historyStore = createStore("xin-terminal-command-history", "history");
const HISTORY_KEY = "commands";
const HISTORY_VERSION = 1;
const PROFILE_LIMIT = 2000;
const GLOBAL_LIMIT = 5000;
const MAX_COMMAND_LENGTH = 500;
// 敲命令的节奏很密，攒一秒再落盘
const SAVE_DELAY_MS = 1000;
// 看着像带了密码 / 令牌的命令不记：服务器的 shell 历史里本来就有一份，本机不该再多一份副本
const SECRET_PATTERN = /(pass(word|wd)?|token|secret|api[_-]?key|credential)s?\s*[=:]|--password\b|\s-p\S/i;
const enqueueHistoryWrite = createSerialQueue();

let history = { global: [], profiles: {} };
let loading = null;
let saveTimer = null;

export function loadCommandHistory() {
  loading ??= get(HISTORY_KEY, historyStore)
    .then((stored) => {
      if (stored?.version !== HISTORY_VERSION) return;
      // 加载期间已经记下的命令更新，排在存档前面
      history = {
        global: mergeRecent(history.global, stored.global, GLOBAL_LIMIT),
        profiles: Object.fromEntries(
          [...new Set([...Object.keys(stored.profiles ?? {}), ...Object.keys(history.profiles)])].map((id) => [
            id,
            mergeRecent(history.profiles[id], stored.profiles?.[id], PROFILE_LIMIT),
          ]),
        ),
      };
    })
    .catch((error) => console.warn("[Xin SSH] command history unavailable", error));
  return loading;
}

// command 是提示符后面的原样文字（只去了行尾空白），开头的空格要留给这里判断
export function recordCommand(profileId, command) {
  if (!shouldRemember(command)) return;

  history.global = remember(history.global, command, GLOBAL_LIMIT);
  if (profileId) {
    history.profiles[profileId] = remember(history.profiles[profileId] ?? [], command, PROFILE_LIMIT);
  }
  scheduleSave();
}

// options 来自设置里的「提示来源」：片段、其他连接的记录各有一档开关，忽略大小写是额外的一遍慢扫描。
// 先按大小写敏感的方式扫一遍（绝大多数输入走这条），没命中且开了忽略大小写才做第二次比较，
// 这样开了选项的人多付一次比较，没开的人一分钱都不用付。
export function suggestCommand(profileId, input, {
  snippets = [],
  includeGlobal = true,
  includeSnippets = true,
  ignoreCase = false,
} = {}) {
  if (!input) return null;

  const sources = [
    profileId ? history.profiles[profileId] : null,
    includeGlobal ? history.global : null,
    includeSnippets ? snippets : null,
  ];
  for (const commands of sources) {
    const match = firstMatch(commands, input);
    if (match) return match;
  }
  if (!ignoreCase) return null;

  const needle = input.toLowerCase();
  for (const commands of sources) {
    const match = firstMatchIgnoreCase(commands, input, needle);
    if (match) return match;
  }
  return null;
}

// 历史是「最近用过的在前」的数组，最多 2000（单连接）+ 5000（全局）条，每次按键都从头
// find 一遍太浪费。按首字母分一次桶，之后只扫「同字母开头」的那一小撮（通常几十条）。
// 桶按数组本身缓存在 WeakMap 里：recordCommand 每次都返回新数组，旧桶跟着失效，不需要手动清。
const bucketsByCommands = new WeakMap();

function bucketOf(commands) {
  let buckets = bucketsByCommands.get(commands);
  if (buckets) return buckets;

  buckets = new Map();
  for (const command of commands) {
    const key = (command[0] ?? "").toLowerCase();
    const bucket = buckets.get(key);
    if (bucket) bucket.push(command);
    else buckets.set(key, [command]);
  }
  bucketsByCommands.set(commands, buckets);
  return buckets;
}

function bucketIndex(commands, input) {
  return bucketOf(commands).get((input[0] ?? "").toLowerCase());
}

function firstMatch(commands, input) {
  if (!commands?.length) return null;
  return bucketIndex(commands, input)?.find(
    (command) => command.length > input.length && command.startsWith(input),
  ) ?? null;
}

function firstMatchIgnoreCase(commands, input, needle) {
  if (!commands?.length) return null;
  return bucketIndex(commands, input)?.find(
    (command) => command.length > input.length
      && command.slice(0, input.length).toLowerCase() === needle,
  ) ?? null;
}

export async function clearCommandHistory() {
  clearTimeout(saveTimer);
  history = { global: [], profiles: {} };
  await enqueueHistoryWrite(() => del(HISTORY_KEY, historyStore));
}

function shouldRemember(command) {
  return command.length >= 2
    && command.length <= MAX_COMMAND_LENGTH
    // bash 的 HISTCONTROL=ignorespace 约定：空格开头的命令是用户明确不想留痕的
    && !/^\s/.test(command)
    && !SECRET_PATTERN.test(command);
}

function remember(commands, command, limit) {
  return [command, ...commands.filter((item) => item !== command)].slice(0, limit);
}

function mergeRecent(recent = [], stored = [], limit) {
  return [...new Set([...recent, ...stored])].slice(0, limit);
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const snapshot = { version: HISTORY_VERSION, global: history.global, profiles: { ...history.profiles } };
    enqueueHistoryWrite(() => set(HISTORY_KEY, snapshot, historyStore))
      .catch((error) => console.warn("[Xin SSH] command history save failed", error));
  }, SAVE_DELAY_MS);
}
