#![no_std]
//! Toonice Voult — vault de rendimiento simulado.
//!
//! Los usuarios depositan un token (XLM vía su SAC en testnet) y reciben shares.
//! El admin llama `accrue(amount)`, que mete `amount` tokens en el vault sin crear
//! shares nuevas: el precio por share sube y todas las posiciones valen más.

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, Address, Env,
};

/// Escala del precio por share: 1,00 = 10_000_000 (7 decimales, como Stellar).
pub const PRICE_SCALE: i128 = 10_000_000;
/// Cada `accrue` representa un periodo simulado de 30 días (12 por año).
pub const PERIODS_PER_YEAR: i128 = 12;

const DAY_IN_LEDGERS: u32 = 17_280;
const BUMP_THRESHOLD: u32 = 7 * DAY_IN_LEDGERS;
const BUMP_AMOUNT: u32 = 30 * DAY_IN_LEDGERS;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum VaultError {
    Unauthorized = 1,
    NotInitialized = 2,
    InvalidAmount = 3,
    InsufficientShares = 4,
    NoDepositors = 5,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Admin,
    Token,
    TotalShares,
    TotalAssets,
    /// Cantidad de veces que se llamó `accrue`: base para estimar el APY.
    AccrueCount,
    Shares(Address),
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Deposit {
    #[topic]
    pub user: Address,
    pub amount: i128,
    pub shares: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Withdraw {
    #[topic]
    pub user: Address,
    pub amount: i128,
    pub shares: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Accrue {
    pub amount: i128,
    pub price_per_share: i128,
}

#[contract]
pub struct Vault;

fn bump_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(BUMP_THRESHOLD, BUMP_AMOUNT);
}

fn get_i128(env: &Env, key: &DataKey) -> i128 {
    env.storage().instance().get(key).unwrap_or(0)
}

fn require_init(env: &Env) -> Result<(), VaultError> {
    if !env.storage().instance().has(&DataKey::Admin) {
        return Err(VaultError::NotInitialized);
    }
    bump_instance(env);
    Ok(())
}

fn token_client(env: &Env) -> token::Client<'_> {
    let addr: Address = env.storage().instance().get(&DataKey::Token).unwrap();
    token::Client::new(env, &addr)
}

fn read_shares(env: &Env, user: &Address) -> i128 {
    let key = DataKey::Shares(user.clone());
    let shares = env.storage().persistent().get(&key).unwrap_or(0);
    if shares > 0 {
        env.storage()
            .persistent()
            .extend_ttl(&key, BUMP_THRESHOLD, BUMP_AMOUNT);
    }
    shares
}

fn write_shares(env: &Env, user: &Address, shares: i128) {
    let key = DataKey::Shares(user.clone());
    if shares == 0 {
        env.storage().persistent().remove(&key);
    } else {
        env.storage().persistent().set(&key, &shares);
        env.storage()
            .persistent()
            .extend_ttl(&key, BUMP_THRESHOLD, BUMP_AMOUNT);
    }
}

fn current_price(env: &Env) -> i128 {
    let total_shares = get_i128(env, &DataKey::TotalShares);
    if total_shares == 0 {
        return PRICE_SCALE;
    }
    get_i128(env, &DataKey::TotalAssets) * PRICE_SCALE / total_shares
}

#[contractimpl]
impl Vault {
    /// Se ejecuta una sola vez al desplegar: fija admin y token.
    pub fn __constructor(env: Env, admin: Address, token: Address) {
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Token, &token);
        env.storage().instance().set(&DataKey::TotalShares, &0i128);
        env.storage().instance().set(&DataKey::TotalAssets, &0i128);
        bump_instance(&env);
    }

    /// Transfiere el rol de admin. Lo firma el admin actual.
    pub fn set_admin(env: Env, new_admin: Address) -> Result<(), VaultError> {
        require_init(&env)?;
        let admin: Address = env.storage().instance().get(&DataKey::Admin).unwrap();
        admin.require_auth();
        env.storage().instance().set(&DataKey::Admin, &new_admin);
        Ok(())
    }

    /// Deposita `amount` tokens de `from` y le acuña shares al precio actual.
    pub fn deposit(env: Env, from: Address, amount: i128) -> Result<i128, VaultError> {
        require_init(&env)?;
        if amount <= 0 {
            return Err(VaultError::InvalidAmount);
        }
        from.require_auth();

        let total_shares = get_i128(&env, &DataKey::TotalShares);
        let total_assets = get_i128(&env, &DataKey::TotalAssets);
        let shares = if total_shares == 0 {
            amount
        } else {
            amount * total_shares / total_assets
        };
        if shares <= 0 {
            return Err(VaultError::InvalidAmount);
        }

        token_client(&env).transfer(&from, &env.current_contract_address(), &amount);

        write_shares(&env, &from, read_shares(&env, &from) + shares);
        env.storage()
            .instance()
            .set(&DataKey::TotalShares, &(total_shares + shares));
        env.storage()
            .instance()
            .set(&DataKey::TotalAssets, &(total_assets + amount));

        Deposit { user: from, amount, shares }.publish(&env);
        Ok(shares)
    }

    /// Quema `shares` de `from` y le devuelve los tokens que valen.
    pub fn withdraw(env: Env, from: Address, shares: i128) -> Result<i128, VaultError> {
        require_init(&env)?;
        if shares <= 0 {
            return Err(VaultError::InvalidAmount);
        }
        from.require_auth();

        let user_shares = read_shares(&env, &from);
        if shares > user_shares {
            return Err(VaultError::InsufficientShares);
        }
        let total_shares = get_i128(&env, &DataKey::TotalShares);
        let total_assets = get_i128(&env, &DataKey::TotalAssets);
        let amount = shares * total_assets / total_shares;

        write_shares(&env, &from, user_shares - shares);
        env.storage()
            .instance()
            .set(&DataKey::TotalShares, &(total_shares - shares));
        env.storage()
            .instance()
            .set(&DataKey::TotalAssets, &(total_assets - amount));

        token_client(&env).transfer(&env.current_contract_address(), &from, &amount);

        Withdraw { user: from, amount, shares }.publish(&env);
        Ok(amount)
    }

    /// Simula rendimiento: solo el admin. Transfiere `amount` al vault sin crear
    /// shares, así que el precio por share sube.
    pub fn accrue(env: Env, amount: i128) -> Result<i128, VaultError> {
        require_init(&env)?;
        if amount <= 0 {
            return Err(VaultError::InvalidAmount);
        }
        let admin: Address = env.storage().instance().get(&DataKey::Admin).unwrap();
        admin.require_auth();
        if get_i128(&env, &DataKey::TotalShares) == 0 {
            return Err(VaultError::NoDepositors);
        }

        token_client(&env).transfer(&admin, &env.current_contract_address(), &amount);
        let total_assets = get_i128(&env, &DataKey::TotalAssets) + amount;
        env.storage()
            .instance()
            .set(&DataKey::TotalAssets, &total_assets);

        let count: u32 = env.storage().instance().get(&DataKey::AccrueCount).unwrap_or(0);
        env.storage()
            .instance()
            .set(&DataKey::AccrueCount, &(count + 1));

        let price = current_price(&env);
        Accrue { amount, price_per_share: price }.publish(&env);
        Ok(price)
    }

    pub fn shares_of(env: Env, user: Address) -> i128 {
        read_shares(&env, &user)
    }

    /// Precio por share escalado por `PRICE_SCALE` (1,00 = 10_000_000).
    pub fn price_per_share(env: Env) -> i128 {
        current_price(&env)
    }

    /// Valor de la posición de `user` en tokens.
    pub fn balance_of(env: Env, user: Address) -> i128 {
        let total_shares = get_i128(&env, &DataKey::TotalShares);
        if total_shares == 0 {
            return 0;
        }
        read_shares(&env, &user) * get_i128(&env, &DataKey::TotalAssets) / total_shares
    }

    pub fn total_assets(env: Env) -> i128 {
        get_i128(&env, &DataKey::TotalAssets)
    }

    pub fn total_shares(env: Env) -> i128 {
        get_i128(&env, &DataKey::TotalShares)
    }

    /// APY estimado en puntos básicos (500 = 5,00 %). Cada `accrue` cuenta como
    /// un periodo de 30 días: rendimiento promedio por periodo × 12 (lineal).
    pub fn apy_bps(env: Env) -> i128 {
        let count: u32 = env.storage().instance().get(&DataKey::AccrueCount).unwrap_or(0);
        if count == 0 {
            return 0;
        }
        let growth = current_price(&env) - PRICE_SCALE;
        growth * 10_000 * PERIODS_PER_YEAR / (PRICE_SCALE * count as i128)
    }

    pub fn accrue_count(env: Env) -> u32 {
        env.storage().instance().get(&DataKey::AccrueCount).unwrap_or(0)
    }

    pub fn admin(env: Env) -> Result<Address, VaultError> {
        env.storage()
            .instance()
            .get(&DataKey::Admin)
            .ok_or(VaultError::NotInitialized)
    }

    pub fn token(env: Env) -> Result<Address, VaultError> {
        env.storage()
            .instance()
            .get(&DataKey::Token)
            .ok_or(VaultError::NotInitialized)
    }
}

#[cfg(test)]
mod test;
