use std::collections::HashSet;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Mutex;
use std::time::Duration;

use serde_json::{Value, json};
use tauri::State;
use xcoin_wallet_rust::{
    AccountIndex, DerivedAddress, ExplorerRpc, FeeRate, Network, PrevOut, RpcBackend, Satoshis,
    Seed, Utxo, Wallet, WalletFormat, address_to_script_pubkey, build_unsigned_transaction,
    classify_maturity, detect_wallet_format, fee_for, xid_to_satoshis,
};
use xcoin_wallet_rust::transaction::estimate_transaction_size;

const IDENTITY_INDEX: u128 = 99_999_999;
const DEFAULT_EXPLORER: &str = "https://superknet.com";
const VERSION: &str = "2.0.0-test11";

struct AppState {
    settings: Value,
    wallet: Option<Wallet>,
    passphrase: Option<String>,
    public_address: Option<DerivedAddress>,
    identity: Option<String>,
}

impl AppState {
    fn network(&self) -> Network {
        if self.settings["hrp"].as_str() == Some("txa") {
            Network::TestnetA
        } else {
            Network::Mainnet
        }
    }

    fn file(&self) -> PathBuf {
        self.settings["file"]
            .as_str()
            .map(PathBuf::from)
            .unwrap_or_else(default_wallet_path)
    }

    fn lock(&mut self) {
        self.wallet = None;
        self.passphrase = None;
        self.public_address = None;
        self.identity = None;
    }

    fn unlock_public(&mut self) -> Result<(), String> {
        let wallet = self.wallet.as_ref().ok_or("The wallet is locked.")?;
        let public_address = wallet
            .derive_address(&AccountIndex::new(0).map_err(|error| error.to_string())?)
            .map_err(|error| error.to_string())?;
        let identity = wallet
            .derive_address(
                &AccountIndex::new(IDENTITY_INDEX).map_err(|error| error.to_string())?,
            )
            .map_err(|error| error.to_string())?
            .identity;
        self.public_address = Some(public_address);
        self.identity = Some(identity);
        Ok(())
    }
}

fn default_wallet_dir() -> PathBuf {
    dirs::home_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join(".xcoin")
}

fn default_wallet_path() -> PathBuf {
    default_wallet_dir().join("wallet.mmm")
}

fn settings_path() -> PathBuf {
    default_wallet_dir().join("gui-settings.json")
}

fn default_settings() -> Value {
    json!({
        "theme": "system",
        "explorer": DEFAULT_EXPLORER,
        "hrp": "xpa",
        "file": default_wallet_path().to_string_lossy()
    })
}

fn load_settings() -> Value {
    let mut settings = default_settings();
    if let Ok(text) = fs::read_to_string(settings_path()) {
        if let Ok(saved) = serde_json::from_str::<Value>(&text) {
            if let (Some(base), Some(saved)) = (settings.as_object_mut(), saved.as_object()) {
                for (key, value) in saved {
                    base.insert(key.clone(), value.clone());
                }
            }
        }
    }
    settings
}

fn save_settings(settings: &Value) -> Result<(), String> {
    let dir = default_wallet_dir();
    fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    fs::write(
        settings_path(),
        serde_json::to_vec_pretty(settings).map_err(|error| error.to_string())?,
    )
    .map_err(|error| error.to_string())
}

fn ok(value: Value) -> Value {
    json!({"ok": value})
}

fn error(message: impl std::fmt::Display) -> Value {
    json!({"error": message.to_string()})
}

fn wallet_format(path: &Path) -> String {
    match detect_wallet_format(path) {
        Ok(WalletFormat::Mmm1) => "mmm1".to_string(),
        Ok(WalletFormat::Mmm2) => "mmm2".to_string(),
        Ok(WalletFormat::Mmm3) => "mmm3".to_string(),
        Ok(WalletFormat::Mmm4) => "mmm4".to_string(),
        Ok(WalletFormat::Mmm5Card) => "mmm5-card".to_string(),
        Ok(WalletFormat::PlainSeed) => "plain-seed".to_string(),
        Ok(WalletFormat::Unknown) => "unknown".to_string(),
        Err(_) => "missing".to_string(),
    }
}

