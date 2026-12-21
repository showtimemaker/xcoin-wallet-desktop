use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde_json::{Value, json};
use tauri::State;
use xcoin_wallet_rust::{
    AccountIndex, Network, Satoshis, Seed, Wallet, WalletFormat, detect_wallet_format,
};

use crate::chain::{all_utxos, balance_view, wallet_format};
use crate::state::{
    AppState, IDENTITY_INDEX, VERSION, default_wallet_dir, error, ok, save_settings,
    snapshot_app_state,
};
use crate::system::validate_external_http_url;

pub(crate) fn validate_unlock_passphrase(passphrase: &str) -> Result<(), String> {
    if passphrase.is_empty() {
        return Err("passphrase is required".to_string());
    }
    if passphrase.trim().is_empty() {
        return Err("passphrase cannot be only whitespace".to_string());
    }
    if passphrase.chars().any(char::is_control) {
        return Err("passphrase contains invalid characters".to_string());
    }
    Ok(())
}

pub(crate) fn validate_passphrase(passphrase: &str) -> Result<(), String> {
    validate_unlock_passphrase(passphrase)?;
    if passphrase.chars().count() < 8 {
        return Err("use a passphrase of at least 8 characters".to_string());
    }
    Ok(())
}

pub(crate) fn validate_seed_hex(seed: &str) -> Result<String, String> {
    if seed.trim().is_empty() {
        return Err("seed is required".to_string());
    }
    let normalized = seed.split_whitespace().collect::<String>().to_lowercase();
    if normalized.len() != 64
        || !normalized
            .bytes()
            .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
    {
        return Err("that is not a valid seed: 64 hexadecimal characters (0-9, a-f)".to_string());
    }
    Ok(normalized)
}

pub(crate) fn validate_auto_lock_minutes(value: &str) -> Result<u32, String> {
    const ALLOWED: [u32; 12] = [0, 1, 2, 3, 4, 5, 10, 15, 20, 30, 60, 120];
    let minutes = value
        .parse::<u32>()
        .map_err(|_| "invalid inactivity lock time".to_string())?;
    if !ALLOWED.contains(&minutes) {
        return Err("invalid inactivity lock time".to_string());
    }
    Ok(minutes)
}

pub(crate) fn validate_lock_on_background(value: &str) -> Result<bool, String> {
    match value {
        "true" => Ok(true),
        "false" => Ok(false),
        _ => Err("background lock setting must be true or false".to_string()),
    }
}

pub(crate) fn validate_auto_update(value: &str) -> Result<bool, String> {
    match value {
        "true" => Ok(true),
        "false" => Ok(false),
        _ => Err("automatic update setting must be true or false".to_string()),
    }
}

pub(crate) fn next_available_wallet_path(directory: &Path, prefix: &str) -> PathBuf {
    let base = directory.join(format!("{prefix}.mmm"));
    if !base.exists() {
        return base;
    }

    let mut number = 1_u64;
    loop {
        let candidate = directory.join(format!("{prefix}{number:04}.mmm"));
        if !candidate.exists() {
            return candidate;
        }
        number += 1;
    }
}

pub(crate) fn wallet_path_prefix(network: Network) -> &'static str {
    match network {
        Network::Mainnet => "wallet",
        Network::TestnetA => "wallet-testnet",
    }
}

pub(crate) fn qr_svg(address: &str) -> String {
    use qrcode::{QrCode, render::svg};
    let code = QrCode::new(address.as_bytes())
        .expect("receive address is too long to encode as a QR code");
    code.render::<svg::Color>()
        .dark_color(svg::Color("#0b0b0b"))
        .light_color(svg::Color("#ffffff"))
        // 静默区由页面纯白背景+内边距承担，SVG 内部不留白边，让码面更大
        .quiet_zone(false)
        .min_dimensions(232, 232)
        .build()
}

#[tauri::command]
pub(crate) fn wallet_get_state(state: State<'_, Mutex<AppState>>) -> Value {
    let state = state.lock().unwrap();
    let file = state.file();
    let format = wallet_format(&file);
    ok(json!({
        "file": file.to_string_lossy(),
        "exists": file.exists(),
        "format": format,
        "card": format == "mmm5-card",
        "unlocked": state.wallet.is_some() && state.public_address.is_some(),
        "settings": state.settings,
        "identity_index": IDENTITY_INDEX,
        "version": VERSION,
        "platform": std::env::consts::OS
    }))
}

