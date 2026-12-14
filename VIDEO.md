# Guion del video (60 s)

Antes de grabar: vault recién desplegado con tu Freighter como admin (`ADMIN_ADDRESS=G... ./scripts/deploy.sh`), cuenta fondeada con Friendbot, `npm run dev` corriendo.

| Tiempo | En pantalla | Qué decís |
|---|---|---|
| 0–8 s | Inicio, wallet sin conectar | "Esto es Toonice Voult: un vault en Stellar testnet que rinde, y un contrato que invierte en él." |
| 8–15 s | Clic en **Conectar Freighter**, aprobar | "Me conecto con Freighter." |
| 15–28 s | **Vault** → 100 XLM → **Invertir** → firmar | "Invierto 100 XLM a través del contrato investor. Recibo 100 shares a precio 1,00." |
| 28–33 s | Panel *Tu posición*: 100 XLM, 100 shares | "Mi posición vale 100." |
| 33–45 s | **Rendimiento** → 5 XLM → **Correr accrue** → firmar | "Como admin corro accrue de 5: entra rendimiento al vault sin crear shares nuevas." |
| 45–58 s | **Inicio**: el cubo sube, precio 1,0500, posición 105 XLM, APY | "El precio por share sube a 1,05, mi posición ahora vale 105 y el APY estimado se actualiza." |
| 58–60 s | — | "Todo en testnet. Gracias." |
