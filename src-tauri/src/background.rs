//! 终端背景图的落盘与读取。
//!
//! 设计取舍：图片**不**按用户选择的原始绝对路径引用，而是复制进
//! `<workspace>/backgrounds/`，settings.json / profiles.json 里只存文件名。
//! 原路径在换机器、清理下载目录、同步工作区之后都会失效，而工作区目录本身
//! 就是「可整体搬走」的单位，背景图跟着它走才不会断链。
//!
//! 图片字节走 `tauri::ipc::Response` 原样返回（前端转 Blob URL），不走 JSON
//! 序列化——几 MB 的图片走 JSON 数字数组会慢到不可接受；也因此不需要打开
//! asset protocol，省掉一层运行时 scope 授权。

use std::{
    collections::HashSet,
    fs,
    path::{Path, PathBuf},
    time::{Duration, SystemTime},
};

use tauri::{ipc::Response, AppHandle};

use crate::error::{codes, io_error, AppError};
use crate::util::now_millis;
use crate::workspace::active_workspace_dir;

const BACKGROUNDS_DIR: &str = "backgrounds";
const MAX_BACKGROUND_BYTES: u64 = 24 * 1024 * 1024;
const ALLOWED_EXTENSIONS: [&str; 6] = ["png", "jpg", "jpeg", "webp", "gif", "bmp"];
/// 没有记录引用的图片要等这么久才删：导入是「先落盘、再写 settings.json」两步，
/// 中间隔着一个 IPC 往返加一次防抖写盘；刚复制进来的文件可能还没被引用就赶上清理。
const ORPHAN_GRACE: Duration = Duration::from_secs(180);

/// 把用户选中的图片复制进工作区，返回落盘后的文件名。
#[tauri::command]
pub async fn import_terminal_background(
    app: AppHandle,
    source_path: String,
) -> Result<String, AppError> {
    let source = PathBuf::from(&source_path);
    let extension = source
        .extension()
        .and_then(|value| value.to_str())
        .map(|value| value.to_ascii_lowercase())
        .filter(|value| ALLOWED_EXTENSIONS.contains(&value.as_str()))
        .ok_or_else(|| {
            AppError::new(
                codes::BACKGROUND_UNSUPPORTED_FORMAT,
                format!("Unsupported image format: {source_path}"),
            )
            .with("formats", ALLOWED_EXTENSIONS.join(" / "))
        })?;

    let metadata = fs::metadata(&source).map_err(io_error)?;
    if metadata.len() > MAX_BACKGROUND_BYTES {
        return Err(AppError::new(
            codes::BACKGROUND_TOO_LARGE,
            format!("Image is {} bytes", metadata.len()),
        )
        .with("limitMb", MAX_BACKGROUND_BYTES / 1024 / 1024));
    }

    let directory = backgrounds_dir(&app)?;
    fs::create_dir_all(&directory).map_err(io_error)?;

    // 时间戳前缀：同名图片重复导入不会互相覆盖，旧连接引用的那张仍然有效
    let stem = source
        .file_stem()
        .and_then(|value| value.to_str())
        .map(sanitize_stem)
        .filter(|value| !value.is_empty())
        .unwrap_or_else(|| "background".to_string());
    let file = format!("{}-{stem}.{extension}", now_millis());

    fs::copy(&source, directory.join(&file)).map_err(io_error)?;

    Ok(file)
}

/// 读取背景图原始字节，交给前端转 Blob URL。
#[tauri::command]
pub async fn read_terminal_background(app: AppHandle, file: String) -> Result<Response, AppError> {
    let path = backgrounds_dir(&app)?.join(safe_file_name(&file)?);
    if !path.is_file() {
        return Err(AppError::new(codes::BACKGROUND_MISSING, format!("Missing {file}"))
            .with("file", file));
    }

    let bytes = fs::read(&path).map_err(io_error)?;

    Ok(Response::new(bytes))
}

fn backgrounds_dir(app: &AppHandle) -> Result<PathBuf, AppError> {
    Ok(active_workspace_dir(app)?.join(BACKGROUNDS_DIR))
}

pub(crate) fn backgrounds_dir_for(workspace: &Path) -> PathBuf {
    workspace.join(BACKGROUNDS_DIR)
}

