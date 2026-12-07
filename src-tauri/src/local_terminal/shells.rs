use std::collections::HashSet;
use std::path::{Path, PathBuf};

use serde::Serialize;

/// 本机能开的一种 shell。参数只留在后端：前端只拿 id 回来启动，
/// 网页层就算被注入脚本，也只能从这份探测结果里挑，不能让它跑任意程序。
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalShell {
    pub id: String,
    /// 前端按它挑图标和本地化名称：pwsh / powershell / cmd / gitBash / wsl，Unix 上就是程序名
    pub kind: String,
    pub name: String,
    pub path: String,
    pub is_default: bool,
    #[serde(skip)]
    pub program: PathBuf,
    #[serde(skip)]
    pub args: Vec<String>,
}

impl LocalShell {
    fn new(id: impl Into<String>, kind: &str, name: impl Into<String>, program: PathBuf, args: &[&str]) -> Self {
        Self {
            id: id.into(),
            kind: kind.to_string(),
            name: name.into(),
            path: program.to_string_lossy().into_owned(),
            is_default: false,
            program,
            args: args.iter().map(|arg| arg.to_string()).collect(),
        }
    }
}

pub fn detect_local_shells() -> Vec<LocalShell> {
    let mut shells = platform::detect();
    // 排在第一个的就是默认：Windows 上 pwsh 优先，Unix 上是登录 shell
    if let Some(first) = shells.first_mut() {
        first.is_default = true;
    }
    shells
}

#[cfg_attr(not(windows), allow(dead_code))]
fn existing(path: PathBuf) -> Option<PathBuf> {
    path.is_file().then_some(path)
}

// —— 挑选规则 ——
// 探测分两步：平台代码只负责把真实的注册表、文件、PATH 读出来，
// 挑哪些、怎么排在下面这些纯函数里，测试直接喂测试数据，不依赖跑测试那台机器装了什么。

/// 注册表 Lxss 下一个发行版的原始记录
#[cfg_attr(not(windows), allow(dead_code))]
struct WslEntry {
    guid: String,
    name: String,
    state: u32,
}

// 注册表里 State = 1 才是装好了的发行版，其它值是正在安装或卸载
#[cfg_attr(not(windows), allow(dead_code))]
const WSL_STATE_INSTALLED: u32 = 1;

#[cfg_attr(not(windows), allow(dead_code))]
fn select_wsl_distributions(entries: Vec<WslEntry>, default_guid: Option<&str>) -> Vec<String> {
    let mut distros: Vec<(bool, String)> = entries
        .into_iter()
        // Docker Desktop 自带的发行版只给 Docker 自己用，进去也没有正常的用户环境
        .filter(|entry| entry.state == WSL_STATE_INSTALLED)
        .filter(|entry| !entry.name.to_ascii_lowercase().starts_with("docker-desktop"))
        .map(|entry| (default_guid == Some(entry.guid.as_str()), entry.name))
        .collect();
    // 默认发行版排最前，其余按名字
    distros.sort_by(|left, right| right.0.cmp(&left.0).then_with(|| left.1.cmp(&right.1)));
    distros.into_iter().map(|(_, name)| name).collect()
}

// /etc/shells 里还有 csh、tcsh、dash 这类很少拿来交互的，列出来只是噪音；登录 shell 不受这个限制
#[cfg_attr(windows, allow(dead_code))]
const INTERACTIVE_SHELLS: &[&str] = &["zsh", "bash", "fish", "nu", "pwsh", "ksh"];

#[cfg_attr(windows, allow(dead_code))]
fn parse_etc_shells(content: &str) -> impl Iterator<Item = PathBuf> + '_ {
    content
        .lines()
        .map(str::trim)
        .filter(|line| line.starts_with('/'))
        .map(PathBuf::from)
}

