//! 本地终端：在本机伪终端里跑 PowerShell / cmd / Git Bash / WSL / zsh 等。
//! 和 SSH 终端完全分开（自己的注册表和命令），只共用前端认的 terminal-event 事件格式，
//! 所以动这里不会碰到 SSH 连接、SFTP 那一整套。

mod pty;
mod shells;

use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc as std_mpsc;
use std::sync::{Arc, Mutex};

use serde::Deserialize;
use tauri::{AppHandle, Manager, State};
use tokio::sync::mpsc;
use tokio_util::sync::CancellationToken;

use crate::error::{io_error, local_shell_not_found, lock_poisoned, required, session_not_running, AppError};
use pty::{run_local_terminal, spawn_shell, LocalControl};
pub use shells::LocalShell;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalTerminalStartRequest {
    pub session_id: String,
    pub attempt_id: Option<String>,
    pub shell_id: String,
    pub columns: u16,
    pub rows: u16,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalTerminalInputRequest {
    pub session_id: String,
    pub data: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalTerminalResizeRequest {
    pub session_id: String,
    pub columns: u16,
    pub rows: u16,
}

#[derive(Clone, Default)]
pub struct LocalTerminalRegistry {
    sessions: Arc<Mutex<HashMap<String, LocalTerminalHandle>>>,
    // 同一个标签重启 shell 时，旧事件循环收尾不能把新登记的句柄摘掉，靠代号区分
    next_generation: Arc<AtomicU64>,
}

struct LocalTerminalHandle {
    generation: u64,
    input: std_mpsc::Sender<Vec<u8>>,
    control: mpsc::UnboundedSender<LocalControl>,
    cancellation: CancellationToken,
}

impl LocalTerminalRegistry {
    fn register(
        &self,
        session_id: &str,
        input: std_mpsc::Sender<Vec<u8>>,
        control: mpsc::UnboundedSender<LocalControl>,
        cancellation: CancellationToken,
    ) -> Result<u64, AppError> {
        let generation = self.next_generation.fetch_add(1, Ordering::Relaxed);
        let handle = LocalTerminalHandle { generation, input, control, cancellation };
        let previous = self.lock()?.insert(session_id.to_string(), handle);
        if let Some(previous) = previous {
            previous.cancellation.cancel();
        }
        Ok(generation)
    }

    fn send_input(&self, session_id: &str, data: Vec<u8>) -> Result<(), AppError> {
        let sessions = self.lock()?;
        let handle = sessions.get(session_id).ok_or_else(session_not_running)?;
        handle.input.send(data).map_err(|_| session_not_running())
    }

    fn resize(&self, session_id: &str, columns: u16, rows: u16) -> Result<(), AppError> {
        let sessions = self.lock()?;
        let handle = sessions.get(session_id).ok_or_else(session_not_running)?;
        handle
            .control
            .send(LocalControl::Resize { columns, rows })
            .map_err(|_| session_not_running())
    }

    // 关标签时 shell 可能早就退出了，找不到也算关成功
    fn close(&self, session_id: &str) -> Result<(), AppError> {
        if let Some(handle) = self.lock()?.remove(session_id) {
            handle.cancellation.cancel();
        }
        Ok(())
    }

    fn finish(&self, session_id: &str, generation: u64) {
        let Ok(mut sessions) = self.lock() else { return };
        if sessions.get(session_id).is_some_and(|handle| handle.generation == generation) {
            sessions.remove(session_id);
        }
    }

    fn lock(&self) -> Result<std::sync::MutexGuard<'_, HashMap<String, LocalTerminalHandle>>, AppError> {
        self.sessions.lock().map_err(|_| lock_poisoned())
    }
}

// 探测要读注册表、查 PATH、看一串文件在不在，放到阻塞线程里做
async fn detect_shells() -> Result<Vec<LocalShell>, AppError> {
    tauri::async_runtime::spawn_blocking(shells::detect_local_shells)
        .await
        .map_err(io_error)
}

#[tauri::command]
pub async fn list_local_shells() -> Result<Vec<LocalShell>, AppError> {
    detect_shells().await
}

#[tauri::command]
pub async fn start_local_terminal(
    app: AppHandle,
    registry: State<'_, LocalTerminalRegistry>,
    request: LocalTerminalStartRequest,
) -> Result<(), AppError> {
    if request.session_id.trim().is_empty() {
        return Err(required("sessionId"));
    }
    // 不信任前端传来的路径和参数：只认 id，到这次探测的结果里找
    let shell = detect_shells()
        .await?
        .into_iter()
        .find(|shell| shell.id == request.shell_id)
        .ok_or_else(|| local_shell_not_found(&request.shell_id))?;
    let home = app.path().home_dir().ok();
    let (columns, rows) = (request.columns, request.rows);
    let spawned = tauri::async_runtime::spawn_blocking(move || spawn_shell(&shell, home, columns, rows))
        .await
        .map_err(io_error)??;

    let (control_sender, control_receiver) = mpsc::unbounded_channel();
    let cancellation = CancellationToken::new();
    let generation = registry.register(
        &request.session_id,
        spawned.input.clone(),
        control_sender,
        cancellation.clone(),
    )?;

    // 先通知前端「已连上」再开始转发输出：ConPTY 一启动就发光标位置查询，
    // 前端终端还没放开输入的话答不上来，shell 会一直卡着不出提示符
    pty::emit_connected(&app, &request.session_id, request.attempt_id.as_deref());
    let registry = registry.inner().clone();
    tauri::async_runtime::spawn(run_local_terminal(
        app,
        registry,
        request.session_id,
        request.attempt_id,
        generation,
        spawned,
        control_receiver,
        cancellation,
    ));
    Ok(())
}

#[tauri::command]
pub fn send_local_terminal_input(
    registry: State<'_, LocalTerminalRegistry>,
    request: LocalTerminalInputRequest,
) -> Result<(), AppError> {
    registry.send_input(&request.session_id, request.data.into_bytes())
}

#[tauri::command]
pub fn resize_local_terminal(
    registry: State<'_, LocalTerminalRegistry>,
    request: LocalTerminalResizeRequest,
) -> Result<(), AppError> {
    registry.resize(&request.session_id, request.columns.max(1), request.rows.max(1))
}

#[tauri::command]
pub fn close_local_terminal(
    registry: State<'_, LocalTerminalRegistry>,
    session_id: String,
) -> Result<(), AppError> {
    registry.close(&session_id)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::error::codes;

    struct Registered {
        generation: u64,
        input: std_mpsc::Receiver<Vec<u8>>,
        control: mpsc::UnboundedReceiver<LocalControl>,
        cancellation: CancellationToken,
    }

    // 不起 shell，只拿通道的另一头，看注册表把消息送到了哪
    fn register(registry: &LocalTerminalRegistry, session_id: &str) -> Registered {
        let (input_sender, input) = std_mpsc::channel();
        let (control_sender, control) = mpsc::unbounded_channel();
        let cancellation = CancellationToken::new();
        let generation = registry
            .register(session_id, input_sender, control_sender, cancellation.clone())
            .unwrap();
        Registered { generation, input, control, cancellation }
    }

    #[test]
    fn input_and_resize_reach_the_registered_shell() {
        let registry = LocalTerminalRegistry::default();
        let mut shell = register(&registry, "tab-1");

        registry.send_input("tab-1", b"ls\r".to_vec()).unwrap();
        assert_eq!(shell.input.try_recv().unwrap(), b"ls\r");

        registry.resize("tab-1", 132, 43).unwrap();
        let Ok(LocalControl::Resize { columns, rows }) = shell.control.try_recv() else {
            panic!("resize was not forwarded");
        };
        assert_eq!((columns, rows), (132, 43));
    }

    #[test]
    fn unknown_tab_is_reported_as_not_running() {
        let registry = LocalTerminalRegistry::default();
        let error = registry.send_input("missing", b"x".to_vec()).unwrap_err();
        assert!(error.is(codes::SESSION_NOT_RUNNING), "{error}");
        assert!(registry.resize("missing", 80, 24).unwrap_err().is(codes::SESSION_NOT_RUNNING));
        // 关标签时 shell 可能早就退出了：找不到也算关成功
        assert!(registry.close("missing").is_ok());
    }

    #[test]
    fn restarting_a_tab_stops_the_old_shell_and_its_cleanup_keeps_the_new_one() {
        let registry = LocalTerminalRegistry::default();
        let old = register(&registry, "tab-1");
        let new = register(&registry, "tab-1");
        assert!(old.cancellation.is_cancelled(), "old shell should be told to stop");
        assert!(!new.cancellation.is_cancelled());
        assert_ne!(old.generation, new.generation);

        // 旧事件循环收尾晚到：不能把新登记的句柄摘掉
        registry.finish("tab-1", old.generation);
        registry.send_input("tab-1", b"still here".to_vec()).unwrap();
        assert_eq!(new.input.try_recv().unwrap(), b"still here");

        registry.finish("tab-1", new.generation);
        assert!(registry.send_input("tab-1", b"x".to_vec()).is_err());
    }

    #[test]
    fn closing_a_tab_cancels_its_shell_and_forgets_it() {
        let registry = LocalTerminalRegistry::default();
        let shell = register(&registry, "tab-1");
        registry.close("tab-1").unwrap();
        assert!(shell.cancellation.is_cancelled());
        assert!(registry.send_input("tab-1", b"x".to_vec()).is_err());
    }
}
