// 本地终端前端的判断规则：退出后关不关标签、标签上挂什么图标、后端报错能不能翻译
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { localShellExitOutcome } from "../src/utils/localShellExit.js";
import { SHELL_DEVICON_NAMES, resolveShellIcon } from "../src/config/shellIcons.js";
import { isLocalSession } from "../src/utils/sessionKind.js";
import { messages } from "../src/i18n/messages.js";

const require = createRequire(import.meta.url);

describe("shell 退出后的标签", () => {
  it("退出码 0 是用户自己敲了 exit，直接关标签", () => {
    assert.deepEqual(localShellExitOutcome({ reason: "exited", exitCode: 0 }), { action: "close" });
  });

  it("非 0 留着标签并提示退出码", () => {
    assert.deepEqual(localShellExitOutcome({ reason: "exited", exitCode: 1 }), { action: "notice", code: 1 });
    // Windows 上被强杀的进程退出码是很大的无符号数
    assert.deepEqual(localShellExitOutcome({ reason: "exited", exitCode: 3221225786 }), { action: "notice", code: 3221225786 });
  });

  it("拿不到退出码也留着标签，只说已退出", () => {
    assert.deepEqual(localShellExitOutcome({ reason: "exited" }), { action: "notice", code: null });
    assert.deepEqual(localShellExitOutcome({ reason: "exited", exitCode: null }), { action: "notice", code: null });
  });

  it("用户关的标签不再提示", () => {
    assert.deepEqual(localShellExitOutcome({ reason: "client" }), { action: "none" });
    assert.deepEqual(localShellExitOutcome({}), { action: "none" });
    assert.deepEqual(localShellExitOutcome(), { action: "none" });
  });
});

describe("shell 图标", () => {
  // 测试数据照后端探测结果的样子写
  const shell = (kind, name = kind) => ({ id: kind, kind, name, path: "" });

  it("Windows 自带的几种 shell 用各自的品牌标", () => {
    assert.equal(resolveShellIcon(shell("pwsh", "PowerShell")).icon, "i-devicon-powershell");
    assert.equal(resolveShellIcon(shell("powershell", "Windows PowerShell")).icon, "i-devicon-powershell");
    assert.equal(resolveShellIcon(shell("cmd", "Command Prompt")).icon, "i-devicon-windows11");
    assert.equal(resolveShellIcon(shell("gitBash", "Git Bash")).icon, "i-devicon-git");
  });

  it("WSL 按发行版名认，大小写和版本号都不影响", () => {
    assert.equal(resolveShellIcon(shell("wsl", "Ubuntu-22.04")).icon, "i-devicon-ubuntu");
    assert.equal(resolveShellIcon(shell("wsl", "kali-linux")).icon, "i-devicon-kalilinux");
    assert.equal(resolveShellIcon(shell("wsl", "openSUSE-Tumbleweed")).icon, "i-devicon-opensuse");
    assert.equal(resolveShellIcon(shell("wsl", "AlmaLinux-9")).icon, "i-devicon-almalinux");
    // 认不出来的发行版用 Linux 企鹅，不要退到单色终端图标
    assert.deepEqual(resolveShellIcon(shell("wsl", "NixOS")), { icon: "i-devicon-linux", mono: false });
  });

  it("devicon 里没有的 shell 用跟随文字色的终端图标", () => {
    assert.deepEqual(resolveShellIcon(shell("nu")), { icon: "i-lucide-square-terminal", mono: true });
    assert.deepEqual(resolveShellIcon(undefined), { icon: "i-lucide-square-terminal", mono: true });
  });

  it("用到的 devicon 名字在图标集里都存在，否则打包时会报错", () => {
    const { icons, aliases = {} } = JSON.parse(readFileSync(require.resolve("@iconify-json/devicon/icons.json"), "utf8"));
    const missing = SHELL_DEVICON_NAMES.filter((name) => !icons[name] && !aliases[name]);
    assert.deepEqual(missing, []);
  });
});

describe("会话类型", () => {
  it("只有 kind 为 local 的才是本地会话，SSH 会话和空值都不是", () => {
    assert.equal(isLocalSession({ kind: "local" }), true);
    assert.equal(isLocalSession({ profileId: "p1", host: "10.0.0.1" }), false);
    assert.equal(isLocalSession(null), false);
  });
});

describe("后端错误码", () => {
  // 后端报什么码，前端就按码翻译；漏一个，用户看到的就是 localShell.notFound 这种原文
  const rust = readFileSync(new URL("../src-tauri/src/error.rs", import.meta.url), "utf8");
  const codes = [...rust.matchAll(/pub const \w+: &str = "([^"]+)";/g)].map((match) => match[1]);

  it("能从 error.rs 读到错误码", () => {
    assert.ok(codes.includes("localShell.notFound"));
    assert.ok(codes.includes("localShell.spawnFailed"));
  });

  for (const [locale, translation] of Object.entries(messages)) {
    it(`${locale} 每个错误码都有翻译`, () => {
      assert.deepEqual(codes.filter((code) => !translation.errors?.codes?.[code]), []);
    });
  }
});
