// 深色玻璃上压不住的彩色标：主色太暗（Debian 的深红、bash / zsh 的近黑、PowerShell 和 Unix 的深蓝……），
// 标签条那圈淡淡的白边托不起来，Debian 那道细旋涡几乎看不见。
// 深色下只给这几个提亮、白边加重，别的标颜色原样：统一提亮会把 Ubuntu 橙、Windows 蓝也洗浅，
// 每个都垫浅色底座又会在深色标签条上亮成一排白点（标签上本来就去掉了底座，见 session-tabs.css）。
// 名单是把项目用到的 devicon 全摆在深色玻璃底色上逐个看出来的；Oracle、Proxmox 是小字标，提亮也认不出，不在里面
export const DIM_ON_DARK_ICONS = Object.freeze([
  "i-devicon-debian",
  "i-devicon-bash",
  "i-devicon-zsh",
  "i-devicon-kalilinux",
  "i-devicon-unix",
  "i-devicon-powershell",
  "i-devicon-amazonwebservices",
]);

const DIM_ON_DARK = new Set(DIM_ON_DARK_ICONS);

export function isDimOnDark(icon) {
  return DIM_ON_DARK.has(icon);
}
