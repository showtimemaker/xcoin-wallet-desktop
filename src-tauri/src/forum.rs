use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde_json::{Value, json};
use tauri::State;
use xcoin_wallet_rust::ffi::derive_keypair;
use xcoin_wallet_rust::{AccountIndex, Seed, derive_address};

use crate::state::{AppState, IDENTITY_INDEX, error, ok};
use crate::system::open_external_url;

pub(crate) const MINE_DIFFERENT_BASE_URL: &str = "https://www.minedifferent.com";

pub(crate) fn mine_different_challenge_message(
    challenge_id: &str,
    identity: &str,
    expires: u64,
) -> String {
    format!(
        "MineDifferent login v1\nchallenge: {challenge_id}\naddress: {identity}\nexpires: {expires}"
    )
}

pub(crate) fn mine_different_carry_message(
    challenge_id: &str,
    old_identity: &str,
    expires: u64,
    new_identity: &str,
) -> String {
    format!(
        "{}\ncarry-to: {new_identity}",
        mine_different_challenge_message(challenge_id, old_identity, expires)
    )
}

pub(crate) fn mine_different_api_error(body: &Value, status: u16, fallback: &str) -> String {
    body.get("error")
        .and_then(Value::as_str)
        .or_else(|| body.get("message").and_then(Value::as_str))
        .filter(|message| !message.is_empty())
        .map(str::to_string)
        .unwrap_or_else(|| format!("{fallback} (HTTP {status})"))
}

pub(crate) fn validate_mine_different_login_url(value: &str) -> Result<String, String> {
    let url = reqwest::Url::parse(value)
        .or_else(|_| reqwest::Url::parse(&format!("{MINE_DIFFERENT_BASE_URL}{value}")))
        .map_err(|_| "MineDifferent returned an invalid login URL".to_string())?;

    if url.scheme() != "https" {
        return Err("MineDifferent login URL must use HTTPS".to_string());
    }
    if !matches!(
        url.host_str(),
        Some("minedifferent.com") | Some("www.minedifferent.com")
    ) {
        return Err("MineDifferent returned a login URL for an unexpected host".to_string());
    }
    if !url.username().is_empty() || url.password().is_some() {
        return Err("MineDifferent login URL must not contain credentials".to_string());
    }

    Ok(url.to_string())
}