/// 删掉 `backgrounds/` 里没有被任何记录引用的图片，返回（文件数, 字节数）。
///
/// 背景图是复制进来的：换一张、或者把背景清掉之后，旧文件就没有任何地方记着它了。
/// 以前这些文件会一直堆在用户目录里，现在在「引用关系可能变了」的几处顺手清一次。
///
/// 只删**允许的图片扩展名 + 单层普通文件**，并且只删三分钟以前的：用户自己往这个目录
/// 里放的东西一律不碰，正在导入、还没来得及写进配置的那张也不会被误删。
pub(crate) fn prune_orphans(workspace: &Path, referenced: &HashSet<String>) -> (usize, u64) {
    let Ok(entries) = fs::read_dir(backgrounds_dir_for(workspace)) else {
        return (0, 0);
    };
    let now = SystemTime::now();
    let mut removed = 0usize;
    let mut freed = 0u64;

    for entry in entries.flatten() {
        let path = entry.path();
        let Some(name) = path.file_name().and_then(|value| value.to_str()) else {
            continue;
        };
        if referenced.contains(name) {
            continue;
        }
        let Some(extension) = path
            .extension()
            .and_then(|value| value.to_str())
            .map(|value| value.to_ascii_lowercase())
        else {
            continue;
        };
        if !ALLOWED_EXTENSIONS.contains(&extension.as_str()) {
            continue;
        }
        let Ok(metadata) = entry.metadata() else {
            continue;
        };
        if !metadata.is_file() {
            continue;
        }
        let fresh = metadata
            .modified()
            .ok()
            .and_then(|modified| now.duration_since(modified).ok())
            .map(|age| age < ORPHAN_GRACE)
            .unwrap_or(false);
        if fresh {
            continue;
        }
        if fs::remove_file(&path).is_ok() {
            removed += 1;
            freed += metadata.len();
        }
    }

    (removed, freed)
}

/// settings.json / profiles.json 是用户可手改的文本文件，文件名必须当成不可信输入：
/// 只接受单段纯文件名，任何目录分隔或 `..` 都会被挡在 backgrounds/ 之外。
fn safe_file_name(file: &str) -> Result<String, AppError> {
    let candidate = Path::new(file)
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or_default();

    if candidate.is_empty() || candidate != file {
        return Err(
            AppError::new(codes::BACKGROUND_MISSING, format!("Invalid file name: {file}"))
                .with("file", file),
        );
    }

    Ok(candidate.to_string())
}

fn sanitize_stem(stem: &str) -> String {
    stem.chars()
        .map(|character| {
            if character.is_ascii_alphanumeric() || matches!(character, '-' | '_') {
                character
            } else {
                '-'
            }
        })
        .collect::<String>()
        .trim_matches('-')
        .chars()
        .take(48)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use filetime::{set_file_mtime, FileTime};
    use std::collections::HashSet;

    fn write(path: &Path, bytes: &[u8]) {
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, bytes).unwrap();
    }

    // 一小时前的文件：越过 ORPHAN_GRACE，属于「早就在那儿了」
    fn age(path: &Path) {
        let old = FileTime::from_system_time(SystemTime::now() - Duration::from_secs(3600));
        set_file_mtime(path, old).unwrap();
    }

    #[test]
    fn prunes_only_old_unreferenced_images() {
        let dir = tempfile::tempdir().unwrap();
        let workspace = dir.path();
        let backgrounds = backgrounds_dir_for(workspace);

        // 还被引用着：必须留着
        let referenced = backgrounds.join("keep-1.png");
        write(&referenced, b"keep");
        age(&referenced);

        // 没人引用了：删掉
        let orphan = backgrounds.join("drop-1.jpg");
        write(&orphan, b"drop");
        age(&orphan);

        // 刚导入、还没写进配置：宽限期内不删
        let fresh = backgrounds.join("fresh-1.png");
        write(&fresh, b"fresh");

        // 不是图片（用户自己放的东西）：不删
        let stray = backgrounds.join("notes.txt");
        write(&stray, b"hello");
        age(&stray);

        let keep: HashSet<String> = ["keep-1.png".to_string()].into_iter().collect();
        let (removed, freed) = prune_orphans(workspace, &keep);

        assert_eq!(removed, 1, "只该删那一张没人引用的图");
        assert_eq!(freed, 4);
        assert!(referenced.exists(), "被引用的图不能删");
        assert!(!orphan.exists(), "没人引用的旧图应该删掉");
        assert!(fresh.exists(), "刚导入的图还在宽限期，不能删");
        assert!(stray.exists(), "非图片文件不能碰");
    }

    #[test]
    fn missing_backgrounds_dir_is_not_an_error() {
        let dir = tempfile::tempdir().unwrap();
        assert_eq!(prune_orphans(dir.path(), &HashSet::new()), (0, 0));
    }
}
