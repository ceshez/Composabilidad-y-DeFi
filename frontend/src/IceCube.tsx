import { SCALE } from "./stellar";

/**
 * Cubo de hielo que se llena según el precio por share: 1,00 = casi vacío y
 * 1,10 = lleno. Al correr accrue el nivel sube con una transición.
 */
export function IceCube({ price }: { price: bigint }) {
  const growth = Number(price - SCALE) / Number(SCALE);
  const level = Math.max(0.1, Math.min(1, growth / 0.1));
  const top = 34;
  const bottom = 186;
  const y = bottom - (bottom - top) * level;

  return (
    <svg className="ice-cube" viewBox="0 0 220 220" role="img" aria-label={`Precio por share ${(Number(price) / 1e7).toFixed(4)}`}>
      <defs>
        <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity=".38" />
          <stop offset="1" stopColor="#ffffff" stopOpacity=".12" />
        </linearGradient>
        <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f0faff" />
          <stop offset="1" stopColor="#9fdcff" />
        </linearGradient>
        <clipPath id="cube-clip">
          <rect x="30" y="30" width="160" height="160" rx="34" />
        </clipPath>
      </defs>
      <rect x="30" y="30" width="160" height="160" rx="34" fill="url(#glass)" />
      <g clipPath="url(#cube-clip)">
        <rect className="ice-fill" x="20" y={y} width="180" height="200" fill="url(#fill)" />
        <path
          className="ice-fill"
          d={`M20 ${y} q22 -9 45 0 t45 0 t45 0 t45 0 v10 h-180z`}
          fill="#ffffff"
          opacity=".9"
        />
      </g>
      <rect x="30" y="30" width="160" height="160" rx="34" fill="none" stroke="#ffffff" strokeWidth="4" opacity=".9" />
      <path d="M58 64 q4 -12 18 -14" stroke="#fff" strokeWidth="8" strokeLinecap="round" fill="none" opacity=".9" />
      <path d="M56 86 v8" stroke="#fff" strokeWidth="8" strokeLinecap="round" opacity=".7" />
    </svg>
  );
}

export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 32 32" aria-hidden>
      <rect x="3" y="3" width="26" height="26" rx="8" fill="#2563EB" />
      <path d="M3 18h26v3a8 8 0 0 1-8 8H11a8 8 0 0 1-8-8z" fill="#7cc4ff" opacity=".6" />
      <path d="M9 10.5q1.5-3 5-3.5" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" fill="none" />
      <path d="M9 14.5v1" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}
