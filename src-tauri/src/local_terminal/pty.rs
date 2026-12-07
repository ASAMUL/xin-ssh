use std::io::{ErrorKind, Read, Write};
use std::path::PathBuf;
use std::sync::mpsc as std_mpsc;
use std::thread;

use portable_pty::{native_pty_system, Child, ChildKiller, CommandBuilder, MasterPty, PtySize};
use serde::Serialize;
use tauri::{AppHandle, Emitter};
use tokio::sync::{mpsc, oneshot};
use tokio::time::{Duration, Instant};
use tokio_util::sync::CancellationToken;

use super::shells::LocalShell;
use super::LocalTerminalRegistry;
use crate::error::{local_shell_spawn_failed, AppError};
use crate::util::incomplete_utf8_suffix_len;

// 和 SSH 终端发同一个事件、同样的字段，前端的 xterm 缓冲和接收器原样复用；多一个 exitCode
const TERMINAL_EVENT: &str = "terminal-event";
const CLOSE_REASON_CLIENT: &str = "client";
const CLOSE_REASON_EXITED: &str = "exited";
// 输出合批的两个阈值和 SSH 终端一致，见 ssh/shell.rs
const FLUSH_INTERVAL_MS: u64 = 8;
const FLUSH_THRESHOLD_BYTES: usize = 128 * 1024;
const READ_CHUNK_BYTES: usize = 16 * 1024;
// 读线程攒在通道里的块数上限：前端处理不过来时让读线程停下，不在内存里无限堆输出
const OUTPUT_QUEUE_CHUNKS: usize = 64;
// Windows 上 shell 退出后 ConPTY 不会自己给读端 EOF，要等我们关掉伪终端；
// 先留一小段时间把最后几行输出收完再关
const EXIT_DRAIN_MS: u64 = 300;
// Unix 上读端先 EOF 时，等子进程回收拿退出码的上限
const EXIT_WAIT_MS: u64 = 2_000;

pub(crate) enum LocalControl {
    Resize { columns: u16, rows: u16 },
}

/// 起好的 shell：输入走独立写线程，控制消息（改尺寸）交给事件循环，它独占伪终端主端
pub(crate) struct SpawnedShell {
    pub input: std_mpsc::Sender<Vec<u8>>,
    master: Box<dyn MasterPty + Send>,
    killer: Box<dyn ChildKiller + Send + Sync>,
    output: mpsc::Receiver<Vec<u8>>,
    exit: oneshot::Receiver<Option<u32>>,
}

pub(crate) fn spawn_shell(
    shell: &LocalShell,
    cwd: Option<PathBuf>,
    columns: u16,
    rows: u16,
) -> Result<SpawnedShell, AppError> {
    let spawn_error = |error: &dyn std::fmt::Display| local_shell_spawn_failed(&shell.name, error);
    let pair = native_pty_system()
        .openpty(PtySize { rows: rows.max(1), cols: columns.max(1), pixel_width: 0, pixel_height: 0 })
        .map_err(|error| spawn_error(&error))?;

    let mut command = CommandBuilder::new(&shell.program);
    command.args(&shell.args);
    if let Some(cwd) = cwd.filter(|dir| dir.is_dir()) {
        command.cwd(cwd);
    }
    command.env("TERM", "xterm-256color");
    command.env("COLORTERM", "truecolor");
    // 从程序坞启动的 App 拿不到用户 shell 里的 LANG，zsh 会把中文文件名显示成转义码
    #[cfg(target_os = "macos")]
    if std::env::var_os("LANG").is_none() {
        command.env("LANG", "en_US.UTF-8");
    }

    let child = pair.slave.spawn_command(command).map_err(|error| spawn_error(&error))?;
    // 子进程起来后主进程这边不再持有从端，Unix 上 shell 退出时读端才能收到 EOF
    drop(pair.slave);
    let killer = child.clone_killer();
    let reader = pair.master.try_clone_reader().map_err(|error| spawn_error(&error))?;
    let writer = pair.master.take_writer().map_err(|error| spawn_error(&error))?;

    let (input, input_receiver) = std_mpsc::channel();
    let (output_sender, output) = mpsc::channel(OUTPUT_QUEUE_CHUNKS);
    let (exit_sender, exit) = oneshot::channel();
    spawn_writer(writer, input_receiver);
    spawn_reader(reader, output_sender);
    spawn_exit_waiter(child, exit_sender);

    Ok(SpawnedShell { input, master: pair.master, killer, output, exit })
}

