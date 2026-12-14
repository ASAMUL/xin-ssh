import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";

export const TERMINAL_BACKGROUND_FITS = ["cover", "contain", "tile"];
export const TERMINAL_BACKGROUND_EXTENSIONS = ["png", "jpg", "jpeg", "webp", "gif", "bmp"];

const MIME_BY_EXTENSION = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  bmp: "image/bmp",
};

// file -> object URL。图片只在工作区里被替换，同一个文件名的内容不会变
// （导入时带时间戳前缀），所以缓存可以一直留到进程结束。
// 但换图等于换文件名，一张 5MB 的壁纸就是一个常驻的 Blob：试过十几张以后内存会一直涨，
// 所以给缓存封顶，超出时从最久没用的那张开始释放（revoke 掉 Blob URL 才会真正回收）。
const objectUrlCache = new Map();
const OBJECT_URL_CACHE_LIMIT = 6;

export function pickBackgroundImage(title) {
  return open({
    title,
    multiple: false,
    directory: false,
    filters: [{ name: "Image", extensions: TERMINAL_BACKGROUND_EXTENSIONS }],
  });
}

export function importTerminalBackground(sourcePath) {
  return invoke("import_terminal_background", { sourcePath });
}

// 拿到可直接塞进 CSS url() 的地址；同一文件重复调用复用同一个 Blob。
export async function resolveTerminalBackgroundUrl(file) {
  if (!file) return null;

  const cached = objectUrlCache.get(file);
  if (cached) {
    // 重新插入一次 = 移到 Map 末尾，表示「最近还在用」
    objectUrlCache.delete(file);
    objectUrlCache.set(file, cached);
    return cached;
  }

  const buffer = await invoke("read_terminal_background", { file });
  const extension = file.split(".").pop()?.toLowerCase() ?? "";
  const blob = new Blob([buffer], { type: MIME_BY_EXTENSION[extension] ?? "image/png" });
  const url = URL.createObjectURL(blob);
  objectUrlCache.set(file, url);
  trimObjectUrlCache();

  return url;
}

// Map 按插入顺序迭代，所以第一项就是最久没用的那张；末尾是刚用过的，
// 也就是屏幕上正在显示的那张，循环条件保证它不会被回收
function trimObjectUrlCache() {
  while (objectUrlCache.size > OBJECT_URL_CACHE_LIMIT) {
    const oldest = objectUrlCache.keys().next().value;
    if (oldest === undefined) return;
    const url = objectUrlCache.get(oldest);
    objectUrlCache.delete(oldest);
    if (url) URL.revokeObjectURL(url);
  }
}

export function normalizeTerminalBackground(background) {
  if (!background?.file) return null;

  return {
    file: background.file,
    opacity: clamp(Number(background.opacity), 0.04, 1, 0.35),
    blur: Math.round(clamp(Number(background.blur), 0, 30, 0)),
    fit: TERMINAL_BACKGROUND_FITS.includes(background.fit) ? background.fit : "cover",
  };
}

function clamp(value, min, max, fallback) {
  if (!Number.isFinite(value)) return fallback;

  return Math.min(max, Math.max(min, value));
}
