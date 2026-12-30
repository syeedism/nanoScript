import type { CurrencyCode } from '../types/platform';
import { CURRENCY_MAP } from '../utils/wallet';

interface CurrencyIconProps {
  code: CurrencyCode;
  size?: number;
  className?: string;
}

const GLYPHS: Record<CurrencyCode, string> = {
  NND: 'N',
  USDT: '₮',
  CUB: '●',
  BTC: '₿',
  NANO: '⋮',
  ETH: 'Ξ',
  TRX: '▽',
  DOGE: 'Ð',
  LTC: 'Ł',
  BAN: 'B',
  SOL: 'S',
};

export function CurrencyIcon({ code, size = 24, className = '' }: CurrencyIconProps) {
  const cfg = CURRENCY_MAP[code];
  const glyph = GLYPHS[code];
  const isDarkGlyph = code === 'BAN' || code === 'SOL' || code === 'LTC';

  if (code === 'CUB') {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-full shrink-0 select-none bg-[#17191d] border border-white/10 ${className}`}
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="w-[70%] h-[70%]" fill="none">
          <circle cx="8" cy="8.5" r="2.6" fill="#ffffff" />
          <circle cx="16" cy="8.5" r="2.6" fill="#ffffff" />
          <ellipse cx="12" cy="13.5" rx="6.2" ry="5.2" fill="#ffffff" />
          <circle cx="10" cy="13" r="1.1" fill="#17191d" />
          <circle cx="14" cy="13" r="1.1" fill="#17191d" />
          <ellipse cx="12" cy="15.4" rx="1.3" ry="0.8" fill="#17191d" />
        </svg>
      </span>
    );
  }

  if (code === 'NANO') {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-full shrink-0 select-none bg-[#1d222b] ${className}`}
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="w-[72%] h-[72%]" fill="none">
          <path d="M4.5 14.5L9.5 11.5L14.5 13.5L19.5 9.5" stroke="#209ce9" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="5" cy="14.5" r="1.7" fill="#38bdf8" />
          <circle cx="9.5" cy="11.5" r="1.7" fill="#38bdf8" />
          <circle cx="14.5" cy="13.5" r="1.7" fill="#38bdf8" />
          <circle cx="19" cy="9.5" r="1.7" fill="#38bdf8" />
        </svg>
      </span>
    );
  }

  if (code === 'NND') {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-full shrink-0 select-none bg-[#7c3aed] text-white font-display font-bold ${className}`}
        style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.5)) }}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="w-[62%] h-[62%]" fill="white">
          <path d="M13.5 3L5.5 13.5H11.5L10.5 21L18.5 10.5H12.5L13.5 3Z" />
        </svg>
      </span>
    );
  }

  if (code === 'TRX') {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-full shrink-0 select-none bg-[#ef0027] ${className}`}
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="w-[62%] h-[62%]" fill="none" stroke="white" strokeWidth="1.7" strokeLinejoin="round">
          <polygon points="5,5 19,9 11,20" />
          <line x1="11" y1="20" x2="14" y2="11" />
          <line x1="19" y1="9" x2="14" y2="11" />
          <line x1="5" y1="5" x2="14" y2="11" />
        </svg>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full shrink-0 font-mono font-bold select-none ${className}`}
      style={{
        width: size,
        height: size,
        backgroundColor: cfg.accentColor,
        color: isDarkGlyph ? '#111318' : '#ffffff',
        fontSize: Math.max(10, Math.round(size * 0.52)),
        lineHeight: 1,
      }}
      aria-hidden="true"
    >
      {glyph}
    </span>
  );
}