// 写伪终端是阻塞调用，shell 不读输入时会一直卡住；放在自己的线程里，不占 IPC 和异步运行时
fn spawn_writer(mut writer: Box<dyn Write + Send>, input: std_mpsc::Receiver<Vec<u8>>) {
    thread::spawn(move || {
        while let Ok(data) = input.recv() {
            if writer.write_all(&data).and_then(|_| writer.flush()).is_err() {
                break;
            }
        }
    });
}

fn spawn_reader(mut reader: Box<dyn Read + Send>, output: mpsc::Sender<Vec<u8>>) {
    thread::spawn(move || {
        let mut chunk = vec![0u8; READ_CHUNK_BYTES];
        loop {
            match reader.read(&mut chunk) {
                Ok(0) => break,
                Ok(read) => {
                    // 事件循环已经结束（接收端丢了）就别再读，读端一关伪终端也能顺利收尾
                    if output.blocking_send(chunk[..read].to_vec()).is_err() {
                        break;
                    }
                }
                Err(error) if error.kind() == ErrorKind::Interrupted => continue,
                Err(_) => break,
            }
        }
    });
}

fn spawn_exit_waiter(mut child: Box<dyn Child + Send + Sync>, exit: oneshot::Sender<Option<u32>>) {
    thread::spawn(move || {
        let code = child.wait().ok().map(|status| status.exit_code());
        let _ = exit.send(code);
    });
}

pub(crate) async fn run_local_terminal(
    app: AppHandle,
    registry: LocalTerminalRegistry,
    session_id: String,
    attempt_id: Option<String>,
    generation: u64,
    shell: SpawnedShell,
    mut control: mpsc::UnboundedReceiver<LocalControl>,
    cancellation: CancellationToken,
) {
    let SpawnedShell { master, mut killer, mut output, mut exit, .. } = shell;
    let events = EventSink { app: &app, session_id: &session_id, attempt_id: attempt_id.as_deref() };
    let mut buffer: Vec<u8> = Vec::new();
    let mut flush_deadline: Option<Instant> = None;
    let mut finish_deadline: Option<Instant> = None;
    let mut output_open = true;
    let mut exit_code: Option<Option<u32>> = None;
    let mut closed_by_client = false;

    loop {
        if !output_open && exit_code.is_some() {
            break;
        }
        let flush_timer = sleep_until(flush_deadline);
        let finish_timer = sleep_until(finish_deadline);

        tokio::select! {
            biased;
            _ = cancellation.cancelled() => {
                closed_by_client = true;
                break;
            }
            Some(LocalControl::Resize { columns, rows }) = control.recv() => {
                let size = PtySize { rows: rows.max(1), cols: columns.max(1), pixel_width: 0, pixel_height: 0 };
                let _ = master.resize(size);
            }
            chunk = output.recv(), if output_open => match chunk {
                Some(data) => {
                    buffer.extend_from_slice(&data);
                    if buffer.len() >= FLUSH_THRESHOLD_BYTES {
                        events.flush(&mut buffer);
                        flush_deadline = None;
                    } else if flush_deadline.is_none() {
                        flush_deadline = Some(Instant::now() + Duration::from_millis(FLUSH_INTERVAL_MS));
                    }
                }
                None => {
                    output_open = false;
                    if exit_code.is_none() {
                        finish_deadline = Some(Instant::now() + Duration::from_millis(EXIT_WAIT_MS));
                    }
                }
            },
            code = &mut exit, if exit_code.is_none() => {
                exit_code = Some(code.ok().flatten());
                if output_open {
                    finish_deadline = Some(Instant::now() + Duration::from_millis(EXIT_DRAIN_MS));
                }
            }
            _ = flush_timer => {
                events.flush(&mut buffer);
                flush_deadline = None;
            }
            _ = finish_timer => break,
        }
    }

    if closed_by_client {
        let _ = killer.kill();
    }
    if !buffer.is_empty() {
        events.emit("output", Some(String::from_utf8_lossy(&buffer).into_owned()), None, None);
    }
    // 先丢接收端让读线程退出，再关伪终端：旧版 Windows 的 ClosePseudoConsole 会等输出被读完，
    // 而且可能阻塞一会儿，放到阻塞线程里，不卡异步运行时
    drop(output);
    tauri::async_runtime::spawn_blocking(move || drop(master));
    registry.finish(&session_id, generation);

    let (reason, code) = if closed_by_client {
        (CLOSE_REASON_CLIENT, None)
    } else {
        (CLOSE_REASON_EXITED, exit_code.flatten())
    };
    events.emit("closed", None, Some(reason), code);
}