#[tauri::command]
pub(crate) fn wallet_update_setting(
    state: State<'_, Mutex<AppState>>,
    key: String,
    value: String,
) -> Value {
    let mut state = state.lock().unwrap();
    if ![
        "theme",
        "explorer",
        "hrp",
        "file",
        "auto_lock_minutes",
        "lock_on_background",
        "auto_update",
    ]
    .contains(&key.as_str())
    {
        return error(format!("unknown setting {key}"));
    }
    if key == "hrp" && !["xpa", "txa"].contains(&value.as_str()) {
        return error("network must be xpa (mainnet) or txa (testnet)");
    }
    if key == "file" {
        let path = std::path::Path::new(&value);
        if !path.is_file() {
            return error(format!("not a wallet file: {}", path.display()));
        }
        if path.extension().and_then(|extension| extension.to_str()) != Some("mmm") {
            return error("choose a wallet file with the .mmm extension");
        }
    }
    if key == "theme" && !["system", "light", "dark"].contains(&value.as_str()) {
        return error("theme must be system, light or dark");
    }
    if key == "auto_lock_minutes" {
        match validate_auto_lock_minutes(&value) {
            Ok(minutes) => state.settings[key.as_str()] = json!(minutes),
            Err(message) => return error(message),
        }
    }
    if key == "lock_on_background" {
        match validate_lock_on_background(&value) {
            Ok(enabled) => state.settings[key.as_str()] = json!(enabled),
            Err(message) => return error(message),
        }
    }
    if key == "auto_update" {
        match validate_auto_update(&value) {
            Ok(enabled) => state.settings[key.as_str()] = json!(enabled),
            Err(message) => return error(message),
        }
    }
    if key == "explorer" {
        if let Err(message) = validate_external_http_url(&value) {
            return error(message);
        }
        state.settings[key.as_str()] = json!(value);
    } else if key != "auto_lock_minutes"
        && key != "lock_on_background"
        && key != "auto_update"
    {
        state.settings[key.as_str()] = json!(value);
    }
    if key == "file" || key == "hrp" {
        state.lock();
    }
    match save_settings(&state.settings) {
        Ok(_) => ok(state.settings.clone()),
        Err(message) => error(message),
    }
}

#[tauri::command]
pub(crate) fn wallet_list_files() -> Value {
    let mut files = Vec::new();
    if let Ok(entries) = fs::read_dir(default_wallet_dir()) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|ext| ext.to_str()) == Some("mmm") {
                files.push(path.to_string_lossy().to_string());
            }
        }
    }
    files.sort();
    ok(json!(files))
}

#[tauri::command]
pub(crate) fn wallet_choose_directory(state: State<'_, Mutex<AppState>>) -> Value {
    let file_directory = state
        .lock()
        .unwrap()
        .file()
        .parent()
        .map(|directory| directory.to_path_buf())
        .filter(|directory| directory.is_dir());

    let directory = file_directory
        .or_else(dirs::document_dir)
        .filter(|directory| directory.is_dir());

    match directory {
        Some(directory) => ok(json!(directory.to_string_lossy())),
        None => ok(json!(null)),
    }
}

#[tauri::command]
pub(crate) fn wallet_create(
    state: State<'_, Mutex<AppState>>,
    passphrase: String,
    path: Option<String>,
) -> Value {
    if let Err(message) = validate_passphrase(&passphrase) {
        return error(message);
    }
    let mut state = state.lock().unwrap();
    let file = if let Some(path) = path {
        state.settings["file"] = json!(path);
        state.file()
    } else {
        let directory = default_wallet_dir();
        let prefix = wallet_path_prefix(state.network());
        let file = next_available_wallet_path(&directory, prefix);
        state.settings["file"] = json!(file.to_string_lossy());
        file
    };
    if let Some(parent) = file.parent() {
        if let Err(message) = fs::create_dir_all(parent) {
            return error(message);
        }
    }
    let wallet = match Wallet::create(&file, &passphrase, state.network()) {
        Ok(wallet) => wallet,
        Err(message) => return error(message),
    };
    let seed = wallet.seed_hex();
    state.wallet = Some(wallet);
    state.passphrase = Some(passphrase);
    if let Err(message) = state.unlock_public() {
        state.lock();
        return error(message);
    }
    if let Err(message) = save_settings(&state.settings) {
        return error(message);
    }
    ok(json!({"file": file.to_string_lossy(), "seed": seed.as_str()}))
}

