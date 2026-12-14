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
};

use tauri::{ipc::Response, AppHandle};

use crate::error::{codes, io_error, AppError};
use crate::util::now_millis;
use crate::workspace::active_workspace_dir;

const BACKGROUNDS_DIR: &str = "backgrounds";
const MAX_BACKGROUND_BYTES: u64 = 24 * 1024 * 1024;
const ALLOWED_EXTENSIONS: [&str; 6] = ["png", "jpg", "jpeg", "webp", "gif", "bmp"];
/// 没有记录引用的图片，导入满这么久才删。工作区目录可能由网盘在几台电脑之间同步，
/// 图片常常比 settings.json 先到：这边看着没人引用，其实是另一台刚换上的，删了会连那边一起删掉。
const ORPHAN_GRACE_MILLIS: u64 = 7 * 24 * 60 * 60 * 1000;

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

    // 时间戳前缀：同名图片重复导入不会互相覆盖，旧连接引用的那张仍然有效。
    // 清理旧图（prune_orphans）也靠它认出哪些文件是应用自己放的、什么时候放的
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

/// 删掉 `backgrounds/` 里早就没有记录引用的图片，返回（文件数, 字节数）。
///
/// 背景图是复制进来的：换一张、或者把背景清掉之后，旧文件就没有任何地方记着它了，会一直堆着。
/// 只删应用自己导入的（文件名带导入时间戳），用户自己放进这个目录的图一律不碰。
pub(crate) fn prune_orphans(workspace: &Path, referenced: &HashSet<String>, now: u64) -> (usize, u64) {
    let Ok(entries) = fs::read_dir(workspace.join(BACKGROUNDS_DIR)) else {
        return (0, 0);
    };
    let mut removed = 0usize;
    let mut freed = 0u64;

    for entry in entries.flatten() {
        let file_name = entry.file_name();
        let Some(name) = file_name.to_str() else {
            continue;
        };
        let Some(imported_at) = import_timestamp(name) else {
            continue;
        };
        // 另一台电脑的时钟可能走得快，时间戳在「将来」的当作刚导入
        if referenced.contains(name) || now.saturating_sub(imported_at) < ORPHAN_GRACE_MILLIS {
            continue;
        }
        let Ok(metadata) = entry.metadata() else {
            continue;
        };
        if metadata.is_file() && fs::remove_file(entry.path()).is_ok() {
            removed += 1;
            freed += metadata.len();
        }
    }

    (removed, freed)
}

/// 从导入时起的文件名（`<毫秒时间戳>-<原名>.<扩展名>`）里读出导入时间；不是这个样子就不是应用放的。
/// 不看文件的修改时间：`fs::copy` 在 Windows 上会保留原图的，刚导入的旧照片看起来也是几年前的
fn import_timestamp(name: &str) -> Option<u64> {
    let (prefix, rest) = name.split_once('-')?;
    let extension = Path::new(rest).extension()?.to_str()?.to_ascii_lowercase();
    // 毫秒时间戳是 13 位；用户自己的「2024-旅行.png」这类名字不会撞上
    let looks_imported = prefix.len() == 13 && ALLOWED_EXTENSIONS.contains(&extension.as_str());
    looks_imported.then(|| prefix.parse().ok()).flatten()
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

    const NOW: u64 = 1_800_000_000_000;
    const DAY: u64 = 24 * 60 * 60 * 1000;

    fn put(workspace: &Path, name: &str) -> PathBuf {
        let path = workspace.join(BACKGROUNDS_DIR).join(name);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(&path, b"data").unwrap();
        path
    }

    #[test]
    fn prunes_only_old_unreferenced_imports() {
        let dir = tempfile::tempdir().unwrap();
        let workspace = dir.path();
        let referenced = put(workspace, &format!("{}-keep.png", NOW - 30 * DAY));
        let orphan = put(workspace, &format!("{}-drop.JPG", NOW - 30 * DAY));
        let recent = put(workspace, &format!("{}-recent.png", NOW - DAY));
        // 别的电脑时钟走快了，导入时间落在「将来」
        let future = put(workspace, &format!("{}-future.png", NOW + DAY));

        let keep = HashSet::from([referenced.file_name().unwrap().to_str().unwrap().to_string()]);
        assert_eq!(prune_orphans(workspace, &keep, NOW), (1, 4));

        assert!(!orphan.exists(), "没人引用的旧图应该删掉");
        assert!(referenced.exists(), "被引用的图不能删");
        assert!(recent.exists(), "导入没几天的图先留着");
        assert!(future.exists(), "时间戳在将来的图当作刚导入");
    }

    #[test]
    fn never_touches_files_the_user_put_there() {
        let dir = tempfile::tempdir().unwrap();
        let workspace = dir.path();
        let names = ["family.png", "2024-trip.jpg", "1700000000000-notes.txt", "1700000000000.png", "abcdefghijklm-x.png"];
        let files: Vec<PathBuf> = names.iter().map(|name| put(workspace, name)).collect();

        assert_eq!(prune_orphans(workspace, &HashSet::new(), NOW), (0, 0));
        assert!(files.iter().all(|file| file.exists()));
    }

    #[test]
    fn missing_backgrounds_dir_is_not_an_error() {
        let dir = tempfile::tempdir().unwrap();
        assert_eq!(prune_orphans(dir.path(), &HashSet::new(), NOW), (0, 0));
    }
}