/// 登录 shell 排第一，其余按候选顺序（/etc/shells、PATH）挑交互 shell，按程序名去重
#[cfg_attr(windows, allow(dead_code))]
fn select_unix_shells(
    login_shell: Option<&Path>,
    candidates: impl IntoIterator<Item = PathBuf>,
    is_file: impl Fn(&Path) -> bool,
) -> Vec<LocalShell> {
    let login_shell = login_shell.filter(|path| is_file(path)).map(Path::to_path_buf);
    let mut seen = HashSet::new();
    let mut shells = Vec::new();
    for (index, path) in login_shell.iter().cloned().chain(candidates).enumerate() {
        let Some(name) = path.file_name().and_then(|name| name.to_str()).map(str::to_string) else {
            continue;
        };
        let is_login_shell = index == 0 && login_shell.is_some();
        if !is_login_shell && !INTERACTIVE_SHELLS.contains(&name.as_str()) {
            continue;
        }
        // /bin/bash 和 /usr/bin/bash 常常是同一个，按程序名去重，先到的（登录 shell、/etc/shells）留下
        if !is_file(&path) || !seen.insert(name.clone()) {
            continue;
        }
        // 带 -l 登录启动：从程序坞打开的 App 拿不到用户在 .zprofile 里配的 PATH
        let args: &[&str] = if name == "pwsh" { &["-Login", "-NoLogo"] } else { &["-l"] };
        shells.push(LocalShell::new(format!("unix:{name}"), &name, name.clone(), path, args));
    }
    let fallback = Path::new("/bin/sh");
    if shells.is_empty() && is_file(fallback) {
        shells.push(LocalShell::new("unix:sh", "sh", "sh", fallback.to_path_buf(), &["-l"]));
    }
    shells
}

#[cfg(windows)]
mod platform {
    use std::env;

    use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};
    use winreg::RegKey;

    use super::*;

    const LXSS_KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Lxss";
    const GIT_FOR_WINDOWS_KEY: &str = r"SOFTWARE\GitForWindows";

    pub fn detect() -> Vec<LocalShell> {
        let system_root = env::var_os("SystemRoot")
            .map(PathBuf::from)
            .unwrap_or_else(|| PathBuf::from(r"C:\Windows"));
        let mut shells = Vec::new();

        // -NoLogo：开一个本地终端不需要先看版权行和「安装最新的 PowerShell」广告
        if let Some(pwsh) = find_pwsh() {
            shells.push(LocalShell::new("pwsh", "pwsh", "PowerShell", pwsh, &["-NoLogo"]));
        }
        if let Some(powershell) = existing(system_root.join(r"System32\WindowsPowerShell\v1.0\powershell.exe")) {
            shells.push(LocalShell::new("powershell", "powershell", "Windows PowerShell", powershell, &["-NoLogo"]));
        }
        let cmd = env::var_os("ComSpec")
            .map(PathBuf::from)
            .and_then(existing)
            .or_else(|| existing(system_root.join(r"System32\cmd.exe")));
        if let Some(cmd) = cmd {
            shells.push(LocalShell::new("cmd", "cmd", "Command Prompt", cmd, &[]));
        }
        if let Some(bash) = find_git_bash() {
            shells.push(LocalShell::new("git-bash", "gitBash", "Git Bash", bash, &["--login", "-i"]));
        }
        if let Some(wsl) = existing(system_root.join(r"System32\wsl.exe")) {
            for distro in wsl_distributions() {
                // --cd ~：不加的话会停在 /mnt/c/Users/... 这种 Windows 目录里
                let args = ["-d", distro.as_str(), "--cd", "~"];
                shells.push(LocalShell::new(format!("wsl:{distro}"), "wsl", distro.clone(), wsl.clone(), &args));
            }
        }
        shells
    }

    fn find_pwsh() -> Option<PathBuf> {
        let program_files = env::var_os("ProgramFiles").map(PathBuf::from);
        program_files
            .and_then(|root| existing(root.join(r"PowerShell\7\pwsh.exe")))
            .or_else(|| which::which("pwsh").ok())
    }

    // Git for Windows 的 bin\bash.exe 是带 MSYS 环境的入口；System32\bash.exe 是 WSL 的旧入口，不能拿它当 Git Bash
    fn find_git_bash() -> Option<PathBuf> {
        let from_registry = [HKEY_LOCAL_MACHINE, HKEY_CURRENT_USER].into_iter().find_map(|hive| {
            let key = RegKey::predef(hive).open_subkey(GIT_FOR_WINDOWS_KEY).ok()?;
            let root: String = key.get_value("InstallPath").ok()?;
            git_bash_under(Path::new(&root))
        });
        // 装在 D:\Git 这类自定义位置时注册表不一定有，PATH 里的 git.exe 往上找安装根目录
        let from_path = || {
            let git = which::which("git").ok()?;
            git.ancestors().skip(1).take(3).find_map(git_bash_under)
        };
        let from_common_locations = || {
            let candidates = [
                env::var_os("ProgramFiles").map(|root| PathBuf::from(root).join("Git")),
                env::var_os("LOCALAPPDATA").map(|root| PathBuf::from(root).join(r"Programs\Git")),
                env::var_os("USERPROFILE").map(|root| PathBuf::from(root).join(r"scoop\apps\git\current")),
            ];
            candidates.into_iter().flatten().find_map(|root| git_bash_under(&root))
        };
        from_registry.or_else(from_path).or_else(from_common_locations)
    }

    // 安装根目录下同时有 bin\bash.exe 和 usr\bin 才算 Git for Windows，防止撞上别的工具自带的 bash
    pub(super) fn git_bash_under(root: &Path) -> Option<PathBuf> {
        root.join(r"usr\bin").is_dir().then(|| existing(root.join(r"bin\bash.exe"))).flatten()
    }

    fn wsl_distributions() -> Vec<String> {
        let Ok(lxss) = RegKey::predef(HKEY_CURRENT_USER).open_subkey(LXSS_KEY) else {
            return Vec::new();
        };
        let default_guid: Option<String> = lxss.get_value("DefaultDistribution").ok();
        let entries = lxss
            .enum_keys()
            .flatten()
            .filter_map(|guid| {
                let key = lxss.open_subkey(&guid).ok()?;
                let name: String = key.get_value("DistributionName").ok()?;
                let state: u32 = key.get_value("State").unwrap_or(WSL_STATE_INSTALLED);
                Some(WslEntry { guid, name, state })
            })
            .collect();
        select_wsl_distributions(entries, default_guid.as_deref())
    }
}

