import {
  Account,
  Address,
  Contract,
  Keypair,
  TransactionBuilder,
  BASE_FEE,
  nativeToScVal,
  scValToNative,
  rpc,
  xdr,
} from "@stellar/stellar-sdk";
import {
  isConnected,
  requestAccess,
  getAddress,
  signTransaction,
} from "@stellar/freighter-api";

export const NETWORK_PASSPHRASE = import.meta.env.VITE_NETWORK_PASSPHRASE as string;
export const RPC_URL = import.meta.env.VITE_RPC_URL as string;
export const VAULT_ID = import.meta.env.VITE_VAULT_ID as string;
export const INVESTOR_ID = import.meta.env.VITE_INVESTOR_ID as string;
export const TOKEN_ID = import.meta.env.VITE_TOKEN_ID as string;

/** XLM y el precio por share usan 7 decimales. */
export const SCALE = 10_000_000n;

const server = new rpc.Server(RPC_URL);
// Las lecturas solo se simulan: cualquier cuenta sirve como origen.
const readSource = new Account(Keypair.random().publicKey(), "0");

const addr = (a: string) => new Address(a).toScVal();
const i128 = (n: bigint) => nativeToScVal(n, { type: "i128" });

async function read<T>(contractId: string, method: string, args: xdr.ScVal[] = []): Promise<T> {
  const tx = new TransactionBuilder(readSource, { fee: BASE_FEE, networkPassphrase: NETWORK_PASSPHRASE })
    .addOperation(new Contract(contractId).call(method, ...args))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(friendlyError(sim.error, {}));
  return scValToNative(sim.result!.retval) as T;
}

type Errors = Record<number, string>;

const INVESTOR_ERRORS: Errors = {
  1: "El monto tiene que ser mayor que cero.",
  2: "El vault rechazó el depósito: revisá que tengas XLM suficientes.",
  3: "No tenés tantas shares para retirar.",
  4: "No se pudo leer la posición en el vault.",
};
const VAULT_ERRORS: Errors = {
  3: "El monto tiene que ser mayor que cero.",
  5: "Todavía no hay depósitos: primero alguien tiene que invertir.",
};

async function write<T>(source: string, contractId: string, method: string, args: xdr.ScVal[], errors: Errors): Promise<T> {
  const account = await server.getAccount(source);
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: NETWORK_PASSPHRASE })
    .addOperation(new Contract(contractId).call(method, ...args))
    .setTimeout(60)
    .build();

  let prepared;
  try {
    prepared = await server.prepareTransaction(tx);
  } catch (e) {
    throw new Error(friendlyError(String(e), errors));
  }

  const signed = await signTransaction(prepared.toXDR(), {
    networkPassphrase: NETWORK_PASSPHRASE,
    address: source,
  });
  if (signed.error) throw new Error("Firma cancelada en Freighter.");

  const sent = await server.sendTransaction(TransactionBuilder.fromXDR(signed.signedTxXdr, NETWORK_PASSPHRASE));
  if (sent.status === "ERROR") throw new Error("La red rechazó la transacción.");

  for (let i = 0; i < 30; i++) {
    const res = await server.getTransaction(sent.hash);
    if (res.status === rpc.Api.GetTransactionStatus.SUCCESS) {
      return (res.returnValue ? scValToNative(res.returnValue) : undefined) as T;
    }
    if (res.status === rpc.Api.GetTransactionStatus.FAILED) throw new Error("La transacción falló en la red.");
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error("La transacción tardó demasiado. Revisá tu historial en Freighter.");
}

/** Traduce los errores de simulación a mensajes claros. */
function friendlyError(raw: string, errors: Errors): string {
  const m = raw.match(/Error\(Contract, #(\d+)\)/);
  if (m) return errors[Number(m[1])] ?? `El contrato devolvió el error #${m[1]}.`;
  if (/Auth|require_auth/i.test(raw)) return "Esta cuenta no tiene permiso para esta acción.";
  if (/balance|underfunded|insufficient/i.test(raw)) return "No tenés XLM suficientes para esta operación.";
  return "La operación no se pudo simular. Revisá el monto e intentá de nuevo.";
}

// ---------- Wallet ----------

export async function connectWallet(): Promise<string> {
  const { isConnected: installed } = await isConnected();
  if (!installed) throw new Error("No encontramos Freighter. Instalá la extensión y volvé a intentar.");
  const res = await requestAccess();
  if (res.error || !res.address) throw new Error("Freighter no compartió tu cuenta.");
  return res.address;
}

export async function currentAddress(): Promise<string | null> {
  try {
    const { isConnected: installed } = await isConnected();
    if (!installed) return null;
    const res = await getAddress();
    return res.address || null;
  } catch {
    return null;
  }
}

// ---------- Lecturas ----------

export type VaultStats = {
  pricePerShare: bigint;
  totalAssets: bigint;
  totalShares: bigint;
  apyBps: bigint;
  accrueCount: number;
  admin: string;
};

export async function getVaultStats(): Promise<VaultStats> {
  const [pricePerShare, totalAssets, totalShares, apyBps, accrueCount, admin] = await Promise.all([
    read<bigint>(VAULT_ID, "price_per_share"),
    read<bigint>(VAULT_ID, "total_assets"),
    read<bigint>(VAULT_ID, "total_shares"),
    read<bigint>(VAULT_ID, "apy_bps"),
    read<number>(VAULT_ID, "accrue_count"),
    read<string>(VAULT_ID, "admin"),
  ]);
  return { pricePerShare, totalAssets, totalShares, apyBps, accrueCount, admin };
}

export type Position = { shares: bigint; price_per_share: bigint; value: bigint; apy_bps: bigint };

/** La posición se lee a través del contrato investor (que usa try_ sobre el vault). */
export const getPosition = (user: string) =>
  read<Position>(INVESTOR_ID, "position", [addr(user), addr(VAULT_ID)]);

export const getXlmBalance = (user: string) => read<bigint>(TOKEN_ID, "balance", [addr(user)]);

// ---------- Escrituras ----------

export const invest = (user: string, amount: bigint) =>
  write<bigint>(user, INVESTOR_ID, "invest", [addr(user), addr(VAULT_ID), i128(amount)], INVESTOR_ERRORS);

export const withdraw = (user: string, shares: bigint) =>
  write<bigint>(user, INVESTOR_ID, "withdraw", [addr(user), addr(VAULT_ID), i128(shares)], INVESTOR_ERRORS);

export const accrue = (admin: string, amount: bigint) =>
  write<bigint>(admin, VAULT_ID, "accrue", [i128(amount)], VAULT_ERRORS);

// ---------- Formato ----------

export function toUnits(input: string): bigint {
  const clean = input.trim().replace(",", ".");
  if (!/^\d+(\.\d{0,7})?$/.test(clean)) throw new Error("Escribí un monto válido, por ejemplo 100 o 2,5.");
  const [int, frac = ""] = clean.split(".");
  return BigInt(int) * SCALE + BigInt(frac.padEnd(7, "0"));
}

export function fmt(units: bigint, decimals = 2): string {
  const neg = units < 0n;
  const abs = neg ? -units : units;
  const value = Number(abs) / Number(SCALE);
  const s = value.toLocaleString("es-AR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return neg ? `-${s}` : s;
}

export const fmtApy = (bps: bigint) =>
  (Number(bps) / 100).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " %";

export const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
export const explorer = (id: string) => `https://stellar.expert/explorer/testnet/contract/${id}`;
