import { useCallback, useEffect, useMemo, useState } from "react";
import {
  accrue,
  connectWallet,
  currentAddress,
  explorer,
  fmt,
  fmtApy,
  getPosition,
  getVaultStats,
  getXlmBalance,
  invest,
  INVESTOR_ID,
  Position,
  SCALE,
  short,
  toUnits,
  VAULT_ID,
  VaultStats,
  withdraw,
} from "./stellar";
import { IceCube, Logo } from "./IceCube";

type View = "home" | "vault" | "admin";
type Toast = { kind: "ok" | "error" | "busy"; text: string } | null;

const watchParam = new URLSearchParams(location.search).get("watch");

export default function App() {
  const [view, setView] = useState<View>("home");
  const [address, setAddress] = useState<string | null>(null);
  const [stats, setStats] = useState<VaultStats | null>(null);
  const [position, setPosition] = useState<Position | null>(null);
  const [balance, setBalance] = useState<bigint | null>(null);
  const [toast, setToast] = useState<Toast>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const viewer = address ?? watchParam;

  const refresh = useCallback(async () => {
    try {
      setStats(await getVaultStats());
      if (viewer) {
        const [p, b] = await Promise.all([getPosition(viewer), getXlmBalance(viewer)]);
        setPosition(p);
        setBalance(b);
      }
      setLoadError(null);
    } catch (e) {
      setLoadError((e as Error).message);
    }
  }, [viewer]);

  useEffect(() => {
    currentAddress().then((a) => a && setAddress(a));
  }, []);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 8000);
    return () => clearInterval(id);
  }, [refresh]);

  useEffect(() => {
    if (toast && toast.kind !== "busy") {
      const id = setTimeout(() => setToast(null), 5000);
      return () => clearTimeout(id);
    }
  }, [toast]);

  async function connect() {
    try {
      setAddress(await connectWallet());
    } catch (e) {
      setToast({ kind: "error", text: (e as Error).message });
    }
  }

  async function run(busy: string, action: () => Promise<string>) {
    setToast({ kind: "busy", text: busy });
    try {
      const done = await action();
      await refresh();
      setToast({ kind: "ok", text: done });
      return true;
    } catch (e) {
      setToast({ kind: "error", text: (e as Error).message });
      return false;
    }
  }

  const isAdmin = !!address && address === stats?.admin;

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <Logo />
          <span>Toonice Voult</span>
        </div>
        <nav>
          <NavItem current={view} id="home" onClick={setView} icon="M4 11l8-7 8 7v9h-5v-6H9v6H4z">Inicio</NavItem>
          <NavItem current={view} id="vault" onClick={setView} icon="M4 6h16v13H4zM4 10h16M15 14h2">Vault</NavItem>
          <NavItem current={view} id="admin" onClick={setView} icon="M12 3v18M5 8l7-5 7 5M5 16l7 5 7-5">Rendimiento</NavItem>
        </nav>
        <div className="wallet-card">
          {address ? (
            <>
              <p className="wallet-label">Conectado con Freighter</p>
              <p className="wallet-address" title={address}>{short(address)}</p>
              <p className="wallet-balance">{balance !== null ? `${fmt(balance)} XLM disponibles` : "Leyendo saldo…"}</p>
            </>
          ) : (
            <>
              <p className="wallet-title">Conectá tu wallet para invertir</p>
              <p className="wallet-hint">Usamos Freighter en Stellar testnet.</p>
              <button className="btn btn-dark" onClick={connect}>Conectar Freighter</button>
            </>
          )}
        </div>
      </aside>

      <main className="main">
        {loadError && <div className="banner-error">No pudimos leer el vault: {loadError}</div>}
        {view === "home" && (
          <Home stats={stats} position={position} viewer={viewer} goVault={() => setView("vault")} />
        )}
        {view === "vault" && (
          <VaultView
            stats={stats}
            position={position}
            balance={balance}
            address={address}
            connect={connect}
            run={run}
          />
        )}
        {view === "admin" && (
          <AdminView stats={stats} address={address} isAdmin={isAdmin} connect={connect} run={run} />
        )}
      </main>

      {toast && (
        <div className={`toast toast-${toast.kind}`} role="status">
          {toast.kind === "busy" && <span className="spinner" aria-hidden />}
          {toast.text}
        </div>
      )}
    </div>
  );
}

