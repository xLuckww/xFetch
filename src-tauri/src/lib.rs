mod cookies;
mod download;
mod engine;
mod info;
mod ytdlp;

use download::{DownloadManager, DownloadRequest};
use std::path::Path;
use std::process::Command;
use tauri::Manager;
use ytdlp::NetworkOptions;

async fn blocking<T: Send + 'static>(
    f: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(|e| format!("后台任务失败: {e}"))?
}

#[tauri::command]
async fn parse_video(
    url: String,
    network: Option<NetworkOptions>,
    allow_playlist: Option<bool>,
) -> Result<serde_json::Value, String> {
    blocking(move || {
        info::parse_video(&url, &network.unwrap_or_default(), allow_playlist.unwrap_or(false))
    })
    .await
}

#[tauri::command]
fn start_download(app: tauri::AppHandle, request: DownloadRequest) -> Result<(), String> {
    download::start(&app, request)
}

#[tauri::command]
fn cancel_download(app: tauri::AppHandle, task_id: String) -> Result<(), String> {
    download::cancel(&app, &task_id)
}

#[tauri::command]
async fn get_environment() -> Result<serde_json::Value, String> {
    blocking(|| {
        let tools = ytdlp::tools();
        let version = tools.ytdlp.as_ref().and_then(|_| {
            ytdlp::command()
                .arg("--version")
                .output()
                .ok()
                .filter(|o| o.status.success())
                .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
        });
        let mut env = serde_json::to_value(tools).map_err(|e| e.to_string())?;
        env["version"] = serde_json::json!(version);
        Ok(env)
    })
    .await
}

#[tauri::command]
async fn check_engine_update(proxy: Option<String>) -> Result<engine::UpdateInfo, String> {
    engine::check_update(proxy).await
}

#[tauri::command]
async fn update_engine(app: tauri::AppHandle, proxy: Option<String>) -> Result<String, String> {
    app.state::<DownloadManager>().ensure_idle("更新引擎")?;
    engine::update(app, proxy).await
}

#[tauri::command]
fn reset_engine(app: tauri::AppHandle) -> Result<(), String> {
    reset_engine_with(&app.state::<DownloadManager>())
}

fn reset_engine_with(manager: &DownloadManager) -> Result<(), String> {
    manager.ensure_idle("恢复内置引擎")?;
    engine::reset()
}

/// 高危可执行与脚本扩展名，禁止通过 open_file 直接调用系统默认程序执行
const BLOCKED_OPEN_EXTS: &[&str] = &[
    "exe", "msi", "msp", "bat", "cmd", "com", "scr", "pif", "ps1", "psm1", "vbs", "vbe",
    "js", "jse", "wsf", "wsh", "hta", "cpl", "reg", "lnk", "app", "command", "sh", "bash",
    "zsh", "pkg", "jar",
];

fn validate_open_file(path: &Path) -> Result<(), String> {
    if !path.is_file() {
        return Err("文件不存在或不是普通文件".into());
    }
    if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
        let lower = ext.to_ascii_lowercase();
        if BLOCKED_OPEN_EXTS.contains(&lower.as_str()) {
            return Err(format!("出于安全考虑，不允许直接打开 .{lower} 类型的文件"));
        }
    }
    Ok(())
}

#[cfg(target_os = "macos")]
const OPENER: &str = "open";
#[cfg(target_os = "windows")]
const OPENER: &str = "explorer";
#[cfg(target_os = "linux")]
const OPENER: &str = "xdg-open";

#[tauri::command]
async fn open_file(path: String) -> Result<(), String> {
    let path = ytdlp::expand_home(&path);
    validate_open_file(&path)?;
    Command::new(OPENER)
        .arg(path)
        .spawn()
        .map_err(|e| format!("无法打开文件: {e}"))?;
    Ok(())
}

#[tauri::command]
async fn open_folder(path: String) -> Result<(), String> {
    let path = ytdlp::expand_home(&path);
    #[cfg(target_os = "macos")]
    let mut cmd = {
        let mut c = Command::new("open");
        // 文件则在 Finder 中选中，目录则直接打开
        if path.is_dir() {
            c.arg(&path);
        } else {
            c.arg("-R").arg(&path);
        }
        c
    };
    #[cfg(target_os = "windows")]
    let mut cmd = {
        use std::os::windows::process::CommandExt;
        let mut c = Command::new("explorer");
        if path.is_dir() {
            c.arg(&path);
        } else {
            c.raw_arg(format!("/select,\"{}\"", path.display()));
        }
        c
    };
    #[cfg(target_os = "linux")]
    let mut cmd = {
        let mut c = Command::new("xdg-open");
        let dir = if path.is_dir() { path.as_path() } else { path.parent().unwrap_or(&path) };
        c.arg(dir);
        c
    };
    cmd.spawn().map_err(|e| format!("无法打开文件夹: {e}"))?;
    Ok(())
}

/// 打开「完全磁盘访问权限」设置页：读取浏览器 Cookie 需要该权限
#[tauri::command]
async fn open_privacy_settings() -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg("x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles")
            .spawn()
            .map_err(|e| format!("无法打开系统设置: {e}"))?;
        Ok(())
    }
    #[cfg(not(target_os = "macos"))]
    Err("仅 macOS 需要此设置".to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .manage(DownloadManager::default())
        .setup(|app| {
            if let Ok(dir) = app.path().app_log_dir() {
                ytdlp::set_log_dir(dir);
            }
            if let Ok(dir) = app.path().app_cache_dir() {
                cookies::init(dir);
            }
            cookies::cleanup_stale();
            engine::init(app.path().resource_dir()?, app.path().app_data_dir()?);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            parse_video,
            start_download,
            cancel_download,
            get_environment,
            check_engine_update,
            update_engine,
            reset_engine,
            open_file,
            open_folder,
            open_privacy_settings,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            // 下载进程在独立进程组中，退出应用时需要显式结束
            if let tauri::RunEvent::Exit = event {
                app.state::<DownloadManager>().kill_all();
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reset_engine_is_blocked_while_downloading() {
        let manager = DownloadManager::default();
        manager.insert_running_for_test("t1", 99999);
        let err = reset_engine_with(&manager).unwrap_err();
        assert!(err.contains("有任务正在下载"));
    }

    #[test]
    fn validate_open_file_blocks_executables_and_dirs() {
        let dir = std::env::temp_dir().join(format!("xfetch-open-test-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();

        let video = dir.join("demo.mp4");
        let mkv = dir.join("demo.mkv");
        let exe = dir.join("payload.EXE");
        let sh = dir.join("run.sh");
        let ps1 = dir.join("script.ps1");
        let cmd = dir.join("run.command");
        for f in [&video, &mkv, &exe, &sh, &ps1, &cmd] {
            std::fs::write(f, b"x").unwrap();
        }

        assert!(validate_open_file(&video).is_ok());
        assert!(validate_open_file(&mkv).is_ok());
        assert!(validate_open_file(&dir).is_err());
        assert!(validate_open_file(&dir.join("missing.mp4")).is_err());
        for bad in [&exe, &sh, &ps1, &cmd] {
            assert!(validate_open_file(bad).is_err(), "expected {bad:?} to be blocked");
        }

        let _ = std::fs::remove_dir_all(&dir);
    }
}
