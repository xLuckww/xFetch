//! 为 Chromium 系浏览器准备正确的 Cookie 数据库。
//!
//! yt-dlp 会递归搜索浏览器目录下所有名为 `Cookies` 的文件并取最新的一个，
//! 但新版 Chrome 的组件（如 `Default/Storage/ext/glic/*/Cookies`）也有同名小数据库，
//! 经常被误选，导致登录态全部丢失。这里自行定位 profile 的主 Cookie 库，
//! 复制到只包含它的临时目录，再以 profile 路径的形式交给 yt-dlp。

use serde_json::Value;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::OnceLock;
use std::time::SystemTime;

static CACHE_DIR: OnceLock<PathBuf> = OnceLock::new();

/// 初始化私有临时目录根路径（通常为应用缓存目录）
pub fn init(cache_dir: PathBuf) {
    let _ = CACHE_DIR.set(cache_dir);
}

fn temp_root() -> PathBuf {
    CACHE_DIR
        .get()
        .map(|d| d.join("cookies"))
        .unwrap_or_else(std::env::temp_dir)
}

fn create_private_dir(path: &Path) -> std::io::Result<()> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::{DirBuilderExt, PermissionsExt};
        std::fs::DirBuilder::new()
            .recursive(true)
            .mode(0o700)
            .create(path)?;
        let _ = std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o700));
        Ok(())
    }
    #[cfg(not(unix))]
    {
        std::fs::create_dir_all(path)
    }
}

/// 临时目录守卫，离开作用域时删除
pub struct TempDir(PathBuf);

impl Drop for TempDir {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

fn browser_dir(browser: &str) -> Option<PathBuf> {
    #[cfg(target_os = "macos")]
    let (base, rel) = (
        dirs::home_dir()?.join("Library/Application Support"),
        match browser {
            "chrome" => "Google/Chrome",
            "chromium" => "Chromium",
            "edge" => "Microsoft Edge",
            "brave" => "BraveSoftware/Brave-Browser",
            _ => return None,
        },
    );
    #[cfg(target_os = "windows")]
    let (base, rel) = (
        dirs::data_local_dir()?,
        match browser {
            "chrome" => r"Google\Chrome\User Data",
            "chromium" => r"Chromium\User Data",
            "edge" => r"Microsoft\Edge\User Data",
            "brave" => r"BraveSoftware\Brave-Browser\User Data",
            _ => return None,
        },
    );
    #[cfg(target_os = "linux")]
    let (base, rel) = (
        dirs::config_dir()?,
        match browser {
            "chrome" => "google-chrome",
            "chromium" => "chromium",
            "edge" => "microsoft-edge",
            "brave" => "BraveSoftware/Brave-Browser",
            _ => return None,
        },
    );
    Some(base.join(rel))
}

fn mtime(path: &Path) -> Option<SystemTime> {
    std::fs::metadata(path).and_then(|m| m.modified()).ok()
}

/// profile 内的主 Cookie 库：新版在 Network/ 下，旧版直接在 profile 根目录
fn profile_cookie_db(profile_dir: &Path) -> Option<PathBuf> {
    [profile_dir.join("Network").join("Cookies"), profile_dir.join("Cookies")]
        .into_iter()
        .filter(|p| p.is_file())
        .max_by_key(|p| mtime(p))
}

/// 返回 (profile 目录名, Cookie 库路径)。优先最近使用的 profile，否则取 Cookie 库最新的 profile
pub fn find_cookie_db(browser_dir: &Path) -> Option<(String, PathBuf)> {
    let local_state: Option<Value> = std::fs::read(browser_dir.join("Local State"))
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok());
    let profile_info = local_state.as_ref().and_then(|v| v.get("profile"));

    if let Some(last) = profile_info.and_then(|p| p.get("last_used")).and_then(Value::as_str) {
        if let Some(db) = profile_cookie_db(&browser_dir.join(last)) {
            return Some((last.to_string(), db));
        }
    }