pub(crate) fn emit_connected(app: &AppHandle, session_id: &str, attempt_id: Option<&str>) {
    EventSink { app, session_id, attempt_id }.emit("connected", None, None, None);
}

async fn sleep_until(deadline: Option<Instant>) {
    match deadline {
        Some(deadline) => tokio::time::sleep_until(deadline).await,
        None => std::future::pending::<()>().await,
    }
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct LocalTerminalEvent<'a> {
    session_id: &'a str,
    attempt_id: Option<&'a str>,
    kind: &'a str,
    data: Option<String>,
    reason: Option<&'a str>,
    exit_code: Option<u32>,
}

struct EventSink<'a> {
    app: &'a AppHandle,
    session_id: &'a str,
    attempt_id: Option<&'a str>,
}

impl EventSink<'_> {
    fn emit(&self, kind: &str, data: Option<String>, reason: Option<&str>, exit_code: Option<u32>) {
        let _ = self.app.emit(
            TERMINAL_EVENT,
            LocalTerminalEvent {
                session_id: self.session_id,
                attempt_id: self.attempt_id,
                kind,
                data,
                reason,
                exit_code,
            },
        );
    }

    fn flush(&self, buffer: &mut Vec<u8>) {
        if let Some(text) = drain_complete_utf8(buffer) {
            self.emit("output", Some(text), None, None);
        }
    }
}

// 只取出完整的 UTF-8 前缀，被切开的多字节字符留到下一批，中文不会在批次边界上变成乱码
fn drain_complete_utf8(buffer: &mut Vec<u8>) -> Option<String> {
    let emit_len = buffer.len() - incomplete_utf8_suffix_len(buffer);
    if emit_len == 0 {
        return None;
    }
    let text = String::from_utf8_lossy(&buffer[..emit_len]).into_owned();
    buffer.drain(..emit_len);
    Some(text)
}

#[cfg(test)]
mod tests {
    use super::*;

    const WAIT: Duration = Duration::from_secs(20);
    const CURSOR_QUERY: &[u8] = b"\x1b[6n";

    #[test]
    fn split_chinese_character_waits_for_the_next_batch() {
        let bytes = "ab中".as_bytes();
        let mut buffer = bytes[..bytes.len() - 1].to_vec();
        assert_eq!(drain_complete_utf8(&mut buffer).as_deref(), Some("ab"));
        assert_eq!(buffer.len(), 2, "the two leading bytes of 中 stay behind");

        buffer.push(bytes[bytes.len() - 1]);
        assert_eq!(drain_complete_utf8(&mut buffer).as_deref(), Some("中"));
        assert!(buffer.is_empty());
        assert_eq!(drain_complete_utf8(&mut buffer), None);
    }

    // 下面几个测试真的起一个伪终端跑 shell：Windows 用 cmd（每台都有），Unix 用 sh；
    // 不带登录参数，免得读到跑测试那台机器的用户配置
    fn test_shell() -> LocalShell {
        #[cfg(windows)]
        let program = std::env::var_os("ComSpec")
            .map(PathBuf::from)
            .unwrap_or_else(|| PathBuf::from(r"C:\Windows\System32\cmd.exe"));
        #[cfg(not(windows))]
        let program = PathBuf::from("/bin/sh");
        LocalShell {
            id: "test".into(),
            kind: "test".into(),
            name: "test shell".into(),
            path: program.to_string_lossy().into_owned(),
            is_default: false,
            program,
            args: Vec::new(),
        }
    }

    fn looks_like_prompt(text: &str) -> bool {
        if cfg!(windows) {
            text.contains('>')
        } else {
            text.contains('$') || text.contains('#')
        }
    }

