#!/usr/bin/env bash
# Despliega Toonice Voult en Stellar testnet y deja las direcciones en frontend/.env
#   ./scripts/deploy.sh                 -> admin = identidad CLI "toonice-admin"
#   ADMIN_ADDRESS=G... ./scripts/deploy.sh   -> después pasa el rol de admin a esa cuenta (p. ej. tu Freighter)
set -euo pipefail
cd "$(dirname "$0")/.."

NETWORK=testnet
ID=toonice-admin

if ! stellar keys address "$ID" >/dev/null 2>&1; then
  echo "▸ Creando y fondeando la identidad $ID"
  stellar keys generate "$ID" --network "$NETWORK" --fund
fi
ADMIN=$(stellar keys address "$ID")
echo "▸ Admin CLI: $ADMIN"

echo "▸ Compilando contratos"
stellar contract build --package vault
stellar contract build --package investor

TOKEN=$(stellar contract id asset --asset native --network "$NETWORK")
echo "▸ Token (XLM SAC): $TOKEN"

echo "▸ Desplegando vault"
VAULT=$(stellar contract deploy --wasm target/wasm32v1-none/release/vault.wasm \
  --source "$ID" --network "$NETWORK" --alias toonice_vault \
  -- --admin "$ADMIN" --token "$TOKEN")
echo "  vault: $VAULT"

echo "▸ Desplegando investor"
INVESTOR=$(stellar contract deploy --wasm target/wasm32v1-none/release/investor.wasm \
  --source "$ID" --network "$NETWORK" --alias toonice_investor)
echo "  investor: $INVESTOR"

if [ -n "${ADMIN_ADDRESS:-}" ]; then
  echo "▸ Pasando el rol de admin a $ADMIN_ADDRESS"
  stellar contract invoke --id "$VAULT" --source "$ID" --network "$NETWORK" \
    -- set_admin --new_admin "$ADMIN_ADDRESS"
fi


cat > frontend/.env <<EOF
VITE_NETWORK_PASSPHRASE="Test SDF Network ; September 2015"
VITE_RPC_URL=https://soroban-testnet.stellar.org
VITE_VAULT_ID=$VAULT
VITE_INVESTOR_ID=$INVESTOR
VITE_TOKEN_ID=$TOKEN
EOF

cat > deployments.testnet.json <<EOF
{
  "network": "testnet",
  "vault": "$VAULT",
  "investor": "$INVESTOR",
  "token_xlm_sac": "$TOKEN",
  "admin": "${ADMIN_ADDRESS:-$ADMIN}"
}
EOF
echo "✅ Listo. Direcciones en deployments.testnet.json"
