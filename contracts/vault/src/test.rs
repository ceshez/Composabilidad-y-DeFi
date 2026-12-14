#![cfg(test)]
extern crate std;

use super::*;
use soroban_sdk::{testutils::Address as _, token::StellarAssetClient, Address, Env};

struct Setup<'a> {
    env: Env,
    admin: Address,
    user: Address,
    vault: VaultClient<'a>,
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

    let vault_id = env.register(Vault, (admin.clone(), sac.address()));
    let vault = VaultClient::new(&env, &vault_id);
    Setup { env, admin, user, vault }
}

#[test]
fn deposit_accrue_raises_price_and_position() {
    let s = setup();
    assert_eq!(s.vault.deposit(&s.user, &100), 100);
    assert_eq!(s.vault.shares_of(&s.user), 100);
    assert_eq!(s.vault.price_per_share(), PRICE_SCALE); // 1,00

    s.vault.accrue(&5);
    assert_eq!(s.vault.price_per_share(), 10_500_000); // 1,05
    assert_eq!(s.vault.balance_of(&s.user), 105);
    assert_eq!(s.vault.apy_bps(), 6_000); // 5 % por periodo × 12

    assert_eq!(s.vault.withdraw(&s.user, &100), 105);
    assert_eq!(s.vault.shares_of(&s.user), 0);
    let _ = s.admin;
}

#[test]
fn second_depositor_gets_fewer_shares_after_accrue() {
    let s = setup();
    let other = Address::generate(&s.env);
    s.vault.deposit(&s.user, &100);
    s.vault.accrue(&5);
    let token = soroban_sdk::token::StellarAssetClient::new(&s.env, &s.vault.token());
    token.mint(&other, &105);
    assert_eq!(s.vault.deposit(&other, &105), 100);
}

#[test]
fn withdraw_more_than_owned_fails() {
    let s = setup();
    s.vault.deposit(&s.user, &100);
    assert_eq!(
        s.vault.try_withdraw(&s.user, &101),
        Err(Ok(VaultError::InsufficientShares))
    );
}

#[test]
fn deposit_zero_fails() {
    let s = setup();
    assert_eq!(
        s.vault.try_deposit(&s.user, &0),
        Err(Ok(VaultError::InvalidAmount))
    );
}

#[test]
fn accrue_without_depositors_fails() {
    let s = setup();
    assert_eq!(s.vault.try_accrue(&5), Err(Ok(VaultError::NoDepositors)));
}

#[test]
fn set_admin_changes_admin() {
    let s = setup();
    let new_admin = Address::generate(&s.env);
    s.vault.set_admin(&new_admin);
    assert_eq!(s.vault.admin(), new_admin);
}

#[test]
fn accrue_by_non_admin_is_rejected() {
    let env = Env::default();
    let admin = Address::generate(&env);
    let user = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(admin.clone());
    let vault_id = env.register(Vault, (admin.clone(), sac.address()));
    let vault = VaultClient::new(&env, &vault_id);

    env.mock_all_auths();
    StellarAssetClient::new(&env, &sac.address()).mint(&user, &1_000);
    vault.deposit(&user, &100);

    // Sin mocks: solo `user` firma, y `accrue` exige la firma del admin.
    env.set_auths(&[]);
    use soroban_sdk::testutils::{MockAuth, MockAuthInvoke};
    use soroban_sdk::IntoVal;
    let res = vault
        .mock_auths(&[MockAuth {
            address: &user,
            invoke: &MockAuthInvoke {
                contract: &vault_id,
                fn_name: "accrue",
                args: (5i128,).into_val(&env),
                sub_invokes: &[],
            },
        }])
        .try_accrue(&5);
    assert!(res.is_err());
    assert_eq!(vault.price_per_share(), PRICE_SCALE);
}