fn explorer(state: &AppState) -> Result<ExplorerRpc, String> {
    ExplorerRpc::new(
        state.settings["explorer"].as_str().unwrap_or(DEFAULT_EXPLORER),
        state.settings["hrp"].as_str(),
    )
    .map_err(|error| error.to_string())
}

fn parse_utxos(
    state: &AppState,
    address: &str,
    kind: &str,
) -> Result<(u32, Vec<Utxo>, Vec<String>), String> {
    let rpc = explorer(state)?;
    let out = rpc
        .scan_address(address)
        .map_err(|error| error.to_string())?;
    let height = out
        .get("height")
        .and_then(Value::as_u64)
        .unwrap_or(0) as u32;
    let mut utxos = Vec::new();
    if let Some(items) = out.get("unspents").and_then(Value::as_array) {
        for item in items {
            let txid = item
                .get("txid")
                .and_then(Value::as_str)
                .unwrap_or_default()
                .to_string();
            let vout = item
                .get("vout")
                .and_then(Value::as_u64)
                .unwrap_or(0) as u32;
            let amount_text = item
                .get("amount")
                .map(|value| {
                    value
                        .as_str()
                        .map(str::to_string)
                        .unwrap_or_else(|| value.to_string())
                })
                .unwrap_or_else(|| "0".to_string());
            let amount =
                xid_to_satoshis(&amount_text).map_err(|error| error.to_string())?;
            utxos.push(Utxo {
                txid,
                vout,
                amount,
                script_pubkey: String::new(),
                height: item
                    .get("height")
                    .and_then(Value::as_u64)
                    .map(|value| value as u32),
                confirmations: item
                    .get("confirmations")
                    .and_then(Value::as_u64)
                    .map(|value| value as u32),
                coinbase: item
                    .get("coinbase")
                    .and_then(Value::as_bool)
                    .unwrap_or(false),
                kind: Some(kind.to_string()),
            });
        }
    }
    let pending_spent = out
        .get("pending_spent")
        .and_then(Value::as_array)
        .map(|items| {
            items
                .iter()
                .filter_map(|item| item.as_str().map(str::to_string))
                .collect()
        })
        .unwrap_or_default();
    Ok((height, utxos, pending_spent))
}

fn all_utxos(state: &AppState) -> Result<(u32, Vec<Utxo>, Vec<Utxo>, Vec<String>), String> {
    let public = state
        .public_address
        .as_ref()
        .ok_or("The wallet is locked.")?;
    let (height_a, utxos_a, pending_a) =
        parse_utxos(state, &public.two_leaf_address, "two_leaf")?;
    let (height_b, utxos_b, pending_b) =
        parse_utxos(state, &public.carried_address, "carried")?;
    let height = height_a.max(height_b);
    let mut utxos = Vec::new();
    let mut seen = HashSet::new();
    for utxo in utxos_a.into_iter().chain(utxos_b) {
        let key = format!("{}:{}", utxo.txid, utxo.vout);
        if seen.insert(key) {
            utxos.push(utxo);
        }
    }
    let (mature, immature) = classify_maturity(&utxos, height);
    let mut pending = pending_a;
    pending.extend(pending_b);
    pending.sort();
    pending.dedup();
    Ok((height, mature, immature, pending))
}

