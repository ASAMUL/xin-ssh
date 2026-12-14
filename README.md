<div align="center">

<img src="src-tauri/icons/128x128@2x.png" width="120" alt="Xin SSH" />

# Xin SSH

像本地资源管理器一样操作远程服务器。

**简体中文** · [English](README.en.md)

![License](https://img.shields.io/badge/license-MIT-c4627a)
![Tauri](https://img.shields.io/badge/Tauri-2-24c8db)
![Vue](https://img.shields.io/badge/Vue-3-42b883)
![Rust](https://img.shields.io/badge/Rust-russh-b7410e)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/screenshots/workspace-dark.webp" />
  <img src=".github/assets/screenshots/workspace-light.webp" alt="工作区：终端、文件面板和主机概览在同一个窗口里" />
</picture>

## 简介

Xin SSH 是一个 SSH 客户端，把终端、文件管理和主机监控放在同一个窗口里。

它让文件管理当主角：服务器上的文件，你可以像在自己电脑上一样拖拽、双击、右键。终端就在旁边，两边还会互相配合。

- **不碰你的服务器**：不装 agent，不改 `.bashrc`，不注入脚本，所有功能都在客户端完成
- **轻**：基于 Tauri 2，用系统自带的 WebView，不额外打包一个 Chromium
- **还在早期**：版本号还是 0.1.x，主要在 Windows 11 上开发和测试

是的，图标是一个猫耳少女。不，这不影响它连服务器。

## 功能

### 文件管理

- 路径栏、前进后退、多选、右键菜单；几万个文件的目录也不卡
- 拖拽上传，整个文件夹也行；同名文件会问你覆盖、跳过还是改名
- 传输可以暂停、断点续传，传完用 SHA-256 核对
- 双击文件在内置编辑器里打开，保存直接写回服务器
- **Ctrl + V** 把剪贴板里的文件、截图或文字直接存到服务器
- 右键在服务器上压缩、解压（zip、tar.gz），不用下载下来再传回去
- 目录占用分析：一眼看出是哪个目录把磁盘塞满了
- 权限用勾选框改，还会用大白话告诉你这组权限是什么意思
- 浏览 Docker 容器里的文件（只读）、查看容器日志，已经停止的容器也能看日志

### 终端

- 终端里 `cd` 到哪，文件面板就跟到哪
- 按住 Ctrl / ⌘ 点终端里的路径：文件在编辑器里打开并跳到那一行，目录在文件面板里打开
- 点一下服务器打印的端口（比如 `listening on :8080`），自动转发到本机并在浏览器里打开
- 文件拖进终端自动填上路径；从桌面拖进来，先上传到终端当前目录再填路径
- **命令联想**：打字时用灰字补出历史里匹配的命令，按 → / End（可选 Tab）采纳；来源、起始字数和大小写都能在设置里调
- **命令标记**：提示符自动上色，跑了 3 秒以上的命令在右侧显示耗时，Ctrl + ↑ / ↓ 在命令之间跳
- **命令片段**：常用命令存起来，点一下就发
- **生产机保护**：给连接打开「生产环境」，之后敲 `rm -rf`、`drop database`，或者粘贴多行命令，回车前都会先让你确认
- 同一个连接可以开多个终端，断线自动重连，重新打开应用时恢复上次的标签页

### 主机监控

- 侧栏主机概览：系统信息、CPU 走势、内存（已用 / 缓存 / 空闲）、磁盘、网速、占用最高的进程和服务
- 首页的「继续会话」卡片实时显示 CPU、内存和延迟。卡片上趴着一只打盹的猫，服务器忙起来（CPU 或内存到 80%）它就醒了

### 连接与安全

- 认证方式：密码、私钥（ed25519 / RSA / ECDSA，支持口令）、本机 SSH agent、keyboard-interactive 二次验证
- 首次连接记下主机指纹，之后指纹对不上就拒绝连接
- 保存的密码和私钥用 ChaCha20-Poly1305 加密，只存在你自己的电脑上
- 连接分组、收藏、最近使用、拖拽排序，自动识别服务器发行版并配上图标
- 导入 `~/.ssh/config`（要经跳板机的主机暂时会跳过），导出连接配置
- SSH 隧道（本地端口转发）
- 还有没保存的文件或正在传的任务时，关窗前会先问你

### 外观

- iOS 风格的液态玻璃界面，深色、浅色两套
- 自带深浅两张壁纸，也能换成自己的；玻璃的通透程度可以调
- 终端主题：自家的墨樱（深色）和墨樱 · 昼（浅色），以及 Catppuccin、Tokyo Night、Rosé Pine、Gruvbox Material、Nord、Vesper、Dracula、Poimandres
- 七款等宽字体可选，终端默认用 WebGL 渲染，也可以在设置里换成 DOM（虚拟机、远程桌面上更稳）
- 中文 / English

### 设置

设置窗口左边分六类，改完立即生效，也会自动存盘：

- **外观**：明暗、玻璃通透度、应用壁纸（深浅各一张，可见度和模糊可调）
- **终端**：光标形状、闪烁、失焦时的样式、行高、字间距、内容边距、最小对比度、回滚行数、制表位宽度、选中即复制、加粗用亮色、右键行为（菜单 / 复制粘贴 / 选中单词）、响铃（关闭 / 画面闪烁 / 提示音）、滚轮速度、平滑滚动、渲染方式
- **补全**：命令联想开关、起始字符数、Tab 采纳、忽略大小写、提示来源（本连接 / 其他连接 / 命令片段）、本机命令记录的开关与清空
- **编辑器**：字体跟随终端或单独指定、字号、Tab 宽度、自动换行、自动补全、行号、高亮当前行、括号匹配、自动闭合括号、显示空白字符
- **连接**：SSH 保活间隔、主机监控刷新间隔
- **通用**：语言、首页列表样式、面板显隐、显示隐藏文件、文件面板跟随终端目录、关闭窗口前确认、顶部「全部会话」按钮的显示方式、配置目录

终端配色、字体、字号和背景图仍在终端工具栏的「外观」面板里，可以一边调一边看效果。

换下来的壁纸和终端背景图会自动清理：图片复制在配置目录的 `backgrounds/` 下，
换图、清背景、删连接之后，不再被任何记录引用的那几张会在下次启动（或下一次改背景）时删掉。

## 截图

截图会跟着你的 GitHub 深浅色主题切换。

**首页**：所有连接一览，正在进行的会话放在最上面

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/screenshots/home-dark.webp" />
  <img src=".github/assets/screenshots/home-light.webp" alt="首页：会话卡片和连接列表" />
</picture>

**设置**：深浅色、玻璃效果和壁纸

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/screenshots/settings-dark.webp" />
  <img src=".github/assets/screenshots/settings-light.webp" alt="设置：外观" />
</picture>

## 下载

去 [Releases](https://github.com/ASAMUL/xin-ssh/releases) 下载对应系统的安装包：

- **Windows**：`-setup.exe`
- **macOS**：`.dmg`，Apple 芯片选 `aarch64`，Intel 选 `x64`
- **Linux**：`AppImage`、`deb` 或 `rpm`

macOS 和 Linux 版是实验性的，欢迎在 issue 里告诉我们实际情况。

安装包暂时没有数字签名，第一次打开时：

- **Windows** 可能弹出「Windows 已保护你的电脑」，点「更多信息」→「仍要运行」
- **macOS** 如果提示「已损坏，无法打开」，在终端里运行 `xattr -cr "/Applications/Xin SSH.app"` 再打开

## 从源码运行

需要先装好：

- Node.js 和 [pnpm](https://pnpm.io/)
- [Rust](https://www.rust-lang.org/tools/install)（stable）
- Tauri 2 的系统依赖，见 [Tauri 官方文档](https://v2.tauri.app/start/prerequisites/)

```sh
pnpm install
pnpm tauri dev     # 开发模式
pnpm tauri build   # 打包安装程序
pnpm test          # 跑前端单元测试
```

## 改代码时需要注意的地方

这一节给改代码的人看：哪些地方必须同步改，以及几个容易踩的坑。

### 改版本号

版本号是 `0.1.6`，**三处必须一致**：

| 文件 | 字段 | 作用 |
| --- | --- | --- |
| `package.json` | `version` | 前端包版本 |
| `src-tauri/tauri.conf.json` | `version` | 安装包显示版本和文件名 |
| `src-tauri/Cargo.toml` | `[package].version` | Rust crate 版本 |

不用动的地方：`src-tauri/tauri.demo.conf.json` 没有 `version` 字段，会继承主配置；`packages/vuerre/package.json` 是内部组件库，版本独立；`pnpm-lock.yaml` 里的 `0.1.6` 是依赖 `citty` 的版本，跟应用无关。改完重新 `pnpm tauri build` 即可。

### 加一个设置项（终端类选项的完整链路）

一个设置项会在下面这些地方出现。以「光标形状」为例，缺一处就可能读不到、存不上或改了不生效：

1. **`src-tauri/src/models.rs`** 的 `WorkspaceSettings`：加字段，用 `#[serde(default = "...")]` 给默认值，并在 `impl Default` 里补上。这一步最关键——后端 `save_settings` 的字段白名单来自序列化后的这个结构体，字段没在这里声明，前端保存会直接报 `Unknown setting`。旧存档缺字段时靠 `serde(default)` 兜底，一般不用改 `schemaVersion`；只有**重命名/删掉**旧字段才需要在 `migrate_legacy_fields()` 里折算。
2. **`src/config/preferenceOptions.js`**：可选值数组、默认值、归一化函数（如 `oneOf` / `clampInteger`）都写在这里。滑块的范围（min / max / step / fallback）也只在这一个地方定义，设置页和读档兜底共用。
3. **`src/stores/settingsStore.js`**：普通项只加进 `OPTION_DEFINITIONS` 一张表——getter 由表自动生成，写盘统一走 `setOption(key, value)`。要跟主题、明暗、布局联动的特殊项才单独写 getter，并把归一化函数登记到 `EXTRA_OPTION_NORMALIZERS`，这样 `setOption` 也能改它。
4. **`src/components/Settings/TerminalSettings.vue`**（或对应的分类组件）：用 `useSettingOptions({ key: debounceMs })` 声明，拿到的同名属性直接 `v-model`。滑块传 `DEFAULT_OPTION_WRITE_DEBOUNCE_MS` 防抖写盘，开关和下拉传 `0`。`src/composables/useSettingOption.js` 只是把 store 包成 `v-model`，通常不用改。
5. **`src/components/Terminal/TerminalViewport.vue`**：把选项接到 xterm 实例。分两类，接错地方就会「改了不生效」：
   - **外观类**（主题、字体、字号、行高、字间距…）：加进 `updateAppearance()` 的 `next` 比对数组，并写回 `terminal.options`。这里有 `appliedAppearance` 缓存，只有数组里的值变了才重设——重设主题会清空字形图集整屏重画，不能每次都做。新值没进这个数组，切回终端时就不会生效。
   - **行为类**（光标、响铃、回滚、右键、滚动…）：加进 `behaviourOptions`，由那个 `watch` 直接 `Object.assign(terminal.options, next)`，不用重建终端。会改变格子大小的（行高、字间距、内边距）要触发 `scheduleLayout()` 重新量尺寸。
6. **`src/i18n/messages.js`**：`zh-CN` 和 `en-US` 两份文案都要加，key 保持一致。

### 几个容易踩的坑

- **读取永远走归一化**：前端所有读取都经过 settingsStore 的 getter / `OPTION_DEFINITIONS`，拿到的一定是合法值；不要在组件里再写一遍「这个值认不认识」的判断。
- **归一化值和滑块范围只有一份**：别在设置页里另写一套可选值或边界，改 `preferenceOptions.js` 一处即可。
- **写盘只有一个入口**：设置页里统一用 `setOption`，它负责归一化 → 立即预览 → 防抖 → 串行写盘。绕开它直接改 `settings` 会丢失这些行为。
- **保存失败不回滚**：`applySettingsPatch` / `setOption` 是乐观更新，写盘失败只在界面报错，内存里已是新值，下次启动会回落到旧值——这是刻意设计，不是 bug。
- **旧值改名要迁移**：改了某个值的字符串（比如右键行为从 `paste` 改成 `copyPaste`），在 `preferenceOptions.js` 的 `LEGACY_*` 映射里折算，老存档才不会悄悄回退到默认值。
- **不进配置的东西**：密码、私钥口令、OTP、`sessionId` 和终端输出永远不写进配置目录；配置里的 `sessionRestore` 只存连接引用和界面位置。

## 技术栈

| 部分 | 用了什么 |
| --- | --- |
| 应用外壳 | Tauri 2 |
| SSH / SFTP | Rust：russh、russh-sftp、tokio |
| 界面 | Vue 3、Nuxt UI 4、Tailwind CSS 4、Pinia、vue-i18n |
| 终端 | xterm.js 6（WebGL 渲染） |
| 编辑器 | CodeMirror 6 |
| 动画 | dotlottie-web |

## 参与贡献

欢迎提 issue 和 PR。

如果你发现了 bug：恭喜，它现在是我们共同的 bug 了。

## 致谢

Xin SSH 的很多代码，是和 [Claude](https://claude.com/claude-code) 结对写出来的。这份 README 也是它写的。

[Linux.do](https://linux.do) 真诚、友善、团结、专业的中文社区，互联网论坛的一股清流。

动态图标来自 [lucide-motion-vue](https://github.com/respeak-io/lucide-motion-vue)。图形是 [Lucide](https://lucide.dev)（ISC），动效改编自 [lucide-animated](https://lucide-animated.com)（MIT）和 [animate-ui](https://github.com/imskyleen/animate-ui)（MIT + Commons Clause）。

空状态和连接失败时的两只猫来自 [LottieFiles](https://lottiefiles.com)，按 Lottie Simple License 分发，不在本项目的 MIT 许可范围内，详见 [src/assets/lottie/LICENSE.md](src/assets/lottie/LICENSE.md)。会话卡片上打盹的那只是我们自己画的。

## 许可证

[MIT](LICENSE)
