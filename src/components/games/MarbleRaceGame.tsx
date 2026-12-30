import { useEffect, useRef, useState } from 'react';
import type { GameEngineContext } from '../../sdk/pluginAdapters';
import {
  MARBLE_COLORS,
  MARBLE_ODDS,
  evaluateMarbleRaceBet,
  type MarbleBetMode,
} from '../../utils/gameMath';
import { GameShell, PrimaryBetButton } from './GameShell';
import { useAutoBet, type AutoRoundOutcome } from './AutoBetPanel';

interface MarblePos {
  id: string;
  hex: string;
  progress: number; // 0..100
  speed: number;
  lane: number;
}

interface MarbleRaceGameProps {
  engine: GameEngineContext;
  onBack?: () => void;
}

export function MarbleRaceGame({ engine, onBack }: MarbleRaceGameProps) {
  const [betAmount, setBetAmount] = useState(10);
  const [mode, setMode] = useState<MarbleBetMode>('winner');
  const [chosenId, setChosenId] = useState<string>('green');
  const [racing, setRacing] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [ranking, setRanking] = useState<string[]>([]);
  const [marbles, setMarbles] = useState<MarblePos[]>(
    MARBLE_COLORS.map((c, idx) => ({ id: c.id, hex: c.hex, progress: 8 + idx * 3, speed: 0, lane: idx })),
  );
  const [wins, setWins] = useState(0);
  const [losses, setLosses] = useState(0);
  const [net, setNet] = useState(0);
  const [error, setError] = useState('');
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const odds = MARBLE_ODDS[mode];
  const payoutIfWon = Number((betAmount * odds).toFixed(4));

  const startRace = async (isTurbo = false): Promise<AutoRoundOutcome> => {
    if (racing) return { ok: false };
    setError('');
    if (betAmount <= 0 || betAmount > engine.balance) {
      setError('Invalid bet amount');
      return { ok: false };
    }

    setRacing(true);
    setRanking([]);
    setElapsed(0);
    const { floats, hmacHex, nonce } = await engine.fairness.rollFloats(MARBLE_COLORS.length, 'marble');

    // Deterministic finishing order derived from fairness floats
    const order = MARBLE_COLORS.map((c, i) => ({ id: c.id, hex: c.hex, score: floats[i] ?? 0, lane: i }))
      .sort((a, b) => b.score - a.score);
    const finalRanking = order.map((o) => o.id);

    const startTime = performance.now();
    const duration = isTurbo ? 300 : 2600;

    await new Promise<void>((resolve) => {
      const tick = (now: number) => {
        const t = Math.min(1, (now - startTime) / duration);
        setElapsed(Number(((now - startTime) / 1000).toFixed(2)));

        setMarbles(
          MARBLE_COLORS.map((c, idx) => {
            const rankIdx = finalRanking.indexOf(c.id);
            const targetFinish = 94 - rankIdx * 5;
            const wobble = Math.sin(t * 14 + idx * 1.9) * 3.5 * (1 - t);
            return {
              id: c.id,
              hex: c.hex,
              lane: idx,
              speed: 1,
              progress: Math.min(98, 4 + targetFinish * Math.pow(t, 1.05) + wobble),
            };
          }),
        );

        if (t < 1) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          resolve();
        }
      };
      rafRef.current = requestAnimationFrame(tick);
    });

    const won = evaluateMarbleRaceBet(mode, chosenId, finalRanking);
    const payout = won ? Number((betAmount * odds).toFixed(6)) : 0;

    const res = await engine.settleAndLog({
      gameId: 'marble-race',
      label: `Marble Race (${mode}, ${chosenId}) → 1st: ${finalRanking[0]}`,
      wagerAmount: betAmount,
      payoutAmount: payout,
      multiplier: won ? odds : 0,
      floatValue: floats[0] ?? 0,
      hmacHex,
      nonce,
    });
    setRacing(false);

    if (!res.ok) {
      setError(res.error || 'Bet rejected');
      return { ok: false };
    }

    const delta = payout - betAmount;
    setRanking(finalRanking);
    if (won) setWins((w) => w + 1);
    else setLosses((l) => l + 1);
    setNet((n) => n + delta);
    return { ok: true, won, profitDelta: delta };
  };

  const auto = useAutoBet({
    baseBet: betAmount,
    balance: engine.balance,
    onChangeBet: setBetAmount,
    sessionProfit: net,
    runRound: (isTurbo) => startRace(isTurbo),
    delayMs: { normal: 460, turbo: 120 },
    onError: setError,
  });

  // Compute marble SVG coordinates along zigzag ramp track
  const marbleCoord = (m: MarblePos) => {
    const p = m.progress; // 0..100
    if (p < 33) {
      const f = p / 33;
      return { x: 40 + f * 310, y: 26 + f * 52 + (m.lane - 2.5) * 3 };
    }
    if (p < 66) {
      const f = (p - 33) / 33;
      return { x: 350 - f * 310, y: 112 + f * 50 + (m.lane - 2.5) * 3 };
    }
    const f = (p - 66) / 34;
    return { x: 40 + f * 320, y: 196 + f * 48 + (m.lane - 2.5) * 3 };
  };

  return (
    <GameShell
      title="Marble Race"
      gameId="marble-race"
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
        <div className="relative w-full max-w-lg space-y-3">
          <div className="relative rounded-2xl bg-[#111722] border border-white/10 overflow-hidden p-2">
            <span className="absolute top-2.5 left-3 z-10 rounded-full bg-[#1e2736] px-2.5 py-0.5 font-mono text-xs font-bold text-[#2fe382] tabular-nums">
              {elapsed.toFixed(2)}s
            </span>

            <svg viewBox="0 0 400 270" className="w-full h-auto">
              {/* Inclined Ramps matching screenshot */}
              <line x1="20" y1="38" x2="365" y2="92" stroke="#334155" strokeWidth="10" strokeLinecap="round" />
              <line x1="365" y1="122" x2="22" y2="176" stroke="#334155" strokeWidth="10" strokeLinecap="round" />
              <line x1="22" y1="208" x2="375" y2="256" stroke="#e06b42" strokeWidth="8" strokeLinecap="round" />

              {/* Finish flag line */}
              <line x1="362" y1="222" x2="362" y2="258" stroke="#facc15" strokeWidth="3" strokeDasharray="4 4" />

              {/* Racing Marbles */}
              {marbles.map((m) => {
                const pos = marbleCoord(m);
                return (
                  <g key={m.id} transform={`translate(${pos.x} ${pos.y})`}>
                    <circle r="8.5" fill={m.hex} stroke="#fff" strokeWidth={chosenId === m.id ? 2.5 : 1} />
                    <circle cx="-2.5" cy="-2.5" r="2.5" fill="#fff" opacity="0.65" />
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Mode tabs */}
          <div className="grid grid-cols-4 gap-1.5">
            {([
              ['winner', 'Winner', MARBLE_ODDS.winner],
              ['top2', 'Top 2', MARBLE_ODDS.top2],
              ['podium', 'Podium', MARBLE_ODDS.podium],
              ['last', 'Last', MARBLE_ODDS.last],
            ] as Array<[MarbleBetMode, string, number]>).map(([id, label, m]) => (
              <button
                key={id}
                type="button"
                onClick={() => setMode(id)}
                className={`rounded-xl py-2 px-1 text-center border transition-colors ${
                  mode === id
                    ? 'bg-[#2a3447] border-[#2fe382]/60 text-white'
                    : 'bg-[#1d2534] border-white/5 text-slate-300'
                }`}
              >
                <div className="text-[11px] font-bold">{label}</div>
                <div className="font-mono text-[10px] text-[#2fe382] tabular-nums">{m.toFixed(2)}×</div>
              </button>
            ))}
          </div>

          {ranking.length > 0 && (
            <div className="flex items-center justify-center gap-2 text-xs text-slate-300">
              <span>Finish:</span>
              {ranking.slice(0, 3).map((id, i) => {
                const c = MARBLE_COLORS.find((x) => x.id === id);
                return (
                  <span key={id} className="inline-flex items-center gap-1 rounded-full bg-[#1d2534] px-2 py-0.5 font-semibold">
                    <span>{i + 1}.</span>
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c?.hex }} />
                    {c?.name}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      }
      controls={
        <>
          <PrimaryBetButton
            label={auto.autoRunning ? 'Stop Auto' : auto.mode === 'auto' ? 'Start Auto' : racing ? 'Racing...' : 'Start Race'}
            disabled={auto.mode === 'manual' && racing}
            onClick={() => (auto.mode === 'auto' ? auto.toggleAuto() : void startRace(auto.turbo))}
          />
          {error && <p className="text-xs text-rose-400 font-medium">{error}</p>}
          <label className="space-y-1">
            <span className="text-xs text-slate-400 font-medium">Marble</span>
            <select
              disabled={racing}
              value={chosenId}
              onChange={(e) => setChosenId(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#121822] px-3 py-2.5 text-sm font-semibold text-white"
            >
              {MARBLE_COLORS.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
          <div className="flex items-center justify-between text-xs px-1">
            <span className="text-slate-400">Payout if Won:</span>
            <span className="font-mono font-bold text-[#2fe382] tabular-nums">
              {payoutIfWon.toFixed(2)} {engine.currency}
            </span>
          </div>
        </>
      }
    />
  );
}