#[tauri::command]
pub(crate) fn wallet_restore(
    state: State<'_, Mutex<AppState>>,
    seed: String,
    passphrase: String,
    path: Option<String>,
) -> Value {
    if let Err(message) = validate_passphrase(&passphrase) {
        return error(message);
    }
    let seed = match validate_seed_hex(&seed) {
        Ok(seed) => seed,
        Err(message) => return error(message),
    };
    let seed = match Seed::from_hex(&seed) {
        Ok(seed) => seed,
        Err(message) => return error(message),
    };
    let mut state = state.lock().unwrap();
    let file = if let Some(path) = path {
        let file = PathBuf::from(path);
        state.settings["file"] = json!(file.to_string_lossy());
        file
    } else {
        let directory = default_wallet_dir();
        let prefix = wallet_path_prefix(state.network());
        let file = next_available_wallet_path(&directory, prefix);
        state.settings["file"] = json!(file.to_string_lossy());
        file
    };
    if let Some(parent) = file.parent() {
        if let Err(message) = fs::create_dir_all(parent) {
            return error(message);
        }
    }
    let wallet = match Wallet::restore(&file, seed, &passphrase, state.network()) {
        Ok(wallet) => wallet,
        Err(message) => return error(message),
    };
    state.wallet = Some(wallet);
    state.passphrase = Some(passphrase);
    if let Err(message) = state.unlock_public() {
        state.lock();
        return error(message);
    }
    if let Err(message) = save_settings(&state.settings) {
        return error(message);
    }
    ok(json!({"file": file.to_string_lossy()}))
}

#[tauri::command]
pub(crate) async fn wallet_unlock(
    state: State<'_, Mutex<AppState>>,
    passphrase: String,
) -> Result<Value, String> {
    if let Err(message) = validate_unlock_passphrase(&passphrase) {
        return Ok(error(message));
    }
    let (file, network) = {
        let state = state.lock().unwrap();
        (state.file(), state.network())
    };
    let passphrase_for_unlock = passphrase.clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        if !file.exists() {
            return Err(format!("no wallet at {}", file.display()));
        }
        let format = detect_wallet_format(&file).map_err(|message| message.to_string())?;
        let wallet = match format {
            WalletFormat::Mmm1 | WalletFormat::PlainSeed => {
                Wallet::open(&file, &passphrase_for_unlock, network)
            }
            WalletFormat::Mmm4 => Wallet::open_mmm4(&file, &passphrase_for_unlock, network),
            WalletFormat::Mmm5Card => {
                return Err(
                    "card wallets require a card reader. Card setup is not enabled in this build."
                        .to_string(),
                );
            }
            _ => {
                return Err(format!(
                    "wallet format {format:?} requires a compatible unlock flow"
                ));
            }
        }
        .map_err(|message| message.to_string())?;
        let public_address = wallet
            .derive_address(&AccountIndex::new(0).map_err(|message| message.to_string())?)
            .map_err(|message| message.to_string())?;
        let identity = wallet
            .derive_address(
                &AccountIndex::new(IDENTITY_INDEX).map_err(|message| message.to_string())?,
            )
            .map_err(|message| message.to_string())?
            .identity;
        Ok::<_, String>((wallet, public_address, identity))
    })
    .await;

    match result {
        Ok(Ok((wallet, public_address, identity))) => {
            let mut state = state.lock().unwrap();
            state.wallet = Some(wallet);
            state.passphrase = Some(passphrase);
            state.public_address = Some(public_address);
            state.identity = Some(identity);
            Ok(ok(json!(true)))
        }
        Ok(Err(message)) => Ok(error(message)),
        Err(_) => Ok(error("wallet unlock task was interrupted")),
    }
}

#[tauri::command]
pub(crate) fn wallet_lock(state: State<'_, Mutex<AppState>>) -> Value {
    state.lock().unwrap().lock();
    ok(json!(true))
}