#[cfg(not(windows))]
mod platform {
    use std::env;
    use std::fs;

    use super::*;

    pub fn detect() -> Vec<LocalShell> {
        let login_shell = env::var_os("SHELL").map(PathBuf::from);
        let listed = fs::read_to_string("/etc/shells").unwrap_or_default();
        // Homebrew 装的 fish / nu 不一定写进 /etc/shells
        let on_path = INTERACTIVE_SHELLS.iter().filter_map(|name| which::which(name).ok());
        select_unix_shells(login_shell.as_deref(), parse_etc_shells(&listed).chain(on_path), Path::is_file)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ids(shells: &[LocalShell]) -> Vec<&str> {
        shells.iter().map(|shell| shell.id.as_str()).collect()
    }

    fn wsl(guid: &str, name: &str, state: u32) -> WslEntry {
        WslEntry { guid: guid.into(), name: name.into(), state }
    }

    // 假装这台机器上只有这些文件
    fn files(paths: &'static [&'static str]) -> impl Fn(&Path) -> bool {
        move |path: &Path| paths.iter().any(|existing| Path::new(existing) == path)
    }

    #[test]
    fn wsl_skips_docker_and_unfinished_distros_and_puts_default_first() {
        let entries = vec![
            wsl("{1}", "docker-desktop", 1),
            wsl("{2}", "docker-desktop-data", 1),
            wsl("{3}", "Debian", 1),
            wsl("{4}", "Ubuntu-22.04", 1),
            wsl("{5}", "kali-linux", 3),
            wsl("{6}", "Alpine", 1),
        ];
        assert_eq!(
            select_wsl_distributions(entries, Some("{4}")),
            ["Ubuntu-22.04", "Alpine", "Debian"],
        );
    }

    #[test]
    fn wsl_without_default_is_sorted_by_name() {
        let entries = vec![wsl("{1}", "Ubuntu", 1), wsl("{2}", "Arch", 1)];
        assert_eq!(select_wsl_distributions(entries, None), ["Arch", "Ubuntu"]);
    }