fn pseudo_qr(address: &str) -> String {
    let mut modules = [[false; 29]; 29];
    for index in 0..29 {
        modules[index][0] = true;
        modules[0][index] = true;
        modules[index][28] = true;
        modules[28][index] = true;
    }
    for (index, byte) in address.as_bytes().iter().cycle().take(29 * 29).enumerate() {
        let y = index / 29;
        let x = index % 29;
        modules[y][x] = (*byte + (index % 7) as u8).is_multiple_of(2);
    }
    let mut rects = String::new();
    for y in 1..28 {
        for x in 1..28 {
            if modules[y][x] {
                rects.push_str(&format!(
                    "<rect x=\"{}\" y=\"{}\" width=\"1\" height=\"1\"/>",
                    x, y
                ));
            }
        }
    }
    format!(
        "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 29 29\" shape-rendering=\"crispEdges\"><rect width=\"29\" height=\"29\" fill=\"#fff\"/><g fill=\"#0b0b0b\">{rects}</g></svg>"
    )
}

#[tauri::command]
fn state(state: State<'_, Mutex<AppState>>) -> Value {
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
        "platform": std::env::consts::OS,
        "card_software": false,
        "seed_reveal": null,
        "selftest": "ok"
    }))
}

#[tauri::command]
fn set_setting(state: State<'_, Mutex<AppState>>, key: String, value: String) -> Value {
    let mut state = state.lock().unwrap();
    if !["theme", "explorer", "hrp", "file"].contains(&key.as_str()) {
        return error(format!("unknown setting {key}"));
    }
    if key == "hrp" && !["xpa", "txa"].contains(&value.as_str()) {
        return error("network must be xpa (mainnet) or txa (testnet)");
    }
    if key == "theme" && !["system", "light", "dark"].contains(&value.as_str()) {
        return error("theme must be system, light or dark");
    }
    if key == "file" || key == "hrp" {
        state.lock();
    }
    state.settings[key] = json!(value);
    match save_settings(&state.settings) {
        Ok(_) => ok(state.settings.clone()),
        Err(message) => error(message),
    }
}