#[tauri::command]
pub(crate) fn wallet_reveal_seed(state: State<'_, Mutex<AppState>>, passphrase: String) -> Value {
    if let Err(message) = validate_unlock_passphrase(&passphrase) {
        return error(message);
    }
    let state = state.lock().unwrap();
    if state.wallet.is_none() {
        return error("The wallet is locked.");
    }
    if state.passphrase.as_deref() != Some(passphrase.as_str()) {
        return error("That passphrase does not open this wallet.");
    }
    match state.wallet.as_ref().map(Wallet::seed_hex) {
        Some(seed) => ok(json!(seed.as_str())),
        None => error("The wallet is locked."),
    }
}

#[tauri::command]
pub(crate) fn wallet_check_passphrase(
    state: State<'_, Mutex<AppState>>,
    passphrase: String,
) -> Value {
    if let Err(message) = validate_unlock_passphrase(&passphrase) {
        return error(message);
    }
    let state = state.lock().unwrap();
    if state.wallet.is_none() {
        return error("The wallet is locked.");
    }
    if state.passphrase.as_deref() != Some(passphrase.as_str()) {
        return error("That passphrase does not open this wallet.");
    }
    ok(json!(true))
}

#[tauri::command]
pub(crate) fn wallet_get_receive_address(state: State<'_, Mutex<AppState>>, index: u32) -> Value {
    if index != 0 {
        return error("only account index 0 is a payment address");
    }
    let state = state.lock().unwrap();
    match &state.public_address {
        Some(address) => ok(json!({
            "address": address.two_leaf_address,
            "carried_address": address.carried_address,
            "index": 0,
            "qr": qr_svg(&address.two_leaf_address)
        })),
        None => error("The wallet is locked."),
    }
}

#[tauri::command]
pub(crate) fn wallet_get_identity(state: State<'_, Mutex<AppState>>) -> Value {
    let state = state.lock().unwrap();
    match &state.identity {
        Some(identity) => ok(json!({"identity": identity, "index": IDENTITY_INDEX})),
        None => error("The wallet is locked."),
    }
}

#[tauri::command]
pub(crate) async fn wallet_get_balance(
    state: State<'_, Mutex<AppState>>,
    index: u32,
) -> Result<Value, String> {
    if index != 0 {
        return Ok(error("only account index 0 is a payment address"));
    }
    let (snapshot, address) = {
        let state = state.lock().unwrap();
        let address = state
            .public_address
            .as_ref()
            .map(|value| value.two_leaf_address.clone());
        (snapshot_app_state(&state), address)
    };
    let result = tauri::async_runtime::spawn_blocking(move || all_utxos(&snapshot)).await;
    let (height, mature, immature, pending) = match result {
        Ok(Ok(value)) => value,
        Ok(Err(message)) => return Ok(error(message)),
        Err(_) => return Ok(error("balance query task was interrupted")),
    };
    let view = balance_view(&mature, &immature, &pending);
    let pending_in = pending
        .iter()
        .filter(|item| !item.spent)
        .fold(Satoshis(0), |sum, item| {
            sum.checked_add(item.amount).unwrap_or(sum)
        });
    let pending_out = pending
        .iter()
        .filter(|item| item.spent)
        .fold(Satoshis(0), |sum, item| {
            sum.checked_add(item.amount).unwrap_or(sum)
        });
    let pending_rows = pending
        .iter()
        .map(|item| {
            json!({
                "txid": item.txid,
                "vout": item.vout,
                "amount": item.amount.to_xid_string(),
                "spent": item.spent
            })
        })
        .collect::<Vec<_>>();
    Ok(ok(json!({
        "address": address,
        "balance": view.spendable.to_xid_string(),
        "spendable": view.spendable.to_xid_string(),
        "confirming": signed_xid_string(view.confirming),
        "immature": view.immature.to_xid_string(),
        "total": view.total.to_xid_string(),
        "height": height,
        "pending_in": pending_in.to_xid_string(),
        "pending_out": pending_out.to_xid_string(),
        "pending": pending_rows
    })))
}

