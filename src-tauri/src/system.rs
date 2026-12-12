use std::io::Write;
use std::process::Command;

use serde_json::{Value, json};

use crate::state::{error, ok};

#[tauri::command]
pub(crate) fn system_open_url(url: String) -> Value {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return error("only web links open from the wallet");
    }
    match open_external_url(&url) {
        Ok(_) => ok(json!(true)),
        Err(message) => error(message),
    }
}

pub(crate) fn open_external_url(url: &str) -> Result<(), String> {
    let result = if cfg!(target_os = "macos") {
        Command::new("open").arg(url).spawn()
    } else if cfg!(target_os = "windows") {
        Command::new("cmd")
            .args(["/C", "start", ""])
            .arg(url)
            .spawn()
    } else {
        Command::new("xdg-open").arg(url).spawn()
    };
    match result {
        Ok(_) => Ok(()),
        Err(message) => Err(message.to_string()),
    }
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
