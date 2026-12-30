import type { GamePort, PortArtworkKey } from '../types/platform';

interface PortArtworkProps {
  port: GamePort;
  className?: string;
}

interface CardTheme {
  bg: string;
  titleLines: string[];
  accent?: string;
}

const CARD_THEMES: Record<PortArtworkKey, CardTheme> = {
  dice: {
    bg: 'linear-gradient(155deg, #b8ff00 0%, #3ac445 35%, #5b2be0 72%, #6d28d9 100%)',
    titleLines: ['CLASSIC', 'DICE'],
  },
  trenball: {
    bg: 'linear-gradient(155deg, #ec1f46 0%, #b91c47 45%, #5e1142 100%)',
    titleLines: ['CRASH', 'TRENBALL'],
  },
  mines: {
    bg: 'linear-gradient(155deg, #8b3df5 0%, #5b2b9e 42%, #24193a 100%)',
    titleLines: ['MINE'],
  },
  'ultimate-dice': {
    bg: 'linear-gradient(160deg, #982dff 0%, #5b32f5 52%, #3b24c8 100%)',
    titleLines: ['ULTIMATE', 'DICE'],
  },
  beauties: {
    bg: 'linear-gradient(155deg, #8c6ff7 0%, #d46ba4 45%, #f05a5b 100%)',
    titleLines: ['ORIENTAL', 'BEAUTIES'],
  },
  plinko: {
    bg: 'linear-gradient(155deg, #7428ec 0%, #2d6ce0 52%, #19c37d 100%)',
    titleLines: ['PLINKO'],
  },
  crash: {
    bg: 'linear-gradient(145deg, #2b184f 0%, #6d28d9 42%, #f59e0b 100%)',
    titleLines: ['CRASH'],
  },
  cave: {
    bg: 'linear-gradient(155deg, #1d4ed8 0%, #312e81 55%, #0f172a 100%)',
    titleLines: ['CAVE'],
  },
  wheel: {
    bg: 'linear-gradient(155deg, #059669 0%, #0f766e 48%, #1e293b 100%)',
    titleLines: ['WHEEL'],
  },
  sword: {
    bg: 'linear-gradient(155deg, #be123c 0%, #881337 52%, #2a1220 100%)',
    titleLines: ['SWORD'],
  },
  roulette: {
    bg: 'linear-gradient(155deg, #15803d 0%, #0f4c3a 55%, #181a20 100%)',
    titleLines: ['ROULETTE'],
  },
  'video-poker': {
    bg: 'linear-gradient(155deg, #0284c7 0%, #1d4ed8 55%, #1e1b4b 100%)',
    titleLines: ['VIDEO', 'POKER'],
  },
  limbo: {
    bg: 'linear-gradient(155deg, #f97316 0%, #dc2626 52%, #450a0a 100%)',
    titleLines: ['LIMBO'],
  },
  hashdice: {
    bg: 'linear-gradient(155deg, #0d9488 0%, #2563eb 58%, #312e81 100%)',
    titleLines: ['HASH', 'DICE'],
  },
  keno: {
    bg: 'linear-gradient(155deg, #10b981 0%, #059669 52%, #064e3b 100%)',
    titleLines: ['KENO'],
  },
  blackjack: {
    bg: 'linear-gradient(155deg, #0f766e 0%, #1e3a5f 55%, #0f172a 100%)',
    titleLines: ['BLACK', 'JACK'],
  },
  chicken: {
    bg: 'linear-gradient(155deg, #16a34a 0%, #0f766e 50%, #1e293b 100%)',
    titleLines: ['CHICKEN', 'CROSS'],
  },
  lines: {
    bg: 'linear-gradient(155deg, #ef4444 0%, #9333ea 52%, #1e1b4b 100%)',
    titleLines: ['LINES'],
  },
  snakes: {
    bg: 'linear-gradient(155deg, #059669 0%, #166534 55%, #052e16 100%)',
    titleLines: ['SNAKES'],
  },
  slide: {
    bg: 'linear-gradient(155deg, #334155 0%, #dc2626 55%, #450a0a 100%)',
    titleLines: ['SLIDE'],
  },
  flip: {
    bg: 'linear-gradient(155deg, #f59e0b 0%, #b45309 55%, #1c1917 100%)',
    titleLines: ['FLIP'],
  },
  'marble-race': {
    bg: 'linear-gradient(155deg, #2563eb 0%, #7c3aed 55%, #0f172a 100%)',
    titleLines: ['MARBLE', 'RACE'],
  },
  pump: {
    bg: 'linear-gradient(155deg, #22c55e 0%, #15803d 55%, #052e16 100%)',
    titleLines: ['PUMP'],
  },
  hilo: {
    bg: 'linear-gradient(155deg, #2563eb 0%, #ca8a04 60%, #1e1b4b 100%)',
    titleLines: ['HILO'],
  },
  blocks: {
    bg: 'linear-gradient(155deg, #6366f1 0%, #0ea5e9 55%, #0f172a 100%)',
    titleLines: ['BLOCKS'],
  },
  custom: {
    bg: 'linear-gradient(155deg, #334155 0%, #1e293b 55%, #0f172a 100%)',
    titleLines: ['OPEN', 'PORT'],
  },
};