function NavItem(props: {
  id: View;
  current: View;
  onClick: (v: View) => void;
  icon: string;
  children: string;
}) {
  const active = props.current === props.id;
  return (
    <button className={`nav-item${active ? " active" : ""}`} aria-current={active ? "page" : undefined} onClick={() => props.onClick(props.id)}>
      <svg viewBox="0 0 24 24" aria-hidden><path d={props.icon} /></svg>
      {props.children}
    </button>
  );
}

// ---------- Inicio ----------

function Home({ stats, position, viewer, goVault }: {
  stats: VaultStats | null;
  position: Position | null;
  viewer: string | null;
  goVault: () => void;
}) {
  const price = stats?.pricePerShare ?? SCALE;
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <h1>Tu XLM, congelado y creciendo</h1>
          <p>
            Depositás XLM, recibís shares y cada vez que el vault rinde, cada share vale más.
            Todo corre en Stellar testnet.
          </p>
          <button className="btn btn-light" onClick={goVault}>Invertir en el vault</button>
        </div>
        <div className="hero-cube">
          <IceCube price={price} />
          <div className="hero-side">
            <p className="bubble">{toniSays(viewer, position, price)}</p>
            <div className="hero-price">
              <span className="hero-price-value">{fmt(price, 4)}</span>
              <span className="hero-price-label">XLM por share</span>
            </div>
          </div>
        </div>
      </section>

      <section className="stats" aria-label="Resumen">
        <Stat label="Tu posición" value={viewer ? (position ? `${fmt(position.value)} XLM` : "…") : "—"}
          note={viewer ? (position ? `${fmt(position.shares)} shares` : "") : "Conectá tu wallet para verla"} />
        <Stat label="Precio por share" value={stats ? fmt(stats.pricePerShare, 4) : "…"} note="Empezó en 1,0000" />
        <Stat label="APY estimado" value={stats ? fmtApy(stats.apyBps) : "…"}
          note={stats ? `Sobre ${stats.accrueCount} ${stats.accrueCount === 1 ? "periodo" : "periodos"} de rendimiento` : ""} />
        <Stat label="Total en el vault" value={stats ? `${fmt(stats.totalAssets)} XLM` : "…"}
          note={stats ? `${fmt(stats.totalShares)} shares emitidas` : ""} />
      </section>

      <section className="section">
        <h2>Vaults</h2>
        <article className="vault-row">
          <div className="vault-id">
            <span className="token-badge">XLM</span>
            <div>
              <h3>Toonice XLM Vault</h3>
              <p>Rendimiento simulado por el admin con accrue</p>
            </div>
          </div>
          <dl>
            <div><dt>APY estimado</dt><dd>{stats ? fmtApy(stats.apyBps) : "…"}</dd></div>
            <div><dt>Depositado</dt><dd>{stats ? `${fmt(stats.totalAssets)} XLM` : "…"}</dd></div>
            <div><dt>Precio por share</dt><dd>{stats ? fmt(stats.pricePerShare, 4) : "…"}</dd></div>
          </dl>
          <button className="btn btn-primary" onClick={goVault}>Invertir</button>
        </article>
        <p className="contracts">
          Contratos: <a href={explorer(VAULT_ID)} target="_blank" rel="noreferrer">vault {short(VAULT_ID)}</a>
          {" y "}
          <a href={explorer(INVESTOR_ID)} target="_blank" rel="noreferrer">investor {short(INVESTOR_ID)}</a>
        </p>
        <p className="made-in">
          Hecho con pura vida en Costa Rica
          <svg className="flag" viewBox="0 0 30 18" aria-label="Bandera de Costa Rica" role="img">
            <rect width="30" height="18" fill="#002b7f" />
            <rect y="3" width="30" height="12" fill="#fff" />
            <rect y="6" width="30" height="6" fill="#ce1126" />
          </svg>
        </p>
      </section>
    </>
  );
}