    // 要找的字在命令里拆开写（cmd 用 ^，sh 用空引号）：终端回显的命令行里不会提前出现完整的字，
    // 读到它只能说明命令真的执行了
    fn echo_split(left: &str, right: &str) -> Vec<u8> {
        let command = if cfg!(windows) {
            format!("echo {left}^{right}\r")
        } else {
            format!("echo {left}''{right}\r")
        };
        command.into_bytes()
    }

    /// 一直读到输出满足条件。顺手回答 ConPTY 启动时的光标位置查询：
    /// 不回答，shell 就一直不出提示符——前端先放开输入再转发输出，就是为了这个
    async fn read_until(shell: &mut SpawnedShell, what: &str, done: impl Fn(&str) -> bool) -> String {
        let deadline = Instant::now() + WAIT;
        let mut seen: Vec<u8> = Vec::new();
        let mut answered = 0;
        loop {
            let text = String::from_utf8_lossy(&seen).into_owned();
            if done(&text) {
                return text;
            }
            let chunk = tokio::time::timeout_at(deadline, shell.output.recv())
                .await
                .unwrap_or_else(|_| panic!("timed out waiting for {what}; output so far: {text:?}"))
                .unwrap_or_else(|| panic!("output closed before {what}; output so far: {text:?}"));
            seen.extend_from_slice(&chunk);
            let queries = seen.windows(CURSOR_QUERY.len()).filter(|window| *window == CURSOR_QUERY).count();
            for _ in answered..queries {
                shell.input.send(b"\x1b[1;1R".to_vec()).unwrap();
            }
            answered = queries;
        }
    }

    async fn wait_for_exit(shell: &mut SpawnedShell) -> Option<u32> {
        let exit = async {
            loop {
                tokio::select! {
                    code = &mut shell.exit => break code.ok().flatten(),
                    // 退出前后还有输出（提示符、换行），一直收着，别让读线程堵住
                    Some(_) = shell.output.recv() => {}
                }
            }
        };
        tokio::time::timeout(WAIT, exit).await.expect("shell did not exit in time")
    }

    #[test]
    fn real_shell_runs_a_command_resizes_and_reports_its_exit_code() {
        tauri::async_runtime::block_on(async {
            let mut shell = spawn_shell(&test_shell(), None, 100, 30).expect("spawn shell");
            read_until(&mut shell, "the first prompt", looks_like_prompt).await;

            shell.input.send(echo_split("xin-pty", "-ok")).unwrap();
            read_until(&mut shell, "the echo output", |text| text.contains("xin-pty-ok")).await;

            // 改尺寸走主端，shell 活着的时候不能报错
            let size = PtySize { rows: 40, cols: 120, pixel_width: 0, pixel_height: 0 };
            shell.master.resize(size).expect("resize");

            shell.input.send(b"exit 3\r".to_vec()).unwrap();
            assert_eq!(wait_for_exit(&mut shell).await, Some(3));
        });
    }

    #[test]
    fn chinese_round_trips_through_the_pty_as_utf8() {
        tauri::async_runtime::block_on(async {
            let mut shell = spawn_shell(&test_shell(), None, 100, 30).expect("spawn shell");
            read_until(&mut shell, "the first prompt", looks_like_prompt).await;

            shell.input.send(echo_split("中文", "输出")).unwrap();
            read_until(&mut shell, "the Chinese output", |text| text.contains("中文输出")).await;

            shell.input.send(b"exit\r".to_vec()).unwrap();
            assert_eq!(wait_for_exit(&mut shell).await, Some(0));
        });
    }

    #[test]
    fn starts_in_the_requested_directory() {
        tauri::async_runtime::block_on(async {
            let dir = tempfile::tempdir().unwrap();
            let marker = dir.path().file_name().unwrap().to_string_lossy().into_owned();
            let mut shell = spawn_shell(&test_shell(), Some(dir.path().to_path_buf()), 100, 30).expect("spawn shell");
            let print_dir: &[u8] = if cfg!(windows) { b"cd\r" } else { b"pwd\r" };
            read_until(&mut shell, "the first prompt", looks_like_prompt).await;

            shell.input.send(print_dir.to_vec()).unwrap();
            read_until(&mut shell, "the working directory", |text| text.contains(&marker)).await;

            shell.input.send(b"exit\r".to_vec()).unwrap();
            wait_for_exit(&mut shell).await;
        });
    }
}
