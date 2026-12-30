import { useEffect, useMemo, useRef, useState } from 'react';
import type { GameEngineContext } from '../../sdk/pluginAdapters';
import {
  derivePlinkoPath,
  getPlinkoMultipliers,
  type RiskLevel,
} from '../../utils/gameMath';
import { GameShell, PrimaryBetButton } from './GameShell';
import { useAutoBet, type AutoRoundOutcome } from './AutoBetPanel';

interface PlinkoBall {
  id: number;
  path: Array<0 | 1>;
  bucket: number;
  progress: number; // 0..rows
  mult: number;
}

interface PlinkoGameProps {
  engine: GameEngineContext;
  onBack?: () => void;
}

export function PlinkoGame({ engine, onBack }: PlinkoGameProps) {
  const [betAmount, setBetAmount] = useState(10);
  const [risk, setRisk] = useState<RiskLevel>('high');
  const [rows, setRows] = useState(16);
  const [lastBucket, setLastBucket] = useState<number | null>(null);
  const [wins, setWins] = useState(0);
  const [losses, setLosses] = useState(0);
  const [net, setNet] = useState(0);
  const [error, setError] = useState('');
  const [renderTick, setRenderTick] = useState(0);

  const ballsRef = useRef<PlinkoBall[]>([]);
  const ballIdRef = useRef(1);
  const rafRef = useRef<number | null>(null);
  const turboRef = useRef(false);

  const multipliers = useMemo(() => getPlinkoMultipliers(rows, risk), [rows, risk]);

  useEffect(() => {
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (ballsRef.current.length > 0) {
        const speed = turboRef.current ? 24 : 7.5;
        ballsRef.current = ballsRef.current
          .map((b) => ({ ...b, progress: b.progress + dt * speed }))
          .filter((b) => b.progress <= rows + 0.6);
        setRenderTick((t) => (t + 1) % 100000);
      }
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [rows]);

  const dropBall = async (): Promise<AutoRoundOutcome> => {
    setError('');
    if (betAmount <= 0 || betAmount > engine.balance) {
      setError('Invalid bet amount');
      return { ok: false };
    }

    const { floats, hmacHex, nonce } = await engine.fairness.rollFloats(rows, 'plinko');
    const { path, bucketIndex } = derivePlinkoPath(floats, rows);
    const mult = multipliers[bucketIndex] ?? 0.2;
    const payout = Number((betAmount * mult).toFixed(6));

    const res = await engine.settleAndLog({
      gameId: 'plinko',
      label: `Plinko (${rows}r ${risk}) → ${mult}×`,
      wagerAmount: betAmount,
      payoutAmount: payout,
      multiplier: mult,
      floatValue: floats[0] ?? 0,
      hmacHex,
      nonce,
    });

    if (!res.ok) {
      setError(res.error || 'Bet rejected');
      return { ok: false };
    }

    ballsRef.current.push({
      id: ballIdRef.current++,
      path,
      bucket: bucketIndex,
      progress: 0,
      mult,
    });
    const delta = payout - betAmount;
    setLastBucket(bucketIndex);
    if (mult >= 1) setWins((w) => w + 1);
    else setLosses((l) => l + 1);
    setNet((n) => n + delta);
    return { ok: true, won: mult >= 1, profitDelta: delta };
  };

  const auto = useAutoBet({
    baseBet: betAmount,
    balance: engine.balance,
    onChangeBet: setBetAmount,
    sessionProfit: net,
    runRound: () => dropBall(),
    delayMs: { normal: 360, turbo: 110 },
    onError: setError,
  });
  turboRef.current = auto.turbo;

  // Board geometry in viewBox 420 x 340
  const boardW = 420;
  const boardH = 300;
  const topY = 20;
  const bottomY = boardH - 8;
  const rowSpacing = (bottomY - topY) / rows;
  const colSpacing = (boardW - 36) / (rows + 2);

  const getBallPos = (ball: PlinkoBall) => {
    const r = Math.min(rows, Math.floor(ball.progress));
    const frac = Math.min(1, ball.progress - r);
    let xIdx = 0;
    for (let i = 0; i < r; i += 1) xIdx += ball.path[i];
    const nextDir = ball.path[r] ?? 0;
    const curX = boardW / 2 + (xIdx - r / 2) * colSpacing;
    const nextX = boardW / 2 + (xIdx + nextDir - (r + 1) / 2) * colSpacing;
    const curY = topY + r * rowSpacing;
    const nextY = topY + (r + 1) * rowSpacing;
    const bounce = Math.sin(frac * Math.PI) * 5;
    return {
      x: curX + (nextX - curX) * frac,
      y: curY + (nextY - curY) * frac - bounce,
    };
  };

  const bucketColor = (idx: number) => {
    const dist = Math.abs(idx - rows / 2) / (rows / 2);
    if (dist > 0.78) return '#f472b6';
    if (dist > 0.45) return '#e879f9';
    return '#c084fc';
  };

  return (
    <GameShell
      title="Plinko"
      gameId="plinko"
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
        <div className="w-full max-w-[460px] flex flex-col items-center gap-1" data-tick={renderTick}>
          <svg viewBox={`0 0 ${boardW} ${boardH}`} className="w-full h-auto overflow-visible">
            {/* Triangular peg pyramid */}
            {Array.from({ length: rows }, (_, row) => {
              const pegs = row + 3;
              const y = topY + row * rowSpacing;
              return Array.from({ length: pegs }, (_, col) => {
                const x = boardW / 2 + (col - (pegs - 1) / 2) * colSpacing;
                return (
                  <circle
                    key={`${row}-${col}`}
                    cx={x}
                    cy={y}
                    r={rows > 12 ? 2.5 : 3.4}
                    fill="#f1f5f9"
                    opacity="0.92"
                  />
                );
              });
            })}

            {/* Animated falling balls */}
            {ballsRef.current.map((ball) => {
              const pos = getBallPos(ball);
              return (
                <circle
                  key={ball.id}
                  cx={pos.x}
                  cy={pos.y}
                  r={rows > 12 ? 4.8 : 6}
                  fill="#facc15"
                  stroke="#fef08a"
                  strokeWidth="1.5"
                />
              );
            })}
          </svg>

          {/* Multiplier buckets matching pink/purple gradient row */}
          <div className="flex w-full items-center gap-[2px] px-1">
            {multipliers.map((m, idx) => (
              <div
                key={idx}
                className={`flex-1 rounded-sm py-1 text-center font-mono text-[8px] sm:text-[9px] font-extrabold text-[#14171f] tabular-nums transition-transform ${
                  lastBucket === idx ? '-translate-y-1 ring-2 ring-white' : ''
                }`}
                style={{ backgroundColor: bucketColor(idx) }}
              >
                {m >= 1000 ? '1k×' : `${m}×`}
              </div>
            ))}
          </div>
        </div>
      }
      controls={
        <>
          <PrimaryBetButton
            label={auto.autoRunning ? 'Stop Auto' : auto.mode === 'auto' ? 'Start Auto' : 'Bet'}
            onClick={() => (auto.mode === 'auto' ? auto.toggleAuto() : void dropBall())}
          />
          {error && <p className="text-xs text-rose-400 font-medium">{error}</p>}
          <label className="space-y-1">
            <span className="text-xs text-slate-400 font-medium">Risk</span>
            <select
              value={risk}
              onChange={(e) => setRisk(e.target.value as RiskLevel)}
              className="w-full rounded-xl border border-white/10 bg-[#121822] px-3 py-2.5 text-sm font-semibold text-white"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs text-slate-400 font-medium">Rows</span>
            <select
              value={rows}
              onChange={(e) => {
                setRows(Number(e.target.value));
                setLastBucket(null);
              }}
              className="w-full rounded-xl border border-white/10 bg-[#121822] px-3 py-2.5 text-sm font-semibold text-white"
            >
              {[8, 10, 12, 14, 16].map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </label>
        </>
      }
    />
  );
}