/** Lo que dice Toni según cómo va tu posición. */
function toniSays(viewer: string | null, position: Position | null, price: bigint): string {
  if (!viewer) return "¡Pura vida! Soy Toni. Conectá tu wallet y yo te cuido los XLM bien fríos.";
  if (!position || position.shares === 0n) return "Diay, ¿y si metemos unos XLM al hielo? Probá con 100.";
  if (price > SCALE) return `¡Qué tuanis! Tu posición ya vale ${fmt(position.value)} XLM.`;
  return "Tus XLM ya están en el hielo. Ahora toca esperar el próximo accrue, con calma.";
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="stat">
      <p className="stat-label">{label}</p>
      <p className="stat-value">{value}</p>
      <p className="stat-note">{note}</p>
    </div>
  );
}

// ---------- Vault ----------

type Runner = (busy: string, action: () => Promise<string>) => Promise<boolean>;

function VaultView({ stats, position, balance, address, connect, run }: {
  stats: VaultStats | null;
  position: Position | null;
  balance: bigint | null;
  address: string | null;
  connect: () => void;
  run: Runner;
}) {
  const [mode, setMode] = useState<"invest" | "withdraw">("invest");
  const [amount, setAmount] = useState("100");
  const [formError, setFormError] = useState<string | null>(null);
  const price = stats?.pricePerShare ?? SCALE;

  const preview = useMemo(() => {
    try {
      const units = toUnits(amount);
      return mode === "invest"
        ? `Recibís aprox. ${fmt((units * SCALE) / price)} shares`
        : `Recibís aprox. ${fmt((units * price) / SCALE)} XLM`;
    } catch {
      return "";
    }
  }, [amount, mode, price]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!address) return connect();
    let units: bigint;
    try {
      units = toUnits(amount);
    } catch (err) {
      return setFormError((err as Error).message);
    }
    setFormError(null);
    if (mode === "invest") {
      await run(`Invirtiendo ${fmt(units)} XLM… confirmá en Freighter`, async () => {
        const shares = await invest(address, units);
        return `¡Tuanis! Invertiste ${fmt(units)} XLM y recibiste ${fmt(shares)} shares.`;
      });
    } else {
      await run(`Retirando ${fmt(units)} shares… confirmá en Freighter`, async () => {
        const got = await withdraw(address, units);
        return `Retiraste ${fmt(got)} XLM.`;
      });
    }
  }

  return (
    <>
      <header className="page-head">
        <h1>Toonice XLM Vault</h1>
        <p>Invertís a través del contrato investor, que deposita en el vault por vos.</p>
      </header>
      <div className="vault-grid">
        <form className="panel" onSubmit={submit}>
          <div className="segmented" role="tablist">
            <button type="button" role="tab" aria-selected={mode === "invest"} onClick={() => setMode("invest")}>Invertir</button>
            <button type="button" role="tab" aria-selected={mode === "withdraw"} onClick={() => setMode("withdraw")}>Retirar</button>
          </div>
          <label className="field">
            <span>{mode === "invest" ? "Monto en XLM" : "Shares a retirar"}</span>
            <div className="input-wrap">
              <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={!!formError} />
              {mode === "invest" && balance !== null && (
                <button type="button" className="max" onClick={() => setAmount(fmtPlain(balance - 5n * SCALE))}>Máx.</button>
              )}
              {mode === "withdraw" && position && (
                <button type="button" className="max" onClick={() => setAmount(fmtPlain(position.shares))}>Todo</button>
              )}
            </div>
          </label>
          {formError ? <p className="form-error">{formError}</p> : <p className="form-hint">{preview}</p>}
          <button className="btn btn-primary btn-block" type="submit">
            {!address ? "Conectar Freighter" : mode === "invest" ? "Invertir" : "Retirar"}
          </button>
        </form>

        <section className="panel position">
          <h2>Tu posición</h2>
          {!address ? (
            <p className="empty">Conectá Freighter para ver tus shares y cuánto valen.</p>
          ) : position && position.shares > 0n ? (
            <>
              <p className="position-value">{fmt(position.value)} <small>XLM</small></p>
              <dl className="kv">
                <div><dt>Shares</dt><dd>{fmt(position.shares)}</dd></div>
                <div><dt>Precio por share</dt><dd>{fmt(position.price_per_share, 4)}</dd></div>
                <div><dt>APY estimado</dt><dd>{fmtApy(position.apy_bps)}</dd></div>
              </dl>
              <p className="formula">Valor = shares × precio por share</p>
            </>
          ) : (
            <p className="empty">Todavía no invertiste. Probá con 100 XLM: recibís 100 shares si el precio está en 1,00.</p>
          )}
        </section>
      </div>
    </>
  );
}

