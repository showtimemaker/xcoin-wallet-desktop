use std::fs;
use std::path::PathBuf;

use serde_json::{Value, json};
use xcoin_wallet_rust::{AccountIndex, DerivedAddress, Network, Wallet};

pub(crate) const IDENTITY_INDEX: u128 = 99_999_999;
pub(crate) const DEFAULT_EXPLORER: &str = "https://superknet.com";
pub(crate) const VERSION: &str = env!("CARGO_PKG_VERSION");
const SETTINGS_APP_ID: &str = "com.xcoin.wallet-desktop";

pub(crate) struct AppState {
    pub(crate) settings: Value,
    pub(crate) wallet: Option<Wallet>,
    pub(crate) passphrase: Option<String>,
    pub(crate) public_address: Option<DerivedAddress>,
    pub(crate) identity: Option<String>,
}

impl AppState {
    pub(crate) fn new() -> Self {
        let settings = load_settings();
        Self {
            settings,
            wallet: None,
            passphrase: None,
            public_address: None,
            identity: None,
        }
    }

    pub(crate) fn network(&self) -> Network {
        if self.settings["hrp"].as_str() == Some("txa") {
            Network::TestnetA
        } else {
            Network::Mainnet
        }
    }

    pub(crate) fn file(&self) -> PathBuf {
        self.settings["file"]
            .as_str()
            .map(PathBuf::from)
            .unwrap_or_else(default_wallet_path)
    }

    pub(crate) fn lock(&mut self) {
        self.wallet = None;
        self.passphrase = None;
        self.public_address = None;
        self.identity = None;
    }

    pub(crate) fn unlock_public(&mut self) -> Result<(), String> {
        let wallet = self.wallet.as_ref().ok_or("The wallet is locked.")?;
        let public_address = wallet
            .derive_address(&AccountIndex::new(0).map_err(|error| error.to_string())?)
            .map_err(|error| error.to_string())?;
        let identity = wallet
            .derive_address(&AccountIndex::new(IDENTITY_INDEX).map_err(|error| error.to_string())?)
            .map_err(|error| error.to_string())?
            .identity;
        self.public_address = Some(public_address);
        self.identity = Some(identity);
        Ok(())
    }
}

pub(crate) fn default_wallet_dir() -> PathBuf {
    dirs::home_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join(".xcoin")
}

pub(crate) fn default_wallet_path() -> PathBuf {
    default_wallet_dir().join("wallet.mmm")
}

pub(crate) fn settings_path() -> PathBuf {
    default_settings_dir().join("gui-settings.json")
}

pub(crate) fn default_settings_dir() -> PathBuf {
    dirs::data_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join(SETTINGS_APP_ID)
}

fn legacy_settings_path() -> PathBuf {
    default_wallet_dir().join("gui-settings.json")
}

pub(crate) fn default_settings() -> Value {
    json!({
        "theme": "system",
        "explorer": DEFAULT_EXPLORER,
        "hrp": "xpa",
        "file": default_wallet_path().to_string_lossy(),
        "auto_lock_minutes": 0,
        "lock_on_background": true,
        "auto_update": true
    })
}

pub(crate) fn load_settings() -> Value {
    let mut settings = default_settings();
    let mut loaded = false;
    if let Ok(text) = fs::read_to_string(settings_path()) {
        if let Ok(saved) = serde_json::from_str::<Value>(&text) {
            if let (Some(base), Some(saved)) = (settings.as_object_mut(), saved.as_object()) {
                for (key, value) in saved {
                    base.insert(key.clone(), value.clone());
                }
                loaded = true;
            }
        }
    }
    if !loaded {
        if let Ok(text) = fs::read_to_string(legacy_settings_path()) {
            if let Ok(saved) = serde_json::from_str::<Value>(&text) {
                if let (Some(base), Some(saved)) = (settings.as_object_mut(), saved.as_object()) {
                    for (key, value) in saved {
                        base.insert(key.clone(), value.clone());
                    }
                    let _ = save_settings(&settings);
                }
            }
        }
    }
    settings
}

pub(crate) fn save_settings(settings: &Value) -> Result<(), String> {
    let dir = default_settings_dir();
    fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    fs::write(
        settings_path(),
        serde_json::to_vec_pretty(settings).map_err(|error| error.to_string())?,
    )
    .map_err(|error| error.to_string())
}

pub(crate) fn ok(value: Value) -> Value {
    json!({"ok": value})
}

pub(crate) fn error(message: impl std::fmt::Display) -> Value {
    json!({"error": message.to_string()})
}

pub(crate) fn snapshot_app_state(state: &AppState) -> AppState {
    AppState {
        settings: state.settings.clone(),
        wallet: None,
        passphrase: None,
        public_address: state.public_address.clone(),
        identity: state.identity.clone(),
    }
}
