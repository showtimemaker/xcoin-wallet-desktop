use std::collections::HashSet;
use std::path::Path;

use serde_json::Value;
use xcoin_wallet_rust::{
    ExplorerRpc, Satoshis, Utxo, WalletFormat, classify_maturity, detect_wallet_format,
    xid_to_satoshis,
};

use crate::state::{AppState, DEFAULT_EXPLORER};

#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct PendingUtxo {
    pub(crate) txid: String,
    pub(crate) vout: u32,
    pub(crate) amount: Satoshis,
    pub(crate) spent: bool,
}

pub(crate) fn wallet_format(path: &Path) -> String {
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

pub(crate) fn explorer(state: &AppState) -> Result<ExplorerRpc, String> {
    ExplorerRpc::new(
        state.settings["explorer"]
            .as_str()
            .unwrap_or(DEFAULT_EXPLORER),
        state.settings["hrp"].as_str(),
    )
    .map_err(|error| error.to_string())
}

pub(crate) fn parse_utxo_amount(value: &Value) -> Result<Satoshis, String> {
    if let Some(amount) = value.get("amount_sats").and_then(Value::as_u64) {
        return Ok(Satoshis(amount));
    }
    if let Some(amount) = value.get("amount") {
        if !amount.is_null() {
            return parse_utxo_amount(amount);
        }
    }
    if let Some(text) = value.as_str() {
        return xid_to_satoshis(text).map_err(|error| error.to_string());
    }
    if let Some(number) = value.as_f64() {
        let satoshis = (number * 100_000_000.0).round();
        if satoshis >= 0.0 && satoshis <= u64::MAX as f64 {
            return Ok(Satoshis(satoshis as u64));
        }
    }
    if let Some(number) = value.as_u64() {
        return Ok(Satoshis(number));
    }
    Err("UTXO amount is not a valid XID value".to_string())
}

pub(crate) fn parse_utxos(
    state: &AppState,
    address: &str,
    kind: &str,
) -> Result<(u32, Vec<Utxo>, Vec<PendingUtxo>), String> {
    let rpc = explorer(state)?;
    let out = rpc
        .scan_address(address)
        .map_err(|error| error.to_string())?;
    let height = out.get("height").and_then(Value::as_u64).unwrap_or(0) as u32;
    let mut utxos = Vec::new();
    if let Some(items) = out.get("unspents").and_then(Value::as_array) {
        for item in items {
            let txid = item
                .get("txid")
                .and_then(Value::as_str)
                .unwrap_or_default()
                .to_string();
            let vout = item.get("vout").and_then(Value::as_u64).unwrap_or(0) as u32;
            let amount = parse_utxo_amount(item)?;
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
    let pending = parse_pending_utxos(&out);
    Ok((height, utxos, pending))
}

pub(crate) fn all_utxos(
    state: &AppState,
) -> Result<(u32, Vec<Utxo>, Vec<Utxo>, Vec<PendingUtxo>), String> {
    let public = state
        .public_address
        .as_ref()
        .ok_or("The wallet is locked.")?;
    let (height_a, utxos_a, pending_a) = parse_utxos(state, &public.two_leaf_address, "two_leaf")?;
    let (height_b, utxos_b, pending_b) = parse_utxos(state, &public.carried_address, "carried")?;
    let height = height_a.max(height_b);
    let mut utxos = Vec::new();
    let mut seen = HashSet::new();
    for utxo in utxos_a.into_iter().chain(utxos_b) {
        let key = format!("{}:{}", utxo.txid, utxo.vout);
        if seen.insert(key) {
            utxos.push(utxo);
        }
    }
    let mut pending = pending_a;
    pending.extend(pending_b);
    let mut pending_seen = HashSet::new();
    pending
        .retain(|item| pending_seen.insert(format!("{}:{}:{}", item.txid, item.vout, item.spent)));

    let pending_spent: HashSet<String> = pending
        .iter()
        .filter(|item| item.spent)
        .map(|item| format!("{}:{}", item.txid, item.vout))
        .collect();
    utxos.retain(|utxo| !pending_spent.contains(&format!("{}:{}", utxo.txid, utxo.vout)));
    let (mature, immature) = classify_maturity(&utxos, height);
    Ok((height, mature, immature, pending))
}

// The overview numbers, spelled out for the unconfirmed window:
//
// The explorer reports a mempool spend twice — the spent coins are dropped from
// the confirmed set and listed again as `pending_spent`, while the wallet's own
// change comes back as `pending_received`.
//
// Available now: when you are the sender (`pending_spent` is non-empty), the
// change is yours again, so Available now counts it back and effectively drops
// only the outgoing amount plus fee from the pre-send balance
// (Balance - |Confirming| - Mined, maturing). A receiver's unconfirmed payment
// is not yours until it confirms, so Available now stays unchanged.
//
// Confirming: netting incoming against outgoing (`pending_in - pending_spent`)
// cancels the change out and leaves the outgoing amount plus fee as a negative
// number for the sender.
pub(crate) struct DisplayBalance {
    pub(crate) spendable: Satoshis,
    pub(crate) confirming: i128,
    pub(crate) immature: Satoshis,
    pub(crate) total: Satoshis,
}

pub(crate) fn balance_view(
    mature: &[Utxo],
    immature: &[Utxo],
    pending: &[PendingUtxo],
) -> DisplayBalance {
    let spendable: u128 = mature.iter().map(|utxo| utxo.amount.0 as u128).sum();
    let maturing: u128 = immature.iter().map(|utxo| utxo.amount.0 as u128).sum();
    let spent: u128 = pending
        .iter()
        .filter(|item| item.spent)
        .map(|item| item.amount.0 as u128)
        .sum();
    let incoming: u128 = pending
        .iter()
        .filter(|item| !item.spent)
        .map(|item| item.amount.0 as u128)
        .sum();
    // While your own send is pending, count its change back as available;
    // otherwise Available now is the mature confirmed set only.
    let available = if spent > 0 {
        spendable + incoming
    } else {
        spendable
    };
    DisplayBalance {
        spendable: Satoshis(available as u64),
        confirming: incoming as i128 - spent as i128,
        immature: Satoshis(maturing as u64),
        total: Satoshis((spendable + spent + maturing) as u64),
    }
}

pub(crate) fn parse_pending_utxos(out: &Value) -> Vec<PendingUtxo> {
    let mut pending = Vec::new();
    for (key, spent) in [("pending_received", false), ("pending_spent", true)] {
        let Some(items) = out.get(key).and_then(Value::as_array) else {
            continue;
        };
        for item in items {
            let txid = item
                .get("txid")
                .and_then(Value::as_str)
                .unwrap_or_default()
                .to_string();
            let vout = item.get("vout").and_then(Value::as_u64).unwrap_or(0) as u32;
            let amount = Satoshis(item.get("amount_sats").and_then(Value::as_u64).unwrap_or(0));
            pending.push(PendingUtxo {
                txid,
                vout,
                amount,
                spent,
            });
        }
    }
    pending
}
