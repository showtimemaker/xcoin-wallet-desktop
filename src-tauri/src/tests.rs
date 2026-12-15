use serde_json::json;
use std::fs;
use std::time::{SystemTime, UNIX_EPOCH};
use xcoin_wallet_rust::{AccountIndex, Network, Satoshis, Seed};

use crate::chain::{explorer, parse_pending_utxos, parse_utxo_amount};
use crate::forum::{
    mine_different_carry_message, mine_different_challenge_message,
    validate_mine_different_login_url,
};
use crate::state::{AppState, IDENTITY_INDEX, default_settings_dir, settings_path};
use crate::system::validate_external_http_url;
use crate::wallet::{next_available_wallet_path, wallet_path_prefix};

#[test]
fn gui_settings_use_the_user_data_directory() {
    assert_eq!(
        settings_path(),
        default_settings_dir().join("gui-settings.json")
    );
    assert_eq!(
        settings_path().parent(),
        Some(default_settings_dir().as_path())
    );
}

#[test]
fn finds_next_available_restore_wallet_path() {
    let unique = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_nanos();
    let directory = std::env::temp_dir().join(format!("xcoin-wallet-path-{unique}"));
    fs::create_dir_all(&directory).unwrap();

    assert_eq!(
        next_available_wallet_path(&directory, "wallet"),
        directory.join("wallet.mmm")
    );

    fs::write(directory.join("wallet.mmm"), []).unwrap();
    assert_eq!(
        next_available_wallet_path(&directory, "wallet"),
        directory.join("wallet0001.mmm")
    );

    fs::write(directory.join("wallet0001.mmm"), []).unwrap();
    fs::write(directory.join("wallet0002.mmm"), []).unwrap();
    assert_eq!(
        next_available_wallet_path(&directory, "wallet"),
        directory.join("wallet0003.mmm")
    );

    fs::remove_dir_all(directory).unwrap();
}

#[test]
fn testnet_wallets_use_the_testnet_file_name_prefix() {
    let unique = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_nanos();
    let directory = std::env::temp_dir().join(format!("xcoin-wallet-testnet-{unique}"));
    fs::create_dir_all(&directory).unwrap();

    assert_eq!(wallet_path_prefix(Network::Mainnet), "wallet");
    assert_eq!(wallet_path_prefix(Network::TestnetA), "wallet-testnet");

    assert_eq!(
        next_available_wallet_path(&directory, wallet_path_prefix(Network::TestnetA)),
        directory.join("wallet-testnet.mmm")
    );

    fs::write(directory.join("wallet-testnet.mmm"), []).unwrap();
    assert_eq!(
        next_available_wallet_path(&directory, wallet_path_prefix(Network::TestnetA)),
        directory.join("wallet-testnet0001.mmm")
    );

    fs::remove_dir_all(directory).unwrap();
}

#[test]
fn formats_minedifferent_challenge_message_exactly() {
    assert_eq!(
        mine_different_challenge_message("abc123", "xid1example", 1797086000),
        "MineDifferent login v1\nchallenge: abc123\naddress: xid1example\nexpires: 1797086000"
    );
}

#[test]
fn formats_minedifferent_carry_message_exactly() {
    assert_eq!(
        mine_different_carry_message("abc123", "xid1old", 1797086000, "xid1new"),
        "MineDifferent login v1\nchallenge: abc123\naddress: xid1old\nexpires: 1797086000\ncarry-to: xid1new"
    );
}

#[test]
fn validates_minedifferent_login_hosts() {
    assert_eq!(
        validate_mine_different_login_url("/l/abc123").unwrap(),
        "https://www.minedifferent.com/l/abc123"
    );
    assert!(validate_mine_different_login_url("https://example.com/l/abc123").is_err());
    assert!(validate_mine_different_login_url("http://www.minedifferent.com/l/abc123").is_err());
}

#[test]
fn validates_external_http_urls() {
    assert_eq!(
        validate_external_http_url("https://example.com/address/abc").unwrap(),
        "https://example.com/address/abc"
    );
    assert!(validate_external_http_url("ftp://example.com/address").is_err());
    assert!(validate_external_http_url("https://user:pass@example.com").is_err());
    assert!(validate_external_http_url("https://example.com/path?a=1&b=2").is_ok());
    assert!(validate_external_http_url(" https://example.com").is_err());
    assert!(validate_external_http_url("https://example.com\ncalc.exe").is_err());
}

#[test]
fn wallet_key_derives_and_signs_minedifferent_challenge() {
    let seed = Seed::from_bytes(&[0xab; 32]).unwrap();
    let address = xcoin_wallet_rust::derive_address(
        &seed,
        &AccountIndex::new(IDENTITY_INDEX).unwrap(),
        Network::Mainnet,
    )
    .unwrap();
    let ffi_seed = xcoin_wallet_rust::ffi::Seed::from_bytes(seed.as_bytes()).unwrap();
    let keypair = xcoin_wallet_rust::ffi::derive_keypair(&ffi_seed, 99_999_999).unwrap();
    let message = mine_different_challenge_message("abc123", &address.identity, 1797086000);
    let signature = keypair.sign_challenge(message.as_bytes()).unwrap();

    assert_eq!(
        keypair.public_key().as_bytes(),
        address.ml_dsa_public_key.as_slice()
    );
    assert_eq!(
        signature.as_bytes().len(),
        xcoin_wallet_rust::ffi::ML_DSA_SIGNATURE_BYTES
    );
    keypair
        .public_key()
        .verify(message.as_bytes(), &signature)
        .unwrap();
}

#[test]
fn explorer_rpc_builds_inside_tauri_blocking_pool() {
    let result = tauri::async_runtime::block_on(async {
        tauri::async_runtime::spawn_blocking(|| {
            let state = AppState::new();
            explorer(&state).map(|_| ())
        })
        .await
    });

    assert!(matches!(result, Ok(Ok(()))));
}

#[test]
fn parses_utxo_amount_string() {
    let amount = parse_utxo_amount(&json!("1.25000000")).unwrap();
    assert_eq!(amount, Satoshis(125_000_000));
}

#[test]
fn parses_utxo_amount_number() {
    let amount = parse_utxo_amount(&json!(1.25)).unwrap();
    assert_eq!(amount, Satoshis(125_000_000));
}

#[test]
fn parses_utxo_amount_sats_and_nested_amount() {
    let nested = parse_utxo_amount(&json!({"amount": "0.50000000"})).unwrap();
    let sats = parse_utxo_amount(&json!({"amount_sats": 50000000})).unwrap();
    assert_eq!(nested, Satoshis(50_000_000));
    assert_eq!(sats, Satoshis(50_000_000));
}

#[test]
fn parses_pending_received_and_spent_utxos() {
    let out = json!({
        "pending_received": [{
            "txid": "aa",
            "vout": 0,
            "amount_sats": 100000
        }],
        "pending_spent": [{
            "txid": "bb",
            "vout": 1,
            "amount_sats": 4837040
        }]
    });

    let pending = parse_pending_utxos(&out);
    assert_eq!(pending.len(), 2);
    assert_eq!(pending[0].amount, Satoshis(100000));
    assert!(!pending[0].spent);
    assert_eq!(pending[1].amount, Satoshis(4837040));
    assert!(pending[1].spent);
}
