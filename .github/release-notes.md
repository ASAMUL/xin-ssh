## 更新内容 / What's changed

## 0.1.7

- 版本号更新至 0.1.7。
  Version bumped to 0.1.7.
- 中英文 README 新增「改代码时需要注意的地方」一节：汇总版本号要同步修改的三处、新增一个设置项需要改动的完整链路，以及几个容易踩的坑，方便贡献者照着改。
  Added a "When you change the code" section to both READMEs: the three places to update the version number, the full chain of files to touch when adding a setting, and several easy-to-miss pitfalls, so contributors have a checklist to follow.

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
