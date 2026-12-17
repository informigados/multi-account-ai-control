#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod connectors;

use connectors::DetectedAccount;
#[cfg(not(debug_assertions))]
use {
    std::{
        fs::{self, OpenOptions},
        io::{BufRead, BufReader, Read, Write},
        net::{Ipv4Addr, SocketAddrV4, TcpStream},
        process::{Child, ChildStdout, Command, Stdio},
        sync::{Arc, Mutex},
        thread,
        time::Duration,
    },
    tauri::Manager,
};

#[cfg(not(debug_assertions))]
const PORT: u16 = 4173;

#[cfg(not(debug_assertions))]
fn start_runtime(app: &tauri::AppHandle) -> Result<(Child, ChildStdout), String> {
    let runtime = app
        .path()
        .resource_dir()
        .map_err(|err| err.to_string())?
        .join("next-runtime");
    let data = app
        .path()
        .app_local_data_dir()
        .map_err(|err| err.to_string())?;
    fs::create_dir_all(&data).map_err(|err| err.to_string())?;
    let log = OpenOptions::new()
        .create(true)
        .write(true)
        .truncate(true)
        .open(data.join("desktop-runtime.log"))
        .map_err(|err| err.to_string())?;
    let mut command = Command::new(runtime.join("node.exe"));
    command
        .current_dir(&runtime)
        .arg("start-runtime.cjs")
        .env("MAAC_DATA_DIR", data)
        .env("PORT", PORT.to_string())
        .env_remove("NODE_OPTIONS")
        .env_remove("NODE_PATH")
        .stdout(Stdio::piped())
        .stderr(Stdio::from(log));

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }

    let mut child = command
        .spawn()
        .map_err(|err| format!("Could not start the bundled runtime: {err}"))?;
    let stdout = child.stdout.take().expect("child stdout was piped");
    Ok((child, stdout))
}

#[cfg(not(debug_assertions))]
fn runtime_ready(ready_id: &str) -> bool {
    let timeout = Duration::from_millis(500);
    let address = SocketAddrV4::new(Ipv4Addr::LOCALHOST, PORT).into();
    let Ok(mut stream) = TcpStream::connect_timeout(&address, timeout) else {
        return false;
    };
    let _ = stream.set_read_timeout(Some(timeout));
    let _ = stream.set_write_timeout(Some(timeout));
    let request = format!(
        "GET /api/auth/desktop-init?ready=1 HTTP/1.1\r\nHost: 127.0.0.1:{PORT}\r\nConnection: close\r\n\r\n"
    );
    if stream.write_all(request.as_bytes()).is_err() {
        return false;
    }
    let mut lines = BufReader::new(stream.take(4096))
        .lines()
        .map_while(Result::ok);
    if !lines
        .next()
        .is_some_and(|line| line.starts_with("HTTP/1.1 204 "))
    {
        return false;
    }
    lines.take_while(|line| !line.is_empty()).any(|line| {
        line.split_once(':').is_some_and(|(name, value)| {
            name.eq_ignore_ascii_case("x-maac-ready") && value.trim() == ready_id
        })
    })
}

#[cfg(not(debug_assertions))]
fn navigate_when_ready(app: &tauri::AppHandle, stdout: ChildStdout) -> Result<(), String> {
    let mut stdout = BufReader::new(stdout);
    let mut line = String::new();
    stdout.read_line(&mut line).map_err(|err| err.to_string())?;
    let mut parts = line.split_whitespace();
    let (Some("MAAC_START"), Some(token), Some(mode), Some(ready_id)) =
        (parts.next(), parts.next(), parts.next(), parts.next())
    else {
        let details = app
            .path()
            .app_local_data_dir()
            .ok()
            .and_then(|path| fs::read_to_string(path.join("desktop-runtime.log")).ok());
        if details
            .as_deref()
            .is_some_and(|log| log.contains("The encryption keys for this database are missing."))
        {
            return Err("A área de trabalho existente precisa do arquivo secrets.json original para abrir o banco. O banco foi preservado. Consulte desktop-runtime.log na pasta de dados do aplicativo.".into());
        }
        return Err("Não foi possível iniciar a área de trabalho. Consulte desktop-runtime.log na pasta de dados do aplicativo.".into());
    };
    if token.len() != 64 || !token.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Err("The local runtime supplied an invalid launch token.".into());
    }
    let endpoint = match mode {
        "setup" => format!("/login#setup={token}"),
        "login" => "/api/auth/desktop-init".to_string(),
        _ => return Err("The local runtime supplied an invalid startup mode.".into()),
    };
    thread::spawn(move || {
        let _ = std::io::copy(&mut stdout, &mut std::io::sink());
    });
    for _ in 0..60 {
        if runtime_ready(ready_id) {
            if let Some(window) = app.get_webview_window("main") {
                let url = format!("http://127.0.0.1:{PORT}{endpoint}");
                window
                    .eval(format!("window.location.replace({url:?})"))
                    .map_err(|err| err.to_string())?;
            }
            return Ok(());
        }
        thread::sleep(Duration::from_millis(500));
    }
    Err(
        "The local workspace did not respond. Close other instances and check desktop-runtime.log."
            .into(),
    )
}

