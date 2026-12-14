#![cfg(test)]
extern crate std;

use super::*;
use soroban_sdk::{testutils::Address as _, token::StellarAssetClient, Address, Env};

struct Setup<'a> {
    env: Env,
    user: Address,
    vault_id: Address,
    vault: vault::Client<'a>,
    investor: InvestorClient<'a>,
}

fn setup<'a>() -> Setup<'a> {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let user = Address::generate(&env);

    let sac = env.register_stellar_asset_contract_v2(admin.clone());
    let minter = StellarAssetClient::new(&env, &sac.address());
    minter.mint(&admin, &1_000);
    minter.mint(&user, &1_000);

    let vault_id = env.register(vault::WASM, (admin.clone(), sac.address()));
    let vault = vault::Client::new(&env, &vault_id);

    let investor_id = env.register(Investor, ());
    let investor = InvestorClient::new(&env, &investor_id);
    Setup { env, user, vault_id, vault, investor }
}

/// Invertir 100, correr accrue(5) y ver que la posición sube de 100 a 105.
#[test]
fn invest_then_accrue_position_goes_up() {
    let s = setup();
    assert_eq!(s.investor.invest(&s.user, &s.vault_id, &100), 100);

    let before = s.investor.position(&s.user, &s.vault_id);
    assert_eq!(before.shares, 100);
    assert_eq!(before.price_per_share, 10_000_000);
    assert_eq!(before.value, 100);

    s.vault.accrue(&5);

    let after = s.investor.position(&s.user, &s.vault_id);
    assert_eq!(after.shares, 100);
    assert_eq!(after.price_per_share, 10_500_000);
    assert_eq!(after.value, 105);
    assert!(after.value > before.value);
    assert_eq!(after.apy_bps, 6_000);
}

/// Retirar más shares de las que tiene: el vault falla y el inversor lo
/// captura con `try_withdraw` y devuelve su propio error.
#[test]
fn withdraw_too_many_shares_is_handled() {
    let s = setup();
    s.investor.invest(&s.user, &s.vault_id, &100);
    assert_eq!(
        s.investor.try_withdraw(&s.user, &s.vault_id, &500),
        Err(Ok(InvestorError::WithdrawFailed))
    );
    assert_eq!(s.investor.position(&s.user, &s.vault_id).shares, 100);
}

/// Invertir más de lo que el usuario tiene: la transferencia del token falla
/// dentro del vault y el inversor devuelve `InvestFailed` sin entrar en pánico.
#[test]
fn invest_without_funds_is_handled() {
    let s = setup();
    assert_eq!(
        s.investor.try_invest(&s.user, &s.vault_id, &5_000),
        Err(Ok(InvestorError::InvestFailed))
    );
}

#[test]
fn invest_zero_is_rejected() {
    let s = setup();
    assert_eq!(
        s.investor.try_invest(&s.user, &s.vault_id, &0),
        Err(Ok(InvestorError::InvalidAmount))
    );
}

/// Apuntar a una dirección que no es un vault: `try_` atrapa el fallo.
#[test]
fn position_of_bad_vault_is_handled() {
    let s = setup();
    let not_a_vault = Address::generate(&s.env);
    assert_eq!(
        s.investor.try_position(&s.user, &not_a_vault),
        Err(Ok(InvestorError::PositionUnavailable))
    );
}
