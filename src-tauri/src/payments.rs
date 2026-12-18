use std::sync::Mutex;
use std::time::Duration;

use serde_json::{Value, json};
use tauri::State;
use xcoin_wallet_rust::coin::DUST_CHANGE_SAT;
use xcoin_wallet_rust::transaction::estimate_transaction_size;
use xcoin_wallet_rust::{
    AccountIndex, FeeRate, Network, PrevOut, RpcBackend, Satoshis, Utxo, address_to_script_pubkey,
    build_unsigned_transaction, fee_for, xid_to_satoshis,
};

use crate::chain::{all_utxos, explorer};
use crate::state::{AppState, error, ok, snapshot_app_state};

#[derive(Debug)]
pub(crate) struct SendPlan {
    pub(crate) inputs: Vec<Utxo>,
    pub(crate) amount: Satoshis,
    pub(crate) fee: Satoshis,
    pub(crate) change: Satoshis,
}

impl SendPlan {
    pub(crate) fn outputs(&self) -> usize {
        if self.change.0 > 0 { 2 } else { 1 }
    }
}

/// Picks inputs for `amount`. Normally the fee comes out of the change and the
/// recipient gets the full amount. When the coins cover the amount but not
/// amount + fee, everything is swept instead: the remaining XID pays the fee
/// and the recipient gets `total - fee` in a single output.
pub(crate) fn plan_send(mature: &[Utxo], amount: Satoshis) -> Result<SendPlan, String> {
    let fee_rate = FeeRate::sat_per_vb(1);
    let mut coins = mature.to_vec();
    coins.sort_by(|a, b| b.amount.cmp(&a.amount));
    let mut selected = Vec::new();
    let mut total = Satoshis(0);
    for utxo in coins {
        selected.push(utxo);
        total = total
            .checked_add(selected.last().unwrap().amount)
            .unwrap_or(total);
        let fee = fee_for(selected.len(), 2, fee_rate);
        let needed = amount
            .0
            .checked_add(fee.0)
            .ok_or_else(|| "amount plus fee overflows".to_string())?;
        if total.0 >= needed {
            let change = total
                .checked_sub(amount)
                .and_then(|value| value.checked_sub(fee))
                .unwrap_or(Satoshis(0));
            return Ok(SendPlan {
                inputs: selected,
                amount,
                fee,
                change,
            });
        }
    }
    if !selected.is_empty() && total.0 >= amount.0 {
        let fee = fee_for(selected.len(), 1, fee_rate);
        if let Some(sent) = total.checked_sub(fee) {
            if sent.0 >= DUST_CHANGE_SAT {
                return Ok(SendPlan {
                    inputs: selected,
                    amount: sent,
                    fee,
                    change: Satoshis(0),
                });
            }
        }
    }
    Err(format!(
        "insufficient spendable funds: have {} XID",
        total.to_xid_string()
    ))
}

pub(crate) fn validate_send_input(
    destination: &str,
    amount_text: &str,
    network: Network,
) -> Result<Satoshis, String> {
    if destination.trim() != destination {
        return Err("address must not contain surrounding whitespace".to_string());
    }
    if destination.chars().any(char::is_control) {
        return Err("address contains invalid characters".to_string());
    }
    address_to_script_pubkey(destination, network).map_err(|error| error.to_string())?;

    if amount_text.trim() != amount_text {
        return Err("amount must not contain surrounding whitespace".to_string());
    }
    if amount_text.chars().any(char::is_control) {
        return Err("amount contains invalid characters".to_string());
    }
    let amount = xid_to_satoshis(amount_text).map_err(|error| error.to_string())?;
    if amount.0 <= 0 {
        return Err("amount must be greater than zero".to_string());
    }
    Ok(amount)
}

pub(crate) fn payment_plan_with_mature(
    state: &AppState,
    destination: &str,
    amount_text: &str,
    mature: Vec<Utxo>,
) -> Result<SendPlan, String> {
    let amount = xid_to_satoshis(amount_text).map_err(|error| error.to_string())?;
    address_to_script_pubkey(destination, state.network()).map_err(|error| error.to_string())?;
    plan_send(&mature, amount)
}

