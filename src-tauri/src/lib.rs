// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod chain;
mod forum;
#[cfg(target_os = "macos")]
mod menu;
mod payments;
mod state;
mod system;
mod wallet;

#[cfg(test)]
mod tests;

use std::sync::Mutex;

pub(crate) use forum::forum_sign_in;
pub(crate) use payments::{payment_preview_send, payment_send};
pub(crate) use system::{
    card_backup, card_cancel, card_create, card_reset, card_status, card_test, system_copy_text,
    system_open_url,
};
pub(crate) use wallet::{
    wallet_backup, wallet_backup_suggested_path, wallet_check_passphrase, wallet_choose_directory,
    wallet_create, wallet_get_balance, wallet_get_identity, wallet_get_receive_address,
    wallet_get_state, wallet_list_coins, wallet_list_files, wallet_lock, wallet_restore,
    wallet_reveal_seed, wallet_unlock, wallet_update_setting,
};

#[cfg(target_os = "macos")]
use menu::build_macos_menu;
use state::AppState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .enable_macos_default_menu(false)
        .manage(Mutex::new(AppState::new()))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build());

    #[cfg(target_os = "macos")]
    let builder = builder.menu(|handle| build_macos_menu(handle));

    builder
        .invoke_handler(tauri::generate_handler![
            wallet_get_state,
            wallet_update_setting,
            wallet_list_files,
            wallet_choose_directory,
            wallet_create,
            wallet_restore,
            wallet_unlock,
            wallet_lock,
            wallet_reveal_seed,
            wallet_check_passphrase,
            wallet_get_receive_address,
            wallet_get_identity,
            wallet_get_balance,
            wallet_list_coins,
            payment_preview_send,
            payment_send,
            system_open_url,
            wallet_backup,
            wallet_backup_suggested_path,
            card_create,
            card_test,
            card_status,
            card_cancel,
            card_backup,
            card_reset,
            system_copy_text,
            forum_sign_in
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
