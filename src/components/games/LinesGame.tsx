import { useState } from 'react';
import { Plus, RefreshCw, Trash2 } from 'lucide-react';
import type { GameEngineContext } from '../../sdk/pluginAdapters';
import { evaluateDiceRoll, TARGET_RTP } from '../../utils/gameMath';
import { GameShell, PrimaryBetButton, ProfitReadout } from './GameShell';
import { useAutoBet, type AutoRoundOutcome } from './AutoBetPanel';

interface LineConfig {
  id: string;
  target: number;
  direction: 'over' | 'under';
  lastRoll: number | null;
}

interface LinesGameProps {
  engine: GameEngineContext;
  onBack?: () => void;
}

export function LinesGame({ engine, onBack }: LinesGameProps) {
  const [lines, setLines] = useState<LineConfig[]>([
    { id: 'l1', target: 80, direction: 'over', lastRoll: 33.65 },
    { id: 'l2', target: 77, direction: 'over', lastRoll: 65.61 },
  ]);
  const [betAmount, setBetAmount] = useState(10);
  const [lastMult, setLastMult] = useState<number>(0);
  const [wins, setWins] = useState(0);
  const [losses, setLosses] = useState(0);
  const [net, setNet] = useState(0);
  const [error, setError] = useState('');

  // Combined probability assuming independent lines
  const combinedProb = lines.reduce((acc, l) => {
    const p = (l.direction === 'over' ? 100 - l.target : l.target) / 100;
    return acc * Math.max(0.01, p);
  }, 1);
  const totalMult = Number((TARGET_RTP / Math.max(0.0001, combinedProb)).toFixed(2));
  const profitOnWin = Number((betAmount * Math.max(0, totalMult - 1)).toFixed(4));

  const addLine = () => {
    if (lines.length >= 4) return;
    setLines((prev) => [
      ...prev,
      { id: `l-${Date.now()}`, target: 50, direction: 'over', lastRoll: null },
    ]);
  };

  const runBet = async (isTurbo = false): Promise<AutoRoundOutcome> => {
    setError('');
    if (betAmount <= 0 || betAmount > engine.balance) {
      setError('Invalid bet amount');
      return { ok: false };
    }

    const { floats, hmacHex, nonce } = await engine.fairness.rollFloats(lines.length, 'lines');
    const updated = lines.map((line, idx) => ({
      ...line,
      lastRoll: Number(((floats[idx] ?? 0) * 100).toFixed(2)),
    }));
    const allWon = updated.every((l) => evaluateDiceRoll(l.lastRoll ?? 0, l.target, l.direction));
    const payout = allWon ? Number((betAmount * totalMult).toFixed(6)) : 0;

    if (!isTurbo) {
      await new Promise((r) => setTimeout(r, 180));
    }

    const res = await engine.settleAndLog({
      gameId: 'lines',
      label: `Lines (${lines.length} sliders) ${allWon ? `HIT ${totalMult}×` : 'MISS'}`,
      wagerAmount: betAmount,
      payoutAmount: payout,
      multiplier: allWon ? totalMult : 0,
      floatValue: floats[0] ?? 0,
      hmacHex,
      nonce,
    });

    if (!res.ok) {
      setError(res.error || 'Bet rejected');
      return { ok: false };
    }

    const delta = payout - betAmount;
    setLines(updated);
    setLastMult(allWon ? totalMult : 0);
    if (allWon) setWins((w) => w + 1);
    else setLosses((l) => l + 1);
    setNet((n) => n + delta);
    return { ok: true, won: allWon, profitDelta: delta };
  };

  const auto = useAutoBet({
    baseBet: betAmount,
    balance: engine.balance,
    onChangeBet: setBetAmount,
    sessionProfit: net,
    runRound: (isTurbo) => runBet(isTurbo),
    delayMs: { normal: 440, turbo: 110 },
    onError: setError,
  });

  return (
    <GameShell
      title="Lines"
      gameId="lines"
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
        <div className="w-full max-w-xl space-y-6">
          {/* Multiplier Banner + Add Line button */}
          <div className="flex flex-col items-center">
            <div className="relative flex items-center gap-3">
              <div
                className={`rounded-2xl px-10 py-3 font-display text-3xl sm:text-4xl font-black tabular-nums shadow-lg ${
                  lastMult > 0 ? 'bg-[#2fe382] text-[#091c12]' : 'bg-[#ea5252] text-white'
                }`}
              >
                {lastMult.toFixed(2)}×
              </div>
              {lines.length < 4 && (
                <button
                  type="button"
                  onClick={addLine}
                  aria-label="Add slider line"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-[#2a3447] text-white hover:bg-[#38465e] transition-colors"
                >
                  <Plus className="h-5 w-5" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() =>
                setLines((prev) =>
                  prev.map((l) => ({
                    ...l,
                    direction: l.direction === 'over' ? 'under' : 'over',
                  })),
                )
              }
              aria-label="Flip all lines"
              className="mt-2.5 flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-[#2a3447] text-white hover:bg-[#3b4a64] transition-colors"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Stacked slider tracks */}
          <div className="space-y-7 pt-2">
            {lines.map((line) => {
              const hit = line.lastRoll !== null && evaluateDiceRoll(line.lastRoll, line.target, line.direction);
              return (
                <div key={line.id} className="relative pt-6">
                  {line.lastRoll !== null && (
                    <span
                      className={`absolute top-0 -translate-x-1/2 rounded-md px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums transition-all duration-300 ${
                        hit ? 'bg-[#193b2a] text-[#2fe382]' : 'bg-[#3b1c22] text-rose-400'
                      }`}
                      style={{ left: `${Math.max(6, Math.min(94, line.lastRoll))}%` }}
                    >
                      {line.lastRoll.toFixed(2)}
                    </span>
                  )}

                  <div className="flex items-center gap-2">
                    <div className="relative flex-1 rounded-full bg-[#242e40] p-2 border border-white/10">
                      <div className="relative h-2 w-full overflow-hidden rounded-full bg-[#e14b4b]">
                        <div
                          className="absolute inset-y-0 bg-white/95"
                          style={
                            line.direction === 'over'
                              ? { left: 0, width: `${line.target}%` }
                              : { right: 0, width: `${100 - line.target}%` }
                          }
                        />
                        <div
                          className="absolute inset-y-0 bg-[#2fe382]"
                          style={
                            line.direction === 'over'
                              ? { right: 0, width: `${100 - line.target}%` }
                              : { left: 0, width: `${line.target}%` }
                          }
                        />
                      </div>
                      <div
                        className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-5 w-5 rotate-45 rounded-xs bg-[#2fe382] border-2 border-[#a7f3d0]"
                        style={{ left: `calc(8px + ${line.target}% * (100% - 16px) / 100%)` }}
                      />
                      <input
                        type="range"
                        min="5"
                        max="95"
                        value={line.target}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setLines((prev) => prev.map((l) => (l.id === line.id ? { ...l, target: val } : l)));
                        }}
                        aria-label={`Target line ${line.id}`}
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      />
                    </div>
                    {lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setLines((prev) => prev.filter((l) => l.id !== line.id))}
                        aria-label="Remove line"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="mt-1 flex justify-end pr-8 font-mono text-[11px] font-bold text-slate-400 tabular-nums">
                    {line.direction === 'over' ? '>' : '<'} {line.target}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      }
      controls={
        <>
          <PrimaryBetButton
            label={auto.autoRunning ? 'Stop Auto' : auto.mode === 'auto' ? 'Start Auto' : `Bet (${totalMult.toFixed(2)}×)`}
            onClick={() => (auto.mode === 'auto' ? auto.toggleAuto() : void runBet(auto.turbo))}
          />
          {error && <p className="text-xs text-rose-400 font-medium">{error}</p>}
          <ProfitReadout label="Profit on Win" value={profitOnWin} currency={engine.currency} />
        </>
      }
    />
  );
}
