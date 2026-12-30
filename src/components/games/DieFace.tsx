interface DieFaceProps {
  value: number; // 1..6
  size?: number;
  rolling?: boolean;
}

const PIP_MAP: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
};

export function DieFace({ value, size = 44, rolling = false }: DieFaceProps) {
  const safeVal = Math.max(1, Math.min(6, Math.round(value)));
  const pips = PIP_MAP[safeVal] || PIP_MAP[1];

  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={`drop-shadow-[0_6px_14px_rgba(0,0,0,0.45)] transition-transform ${
        rolling ? 'animate-spin' : ''
      }`}
      aria-label={`Die showing ${safeVal}`}
    >
      <rect
        x="4"
        y="4"
        width="92"
        height="92"
        rx="20"
        fill="#f8fafc"
        stroke="#cbd5e1"
        strokeWidth="4"
      />
      {pips.map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r="9" fill="#182230" />
      ))}
    </svg>
  );
}