#[cfg(not(debug_assertions))]
fn display_error(app: &tauri::AppHandle, error: &str) {
    if let Some(window) = app.get_webview_window("main") {
        if let Ok(message) = serde_json::to_string(error) {
            let _ = window.eval(format!(
                "(() => {{ const show = () => {{ const status = document.getElementById('status'); if (status) status.textContent = {message}; }}; if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', show, {{ once: true }}); else show(); }})()"
            ));
        }
    }
}

#[tauri::command]
fn detect_local_accounts(provider: String) -> Option<DetectedAccount> {
    match provider.as_str() {
        "gemini-cli" => connectors::detect_gemini(),
        "codex" => connectors::detect_codex(),
        "zed" => connectors::detect_zed(),
        "cursor" => connectors::detect_cursor(),
        "windsurf" => connectors::detect_windsurf(),
        "github-copilot" => connectors::detect_copilot(),
        _ => None,
    }
}

#[tauri::command]
fn detect_multiple_local_accounts(provider: String) -> Vec<DetectedAccount> {
    match provider.as_str() {
        "zed" => connectors::detect_zed_multiple(),
        other => detect_local_accounts(other.to_string())
            .into_iter()
            .collect(),
    }
}

#[tauri::command]
fn send_quota_alert(app: tauri::AppHandle, title: String, body: String) {
    #[cfg(feature = "notifications")]
    {
        use tauri_plugin_notification::NotificationExt;
        let _ = app
            .notification()
            .builder()
            .title(&title)
            .body(&body)
            .show();
    }
    #[cfg(not(feature = "notifications"))]
    {
        let _ = &app;
        eprintln!("[quota-alert] {title}: {body}");
    }
}

#[tauri::command]
fn open_external_url(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    url: String,
) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    let source = window
        .url()
        .map_err(|_| "Invalid application page".to_owned())?;
    let local_port = if cfg!(debug_assertions) { 3000 } else { 4173 };
    if source.scheme() != "http"
        || !matches!(source.host_str(), Some("127.0.0.1" | "localhost"))
        || source.port() != Some(local_port)
    {
        return Err("Invalid application page".into());
    }
    let parsed = tauri::Url::parse(&url).map_err(|_| "Invalid link".to_owned())?;
    if !matches!(parsed.scheme(), "http" | "https")
        || parsed.host_str().is_none()
        || !parsed.username().is_empty()
        || parsed.password().is_some()
    {
        return Err("Invalid website link".into());
    }
    app.opener()
        .open_url(parsed.as_str(), None::<&str>)
        .map_err(|_| "Could not open the default browser".to_owned())
}

fn main() {
    #[cfg(not(debug_assertions))]
    let runtime: Arc<Mutex<Option<Child>>> = Arc::new(Mutex::new(None));
    #[cfg(not(debug_assertions))]
    let runtime_at_setup = runtime.clone();

    let app = tauri::Builder::default()
        .plugin(
            tauri_plugin_opener::Builder::new()
                .open_js_links_on_click(false)
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            detect_local_accounts,
            detect_multiple_local_accounts,
            send_quota_alert,
            open_external_url
        ])
        .setup(move |app| {
            #[cfg(feature = "notifications")]
            app.handle().plugin(tauri_plugin_notification::init())?;

            #[cfg(not(debug_assertions))]
            {
                let handle = app.handle().clone();
                match start_runtime(&handle) {
                    Ok((child, stdout)) => {
                        *runtime_at_setup.lock().expect("child process lock") = Some(child);
                        thread::spawn(move || {
                            if let Err(error) = navigate_when_ready(&handle, stdout) {
                                display_error(&handle, &error);
                            }
                        });
                    }
                    Err(error) => display_error(&handle, &error),
                }
            }

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building Tauri application");

    app.run(move |_handle, _event| {
        #[cfg(not(debug_assertions))]
        if matches!(_event, tauri::RunEvent::Exit) {
            if let Some(mut child) = runtime.lock().expect("child process lock").take() {
                let _ = child.kill();
                let _ = child.wait();
            }
        }
    });
}
