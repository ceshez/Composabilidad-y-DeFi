# Toonice Voult

[![Tests](https://github.com/ceshez/Composabilidad-y-DeFi/actions/workflows/tests.yml/badge.svg)](https://github.com/ceshez/Composabilidad-y-DeFi/actions/workflows/tests.yml)
[![GitHub Pages](https://github.com/ceshez/Composabilidad-y-DeFi/actions/workflows/pages.yml/badge.svg)](https://github.com/ceshez/Composabilidad-y-DeFi/actions/workflows/pages.yml)

Vault de rendimiento simulado en **Stellar testnet (Soroban)**, un contrato que invierte en él y un dashboard para invertir y ver cómo crece tu posición. Lo cuida **Toni, el perezoso**, que se sube al cubo de hielo y te va contando cómo va tu plata. Pura vida. 🦥

**App en vivo:** https://ceshez.github.io/Composabilidad-y-DeFi/

- Depositás XLM en el vault y recibís **shares**.
- El admin corre **`accrue(monto)`**: mete XLM en el vault sin crear shares nuevas, así que **cada share vale más**.
- Ejemplo: depositás 100 XLM → 100 shares a precio 1,00. Después de `accrue(5)` el precio es 1,05 y tu posición vale 105.

## Contratos en testnet

| Contrato | Dirección |
|---|---|
| Vault (`contracts/vault`) | [`CDXWT2MGSQTJFFYUU6J7CWCQ2ZDCQQSSSUDHQ7T52AVG7E7BYOUY55NU`](https://stellar.expert/explorer/testnet/contract/CDXWT2MGSQTJFFYUU6J7CWCQ2ZDCQQSSSUDHQ7T52AVG7E7BYOUY55NU) |
| Investor (`contracts/investor`) | [`CCBX3SSVURSQ256Q2J5AARKP2QN7A7BGSYFU2PQDBNDYUEP6IN45O32D`](https://stellar.expert/explorer/testnet/contract/CCBX3SSVURSQ256Q2J5AARKP2QN7A7BGSYFU2PQDBNDYUEP6IN45O32D) |
| Token: XLM nativo (SAC) | `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC` |

Admin del vault: `GCEEJRQKKLIR2H6367QOA2CICMMET4VCLVI54UD2D5DB2UAX4XWLTGML`. También están en [`deployments.testnet.json`](deployments.testnet.json).

## Qué hace cada parte

### `contracts/vault`
| Función | Qué hace |
|---|---|
| `__constructor(admin, token)` | Se ejecuta al desplegar: fija admin y token |
| `deposit(from, amount) -> shares` | Deposita y acuña shares al precio actual (1:1 en el primer depósito) |
| `withdraw(from, shares) -> amount` | Quema shares y devuelve los XLM que valen |
| `shares_of(user)` | Shares de una cuenta |
| `price_per_share()` | Precio por share con 7 decimales (`10000000` = 1,00) |
| `accrue(amount)` | **Solo admin.** Simula rendimiento: transfiere `amount` al vault y sube el precio |
| `apy_bps()` | APY estimado en puntos básicos (cada `accrue` = un periodo de 30 días; rendimiento promedio × 12) |
| `balance_of`, `total_assets`, `total_shares`, `accrue_count`, `admin`, `token`, `set_admin` | Lecturas y administración |

Errores (`VaultError`): `InvalidAmount`, `InsufficientShares`, `NoDepositors`, etc.

### `contracts/investor`
Importa el vault con **`contractimport!`** (desde su `.wasm`) y lo llama siempre con **`try_`**, convirtiendo cualquier fallo en un error propio (`InvestorError`):

- `invest(user, vault, amount)` → `try_deposit`
- `withdraw(user, vault, shares)` → `try_withdraw`
- `position(user, vault) -> Position { shares, price_per_share, value, apy_bps }` → `try_shares_of`, `try_price_per_share`, `try_apy_bps`

### `frontend`
Dashboard en React + Vite con Toni, el perezoso, como mascota. Se conecta con **Freighter**, permite **invertir** y retirar a través del contrato investor y muestra **tu posición, el precio por share y el APY estimado**. La página *Rendimiento* corre `accrue` si la cuenta conectada es la admin.

## CI/CD

- **[`tests.yml`](.github/workflows/tests.yml):** en cada push y pull request compila el vault a wasm, corre `cargo test` (vault + investor, incluidos los casos que fallan) y compila el frontend con chequeo de tipos.
- **[`pages.yml`](.github/workflows/pages.yml):** en cada push a `main` compila el frontend y lo publica en GitHub Pages.

## Cómo correrlo

Requisitos: Rust con el target `wasm32v1-none`, [`stellar` CLI](https://developers.stellar.org/docs/tools/cli) y Node 20+.

### Tests
```bash
stellar contract build --package vault   # el investor importa este .wasm
cargo test
```
Incluye:
- `invest_then_accrue_position_goes_up`: invertir 100 → `accrue(5)` → la posición pasa de 100 a 105.
- Casos que fallan: retirar más shares de las que tenés, invertir sin fondos, invertir 0, leer la posición de algo que no es un vault, `accrue` de una cuenta que no es admin, `accrue` sin depósitos.

### Desplegar en testnet
```bash
./scripts/deploy.sh                          # admin = identidad CLI "toonice-admin"
ADMIN_ADDRESS=G...TU_FREIGHTER ./scripts/deploy.sh   # además pasa el rol de admin a tu wallet
```
El script compila, despliega vault + investor y escribe las direcciones en `frontend/.env` y `deployments.testnet.json`.

### Interfaz
```bash
cd frontend
npm install
npm run dev
```
Abrí http://localhost:5173, conectá Freighter en **Testnet** y fondeá tu cuenta con [Friendbot](https://lab.stellar.org/account/fund?$=network$id=testnet).

Para ver la posición de cualquier cuenta sin conectar wallet: `http://localhost:5173/?watch=G...`

### Probar desde la CLI
```bash
stellar contract invoke --network testnet --id toonice_investor --source <cuenta> -- \
  invest --user <G...> --vault toonice_vault --amount 1000000000    # 100 XLM
stellar contract invoke --network testnet --id toonice_vault --source toonice-admin -- \
  accrue --amount 50000000                                          # 5 XLM
stellar contract invoke --network testnet --id toonice_investor --source <cuenta> --send=no -- \
  position --user <G...> --vault toonice_vault
```

## Estructura
```text
contracts/
  vault/      vault con shares, accrue y APY
  investor/   contrato que invierte vía contractimport! + try_
frontend/     dashboard React (Freighter)
scripts/      deploy.sh
```