#[tauri::command]
pub(crate) async fn payment_preview_send(
    state: State<'_, Mutex<AppState>>,
    destination: String,
    amount: String,
    index: u32,
) -> Result<Value, String> {
    if index != 0 {
        return Ok(error("only account index 0 can send"));
    }
    let snapshot = {
        let state = state.lock().unwrap();
        snapshot_app_state(&state)
    };
    if let Err(message) = validate_send_input(&destination, &amount, snapshot.network()) {
        return Ok(error(message));
    }
    let result = tauri::async_runtime::spawn_blocking(move || {
        let (_, mature, immature, _) = all_utxos(&snapshot)?;
        let plan = payment_plan_with_mature(&snapshot, &destination, &amount, mature.clone())?;
        let spendable = mature.iter().fold(Satoshis(0), |sum, utxo| {
            sum.checked_add(utxo.amount).unwrap_or(sum)
        });
        let maturing = immature.iter().fold(Satoshis(0), |sum, utxo| {
            sum.checked_add(utxo.amount).unwrap_or(sum)
        });
        let balance = spendable.checked_add(maturing).unwrap_or(spendable);
        let (_, vsize) = estimate_transaction_size(plan.inputs.len(), plan.outputs());
        Ok::<_, String>((plan, vsize as u32, balance))
    })
    .await;
    let (plan, vsize, balance) = match result {
        Ok(Ok(value)) => value,
        Ok(Err(message)) => return Ok(error(message)),
        Err(_) => return Ok(error("send preview task was interrupted")),
    };
    let balance_after = balance
        .checked_sub(plan.amount)
        .and_then(|value| value.checked_sub(plan.fee))
        .unwrap_or(Satoshis(0));
    Ok(ok(json!({
        "amount": plan.amount.to_xid_string(),
        "fee": plan.fee.to_xid_string(),
        "change": plan.change.to_xid_string(),
        "vsize": vsize,
        "inputs": plan.inputs.len(),
        "balance_before": balance.to_xid_string(),
        "balance_after": balance_after.to_xid_string()
    })))
}

#[tauri::command]
pub(crate) async fn payment_send(
    state: State<'_, Mutex<AppState>>,
    destination: String,
    amount: String,
    index: u32,
) -> Result<Value, String> {
    if index != 0 {
        return Ok(error("only account index 0 can send"));
    }
    let (snapshot, public) = {
        let state = state.lock().unwrap();
        if state.wallet.is_none() || state.public_address.is_none() {
            return Ok(error("The wallet is locked."));
        }
        let public = match state.public_address.as_ref() {
            Some(public) => public.clone(),
            None => return Ok(error("The wallet is locked.")),
        };
        (snapshot_app_state(&state), public)
    };
    if let Err(message) = validate_send_input(&destination, &amount, snapshot.network()) {
        return Ok(error(message));
    }
    let broadcast_snapshot = snapshot_app_state(&snapshot);
    let plan_result = tauri::async_runtime::spawn_blocking(move || {
        let amount_sats = xid_to_satoshis(&amount).map_err(|error| error.to_string())?;
        let destination_script = address_to_script_pubkey(&destination, snapshot.network())
            .map_err(|error| error.to_string())?;
        let (_, mature, _, _) = all_utxos(&snapshot)?;
        let plan = plan_send(&mature, amount_sats)?;
        let mut outputs = vec![(destination_script, plan.amount.0)];
        if plan.change.0 > 0 {
            outputs.push((public.two_leaf_script_pubkey.clone(), plan.change.0));
        }
        let input_refs: Vec<(&str, u32)> = plan
            .inputs
            .iter()
            .map(|utxo| (utxo.txid.as_str(), utxo.vout))
            .collect();
        let raw = build_unsigned_transaction(&input_refs, &outputs, 0)
            .map_err(|error| error.to_string())?;
        let prevouts: Vec<PrevOut> = plan
            .inputs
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
        Ok::<_, String>((raw, prevouts, plan.fee, plan.amount))
    })
    .await;
    let (raw, prevouts, fee, sent_amount) = match plan_result {
        Ok(Ok(value)) => value,
        Ok(Err(message)) => return Ok(error(message)),
        Err(_) => return Ok(error("send planning task was interrupted")),
    };
    let signed = {
        let state = state.lock().unwrap();
        let wallet = match state.wallet.as_ref() {
            Some(wallet) => wallet,
            None => return Ok(error("The wallet is locked.")),
        };
        match wallet.sign_transaction(&raw, &prevouts) {
            Ok(signed) => signed,
            Err(message) => return Ok(error(message.to_string())),
        }
    };
    let txid = xcoin_wallet_rust::transaction::transaction_txid(&signed)
        .map(hex::encode)
        .unwrap_or_default();
    let signed_hex = hex::encode(signed);
    let broadcast_result = tauri::async_runtime::spawn_blocking(move || {
        let rpc = explorer(&broadcast_snapshot).map_err(|message| message.to_string())?;
        rpc.call(
            "sendrawtransaction",
            &[json!(signed_hex)],
            Duration::from_secs(60),
        )
        .map_err(|error| error.to_string())
    })
    .await;
    match broadcast_result {
        Ok(Ok(result)) => {
            let broadcast_txid = result
                .as_str()
                .map(str::to_string)
                .unwrap_or_else(|| txid.clone());
            Ok(ok(json!({
                "broadcast": true,
                "txid": broadcast_txid,
                "amount": sent_amount.to_xid_string(),
                "fee": fee.to_xid_string()
            })))
        }
        Ok(Err(message)) => Ok(error(message)),
        Err(_) => Ok(error("transaction broadcast task was interrupted")),
    }
}
