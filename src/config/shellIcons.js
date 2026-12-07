// 本地 shell 的图标。和 osIcons.js 一样会被 vite.config.js 读取（只把用到的 devicon 打进包），
// 所以不能 import 任何浏览器侧模块。
// 返回值和 osIcons 目录项同形（{ icon, mono }），标签上的 OsIconTile 可以直接用。

const KIND_ICONS = {
  pwsh: "i-devicon-powershell",
  powershell: "i-devicon-powershell",
  cmd: "i-devicon-windows11",
  gitBash: "i-devicon-git",
  bash: "i-devicon-bash",
  zsh: "i-devicon-zsh",
  fish: "i-devicon-fish",
};

// WSL 发行版只能按名字认：注册表里是 Ubuntu-22.04、Debian、kali-linux 这种
const WSL_DISTRO_ICONS = [
  ["ubuntu", "i-devicon-ubuntu"],
  ["debian", "i-devicon-debian"],
  ["kali", "i-devicon-kalilinux"],
  ["arch", "i-devicon-archlinux"],
  ["alma", "i-devicon-almalinux"],
  ["rocky", "i-devicon-rockylinux"],
  ["fedora", "i-devicon-fedora"],
  ["suse", "i-devicon-opensuse"],
  ["oracle", "i-devicon-oracle"],
];
const WSL_FALLBACK_ICON = "i-devicon-linux";

// nu、ksh 这类 devicon 里没有标的，用线性终端图标占位；单色标要跟随文字色，见 OsIconTile
const FALLBACK_SHELL_ICON = { icon: "i-lucide-square-terminal", mono: true };

export const SHELL_DEVICON_NAMES = [
  ...new Set([
    ...Object.values(KIND_ICONS),
    ...WSL_DISTRO_ICONS.map(([, icon]) => icon),
    WSL_FALLBACK_ICON,
  ]),
].map((icon) => icon.slice("i-devicon-".length));

export function resolveShellIcon(shell) {
  if (shell?.kind === "wsl") {
    const name = String(shell.name ?? "").toLowerCase();
    const match = WSL_DISTRO_ICONS.find(([key]) => name.includes(key));
    return { icon: match?.[1] ?? WSL_FALLBACK_ICON, mono: false };
  }
  const icon = KIND_ICONS[shell?.kind];
  return icon ? { icon, mono: false } : FALLBACK_SHELL_ICON;
}