const fmtPlain = (units: bigint) => {
  const v = units < 0n ? 0n : units;
  return (Number(v) / Number(SCALE)).toFixed(2).replace(/\.00$/, "");
};

// ---------- Admin / accrue ----------

function AdminView({ stats, address, isAdmin, connect, run }: {
  stats: VaultStats | null;
  address: string | null;
  isAdmin: boolean;
  connect: () => void;
  run: Runner;
}) {
  const [amount, setAmount] = useState("5");
  const [formError, setFormError] = useState<string | null>(null);
  const price = stats?.pricePerShare ?? SCALE;

  const preview = useMemo(() => {
    if (!stats || stats.totalShares === 0n) return "";
    try {
      const next = ((stats.totalAssets + toUnits(amount)) * SCALE) / stats.totalShares;
      return `El precio pasaría de ${fmt(price, 4)} a ${fmt(next, 4)}`;
    } catch {
      return "";
    }
  }, [amount, stats, price]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!address) return connect();
    let units: bigint;
    try {
      units = toUnits(amount);
    } catch (err) {
      return setFormError((err as Error).message);
    }
    setFormError(null);
    await run(`Corriendo accrue de ${fmt(units)} XLM… confirmá en Freighter`, async () => {
      const newPrice = await accrue(address, units);
      return `¡Pura vida! El precio por share ahora es ${fmt(newPrice, 4)}.`;
    });
  }

  return (
    <>
      <header className="page-head">
        <h1>Simular rendimiento</h1>
        <p>
          accrue mete XLM en el vault sin crear shares nuevas, así que cada share vale más.
          Solo el admin del vault puede correrlo. Cada accrue cuenta como un periodo de 30 días para estimar el APY.
        </p>
      </header>
      <div className="vault-grid">
        <form className="panel" onSubmit={submit}>
          <label className="field">
            <span>Rendimiento a agregar, en XLM</span>
            <div className="input-wrap">
              <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={!!formError} />
            </div>
          </label>
          <div className="chips">
            {["1", "5", "10"].map((v) => (
              <button type="button" key={v} className={amount === v ? "chip on" : "chip"} onClick={() => setAmount(v)}>{v} XLM</button>
            ))}
          </div>
          {formError ? <p className="form-error">{formError}</p> : <p className="form-hint">{preview}</p>}
          <button className="btn btn-primary btn-block" type="submit" disabled={!!address && !isAdmin}>
            {!address ? "Conectar Freighter" : "Correr accrue"}
          </button>
          {address && !isAdmin && (
            <p className="form-error">Tu cuenta no es la admin del vault, así que el contrato rechazaría accrue.</p>
          )}
        </form>
        <section className="panel">
          <h2>Estado del vault</h2>
          <dl className="kv">
            <div><dt>Admin</dt><dd title={stats?.admin}>{stats ? short(stats.admin) : "…"}</dd></div>
            <div><dt>Precio por share</dt><dd>{fmt(price, 4)}</dd></div>
            <div><dt>Total en el vault</dt><dd>{stats ? `${fmt(stats.totalAssets)} XLM` : "…"}</dd></div>
            <div><dt>Veces que corrió accrue</dt><dd>{stats?.accrueCount ?? "…"}</dd></div>
            <div><dt>APY estimado</dt><dd>{stats ? fmtApy(stats.apyBps) : "…"}</dd></div>
          </dl>
        </section>
      </div>
    </>
  );
}
