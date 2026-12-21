use serde_json::json;
use std::fs;
use std::time::{SystemTime, UNIX_EPOCH};
use xcoin_wallet_rust::{AccountIndex, FeeRate, Network, Satoshis, Seed, Utxo, fee_for};

use crate::chain::{PendingUtxo, balance_view, explorer, parse_pending_utxos, parse_utxo_amount};
use crate::forum::{
    mine_different_carry_message, mine_different_challenge_message,
    validate_mine_different_login_url,
};
use crate::payments::plan_send;
use crate::state::{
    AppState, IDENTITY_INDEX, default_settings, default_settings_dir, settings_path,
};
use crate::system::validate_external_http_url;
use crate::wallet::{
    next_available_wallet_path, signed_xid_string, validate_auto_lock_minutes,
    validate_auto_update, validate_lock_on_background, validate_passphrase, validate_seed_hex,
    validate_unlock_passphrase, wallet_path_prefix,
};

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
fn gui_settings_include_safe_auto_lock_defaults() {
    let settings = default_settings();
    assert_eq!(settings["auto_lock_minutes"], 0);
    assert_eq!(settings["lock_on_background"], true);
    assert_eq!(settings["auto_update"], true);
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
fn validates_new_and_unlock_passphrases() {
    assert!(validate_unlock_passphrase("").is_err());
    assert!(validate_unlock_passphrase("        ").is_err());
    assert!(validate_unlock_passphrase("line\nbreak").is_err());
    assert!(validate_unlock_passphrase("valid").is_ok());
    assert!(validate_passphrase("short").is_err());
    assert!(validate_passphrase("long enough").is_ok());
}

#[test]
fn validates_and_normalizes_restore_seeds() {
    assert_eq!(validate_seed_hex(&"a".repeat(64)).unwrap(), "a".repeat(64));
    assert_eq!(
        validate_seed_hex(&format!("{} {}", "a".repeat(32), "B".repeat(32))).unwrap(),
        format!("{}{}", "a".repeat(32), "b".repeat(32))
    );
    assert!(validate_seed_hex(&"a".repeat(63)).is_err());
    assert!(validate_seed_hex(&"g".repeat(64)).is_err());
}

#[test]
fn validates_auto_lock_settings() {
    for minutes in [0, 1, 2, 3, 4, 5, 10, 15, 20, 30, 60, 120] {
        assert_eq!(
            validate_auto_lock_minutes(&minutes.to_string()).unwrap(),
            minutes
        );
    }
    assert!(validate_auto_lock_minutes("6").is_err());
    assert!(validate_auto_lock_minutes("-1").is_err());
    assert_eq!(validate_lock_on_background("true").unwrap(), true);
    assert_eq!(validate_lock_on_background("false").unwrap(), false);
    assert!(validate_lock_on_background("yes").is_err());
    assert_eq!(validate_auto_update("true").unwrap(), true);
    assert_eq!(validate_auto_update("false").unwrap(), false);
    assert!(validate_auto_update("yes").is_err());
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

fn utxo(txid: &str, vout: u32, amount: Satoshis) -> Utxo {
    Utxo {
        txid: txid.to_string(),
        vout,
        amount,
        script_pubkey: String::new(),
        height: Some(22767),
        confirmations: Some(864),
        coinbase: false,
        kind: Some("two_leaf".to_string()),
    }
}

fn pending(txid: &str, vout: u32, amount: Satoshis, spent: bool) -> PendingUtxo {
    PendingUtxo {
        txid: txid.to_string(),
        vout,
        amount,
        spent,
    }
}

#[test]
fn plan_send_pays_fee_from_change_when_balance_covers_amount_and_fee() {
    let mature = vec![
        utxo("aa", 0, Satoshis(50_000_000)),
        utxo("bb", 1, Satoshis(60_000_000)),
    ];
    let plan = plan_send(&mature, Satoshis(55_000_000)).unwrap();
    // The 60M coin alone covers 55M + fee, so no second input is pulled in.
    let fee = fee_for(1, 2, FeeRate::sat_per_vb(1));
    assert_eq!(plan.inputs.len(), 1);
    assert_eq!(plan.amount, Satoshis(55_000_000));
    assert_eq!(plan.fee, fee);
    assert_eq!(plan.change, Satoshis(60_000_000 - 55_000_000 - fee.0));
    assert_eq!(plan.outputs(), 2);
}

#[test]
fn plan_send_sweeps_full_balance_when_only_fee_remains() {
    let total = Satoshis(70_000_000);
    let mature = vec![
        utxo("aa", 0, Satoshis(30_000_000)),
        utxo("bb", 1, Satoshis(40_000_000)),
    ];
    let plan = plan_send(&mature, total).unwrap();
    let fee = fee_for(2, 1, FeeRate::sat_per_vb(1));
    assert_eq!(plan.inputs.len(), 2);
    assert_eq!(plan.fee, fee);
    assert_eq!(plan.amount, Satoshis(70_000_000 - fee.0));
    assert_eq!(plan.change, Satoshis(0));
    assert_eq!(plan.outputs(), 1);
    assert_eq!(plan.amount.0 + plan.fee.0, total.0);
}

#[test]
fn plan_send_rejects_amount_beyond_balance() {
    let mature = vec![utxo("aa", 0, Satoshis(70_000_000))];
    let error = plan_send(&mature, Satoshis(80_000_000)).unwrap_err();
    assert!(error.contains("insufficient spendable funds"));
}

#[test]
fn balance_view_drops_only_amount_and_fee_from_available_for_a_pending_send() {
    // Live superknet data right after broadcasting 0.001 XID: the explorer
    // dropped the spent input (0.14610760) from the confirmed set, listed it
    // as pending_spent, and reported the transaction's own change
    // (0.14509280) as pending_received.
    let mature = vec![utxo("cc", 0, Satoshis(8_298_520))];
    let pending_rows = vec![
        pending("dd", 1, Satoshis(14_509_280), false),
        pending("bb", 1, Satoshis(14_610_760), true),
    ];
    let view = balance_view(&mature, &[], &pending_rows);
    // Available now counts the change back: pre-send balance minus amount + fee.
    assert_eq!(view.spendable, Satoshis(22_807_800));
    assert_eq!(view.total, Satoshis(22_909_280));
    // The change cancels against the spent input, leaving amount + fee negative.
    assert_eq!(view.confirming, -101_480);
    assert_eq!(signed_xid_string(view.confirming), "-0.00101480");
}

#[test]
fn balance_view_shows_positive_confirming_for_incoming_payments() {
    // A receiver's unconfirmed payment leaves Available now unchanged.
    let mature = vec![utxo("cc", 0, Satoshis(9_934_080))];
    let pending_rows = vec![pending("ee", 0, Satoshis(100_000), false)];
    let view = balance_view(&mature, &[], &pending_rows);
    assert_eq!(view.spendable, Satoshis(9_934_080));
    assert_eq!(view.confirming, 100_000);
    assert_eq!(signed_xid_string(view.confirming), "0.00100000");
}

#[test]
fn balance_view_nets_incoming_against_a_concurrent_send() {
    // Someone sends 0.5 XID while 0.001 XID + fee is still leaving. The
    // explorer cannot mark which pending_received rows are the wallet's own
    // change, so while the send is pending the incoming payment is counted as
    // available along with the change.
    let mature = vec![utxo("cc", 0, Satoshis(8_298_520))];
    let pending_rows = vec![
        pending("ff", 0, Satoshis(50_000_000), false),
        pending("dd", 1, Satoshis(14_509_280), false),
        pending("bb", 1, Satoshis(14_610_760), true),
    ];
    let view = balance_view(&mature, &[], &pending_rows);
    assert_eq!(
        view.spendable,
        Satoshis(8_298_520 + 50_000_000 + 14_509_280)
    );
    assert_eq!(view.confirming, 50_000_000 - 101_480);
}

#[test]
fn signed_xid_string_formats_both_signs() {
    assert_eq!(signed_xid_string(0), "0.00000000");
    assert_eq!(signed_xid_string(125_000_000), "1.25000000");
    assert_eq!(signed_xid_string(-101_480), "-0.00101480");
}