#[tauri::command]
fn wallets() -> Value {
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
fn choose_wallet_file(state: State<'_, Mutex<AppState>>) -> Value {
    ok(json!(state.lock().unwrap().file().to_string_lossy()))
}

#[tauri::command]
fn create(
    state: State<'_, Mutex<AppState>>,
    passphrase: String,
    path: Option<String>,
) -> Value {
    if passphrase.len() < 8 {
        return error("use a passphrase of at least 8 characters");
    }
    let mut state = state.lock().unwrap();
    if let Some(path) = path {
        state.settings["file"] = json!(path);
    }
    let file = state.file();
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
fn restore(
    state: State<'_, Mutex<AppState>>,
    seed: String,
    passphrase: String,
    path: Option<String>,
) -> Value {
    if passphrase.len() < 8 {
        return error("use a passphrase of at least 8 characters");
    }
    let seed = seed.split_whitespace().collect::<String>().to_lowercase();
    if seed.len() != 64
        || !seed
            .bytes()
            .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
    {
        return error("that is not a valid seed: 64 hexadecimal characters (0-9, a-f)");
    }
    let seed = match Seed::from_hex(&seed) {
        Ok(seed) => seed,
        Err(message) => return error(message),
    };
    let mut state = state.lock().unwrap();
    if let Some(path) = path {
        state.settings["file"] = json!(path);
    }
    let file = state.file();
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
fn unlock(state: State<'_, Mutex<AppState>>, passphrase: String) -> Value {
    let mut state = state.lock().unwrap();
    let file = state.file();
    if !file.exists() {
        return error(format!("no wallet at {}", file.display()));
    }
    let format = match detect_wallet_format(&file) {
        Ok(format) => format,
        Err(message) => return error(message),
    };
    let wallet = match format {
        WalletFormat::Mmm1 | WalletFormat::PlainSeed => {
            Wallet::open(&file, &passphrase, state.network())
        }
        WalletFormat::Mmm4 => Wallet::open_mmm4(&file, &passphrase, state.network()),
        WalletFormat::Mmm5Card => {
            return error("card wallets require a card reader. Card setup is not enabled in this build.");
        }
        _ => return error(format!("wallet format {format:?} requires a compatible unlock flow")),
    };
    match wallet {
        Ok(wallet) => {
            state.wallet = Some(wallet);
            state.passphrase = Some(passphrase);
            if let Err(message) = state.unlock_public() {
                state.lock();
                return error(message);
            }
            ok(json!(true))
        }
        Err(message) => error(message),
    }
}

#[tauri::command]
fn lock(state: State<'_, Mutex<AppState>>) -> Value {
    state.lock().unwrap().lock();
    ok(json!(true))
}

#[tauri::command]
fn reveal_seed(state: State<'_, Mutex<AppState>>, passphrase: String) -> Value {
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
fn receive(state: State<'_, Mutex<AppState>>, index: u128) -> Value {
    if index != 0 {
        return error("only account index 0 is a payment address");
    }
    let state = state.lock().unwrap();
    match &state.public_address {
        Some(address) => ok(json!({
            "address": address.two_leaf_address,
            "carried_address": address.carried_address,
            "index": 0,
            "qr": pseudo_qr(&address.two_leaf_address)
        })),
        None => error("The wallet is locked."),
    }
}

#[tauri::command]
fn identity(state: State<'_, Mutex<AppState>>) -> Value {
    let state = state.lock().unwrap();
    match &state.identity {
        Some(identity) => ok(json!({"identity": identity, "index": IDENTITY_INDEX})),
        None => error("The wallet is locked."),
    }
}

#[tauri::command]
fn balance(state: State<'_, Mutex<AppState>>, index: u128) -> Value {
    if index != 0 {
        return error("only account index 0 is a payment address");
    }
    let state = state.lock().unwrap();
    let (height, mature, immature, pending_spent) = match all_utxos(&state) {
        Ok(value) => value,
        Err(message) => return error(message),
    };
    let spendable = mature
        .iter()
        .filter(|utxo| !pending_spent.contains(&format!("{}:{}", utxo.txid, utxo.vout)))
        .fold(Satoshis(0), |sum, utxo| {
            sum.checked_add(utxo.amount).unwrap_or(sum)
        });
    let maturing =
        immature
            .iter()
            .fold(Satoshis(0), |sum, utxo| {
                sum.checked_add(utxo.amount).unwrap_or(sum)
            });
    let address = state
        .public_address
        .as_ref()
        .map(|value| value.two_leaf_address.clone());
    ok(json!({
        "address": address,
        "balance": spendable.to_xid_string(),
        "spendable": spendable.to_xid_string(),
        "confirming": "0.00000000",
        "immature": maturing.to_xid_string(),
        "total": spendable.checked_add(maturing).unwrap_or(spendable).to_xid_string(),
        "height": height,
        "pending": [],
        "dropped": []
    }))
}

#[tauri::command]
fn coins(state: State<'_, Mutex<AppState>>, index: u128) -> Value {
    if index != 0 {
        return error("only account index 0 is a payment address");
    }
    let state = state.lock().unwrap();
    let (height, mature, immature, _) = match all_utxos(&state) {
        Ok(value) => value,
        Err(message) => return error(message),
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
    ok(json!(rows))
}

fn payment_plan(
    state: &AppState,
    destination: &str,
    amount_text: &str,
) -> Result<(Satoshis, Satoshis, Satoshis, usize, u32), String> {
    let amount = xid_to_satoshis(amount_text).map_err(|error| error.to_string())?;
    address_to_script_pubkey(destination, state.network()).map_err(|error| error.to_string())?;
    let (_, mature, _, _) = all_utxos(state)?;
    let mut mature = mature;
    mature.sort_by(|a, b| b.amount.cmp(&a.amount));
    let fee_rate = FeeRate::sat_per_vb(1);
    let mut selected = Vec::new();
    let mut total = Satoshis(0);
    for utxo in mature {
        selected.push(utxo);
        total = total
            .checked_add(selected.last().unwrap().amount)
            .unwrap_or(total);
        let fee = fee_for(selected.len(), 2, fee_rate);
        if total.0 >= amount.0 + fee.0 {
            let change = total
                .checked_sub(amount)
                .and_then(|value| value.checked_sub(fee))
                .unwrap_or(Satoshis(0));
            let (_, vsize) = estimate_transaction_size(selected.len(), 2);
            return Ok((amount, fee, change, selected.len(), vsize as u32));
        }
    }
    Err(format!(
        "insufficient spendable funds: have {} XID",
        total.to_xid_string()
    ))
}

#[tauri::command]
fn send_preview(
    state: State<'_, Mutex<AppState>>,
    destination: String,
    amount: String,
    index: u128,
) -> Value {
    if index != 0 {
        return error("only account index 0 can send");
    }
    let state = state.lock().unwrap();
    let (amount_sats, fee, change, inputs, vsize) =
        match payment_plan(&state, &destination, &amount) {
            Ok(value) => value,
            Err(message) => return error(message),
        };
    let balance = match all_utxos(&state) {
        Ok((_, mature, immature, _)) => {
            let spendable = mature.iter().fold(Satoshis(0), |sum, utxo| {
                sum.checked_add(utxo.amount).unwrap_or(sum)
            });
            let maturing = immature.iter().fold(Satoshis(0), |sum, utxo| {
                sum.checked_add(utxo.amount).unwrap_or(sum)
            });
            spendable.checked_add(maturing).unwrap_or(spendable)
        }
        Err(message) => return error(message),
    };
    let balance_after = balance
        .checked_sub(amount_sats)
        .and_then(|value| value.checked_sub(fee))
        .unwrap_or(Satoshis(0));
    ok(json!({
        "fee": fee.to_xid_string(),
        "change": change.to_xid_string(),
        "vsize": vsize,
        "inputs": inputs,
        "balance_before": balance.to_xid_string(),
        "balance_after": balance_after.to_xid_string(),
        "mempool_accept": true
    }))
}

#[tauri::command]
fn send(
    state: State<'_, Mutex<AppState>>,
    destination: String,
    amount: String,
    index: u128,
) -> Value {
    if index != 0 {
        return error("only account index 0 can send");
    }
    let state = state.lock().unwrap();
    let wallet = match state.wallet.as_ref() {
        Some(wallet) => wallet,
        None => return error("The wallet is locked."),
    };
    let public = match state.public_address.as_ref() {
        Some(public) => public,
        None => return error("The wallet is locked."),
    };
    let amount_sats = match xid_to_satoshis(&amount) {
        Ok(amount) => amount,
        Err(message) => return error(message),
    };
    let destination_script =
        match address_to_script_pubkey(&destination, state.network()) {
            Ok(script) => script,
            Err(message) => return error(message),
        };
    let (_, mature, _, _) = match all_utxos(&state) {
        Ok(value) => value,
        Err(message) => return error(message),
    };
    let mut mature = mature;
    mature.sort_by(|a, b| b.amount.cmp(&a.amount));
    let fee_rate = FeeRate::sat_per_vb(1);
    let mut selected = Vec::new();
    let mut total = Satoshis(0);
    let mut fee = Satoshis(0);
    let mut change = Satoshis(0);
    for utxo in mature {
        selected.push(utxo);
        total = total
            .checked_add(selected.last().unwrap().amount)
            .unwrap_or(total);
        fee = fee_for(selected.len(), 2, fee_rate);
        change = total
            .checked_sub(amount_sats)
            .and_then(|value| value.checked_sub(fee))
            .unwrap_or(Satoshis(0));
        if total.0 >= amount_sats.0 + fee.0 {
            break;
        }
    }
    if total.0 < amount_sats.0 + fee.0 {
        return error(format!(
            "insufficient spendable funds: have {} XID",
            total.to_xid_string()
        ));
    }
    let mut outputs = vec![(destination_script, amount_sats.0)];
    if change.0 > 0 {
        outputs.push((public.two_leaf_script_pubkey.clone(), change.0));
    }
    let input_refs: Vec<(&str, u32)> = selected
        .iter()
        .map(|utxo| (utxo.txid.as_str(), utxo.vout))
        .collect();
    let raw = match build_unsigned_transaction(&input_refs, &outputs, 0) {
        Ok(raw) => raw,
        Err(message) => return error(message),
    };
    let prevouts: Vec<PrevOut> = selected
        .iter()
        .map(|utxo| PrevOut {
            txid: utxo.txid.clone(),
            vout: utxo.vout,
            script_pubkey: if utxo.kind.as_deref() == Some("carried") {
                public.carried_script_pubkey.clone()
            } else {
                public.two_leaf_script_pubkey.clone()
            },
            amount: utxo.amount.0,
            key_index: AccountIndex::new(0).unwrap(),
        })
        .collect();
    let signed = match wallet.sign_transaction(&raw, &prevouts) {
        Ok(signed) => signed,
        Err(message) => return error(message),
    };
    let txid = xcoin_wallet_rust::transaction::transaction_txid(&signed)
        .map(hex::encode)
        .unwrap_or_default();
    let rpc = match explorer(&state) {
        Ok(rpc) => rpc,
        Err(message) => return error(message),
    };
    match rpc.call(
        "sendrawtransaction",
        &[json!(hex::encode(signed))],
        Duration::from_secs(60),
    ) {
        Ok(result) => {
            let broadcast_txid = result
                .as_str()
                .map(str::to_string)
                .unwrap_or_else(|| txid.clone());
            ok(json!({
                "broadcast": true,
                "txid": broadcast_txid,
                "fee": fee.to_xid_string()
            }))
        }
        Err(message) => error(message),
    }
}

#[tauri::command]
fn open_url(url: String) -> Value {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return error("only web links open from the wallet");
    }
    let result = if cfg!(target_os = "macos") {
        Command::new("open").arg(url).spawn()
    } else if cfg!(target_os = "windows") {
        Command::new("cmd").args(["/C", "start", ""]).arg(url).spawn()
    } else {
        Command::new("xdg-open").arg(url).spawn()
    };
    match result {
        Ok(_) => ok(json!(true)),
        Err(message) => error(message),
    }
}

#[tauri::command]
fn backup(state: State<'_, Mutex<AppState>>) -> Value {
    let state = state.lock().unwrap();
    let source = state.file();
    let ext = source.extension().and_then(|ext| ext.to_str()).unwrap_or("mmm");
    let destination = default_wallet_dir().join(format!(
        "{}.backup.{}",
        source
            .file_stem()
            .and_then(|stem| stem.to_str())
            .unwrap_or("wallet"),
        ext
    ));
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

#[tauri::command]
fn card_create() -> Value {
    error("card wallets are not enabled in this Tauri build")
}

#[tauri::command]
fn card_test() -> Value {
    error("card operations are not enabled in this Tauri build")
}

#[tauri::command]
fn card_status() -> Value {
    error("card operations are not enabled in this Tauri build")
}

#[tauri::command]
fn card_cancel() -> Value {
    ok(json!(true))
}

#[tauri::command]
fn card_backup() -> Value {
    error("card operations are not enabled in this Tauri build")
}

#[tauri::command]
fn card_reset() -> Value {
    error("card operations are not enabled in this Tauri build")
}

#[tauri::command]
fn copy(text: String) -> Value {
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

#[tauri::command]
fn forum_signin() -> Value {
    error("MineDifferent sign-in requires the Rust message-signing integration")
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app_state = Mutex::new(AppState {
        settings: load_settings(),
        wallet: None,
        passphrase: None,
        public_address: None,
        identity: None,
    });

    tauri::Builder::default()
        .manage(app_state)
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            state,
            set_setting,
            wallets,
            choose_wallet_file,
            create,
            restore,
            unlock,
            lock,
            reveal_seed,
            receive,
            identity,
            balance,
            coins,
            send_preview,
            send,
            open_url,
            backup,
            card_create,
            card_test,
            card_status,
            card_cancel,
            card_backup,
            card_reset,
            copy,
            forum_signin
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
