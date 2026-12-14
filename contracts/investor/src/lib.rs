#![no_std]
//! Toonice Investor — invierte en un Toonice Voult y lee la posición.
//!
//! Importa la interfaz del vault desde su wasm con `contractimport!` y llama
//! siempre con `try_*`, convirtiendo cualquier fallo del vault en un error propio.

use soroban_sdk::{contract, contracterror, contractimpl, contracttype, Address, Env};

mod vault {
    soroban_sdk::contractimport!(file = "../../target/wasm32v1-none/release/vault.wasm");
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum InvestorError {
    /// El monto debe ser mayor que cero.
    InvalidAmount = 1,
    /// El vault rechazó el depósito.
    InvestFailed = 2,
    /// El vault rechazó el retiro (p. ej. shares insuficientes).
    WithdrawFailed = 3,
    /// No se pudo leer la posición en el vault.
    PositionUnavailable = 4,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Position {
    pub shares: i128,
    /// Escalado 1e7 (1,00 = 10_000_000).
    pub price_per_share: i128,
    /// Valor de la posición en tokens.
    pub value: i128,
    /// APY estimado en puntos básicos.
    pub apy_bps: i128,
}

#[contract]
pub struct Investor;

#[contractimpl]
impl Investor {
    /// Invierte `amount` de `user` en `vault`. Devuelve las shares recibidas.
    pub fn invest(env: Env, user: Address, vault: Address, amount: i128) -> Result<i128, InvestorError> {
        if amount <= 0 {
            return Err(InvestorError::InvalidAmount);
        }
        user.require_auth();
        let client = vault::Client::new(&env, &vault);
        match client.try_deposit(&user, &amount) {
            Ok(Ok(shares)) => Ok(shares),
            _ => Err(InvestorError::InvestFailed),
        }
    }

    /// Retira `shares` de `user` en `vault`. Devuelve los tokens recibidos.
    pub fn withdraw(env: Env, user: Address, vault: Address, shares: i128) -> Result<i128, InvestorError> {
        if shares <= 0 {
            return Err(InvestorError::InvalidAmount);
        }
        user.require_auth();
        let client = vault::Client::new(&env, &vault);
        match client.try_withdraw(&user, &shares) {
            Ok(Ok(amount)) => Ok(amount),
            _ => Err(InvestorError::WithdrawFailed),
        }
    }

    /// Lee la posición de `user` en `vault`: shares, precio, valor y APY.
    pub fn position(env: Env, user: Address, vault: Address) -> Result<Position, InvestorError> {
        let client = vault::Client::new(&env, &vault);
        let shares = match client.try_shares_of(&user) {
            Ok(Ok(v)) => v,
            _ => return Err(InvestorError::PositionUnavailable),
        };
        let price_per_share = match client.try_price_per_share() {
            Ok(Ok(v)) => v,
            _ => return Err(InvestorError::PositionUnavailable),
        };
        let apy_bps = match client.try_apy_bps() {
            Ok(Ok(v)) => v,
            _ => return Err(InvestorError::PositionUnavailable),
        };
        Ok(Position {
            shares,
            price_per_share,
            value: shares * price_per_share / 10_000_000,
            apy_bps,
        })
    }
}

#[cfg(test)]
mod test;
