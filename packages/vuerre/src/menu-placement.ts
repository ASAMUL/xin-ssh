// 菜单开场动画（menu-grow.ts、menu-morph.ts）都要等 Reka 把菜单放好再开始：按没放好的位置量出来的起点是错的。

// 等定位最多等这么多帧，之后不管有没有放好都开始：别的组件库没有 Reka 那个「定位完成」的信号，也不至于一直藏着
const PLACEMENT_WAIT_FRAMES = 12;

// Reka 在算好位置之前，给菜单内联一条 animation: none，同时把外层包装挪到屏幕外；算好就撤掉
function isPlaced(element: HTMLElement): boolean {
  return element.style.animation !== "none";
}

// 「放好」还不够，要等位置稳住：右键菜单第一次打开时，Reka 先拿整个触发区域（比如整块终端）当参照定位一次，
// 下一帧才换成指针那一点重新定位（它的「按指针定位」开关是在菜单打开之后才切的）。
// 按第一次的位置读锚点，菜单就会从离指针老远的那个角长出来；之后再右键开关已经切好，所以只有第一次错。
// 外层包装的位移（Reka 写在内联 transform 上）和算出来的 transform-origin 连续两帧一样，才算稳住
function placement(element: HTMLElement): string {
  return `${element.parentElement?.style.transform ?? ""}|${getComputedStyle(element).transformOrigin}`;
}

/**
 * 等菜单放好、位置稳住后调 placed；还没放好就被关上（或已经不在页面上）调 gone。返回不再等的函数。
 */
export function whenPlaced(element: HTMLElement, placed: () => void, gone: () => void): () => void {
  let frame = 0;
  let waited = 0;
  let last = "";
  const check = () => {
    if (!element.isConnected || element.dataset.state === "closed") return gone();
    const current = isPlaced(element) ? placement(element) : "";
    if ((current && current === last) || ++waited >= PLACEMENT_WAIT_FRAMES) return placed();
    last = current;
    frame = requestAnimationFrame(check);
  };
  frame = requestAnimationFrame(check);
  return () => cancelAnimationFrame(frame);
}