export function PortArtwork({ port, className = '' }: PortArtworkProps) {
  const key = port.artworkKey || 'custom';
  const theme = CARD_THEMES[key] || CARD_THEMES.custom;
  const titleLines = key === 'custom' ? port.name.toUpperCase().split(' ').slice(0, 2) : theme.titleLines;

  return (
    <div
      className={`relative overflow-hidden select-none ${className}`}
      style={{ background: theme.bg }}
    >
      {/* Crisp vector illustration per game slot matching reference screenshots */}
      <svg
        viewBox="0 0 220 220"
        className="absolute inset-0 h-full w-full transition-transform duration-300 ease-out group-hover:scale-105"
        aria-hidden="true"
      >
        {key === 'dice' && (
          <g>
            <circle cx="116" cy="96" r="56" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="6" />
            <circle cx="116" cy="96" r="46" fill="rgba(16,185,129,0.22)" stroke="#38ef7d" strokeWidth="3" />
            {/* Black die */}
            <g transform="translate(36 80) rotate(-18)">
              <rect width="46" height="46" rx="9" fill="#18191e" stroke="#3c404b" strokeWidth="2" />
              <circle cx="13" cy="13" r="3.2" fill="#e2e8f0" />
              <circle cx="33" cy="13" r="3.2" fill="#e2e8f0" />
              <circle cx="23" cy="23" r="3.2" fill="#e2e8f0" />
              <circle cx="13" cy="33" r="3.2" fill="#e2e8f0" />
              <circle cx="33" cy="33" r="3.2" fill="#e2e8f0" />
            </g>
            {/* Burst */}
            <polygon points="94,74 102,94 122,86 108,104 124,118 100,114 94,132 88,112 68,114 84,100" fill="#fde047" />
            {/* White die */}
            <g transform="translate(106 38) rotate(14)">
              <rect width="68" height="68" rx="12" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="2" />
              <circle cx="20" cy="20" r="4.5" fill="#18191e" />
              <circle cx="34" cy="34" r="4.5" fill="#18191e" />
              <circle cx="48" cy="48" r="4.5" fill="#18191e" />
              <circle cx="42" cy="60" r="4.5" fill="#ef4444" opacity="0" />
              <circle cx="52" cy="20" r="4.2" fill="#ef4444" />
            </g>
          </g>
        )}

        {key === 'trenball' && (
          <g>
            <path d="M90 12 C40 42, 46 116, 114 146 C158 164, 198 118, 196 64 C160 112, 110 120, 90 12 Z" fill="#84cc16" opacity="0.88" />
            <path d="M120 26 C88 72, 102 128, 148 158 C178 138, 194 96, 184 56 Z" fill="#facc15" opacity="0.8" />
            <circle cx="88" cy="108" r="24" fill="#f59e0b" stroke="#fff7ed" strokeWidth="3" />
            <polygon points="75,92 84,102 74,106" fill="#18181b" />
            <polygon points="101,92 92,102 102,106" fill="#18181b" />
            <circle cx="81" cy="112" r="4" fill="#18181b" />
            <circle cx="95" cy="112" r="4" fill="#18181b" />
            <circle cx="152" cy="88" r="28" fill="#ffffff" stroke="#fb923c" strokeWidth="3" />
            <polygon points="132,74 142,60 148,76" fill="#ea580c" />
            <polygon points="172,74 162,60 156,76" fill="#ea580c" />
            <circle cx="143" cy="89" r="3.5" fill="#1c1917" />
            <circle cx="161" cy="89" r="3.5" fill="#1c1917" />
            <circle cx="152" cy="96" r="3" fill="#1c1917" />
          </g>
        )}

        {key === 'mines' && (
          <g>
            {/* Explosion clouds */}
            <circle cx="86" cy="114" r="34" fill="#fb923c" />
            <circle cx="128" cy="106" r="40" fill="#fbbf24" />
            <circle cx="162" cy="118" r="26" fill="#f59e0b" />
            <circle cx="104" cy="86" r="22" fill="#f97316" />
            {/* Bomb */}
            <path d="M126 52 Q132 32 146 34" fill="none" stroke="#f8fafc" strokeWidth="4" strokeLinecap="round" />
            <circle cx="149" cy="34" r="5" fill="#fde047" />
            <circle cx="116" cy="92" r="36" fill="#1c1e26" stroke="#3c404b" strokeWidth="3" />
            <circle cx="102" cy="76" r="8" fill="rgba(255,255,255,0.12)" />
            {/* Skull hint */}
            <circle cx="118" cy="94" r="10" fill="#c084fc" />
            <circle cx="114" cy="92" r="2.2" fill="#1c1e26" />
            <circle cx="122" cy="92" r="2.2" fill="#1c1e26" />
            {/* Purple gem */}
            <polygon points="48,116 74,102 90,126 70,154 44,142" fill="#c084fc" stroke="#f3e8ff" strokeWidth="2" />
            <polygon points="48,116 74,102 70,130" fill="#a855f7" />
            <polygon points="154,144 176,136 184,158 164,166" fill="#facc15" />
          </g>
        )}

        {key === 'ultimate-dice' && (
          <g>
            {/* Multiplier tag */}
            <rect x="116" y="34" width="76" height="44" rx="12" fill="rgba(255,255,255,0.92)" />
            <text x="154" y="62" textAnchor="middle" fill="#4c1d95" fontSize="18" fontWeight="800" fontFamily="Outfit, sans-serif">
              9900×
            </text>
            {/* Floating cube */}
            <polygon points="62,64 78,54 94,64 78,74" fill="#e9d5ff" />
            <polygon points="62,64 78,74 78,94 62,84" fill="#c4b5fd" />
            <polygon points="94,64 78,74 78,94 94,84" fill="#a78bfa" />
            {/* Slider track */}
            <rect x="26" y="106" width="168" height="22" rx="11" fill="rgba(17,19,24,0.35)" stroke="rgba(255,255,255,0.35)" strokeWidth="2" />
            <rect x="30" y="110" width="160" height="14" rx="7" fill="#facc15" />
            <rect x="64" y="110" width="90" height="14" rx="7" fill="#818cf8" />
            <rect x="52" y="99" width="22" height="36" rx="6" fill="#f8fafc" />
            <rect x="146" y="99" width="22" height="36" rx="6" fill="#f8fafc" />
            <rect x="92" y="101" width="36" height="32" rx="10" fill="#f8fafc" />
            <circle cx="102" cy="117" r="2.5" fill="#6366f1" />
            <circle cx="110" cy="117" r="2.5" fill="#6366f1" />
            <circle cx="118" cy="117" r="2.5" fill="#6366f1" />
          </g>
        )}

        {key === 'beauties' && (
          <g>
            {/* Folding fan */}
            <path d="M112 132 L46 66 A92 92 0 0 1 178 66 Z" fill="#facc15" stroke="#fef08a" strokeWidth="2" />
            {Array.from({ length: 7 }).map((_, i) => (
              <line key={i} x1="112" y1="132" x2={60 + i * 17} y2={58 + Math.abs(3 - i) * 3} stroke="#d97706" strokeWidth="1.5" opacity="0.5" />
            ))}
            {/* Pink lotus blossom */}
            <circle cx="88" cy="126" r="22" fill="#f472b6" />
            <circle cx="122" cy="128" r="20" fill="#f9a8d4" />
            <circle cx="105" cy="118" r="18" fill="#fbcfe8" />
            <circle cx="105" cy="124" r="7" fill="#fde047" />
            <circle cx="176" cy="48" r="6" fill="#fce7f3" />
            <circle cx="48" cy="108" r="5" fill="#fce7f3" />
          </g>
        )}

        {key === 'plinko' && (
          <g>
            <polygon points="110,32 42,152 178,152" fill="#1e1b4b" fillOpacity="0.88" stroke="#60a5fa" strokeWidth="5" strokeLinejoin="round" />
            {[0, 1, 2, 3, 4].map((row) =>
              Array.from({ length: row + 2 }).map((_, col) => (
                <circle
                  key={`${row}-${col}`}
                  cx={110 + (col - (row + 1) / 2) * 20}
                  cy={62 + row * 19}
                  r="4"
                  fill="#ffffff"
                />
              )),
            )}
            <circle cx="110" cy="46" r="7" fill="#facc15" />
            {/* Multiplier chips */}
            <g transform="translate(26 98) rotate(-14)">
              <rect width="46" height="24" rx="6" fill="#f97316" />
              <text x="23" y="16" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="800" fontFamily="Outfit, sans-serif">2.1×</text>
            </g>
            <g transform="translate(136 62) rotate(12)">
              <rect width="46" height="24" rx="6" fill="#65a30d" />
              <text x="23" y="16" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="800" fontFamily="Outfit, sans-serif">0.5×</text>
            </g>
            <g transform="translate(128 134) rotate(-8)">
              <rect width="58" height="26" rx="6" fill="#facc15" />
              <text x="29" y="18" textAnchor="middle" fill="#111318" fontSize="12" fontWeight="800" fontFamily="Outfit, sans-serif">420×</text>
            </g>
          </g>
        )}

        {key === 'crash' && (
          <g>
            <path d="M24 152 Q108 138 168 48" fill="none" stroke="#fde047" strokeWidth="8" strokeLinecap="round" />
            <circle cx="168" cy="48" r="14" fill="#fef08a" />
            <polygon points="154,106 176,94 188,118 166,130" fill="#fb923c" opacity="0.85" />
          </g>
        )}

        {key === 'cave' && (
          <g>
            <polygon points="36,158 92,48 148,158" fill="#1e3a8a" />
            <polygon points="104,158 148,68 196,158" fill="#172554" />
            <polygon points="82,158 110,98 138,158" fill="#090d16" />
            <polygon points="102,118 114,96 126,118 114,132" fill="#38bdf8" />
            <polygon points="114,96 126,118 114,132" fill="#7dd3fc" />
            <circle cx="64" cy="64" r="5" fill="#93c5fd" opacity="0.8" />
            <circle cx="168" cy="46" r="4" fill="#bae6fd" opacity="0.7" />
            <polygon points="154,110 166,94 178,110 166,126" fill="#a78bfa" />
          </g>
        )}

        {key === 'wheel' && (
          <g>
            <circle cx="110" cy="96" r="58" fill="#111827" stroke="#facc15" strokeWidth="6" />
            <path d="M110 96 L110 42 A54 54 0 0 1 157 69 Z" fill="#10b981" />
            <path d="M110 96 L157 69 A54 54 0 0 1 157 123 Z" fill="#f59e0b" />
            <path d="M110 96 L157 123 A54 54 0 0 1 110 150 Z" fill="#ef4444" />
            <path d="M110 96 L110 150 A54 54 0 0 1 63 123 Z" fill="#3b82f6" />
            <path d="M110 96 L63 123 A54 54 0 0 1 63 69 Z" fill="#8b5cf6" />
            <path d="M110 96 L63 69 A54 54 0 0 1 110 42 Z" fill="#14b8a6" />
            <circle cx="110" cy="96" r="14" fill="#fef08a" stroke="#111827" strokeWidth="4" />
            <polygon points="110,42 100,20 120,20" fill="#fde047" stroke="#111827" strokeWidth="2" />
          </g>
        )}

        {key === 'sword' && (
          <g>
            <circle cx="110" cy="92" r="56" fill="rgba(255,255,255,0.12)" />
            <g transform="translate(110 94) rotate(-38)">
              <polygon points="0,-64 10,-46 10,16 -10,16 -10,-46" fill="#f8fafc" />
              <polygon points="0,-64 10,-46 10,16 0,16" fill="#cbd5e1" />
              <rect x="-26" y="14" width="52" height="10" rx="5" fill="#fbbf24" />
              <rect x="-6" y="24" width="12" height="28" rx="4" fill="#7c2d12" />
              <circle cx="0" cy="56" r="8" fill="#fde047" />
            </g>
            <polygon points="62,50 68,62 80,68 68,74 62,86 56,74 44,68 56,62" fill="#fde047" />
            <circle cx="164" cy="112" r="5" fill="#fda4af" />
          </g>
        )}

        {key === 'roulette' && (
          <g>
            <circle cx="112" cy="94" r="58" fill="#451a03" stroke="#f59e0b" strokeWidth="6" />
            <circle cx="112" cy="94" r="46" fill="#18181b" />
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
              const a1 = (i * Math.PI) / 4;
              const a2 = ((i + 1) * Math.PI) / 4;
              const x1 = 112 + 44 * Math.cos(a1);
              const y1 = 94 + 44 * Math.sin(a1);
              const x2 = 112 + 44 * Math.cos(a2);
              const y2 = 94 + 44 * Math.sin(a2);
              const fill = i === 0 ? '#16a34a' : i % 2 === 0 ? '#dc2626' : '#27272a';
              return <path key={i} d={`M112 94 L${x1} ${y1} A44 44 0 0 1 ${x2} ${y2} Z`} fill={fill} />;
            })}
            <circle cx="112" cy="94" r="20" fill="#d97706" stroke="#fef08a" strokeWidth="3" />
            <circle cx="112" cy="94" r="7" fill="#fef08a" />
            <circle cx="144" cy="64" r="5.5" fill="#ffffff" />
          </g>
        )}

        {key === 'video-poker' && (
          <g>
            <g transform="translate(56 46) rotate(-14)">
              <rect width="62" height="86" rx="9" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="2" />
              <text x="14" y="24" fill="#ef4444" fontSize="18" fontWeight="900" fontFamily="Outfit, sans-serif">A</text>
              <polygon points="31,42 42,56 31,70 20,56" fill="#ef4444" />
            </g>
            <g transform="translate(106 38) rotate(12)">
              <rect width="62" height="86" rx="9" fill="#f8fafc" stroke="#93c5fd" strokeWidth="2.5" />
              <text x="14" y="24" fill="#0f172a" fontSize="18" fontWeight="900" fontFamily="Outfit, sans-serif">K</text>
              <circle cx="25" cy="54" r="8" fill="#0f172a" />
              <circle cx="37" cy="54" r="8" fill="#0f172a" />
              <polygon points="31,34 45,50 17,50" fill="#0f172a" />
              <rect x="28" y="58" width="6" height="12" fill="#0f172a" />
            </g>
          </g>
        )}

        {key === 'limbo' && (
          <g>
            <path d="M36 142 L94 94 L126 112 L176 40" fill="none" stroke="#fef08a" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
            <polygon points="184,30 160,36 178,56" fill="#fef08a" />
            <circle cx="94" cy="94" r="7" fill="#fb923c" stroke="#fff" strokeWidth="2" />
            <rect x="44" y="34" width="68" height="32" rx="10" fill="rgba(0,0,0,0.35)" stroke="rgba(255,255,255,0.4)" strokeWidth="2" />
            <text x="78" y="56" textAnchor="middle" fill="#fde047" fontSize="16" fontWeight="900" fontFamily="Outfit, sans-serif">100×</text>
          </g>
        )}

        {key === 'keno' && (
          <g>
            {[0, 1, 2].map((r) =>
              [0, 1, 2, 3].map((c) => {
                const hit = (r === 0 && c === 1) || (r === 1 && c === 2) || (r === 2 && c === 0);
                return (
                  <rect
                    key={`${r}-${c}`}
                    x={44 + c * 34}
                    y={40 + r * 34}
                    width="28"
                    height="28"
                    rx="7"
                    fill={hit ? '#fde047' : 'rgba(255,255,255,0.2)'}
                    stroke={hit ? '#fff' : 'rgba(255,255,255,0.25)'}
                    strokeWidth="2"
                  />
                );
              }),
            )}
          </g>
        )}

        {(key === 'blackjack' || key === 'hilo') && (
          <g>
            <g transform="translate(52 44) rotate(-14)">
              <rect width="60" height="84" rx="9" fill="#f8fafc" />
              <text x="14" y="25" fill="#9e1b32" fontSize="19" fontWeight="900" fontFamily="Outfit, sans-serif">{key === 'hilo' ? '2' : 'A'}</text>
              <circle cx="30" cy="52" r="10" fill="#9e1b32" />
            </g>
            <g transform="translate(106 38) rotate(12)">
              <rect width="60" height="84" rx="9" fill={key === 'hilo' ? '#2563eb' : '#111827'} stroke="#2fe382" strokeWidth="3" />
              <polygon points="30,22 48,46 12,46" fill={key === 'hilo' ? '#fde047' : '#2fe382'} />
            </g>
          </g>
        )}

        {key === 'chicken' && (
          <g>
            <rect x="44" y="34" width="132" height="106" rx="16" fill="rgba(0,0,0,0.25)" />
            <circle cx="110" cy="84" r="36" fill="#f8fafc" />
            <polygon points="104,48 112,34 120,48" fill="#ef4444" />
            <polygon points="142,80 156,86 142,92" fill="#f59e0b" />
            <circle cx="122" cy="76" r="4" fill="#111827" />
          </g>
        )}

        {key === 'lines' && (
          <g>
            <rect x="36" y="64" width="148" height="14" rx="7" fill="#ef4444" />
            <rect x="112" y="64" width="72" height="14" rx="7" fill="#2fe382" />
            <rect x="102" y="58" width="24" height="24" rx="4" fill="#2fe382" transform="rotate(45 114 70)" stroke="#fff" strokeWidth="2" />
            <rect x="36" y="106" width="148" height="14" rx="7" fill="#ef4444" />
            <rect x="136" y="106" width="48" height="14" rx="7" fill="#2fe382" />
            <rect x="126" y="100" width="24" height="24" rx="4" fill="#2fe382" transform="rotate(45 138 112)" stroke="#fff" strokeWidth="2" />
          </g>
        )}

        {key === 'snakes' && (
          <g>
            <rect x="52" y="42" width="116" height="96" rx="18" fill="rgba(0,0,0,0.22)" stroke="#2fe382" strokeWidth="4" />
            <rect x="74" y="66" width="32" height="32" rx="7" fill="#f8fafc" />
            <circle cx="90" cy="82" r="4" fill="#111827" />
            <rect x="114" y="76" width="32" height="32" rx="7" fill="#f8fafc" />
            <circle cx="124" cy="86" r="3" fill="#111827" />
            <circle cx="136" cy="98" r="3" fill="#111827" />
          </g>
        )}

        {key === 'slide' && (
          <g>
            <rect x="28" y="48" width="46" height="80" rx="8" fill="#1f2937" stroke="#475569" strokeWidth="2" />
            <rect x="86" y="42" width="52" height="92" rx="10" fill="#7f1d1d" stroke="#f87171" strokeWidth="3" />
            <rect x="150" y="48" width="46" height="80" rx="8" fill="#1f2937" stroke="#475569" strokeWidth="2" />
            <line x1="112" y1="30" x2="112" y2="146" stroke="#fff" strokeWidth="3" />
          </g>
        )}

        {key === 'flip' && (
          <g>
            <circle cx="110" cy="88" r="46" fill="#13171f" stroke="#f2c84b" strokeWidth="8" />
            <polygon points="110,58 134,106 86,106" fill="#e5b842" stroke="#fef08a" strokeWidth="2.5" />
          </g>
        )}

        {key === 'marble-race' && (
          <g>
            <line x1="28" y1="54" x2="192" y2="82" stroke="#cbd5e1" strokeWidth="6" strokeLinecap="round" opacity="0.55" />
            <line x1="192" y1="108" x2="28" y2="136" stroke="#f97316" strokeWidth="6" strokeLinecap="round" opacity="0.7" />
            <circle cx="72" cy="54" r="10" fill="#22c55e" stroke="#fff" strokeWidth="2" />
            <circle cx="122" cy="64" r="10" fill="#38bdf8" stroke="#fff" strokeWidth="2" />
            <circle cx="152" cy="108" r="10" fill="#facc15" stroke="#fff" strokeWidth="2" />
            <circle cx="96" cy="116" r="10" fill="#f472b6" stroke="#fff" strokeWidth="2" />
          </g>
        )}

        {key === 'pump' && (
          <g>
            <ellipse cx="116" cy="76" rx="34" ry="42" fill="#2fe382" stroke="#a7f3d0" strokeWidth="3" />
            <polygon points="108,116 124,116 116,128" fill="#16a34a" />
            <rect x="112" y="128" width="8" height="22" fill="#1e293b" />
          </g>
        )}

        {key === 'blocks' && (
          <g>
            {[0, 1, 2].map((r) =>
              [0, 1, 2, 3].map((c) => (
                <rect
                  key={`${r}-${c}`}
                  x={44 + c * 34}
                  y={36 + r * 28}
                  width="28"
                  height="22"
                  rx="5"
                  fill={(r + c) % 3 === 0 ? '#2fe382' : 'rgba(255,255,255,0.22)'}
                />
              )),
            )}
            <rect x="44" y="130" width="130" height="10" rx="5" fill="#ef4444" />
            <rect x="110" y="130" width="64" height="10" rx="5" fill="#2fe382" />
          </g>
        )}

        {(key === 'hashdice' || key === 'custom') && (
          <g>
            <circle cx="132" cy="84" r="56" fill="rgba(255,255,255,0.12)" />
            <circle cx="132" cy="84" r="34" fill="rgba(255,255,255,0.1)" stroke="rgba(255,255,255,0.35)" strokeWidth="2.5" />
            <polygon points="132,52 158,68 158,100 132,116 106,100 106,68" fill="rgba(0,0,0,0.22)" stroke="#ffffff" strokeOpacity="0.6" strokeWidth="2" />
            <circle cx="132" cy="84" r="8" fill="#ffffff" fillOpacity="0.9" />
          </g>
        )}
      </svg>

      {/* Bottom readability scrim + bold tilted NanoGames display title */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/65 via-black/25 to-transparent" />
      <div className="absolute bottom-3 left-3 right-3">
        {titleLines.map((line, i) => (
          <span
            key={`${line}-${i}`}
            className="block font-display text-lg sm:text-xl font-extrabold italic leading-[0.95] tracking-tight text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
          >
            {line}
          </span>
        ))}
      </div>

      {/* Mounted indicator only when user mounts a game URL */}
      {port.status === 'mounted' && (
        <span className="absolute top-2.5 right-2.5 rounded-md bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-lime-400 backdrop-blur-xs">
          Mounted
        </span>
      )}
    </div>
  );
}