#[tauri::command]
pub(crate) async fn forum_sign_in(state: State<'_, Mutex<AppState>>) -> Result<Value, String> {
    let (seed_hex, network) = {
        let state = state.lock().unwrap();
        let wallet = match state.wallet.as_ref() {
            Some(wallet) => wallet,
            None => return Ok(error("The wallet is locked.")),
        };
        (wallet.seed_hex(), wallet.network())
    };

    let client = match reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .user_agent("XCoin-Wallet/0.1")
        .build()
    {
        Ok(client) => client,
        Err(message) => {
            return Ok(error(format!(
                "could not create MineDifferent client: {message}"
            )));
        }
    };

    let challenge_response = match client
        .get(format!("{MINE_DIFFERENT_BASE_URL}/api/challenge/new"))
        .send()
        .await
    {
        Ok(response) => response,
        Err(message) => {
            return Ok(error(format!("could not reach MineDifferent: {message}")));
        }
    };

    let challenge_status = challenge_response.status();
    let challenge_status_code = challenge_status.as_u16();
    let challenge = match challenge_response.json::<Value>().await {
        Ok(value) => value,
        Err(message) => {
            return Ok(error(format!(
                "MineDifferent returned an invalid challenge: {message}"
            )));
        }
    };
    if !challenge_status.is_success() {
        return Ok(error(mine_different_api_error(
            &challenge,
            challenge_status_code,
            "could not create MineDifferent challenge",
        )));
    }

    let challenge_id = match challenge.get("id").and_then(Value::as_str) {
        Some(id) if id.len() == 32 && id.bytes().all(|byte| byte.is_ascii_hexdigit()) => {
            id.to_string()
        }
        _ => return Ok(error("MineDifferent returned an invalid challenge ID")),
    };
    let expires = match challenge.get("expires").and_then(Value::as_u64) {
        Some(expires) => expires,
        None => return Ok(error("MineDifferent returned an invalid challenge expiry")),
    };
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    if expires <= now {
        return Ok(error("MineDifferent login challenge has expired"));
    }

    let challenge_id_for_signing = challenge_id.clone();
    let sign_result = tauri::async_runtime::spawn_blocking(move || {
        let seed = Seed::from_hex(seed_hex.as_str())
            .map_err(|message| format!("could not load wallet signing key: {message}"))?;
        let main_index =
            AccountIndex::new(IDENTITY_INDEX).map_err(|message| message.to_string())?;
        let old_index = AccountIndex::new(101).map_err(|message| message.to_string())?;
        let main_address =
            derive_address(&seed, &main_index, network).map_err(|message| message.to_string())?;
        let old_address =
            derive_address(&seed, &old_index, network).map_err(|message| message.to_string())?;
        let ffi_seed = xcoin_wallet_rust::ffi::Seed::from_bytes(seed.as_bytes())
            .map_err(|message| message.to_string())?;
        let main_keypair =
            derive_keypair(&ffi_seed, 99_999_999).map_err(|message| message.to_string())?;
        let old_keypair = derive_keypair(&ffi_seed, 101).map_err(|message| message.to_string())?;

        if main_keypair.public_key().as_bytes() != main_address.ml_dsa_public_key.as_slice() {
            return Err("derived identity public key does not match the signing key".to_string());
        }
        if old_keypair.public_key().as_bytes() != old_address.ml_dsa_public_key.as_slice() {
            return Err("derived legacy public key does not match the signing key".to_string());
        }

        let identity = main_address.identity;
        let old_identity = old_address.identity;
        let main_message =
            mine_different_challenge_message(&challenge_id_for_signing, &identity, expires);
        let main_signature = main_keypair
            .sign_challenge(main_message.as_bytes())
            .map_err(|message| format!("could not sign MineDifferent challenge: {message}"))?;
        let carry_message = mine_different_carry_message(
            &challenge_id_for_signing,
            &old_identity,
            expires,
            &identity,
        );
        let carry_signature = old_keypair
            .sign_challenge(carry_message.as_bytes())
            .map_err(|message| {
                format!("could not sign MineDifferent legacy identity: {message}")
            })?;

        let payload = json!({
            "address": identity.clone(),
            "pubkey": hex::encode(main_address.ml_dsa_public_key),
            "sig": hex::encode(main_signature.as_bytes()),
            "carry": {
                "address": old_identity.clone(),
                "pubkey": hex::encode(old_address.ml_dsa_public_key),
                "sig": hex::encode(carry_signature.as_bytes())
            }
        });
        Ok::<_, String>((identity, payload))
    })
    .await;

    let (identity, payload) = match sign_result {
        Ok(Ok(value)) => value,
        Ok(Err(message)) => return Ok(error(message)),
        Err(_) => return Ok(error("MineDifferent signing task was interrupted")),
    };

    let solve_response = match client
        .post(format!(
            "{MINE_DIFFERENT_BASE_URL}/api/challenge/{challenge_id}/solve"
        ))
        .json(&payload)
        .send()
        .await
    {
        Ok(response) => response,
        Err(message) => {
            return Ok(error(format!(
                "could not submit MineDifferent challenge: {message}"
            )));
        }
    };

    let solve_status = solve_response.status();
    let solve_status_code = solve_status.as_u16();
    let solved = match solve_response.json::<Value>().await {
        Ok(value) => value,
        Err(message) => {
            return Ok(error(format!(
                "MineDifferent returned an invalid sign-in response: {message}"
            )));
        }
    };
    if !solve_status.is_success() {
        return Ok(error(mine_different_api_error(
            &solved,
            solve_status_code,
            "MineDifferent rejected the sign-in challenge",
        )));
    }
    if solved.get("ok").and_then(Value::as_bool) != Some(true) {
        return Ok(error(mine_different_api_error(
            &solved,
            solve_status_code,
            "MineDifferent did not accept the sign-in challenge",
        )));
    }

    let returned_identity = solved
        .get("identity")
        .and_then(Value::as_str)
        .unwrap_or_default();
    if returned_identity != identity {
        return Ok(error(
            "MineDifferent returned a different identity than the wallet",
        ));
    }

    let login_url = match solved.get("login_url").and_then(Value::as_str) {
        Some(url) => match validate_mine_different_login_url(url) {
            Ok(url) => url,
            Err(message) => return Ok(error(message)),
        },
        None => return Ok(error("MineDifferent did not return a login URL")),
    };

    if let Err(message) = open_external_url(&login_url) {
        return Ok(error(format!(
            "could not open MineDifferent login: {message}"
        )));
    }

    Ok(ok(json!({
        "identity": identity,
        "login_url": login_url,
        "badges": solved.get("badges").cloned().unwrap_or(Value::Null),
        "role": solved.get("role").cloned().unwrap_or(Value::Null),
        "moved_from": solved.get("moved_from").cloned().unwrap_or(Value::Null)
    })))
}
