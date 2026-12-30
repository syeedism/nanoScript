import { useMemo, useState } from 'react';
import type { GameEngineContext } from '../../sdk/pluginAdapters';
import { getWheelSegments, type RiskLevel } from '../../utils/gameMath';
import { GameShell, PrimaryBetButton } from './GameShell';
import { useAutoBet, type AutoRoundOutcome } from './AutoBetPanel';

interface WheelGameProps {
  engine: GameEngineContext;
  onBack?: () => void;
}

export function WheelGame({ engine, onBack }: WheelGameProps) {
  const [betAmount, setBetAmount] = useState(10);
  const [risk, setRisk] = useState<RiskLevel>('medium');
  const [segmentsCount, setSegmentsCount] = useState(10);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [lastMult, setLastMult] = useState<number | null>(null);
  const [wins, setWins] = useState(0);
  const [losses, setLosses] = useState(0);
  const [net, setNet] = useState(0);
  const [error, setError] = useState('');

  const segments = useMemo(() => getWheelSegments(segmentsCount, risk), [segmentsCount, risk]);
  const uniqueMults = useMemo(
    () => Array.from(new Set(segments.map((s) => s.multiplier))).sort((a, b) => a - b),
    [segments],
  );

  const conicGradient = useMemo(() => {
    const step = 360 / segments.length;
    return `conic-gradient(${segments
      .map((s, i) => `${s.color} ${i * step}deg ${(i + 1) * step}deg`)
      .join(', ')})`;
  }, [segments]);

  const spin = async (isTurbo = false): Promise<AutoRoundOutcome> => {
    if (spinning) return { ok: false };
    setError('');
    if (betAmount <= 0 || betAmount > engine.balance) {
      setError('Invalid bet amount');
      return { ok: false };
    }

    setSpinning(true);
    const { float, hmacHex, nonce } = await engine.fairness.rollFloat('wheel');
    const winIdx = Math.floor(float * segments.length) % segments.length;
    const step = 360 / segments.length;
    const targetAngle = 360 - (winIdx * step + step / 2);
    const extraTurns = isTurbo ? 360 : 360 * 5;
    const nextRot = rotation + extraTurns + ((targetAngle - (rotation % 360)) + 360) % 360;
    setRotation(nextRot);

    await new Promise((r) => setTimeout(r, isTurbo ? 260 : 1750));
    const landed = segments[winIdx];
    const payout = Number((betAmount * landed.multiplier).toFixed(6));

    const res = await engine.settleAndLog({
      gameId: 'wheel',
      label: `Wheel (${risk}, ${segmentsCount}) → ${landed.multiplier.toFixed(2)}×`,
      wagerAmount: betAmount,
      payoutAmount: payout,
      multiplier: landed.multiplier,
      floatValue: float,
      hmacHex,
      nonce,
    });
    setSpinning(false);

    if (!res.ok) {
      setError(res.error || 'Bet rejected');
      return { ok: false };
    }

    const delta = payout - betAmount;
    setLastMult(landed.multiplier);
    if (landed.multiplier > 0) setWins((w) => w + 1);
    else setLosses((l) => l + 1);
    setNet((n) => n + delta);
    return { ok: true, won: landed.multiplier >= 1, profitDelta: delta };
  };

  const auto = useAutoBet({
    baseBet: betAmount,
    balance: engine.balance,
    onChangeBet: setBetAmount,
    sessionProfit: net,
    runRound: (isTurbo) => spin(isTurbo),
    delayMs: { normal: 420, turbo: 120 },
    onError: setError,
  });

  return (
    <GameShell
      title="Wheel"
      gameId="wheel"
      engine={engine}
      betAmount={betAmount}
      onChangeBet={setBetAmount}
      mode={auto.mode}
      onModeChange={auto.setMode}
      turbo={auto.turbo}
      onToggleTurbo={auto.toggleTurbo}
      autoPanel={auto.panel}
      sessionWins={wins}
      sessionLosses={losses}
      sessionProfit={net}
      onBack={onBack}
      stage={
        <div className="w-full max-w-md flex flex-col items-center gap-6">
          <div className="relative h-64 w-64 sm:h-72 sm:w-72 flex items-center justify-center">
            {/* Pointer arrow */}
            <div className="absolute -top-2 z-20 h-0 w-0 border-l-[14px] border-r-[14px] border-t-[24px] border-l-transparent border-r-transparent border-t-[#2fe382] drop-shadow-[0_4px_12px_rgba(47,227,130,0.65)]" />

            {/* Spinning hollow ring */}
            <div
              className="relative h-full w-full rounded-full shadow-[0_0_40px_rgba(0,0,0,0.5)]"
              style={{
                background: conicGradient,
                transform: `rotate(${rotation}deg)`,
                transition: spinning
                  ? `transform ${auto.turbo ? '0.22s' : '1.7s'} cubic-bezier(0.16, 1, 0.3, 1)`
                  : 'none',
              }}
            >
              <div className="absolute inset-[14px] rounded-full bg-[#19212e] border border-white/10 shadow-inner flex items-center justify-center" />
            </div>

            {lastMult !== null && !spinning && (
              <div className="pointer-events-none absolute z-10 text-center anim-pop-in">
                <div className={`font-display text-4xl font-black tabular-nums ${lastMult > 0 ? 'text-[#2fe382]' : 'text-slate-400'}`}>
                  {lastMult.toFixed(2)}×
                </div>
              </div>
            )}
          </div>

          {/* Multiplier legend chips */}
          <div className="flex flex-wrap justify-center gap-2">
            {uniqueMults.map((m) => {
              const color = segments.find((s) => s.multiplier === m)?.color || '#4b5563';
              return (
                <div
                  key={m}
                  className="rounded-lg bg-[#242e40] px-3 py-1.5 font-mono text-xs font-bold text-white border-b-[3px] tabular-nums"
                  style={{ borderBottomColor: color }}
                >
                  {m.toFixed(2)}×
                </div>
              );
            })}
          </div>
        </div>
      }
      controls={
        <>
          <PrimaryBetButton
            label={auto.autoRunning ? 'Stop Auto' : auto.mode === 'auto' ? 'Start Auto' : spinning ? 'Spinning...' : 'Bet'}
            disabled={auto.mode === 'manual' && spinning}
            onClick={() => (auto.mode === 'auto' ? auto.toggleAuto() : void spin(auto.turbo))}
          />
          {error && <p className="text-xs text-rose-400 font-medium">{error}</p>}
          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="text-xs text-slate-400 font-medium">Risk</span>
              <select
                value={risk}
                onChange={(e) => setRisk(e.target.value as RiskLevel)}
                className="w-full rounded-xl border border-white/10 bg-[#121822] px-3 py-2.5 text-sm font-semibold text-white focus:outline-none"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-400 font-medium">Segments</span>
              <select
                value={segmentsCount}
                onChange={(e) => setSegmentsCount(Number(e.target.value))}
                className="w-full rounded-xl border border-white/10 bg-[#121822] px-3 py-2.5 text-sm font-semibold text-white focus:outline-none"
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={30}>30</option>
                <option value={40}>40</option>
                <option value={50}>50</option>
              </select>
            </label>
          </div>
        </>
      }
    />
  );
}