// `Satoshis` is unsigned, so the signed "Confirming" figure (negative while
// your own outgoing transaction waits to confirm) is formatted here.
pub(crate) fn signed_xid_string(value: i128) -> String {
    if value < 0 {
        format!("-{}", Satoshis(value.unsigned_abs() as u64).to_xid_string())
    } else {
        Satoshis(value as u64).to_xid_string()
    }
}

#[tauri::command]
pub(crate) async fn wallet_list_coins(
    state: State<'_, Mutex<AppState>>,
    index: u32,
) -> Result<Value, String> {
    if index != 0 {
        return Ok(error("only account index 0 is a payment address"));
    }
    let snapshot = {
        let state = state.lock().unwrap();
        snapshot_app_state(&state)
    };
    let result = tauri::async_runtime::spawn_blocking(move || all_utxos(&snapshot)).await;
    let (height, mature, immature, pending) = match result {
        Ok(Ok(value)) => value,
        Ok(Err(message)) => return Ok(error(message)),
        Err(_) => return Ok(error("coin query task was interrupted")),
    };
    let mut rows = Vec::new();
    for utxo in mature {
        let confirmations = utxo.confirmations.unwrap_or_else(|| {
            utxo.height
                .map(|coin_height| height.saturating_sub(coin_height).saturating_add(1))
                .unwrap_or(0)
        });
        rows.push(json!({
            "txid": utxo.txid,
            "vout": utxo.vout,
            "amount": utxo.amount.to_xid_string(),
            "kind": utxo.kind,
            "height": utxo.height,
            "confirmations": confirmations,
            "coinbase": utxo.coinbase,
            "spendable": true
        }));
    }
    for utxo in immature {
        let confirmations = utxo.confirmations.unwrap_or_else(|| {
            utxo.height
                .map(|coin_height| height.saturating_sub(coin_height).saturating_add(1))
                .unwrap_or(0)
        });
        rows.push(json!({
            "txid": utxo.txid,
            "vout": utxo.vout,
            "amount": utxo.amount.to_xid_string(),
            "kind": utxo.kind,
            "height": utxo.height,
            "confirmations": confirmations,
            "coinbase": true,
            "spendable": false,
            "blocks_to_maturity": 1000u32.saturating_sub(confirmations)
        }));
    }
    for item in pending {
        rows.push(json!({
            "txid": item.txid,
            "vout": item.vout,
            "amount": item.amount.to_xid_string(),
            "kind": if item.spent { "Pending out" } else { "Pending received" },
            "height": null,
            "confirmations": 0,
            "coinbase": false,
            "spendable": false
        }));
    }
    rows.sort_by(|left, right| {
        let left_height = left.get("height").and_then(Value::as_u64).unwrap_or(0);
        let right_height = right.get("height").and_then(Value::as_u64).unwrap_or(0);
        right_height.cmp(&left_height)
    });
    Ok(ok(json!(rows)))
}

#[tauri::command]
pub(crate) fn wallet_backup_suggested_path(state: State<'_, Mutex<AppState>>) -> Value {
    let state = state.lock().unwrap();
    let source = state.file();
    let ext = source
        .extension()
        .and_then(|ext| ext.to_str())
        .unwrap_or("mmm");
    let directory = source
        .parent()
        .map(|directory| directory.to_path_buf())
        .unwrap_or_else(default_wallet_dir);
    let destination = directory.join(format!(
        "{}.backup.{}",
        source
            .file_stem()
            .and_then(|stem| stem.to_str())
            .unwrap_or("wallet"),
        ext
    ));
    ok(json!(destination.to_string_lossy()))
}

#[tauri::command]
pub(crate) fn wallet_backup(state: State<'_, Mutex<AppState>>, destination: String) -> Value {
    let state = state.lock().unwrap();
    let source = state.file();
    if !source.is_file() {
        return error(format!("wallet file does not exist: {}", source.display()));
    }

    let mut destination = std::path::PathBuf::from(destination);
    if destination.extension().and_then(|ext| ext.to_str()) != Some("mmm") {
        destination.set_extension("mmm");
    }
    if let Some(parent) = destination.parent() {
        if let Err(message) = fs::create_dir_all(parent) {
            return error(message);
        }
    }
    match fs::copy(&source, &destination) {
        Ok(_) => ok(json!({"backup": destination.to_string_lossy()})),
        Err(message) => error(message),
    }
}
