## 更新内容 / What's changed

**新功能 / New**

- **更多设置**：设置窗口分成外观、终端、补全、编辑器、连接、通用六类，新增三十多项，默认值都和以前一样。感谢 [@mr-luya](https://github.com/mr-luya) 提议并贡献了其中大部分。
  **More settings**: the settings window now has six groups (Appearance, Terminal, Completion, Editor, Connection, General) with over thirty new options. Defaults match the previous behaviour. Thanks to [@mr-luya](https://github.com/mr-luya) for the idea and most of the work.
- **终端**：光标形状、闪烁和失焦样式（带实时预览），行高、字间距、边距、回滚行数、最小对比度；选中即复制，右键可以改成复制粘贴或选中单词；响铃、滚轮速度、平滑滚动。画面花屏时可以换成 DOM 渲染。
  **Terminal**: cursor shape, blink and unfocused style with a live preview; line height, letter spacing, padding, scrollback and minimum contrast; copy on select; right-click to copy / paste or select a word; bell, wheel speed and smooth scrolling. Switch to the DOM renderer if the screen shows artefacts.
- **命令联想**：可以设置起始字符数、用 Tab 采纳、忽略大小写，选择提示来源，单独关掉命令记录。
  **Command suggestions**: set the minimum characters, accept with Tab, ignore case, choose the sources, or turn off command recording on its own.
- **文件编辑器**：字体、字号、缩进、自动换行、行号、空白字符、自动补全、自动闭合括号都能调。补全会列出文档里出现过的词，纯文本和配置文件也有候选。
  **File editor**: font, size, indent, word wrap, line numbers, whitespace, autocomplete and auto-closing brackets are all adjustable. Autocomplete also offers words already in the document, so plain text and config files get suggestions too.
- **启动与窗口**：可以选择启动时不恢复上次的会话、关窗时不再确认；监控刷新间隔、首页样式和各个面板的显隐也放进了设置。
  **Startup and window**: choose not to restore the last sessions or not to confirm on close. The monitor interval, home layout and panel visibility are in settings too.
- 输入框和文件编辑器的右键菜单换成了和别处一样的玻璃菜单。
  Text fields and the file editor now use the same glass right-click menu as the rest of the app.

**修复 / Fixed**

- 用内置字体恢复会话、或在设置里换字体时，终端的字不再挤在一起。
  Terminal text is no longer squeezed together when sessions are restored with a bundled font or when you switch fonts.
- 文件编辑器的行号和正文对齐了。
  Line numbers in the file editor line up with the text.
- 窗口最大化后，按钮会变成「还原」的图标。
  The maximise button turns into a restore button once the window is maximised.
- 换下来的旧壁纸和终端背景图，导入满 7 天且不再使用时，会在启动时自动清理。
  Old wallpapers and terminal backgrounds you no longer use are cleaned up at startup once they are 7 days old.

## 下载 / Download

| 系统 / OS | 选这个文件 / Pick this file |
| --- | --- |
| Windows | `*_x64-setup.exe` |
| macOS · Apple 芯片 / Apple silicon（实验性 / experimental） | `*_aarch64.dmg` |
| macOS · Intel（实验性 / experimental） | `*_x64.dmg` |
| Linux（实验性 / experimental） | `*_amd64.AppImage` / `*_amd64.deb` / `*.x86_64.rpm` |

## 首次打开 / First launch

安装包暂时没有数字签名。/ The installers are not code-signed yet.

- **Windows**：如果弹出「Windows 已保护你的电脑」，点「更多信息」→「仍要运行」。
  If SmartScreen says "Windows protected your PC", click "More info" → "Run anyway".
- **macOS**：如果提示「已损坏，无法打开」，在终端里运行下面这行，再打开即可。
  If macOS says the app is damaged, run this in Terminal and open it again:

  ```sh
  xattr -cr "/Applications/Xin SSH.app"
  ```
