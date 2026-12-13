use std::io::Write;
use std::process::Command;

use serde_json::{Value, json};

use crate::state::{error, ok};

#[tauri::command]
pub(crate) fn system_open_url(url: String) -> Value {
    match open_external_url(&url) {
        Ok(_) => ok(json!(true)),
        Err(message) => error(message),
    }
}

pub(crate) fn validate_external_http_url(value: &str) -> Result<String, String> {
    if value.trim() != value || value.chars().any(char::is_control) {
        return Err(
            "URL must not contain surrounding whitespace or control characters".to_string(),
        );
    }

    let url = reqwest::Url::parse(value).map_err(|_| "invalid web link".to_string())?;
    if !matches!(url.scheme(), "http" | "https") {
        return Err("only HTTP and HTTPS links can be opened".to_string());
    }
    if url.host_str().is_none() {
        return Err("web link must include a host".to_string());
    }
    if !url.username().is_empty() || url.password().is_some() {
        return Err("web link must not contain credentials".to_string());
    }

    Ok(value.to_string())
}

pub(crate) fn open_external_url(url: &str) -> Result<(), String> {
    let url = validate_external_http_url(url)?;
    tauri_plugin_opener::open_url(url, None::<&str>).map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn card_create() -> Value {
    error("card wallets are not enabled in this Tauri build")
}

#[tauri::command]
pub(crate) fn card_test() -> Value {
    error("card operations are not enabled in this Tauri build")
}

#[tauri::command]
pub(crate) fn card_status() -> Value {
    error("card operations are not enabled in this Tauri build")
}

#[tauri::command]
pub(crate) fn card_cancel() -> Value {
    ok(json!(true))
}

#[tauri::command]
pub(crate) fn card_backup() -> Value {
    error("card operations are not enabled in this Tauri build")
}

#[tauri::command]
pub(crate) fn card_reset() -> Value {
    error("card operations are not enabled in this Tauri build")
}

#[tauri::command]
pub(crate) fn system_copy_text(text: String) -> Value {
    if cfg!(target_os = "macos") {
        let mut child = match Command::new("pbcopy")
            .stdin(std::process::Stdio::piped())
            .spawn()
        {
            Ok(child) => child,
            Err(message) => return error(message),
        };
        if let Some(mut stdin) = child.stdin.take() {
            if let Err(message) = stdin.write_all(text.as_bytes()) {
                return error(message);
            }
        }
        return match child.wait() {
            Ok(status) if status.success() => ok(json!(true)),
            Ok(_) => error("could not copy text"),
            Err(message) => error(message),
        };
    }
    error("clipboard copy is only implemented for macOS in this build")
}