    let mut names: Vec<String> = profile_info
        .and_then(|p| p.get("info_cache"))
        .and_then(Value::as_object)
        .map(|m| m.keys().cloned().collect())
        .unwrap_or_default();
    if !names.iter().any(|n| n == "Default") {
        names.push("Default".into());
    }
    names
        .into_iter()
        .filter_map(|name| profile_cookie_db(&browser_dir.join(&name)).map(|db| (name, db)))
        .max_by_key(|(_, db)| mtime(db))
}

const TEMP_PREFIX: &str = "xfetch-cookies-";
const LEGACY_TEMP_PREFIX: &str = "xvideo-cookies-";
const STALE_AFTER: std::time::Duration = std::time::Duration::from_secs(10 * 60);

fn cleanup_stale_in(dir: &Path, stale_after: std::time::Duration) {
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    for entry in entries.flatten() {
        let stale = entry
            .metadata()
            .and_then(|m| m.modified())
            .ok()
            .and_then(|t| t.elapsed().ok())
            .is_some_and(|age| age > stale_after);
        let name = entry.file_name();
        let name = name.to_string_lossy();
        if stale && (name.starts_with(TEMP_PREFIX) || name.starts_with(LEGACY_TEMP_PREFIX)) {
            let _ = std::fs::remove_dir_all(entry.path());
        }
    }
}

/// 清理异常退出时残留的临时 Cookie 库。
/// yt-dlp 只在启动时读取一次 Cookie 库，超过 10 分钟的副本必然已不再使用，
/// 这样也不会误删同时运行的另一个 xFetch 实例刚创建的副本。
pub fn cleanup_stale() {
    let root = temp_root();
    cleanup_stale_in(&root, STALE_AFTER);
    // 兼容清理旧版本遗留在系统 temp_dir 下的目录
    let sys_tmp = std::env::temp_dir();
    if root != sys_tmp {
        cleanup_stale_in(&sys_tmp, STALE_AFTER);
    }
}

fn copy_cookie_files(db: &Path, profile_dir: &Path) -> std::io::Result<()> {
    std::fs::copy(db, profile_dir.join("Cookies"))?;
    // 浏览器运行期间新写入的 Cookie 可能仍在 WAL / journal 中尚未 Checkpoint
    for suffix in ["-wal", "-shm", "-journal"] {
        let mut sidecar = db.as_os_str().to_os_string();
        sidecar.push(suffix);
        let sidecar = PathBuf::from(sidecar);
        if sidecar.is_file() {
            let _ = std::fs::copy(&sidecar, profile_dir.join(format!("Cookies{suffix}")));
        }
    }
    Ok(())
}

fn prepare_profile_in(browser_dir: &Path, base_temp: &Path) -> Option<(PathBuf, TempDir)> {
    static COUNTER: AtomicU32 = AtomicU32::new(0);

    let (profile, db) = find_cookie_db(browser_dir)?;

    if base_temp != std::env::temp_dir() {
        create_private_dir(base_temp).ok()?;
    }
    let root = base_temp.join(format!(
        "{TEMP_PREFIX}{}-{}",
        std::process::id(),
        COUNTER.fetch_add(1, Ordering::Relaxed)
    ));
    let guard = TempDir(root.clone());
    create_private_dir(&root).ok()?;
    let profile_dir = root.join(&profile);
    create_private_dir(&profile_dir).ok()?;
    copy_cookie_files(&db, &profile_dir).ok()?;
    // Windows 上解密密钥存放在浏览器目录的 Local State 中，yt-dlp 会到 profile 的上级目录找
    let _ = std::fs::copy(browser_dir.join("Local State"), root.join("Local State"));
    Some((profile_dir, guard))
}

