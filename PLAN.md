# Toonice Voult — Plan

Vault de rendimiento simulado en Soroban (Stellar testnet) + contrato inversor + dashboard web inspirado en Neko (claro y suave).

## Decisiones
| Tema | Decisión |
|---|---|
| Red | Stellar **testnet** (Soroban). Herramientas ya instaladas: Rust 1.96 + `wasm32v1-none`, `stellar` CLI 27, Node 24 |
| Token | **XLM nativo vía su Stellar Asset Contract (SAC)**: lo más alineado con la tarea y con Neko (que opera sobre Stellar); se fondea con Friendbot, sin contratos extra |
| Wallet | **Freighter** con Stellar Wallets Kit |
| APY | Calculado del historial: el vault guarda precio y timestamp inicial; APY = crecimiento del precio anualizado |
| Estética | Layout tipo Neko (sidebar, banner hero, tarjetas de stats, tarjeta de vault) pero **tema claro**: fondo blanco hielo, acento azul/cian escarchado, tipografía redondeada, identidad propia (logo cubo de hielo) |
| Commits | Sin `Co-Authored-By`; los subís vos |

## 1. Contrato `vault` (`contracts/vault`)
- `initialize(admin, token)`
- `deposit(from, amount) -> shares` — primera vez 1:1; luego `amount * total_shares / total_assets`
- `withdraw(from, shares) -> amount`
- `shares_of(user)`, `total_assets()`, `total_shares()`
- `price_per_share()` — escalado 1e7 (1,00 = 10_000_000)
- `accrue(amount)` — **solo admin** (`admin.require_auth()`): el admin transfiere `amount` al vault → sube `total_assets` → sube el precio. Ej.: 100 depositados, `accrue(5)` → precio 1,05, posición 105
- `apy_bps()` — APY estimado en puntos básicos desde el inicio
- Errores con `#[contracterror]`: `AlreadyInitialized`, `NotInitialized`, `InvalidAmount`, `InsufficientShares`, `NoDepositors`
- Eventos `deposit` / `withdraw` / `accrue`

## 2. Contrato `investor` (`contracts/investor`)
- Usa `contractimport!` del wasm del vault
- `invest(user, vault, amount)` → `try_deposit`, mapea errores a los suyos (`InvestFailed`, etc.)
- `withdraw(user, vault, shares)` → `try_withdraw`
- `position(user, vault) -> Position { shares, price_per_share, value }` vía `try_shares_of` / `try_price_per_share`

## 3. Tests (`cargo test`)
- **Feliz:** invertir 100 vía `investor` → `accrue(5)` → la posición pasa de 100 a 105
- **Falla:** `accrue` por no-admin rechazado; retirar más shares de las que tenés → `InsufficientShares`; invertir 0 → `try_` devuelve error manejado

## 4. Deploy (`scripts/deploy.sh`)
Genera/fondea cuentas, `stellar contract build`, despliega vault + investor, `initialize` con el SAC de XLM, genera bindings TS y escribe `frontend/.env` con las direcciones.

## 5. Interfaz (`frontend/`, Vite + React + TS)
- **Sidebar:** Dashboard · Vault · Admin
- **Dashboard:** banner hero "Welcome to Toonice Voult", tarjetas: Tu posición · Precio por share · APY estimado · TVL
- **Vault:** tarjeta con input para **invertir** (vía `investor`) y retirar; muestra shares y valor
- **Admin:** botón `accrue` (visible si conectás la cuenta admin)
- Refresco automático tras cada tx para que se vea subir la posición en el video

## 6. Entrega
- `README.md`: qué hace, cómo correrlo (contratos, tests, deploy, frontend), direcciones en testnet
- Guion del video de 60 s: conectar Freighter → invertir 100 → ver precio 1,00 → accrue(5) desde Admin → posición 105 y APY
- `git init` + commits por etapa, sin co-autor (los pusheás vos)
