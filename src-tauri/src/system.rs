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
pub(crate) fn system_copy_text(app: tauri::AppHandle, text: String) -> Value {
    use tauri_plugin_clipboard_manager::ClipboardExt;
    match app.clipboard().write_text(text) {
        Ok(_) => ok(json!(true)),
        Err(message) => error(message),
    }
}
