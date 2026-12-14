import { SCALE } from "./stellar";

/**
 * Toni, el perezoso: mascota de Toonice Voult. Se sube al cubo de hielo y
 * sonríe más cuando el vault rinde.
 */
function Sloth({ happy }: { happy: boolean }) {
  const fur = "#8a6a4f";
  const dark = "#3a281c";
  return (
    <g className="sloth">
      {/* brazos colgando sobre el borde del cubo */}
      <g fill={fur}>
        <rect x="58" y="8" width="24" height="52" rx="12" transform="rotate(-14 70 34)" />
        <rect x="138" y="8" width="24" height="52" rx="12" transform="rotate(14 150 34)" />
      </g>
      <g stroke={dark} strokeWidth="3" strokeLinecap="round">
        <path d="M70 56 v9 M76 55 v10 M82 53 v9" />
        <path d="M138 53 v9 M144 55 v10 M150 56 v9" />
      </g>
      {/* cabeza */}
      <circle cx="110" cy="14" r="40" fill={fur} />
      <path d="M92 -22 q6 -10 12 -2 q5 -9 11 0 q6 -8 10 3" fill={fur} />
      <ellipse cx="110" cy="22" rx="32" ry="26" fill="#ecd9bb" />
      <ellipse cx="94" cy="17" rx="12" ry="7.5" fill="#4b3527" transform="rotate(-22 94 17)" />
      <ellipse cx="126" cy="17" rx="12" ry="7.5" fill="#4b3527" transform="rotate(22 126 17)" />
      {happy ? (
        <g stroke="#1b120c" strokeWidth="3" strokeLinecap="round" fill="none">
          <path d="M90 18 q4 -5 8 0" />
          <path d="M122 18 q4 -5 8 0" />
        </g>
      ) : (
        <g>
          <circle cx="95" cy="17" r="3.8" fill="#1b120c" />
          <circle cx="125" cy="17" r="3.8" fill="#1b120c" />
          <circle cx="96.3" cy="15.6" r="1.3" fill="#fff" />
          <circle cx="126.3" cy="15.6" r="1.3" fill="#fff" />
        </g>
      )}
      <circle cx="86" cy="30" r="5" fill="#f2a0a0" opacity=".55" />
      <circle cx="134" cy="30" r="5" fill="#f2a0a0" opacity=".55" />
      <ellipse cx="110" cy="27" rx="5.5" ry="3.8" fill={dark} />
      <path d={happy ? "M100 34 q10 11 20 0" : "M103 35 q7 5 14 0"} stroke={dark} strokeWidth="2.6" strokeLinecap="round" fill={happy ? "#c0564f" : "none"} />
    </g>
  );
}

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
    <svg className="ice-cube" viewBox="0 -34 220 254" role="img" aria-label={`Toni el perezoso sobre un cubo de hielo. Precio por share ${(Number(price) / 1e7).toFixed(4)}`}>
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
      <Sloth happy={growth > 0} />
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