/// 复制主 Cookie 库到临时目录，返回传给 `--cookies-from-browser` 的 profile 路径和目录守卫。
/// 无法准备时返回 None，调用方回退为让 yt-dlp 自行查找。
pub fn prepare_profile(browser: &str) -> Option<(PathBuf, TempDir)> {
    let dir = browser_dir(browser)?;
    let base_temp = temp_root();
    prepare_profile_in(&dir, &base_temp)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn touch(path: &Path) {
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, b"x").unwrap();
    }

    #[test]
    fn ignores_component_cookie_databases() {
        let root = std::env::temp_dir().join(format!("xfetch-test-{}", std::process::id()));
        let _guard = TempDir(root.clone());
        touch(&root.join("Default/Cookies"));
        std::thread::sleep(std::time::Duration::from_millis(20));
        // 组件的同名数据库更新，但不应被选中
        touch(&root.join("Default/Storage/ext/glic/66A8/Cookies"));

        let (profile, db) = find_cookie_db(&root).unwrap();
        assert_eq!(profile, "Default");
        assert_eq!(db, root.join("Default/Cookies"));
    }

    #[test]
    fn prefers_last_used_profile() {
        let root = std::env::temp_dir().join(format!("xfetch-test2-{}", std::process::id()));
        let _guard = TempDir(root.clone());
        touch(&root.join("Default/Cookies"));
        touch(&root.join("Profile 1/Network/Cookies"));
        std::fs::write(
            root.join("Local State"),
            r#"{"profile":{"last_used":"Profile 1","info_cache":{"Default":{},"Profile 1":{}}}}"#,
        )
        .unwrap();

        let (profile, db) = find_cookie_db(&root).unwrap();
        assert_eq!(profile, "Profile 1");
        assert_eq!(db, root.join("Profile 1/Network/Cookies"));
    }

    #[test]
    fn copies_wal_shm_and_journal_sidecars_with_private_mode() {
        let base = std::env::temp_dir().join(format!("xfetch-test-wal-{}", std::process::id()));
        let _base_guard = TempDir(base.clone());
        let browser = base.join("browser");
        let temp_base = base.join("cache");

        touch(&browser.join("Default/Network/Cookies"));
        std::fs::write(browser.join("Default/Network/Cookies"), b"main-db").unwrap();
        std::fs::write(browser.join("Default/Network/Cookies-wal"), b"wal-data").unwrap();
        std::fs::write(browser.join("Default/Network/Cookies-shm"), b"shm-data").unwrap();
        std::fs::write(browser.join("Default/Network/Cookies-journal"), b"journal-data").unwrap();
        std::fs::write(browser.join("Local State"), b"{}").unwrap();

        let (profile_dir, _guard) = prepare_profile_in(&browser, &temp_base).unwrap();
        assert_eq!(std::fs::read(profile_dir.join("Cookies")).unwrap(), b"main-db");
        assert_eq!(std::fs::read(profile_dir.join("Cookies-wal")).unwrap(), b"wal-data");
        assert_eq!(std::fs::read(profile_dir.join("Cookies-shm")).unwrap(), b"shm-data");
        assert_eq!(std::fs::read(profile_dir.join("Cookies-journal")).unwrap(), b"journal-data");
        assert!(profile_dir.parent().unwrap().join("Local State").is_file());

        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let root_mode = std::fs::metadata(profile_dir.parent().unwrap()).unwrap().permissions().mode() & 0o777;
            let prof_mode = std::fs::metadata(&profile_dir).unwrap().permissions().mode() & 0o777;
            assert_eq!(root_mode, 0o700);
            assert_eq!(prof_mode, 0o700);
        }
    }

    #[test]
    fn cleanup_stale_removes_expired_dirs_only() {
        let base = std::env::temp_dir().join(format!("xfetch-test-clean-{}", std::process::id()));
        let _base_guard = TempDir(base.clone());
        let target = base.join("xfetch-cookies-old");
        let legacy = base.join("xvideo-cookies-old");
        let unrelated = base.join("other-dir");
        std::fs::create_dir_all(&target).unwrap();
        std::fs::create_dir_all(&legacy).unwrap();
        std::fs::create_dir_all(&unrelated).unwrap();

        cleanup_stale_in(&base, std::time::Duration::ZERO);
        assert!(!target.exists());
        assert!(!legacy.exists());
        assert!(unrelated.exists());
    }
}
