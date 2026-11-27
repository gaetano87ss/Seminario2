export function Crest({ size = 48, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      role="img"
      aria-label="Stemma Seminario 2.0"
      className={className}
    >
      <defs>
        <linearGradient id="crestBg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1d2d52" />
          <stop offset="100%" stopColor="#14213d" />
        </linearGradient>
        <linearGradient id="crestGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#d4b478" />
          <stop offset="100%" stopColor="#b9944a" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="94" height="94" rx="22" fill="url(#crestBg)" />
      <rect x="1" y="1" width="94" height="94" rx="22" fill="none" stroke="#b9944a" strokeOpacity="0.35" />
      <path d="M26 62V44a22 22 0 0 1 44 0v18" fill="none" stroke="url(#crestGold)" strokeWidth="4" strokeLinecap="round" />
      <path d="M34 62V52" stroke="#faf7f0" strokeWidth="4" strokeLinecap="round" />
      <path d="M62 62V52" stroke="#faf7f0" strokeWidth="4" strokeLinecap="round" />
      <path d="M22 66h52" stroke="url(#crestGold)" strokeWidth="3" strokeLinecap="round" />
      <path d="M48 34v14M43 39h10" stroke="url(#crestGold)" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