    #[test]
    fn etc_shells_ignores_comments_and_blank_lines() {
        let content = "# List of acceptable shells\n\n/bin/bash\n  /bin/zsh  \nnot-a-path\n";
        let paths: Vec<PathBuf> = parse_etc_shells(content).collect();
        assert_eq!(paths, [PathBuf::from("/bin/bash"), PathBuf::from("/bin/zsh")]);
    }

    #[test]
    fn unix_login_shell_first_then_interactive_shells_deduplicated_by_name() {
        let existing = files(&["/opt/homebrew/bin/fish", "/bin/sh", "/bin/bash", "/bin/csh", "/bin/zsh", "/usr/bin/bash"]);
        let candidates = parse_etc_shells("/bin/sh\n/bin/bash\n/bin/csh\n/bin/zsh\n/usr/bin/bash\n/opt/homebrew/bin/nu\n");
        let shells = select_unix_shells(Some(Path::new("/opt/homebrew/bin/fish")), candidates, existing);

        // sh / csh 不是常用交互 shell；/usr/bin/bash 和 /bin/bash 同名只留先到的；nu 文件不存在
        assert_eq!(ids(&shells), ["unix:fish", "unix:bash", "unix:zsh"]);
        assert_eq!(shells[1].path, "/bin/bash");
        assert_eq!(shells[0].args, ["-l"]);
    }

    #[test]
    fn unix_login_shell_is_kept_even_if_uncommon() {
        let shells = select_unix_shells(Some(Path::new("/bin/tcsh")), [PathBuf::from("/bin/zsh")], files(&["/bin/tcsh", "/bin/zsh"]));
        assert_eq!(ids(&shells), ["unix:tcsh", "unix:zsh"]);
    }

    #[test]
    fn unix_missing_login_shell_is_skipped_and_pwsh_gets_its_own_flags() {
        let shells = select_unix_shells(
            Some(Path::new("/usr/local/bin/zsh")),
            [PathBuf::from("/usr/local/bin/pwsh")],
            files(&["/usr/local/bin/pwsh"]),
        );
        assert_eq!(ids(&shells), ["unix:pwsh"]);
        assert_eq!(shells[0].args, ["-Login", "-NoLogo"]);
    }

    #[test]
    fn unix_falls_back_to_sh_only_when_it_exists() {
        assert_eq!(ids(&select_unix_shells(None, Vec::new(), files(&["/bin/sh"]))), ["unix:sh"]);
        assert!(select_unix_shells(None, Vec::new(), files(&[])).is_empty());
    }

    // 跑测试这台机器上的真实探测：不断言装了哪些，只断言结果自洽
    #[test]
    fn detection_on_this_machine_is_consistent() {
        let shells = detect_local_shells();
        assert!(!shells.is_empty(), "no shell detected");
        assert!(shells[0].is_default);
        assert_eq!(shells.iter().filter(|shell| shell.is_default).count(), 1);
        let unique: HashSet<&str> = shells.iter().map(|shell| shell.id.as_str()).collect();
        assert_eq!(unique.len(), shells.len(), "duplicate shell ids: {:?}", ids(&shells));
        assert!(shells.iter().all(|shell| shell.program.is_file()), "missing program: {shells:#?}");
        if cfg!(windows) {
            assert!(shells.iter().any(|shell| shell.id == "cmd"), "cmd.exe not found");
        }
    }

    #[cfg(windows)]
    #[test]
    fn git_bash_needs_both_bin_bash_and_usr_bin() {
        let root = tempfile::tempdir().unwrap();
        std::fs::create_dir_all(root.path().join(r"bin")).unwrap();
        std::fs::write(root.path().join(r"bin\bash.exe"), b"").unwrap();
        // 只有 bin\bash.exe：可能是别的工具自带的 bash，不认
        assert_eq!(platform::git_bash_under(root.path()), None);

        std::fs::create_dir_all(root.path().join(r"usr\bin")).unwrap();
        assert_eq!(platform::git_bash_under(root.path()), Some(root.path().join(r"bin\bash.exe")));
    }
}
