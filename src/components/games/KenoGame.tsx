import { useMemo, useState } from 'react';
import type { GameEngineContext } from '../../sdk/pluginAdapters';
import {
  drawKenoNumbers,
  getKenoPayoutTable,
  type RiskLevel,
} from '../../utils/gameMath';
import { GameShell, PrimaryBetButton } from './GameShell';
import { useAutoBet, type AutoRoundOutcome } from './AutoBetPanel';

interface KenoGameProps {
  engine: GameEngineContext;
  onBack?: () => void;
}

export function KenoGame({ engine, onBack }: KenoGameProps) {
  const [betAmount, setBetAmount] = useState(10);
  const [boardSize, setBoardSize] = useState(50);
  const [risk, setRisk] = useState<'classic' | RiskLevel>('classic');
  const [selected, setSelected] = useState<number[]>([2, 8, 12, 13, 17, 24, 25, 26, 28]);
  const [drawn, setDrawn] = useState<number[]>([]);
  const [drawing, setDrawing] = useState(false);
  const [wins, setWins] = useState(0);
  const [losses, setLosses] = useState(0);
  const [net, setNet] = useState(0);
  const [error, setError] = useState('');

  const payoutTable = useMemo(
    () => getKenoPayoutTable(selected.length || 1, risk, boardSize),
    [selected.length, risk, boardSize],
  );
  const hits = useMemo(() => selected.filter((n) => drawn.includes(n)).length, [selected, drawn]);

  const toggleNumber = (n: number) => {
    if (drawing) return;
    setSelected((prev) => {
      if (prev.includes(n)) return prev.filter((x) => x !== n);
      if (prev.length >= 10) return prev;
      return [...prev, n];
    });
  };

  const autoPickList = () => {
    const pool = Array.from({ length: boardSize }, (_, i) => i + 1);
    const count = 9;
    const picks: number[] = [];
    for (let i = 0; i < count; i += 1) {
      const idx = Math.floor(Math.random() * pool.length);
      picks.push(pool[idx]);
      pool.splice(idx, 1);
    }
    return picks.sort((a, b) => a - b);
  };

  const autoPick = () => {
    if (drawing) return;
    setSelected(autoPickList());
    setDrawn([]);
  };

  const play = async (isTurbo = false, isAuto = false): Promise<AutoRoundOutcome> => {
    if (drawing) return { ok: false };
    setError('');
    let activePicks = selected;
    if (activePicks.length === 0) {
      if (isAuto) {
        activePicks = autoPickList();
        setSelected(activePicks);
      } else {
        setError('Pick at least 1 number');
        return { ok: false };
      }
    }
    if (betAmount <= 0 || betAmount > engine.balance) {
      setError('Invalid bet amount');
      return { ok: false };
    }

    setDrawing(true);
    setDrawn([]);
    const { floats, hmacHex, nonce } = await engine.fairness.rollFloats(10, 'keno');
    const result = drawKenoNumbers(floats, boardSize, 10);

    if (isTurbo) {
      setDrawn(result);
    } else {
      for (let i = 0; i < result.length; i += 1) {
        setDrawn(result.slice(0, i + 1));
        await new Promise((r) => setTimeout(r, 45));
      }
    }

    const activeTable = getKenoPayoutTable(activePicks.length, risk, boardSize);
    const hitCount = activePicks.filter((n) => result.includes(n)).length;
    const mult = activeTable[hitCount] ?? 0;
    const payout = Number((betAmount * mult).toFixed(6));

    const res = await engine.settleAndLog({
      gameId: 'keno',
      label: `Keno ${hitCount}/${activePicks.length} hits (${mult}×)`,
      wagerAmount: betAmount,
      payoutAmount: payout,
      multiplier: mult,
      floatValue: floats[0] ?? 0,
      hmacHex,
      nonce,
    });
    setDrawing(false);

    if (!res.ok) {
      setError(res.error || 'Bet rejected');
      return { ok: false };
    }

    const delta = payout - betAmount;
    if (mult > 0) setWins((w) => w + 1);
    else setLosses((l) => l + 1);
    setNet((n) => n + delta);
    return { ok: true, won: mult >= 1, profitDelta: delta };
  };

  const auto = useAutoBet({
    baseBet: betAmount,
    balance: engine.balance,
    onChangeBet: setBetAmount,
    sessionProfit: net,
    runRound: (isTurbo) => play(isTurbo, true),
    delayMs: { normal: 460, turbo: 110 },
    onError: setError,
  });

  return (
    <GameShell
      title="Keno"
      gameId="keno"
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
        <div className="w-full max-w-[460px] space-y-3">
          <div className="grid grid-cols-10 gap-1.5">
            {Array.from({ length: boardSize }, (_, i) => {
              const n = i + 1;
              const isPicked = selected.includes(n);
              const isDrawn = drawn.includes(n);
              const isHit = isPicked && isDrawn;

              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => toggleNumber(n)}
                  className={`aspect-square rounded-lg font-mono text-xs font-bold transition-all tabular-nums ${
                    isHit
                      ? 'bg-[#facc15] text-[#111318] scale-105 ring-2 ring-[#2fe382] anim-pop-in'
                      : isPicked
                        ? 'bg-[#2fe382] text-[#091c12]'
                        : isDrawn
                          ? 'bg-[#3c2330] text-rose-300 border border-rose-500/40'
                          : 'bg-[#263042] text-slate-200 hover:bg-[#323f56]'
                  }`}
                >
                  {n}
                </button>
              );
            })}
          </div>

          {/* Payout multiplier strip */}
          <div className="space-y-1">
            <div className="grid grid-flow-col auto-cols-fr gap-1 overflow-x-auto">
              {payoutTable.map((m, h) => (
                <div
                  key={h}
                  className={`rounded-md px-1 py-1 text-center font-mono text-[9px] font-bold tabular-nums ${
                    drawn.length > 0 && hits === h
                      ? 'bg-[#2fe382] text-[#091c12]'
                      : 'bg-[#222b3b] text-slate-300'
                  }`}
                >
                  <div>{m.toFixed(m >= 100 ? 0 : 1)}×</div>
                  <div className="text-[8px] opacity-70">{h}×</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      }
      controls={
        <>
          <PrimaryBetButton
            label={auto.autoRunning ? 'Stop Auto' : auto.mode === 'auto' ? 'Start Auto' : drawing ? 'Drawing...' : 'Bet'}
            disabled={auto.mode === 'manual' && drawing}
            onClick={() => (auto.mode === 'auto' ? auto.toggleAuto() : void play(auto.turbo, false))}
          />
          {error && <p className="text-xs text-rose-400 font-medium">{error}</p>}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={autoPick}
              className="rounded-xl bg-[#273142] py-2.5 text-xs font-semibold text-white hover:bg-[#334057]"
            >
              Auto Pick
            </button>
            <button
              type="button"
              onClick={() => {
                setSelected([]);
                setDrawn([]);
              }}
              className="rounded-xl bg-[#273142] py-2.5 text-xs font-semibold text-white hover:bg-[#334057]"
            >
              Clear Table
            </button>
          </div>
          <label className="space-y-1">
            <span className="text-xs text-slate-400 font-medium">Risk</span>
            <select
              value={risk}
              onChange={(e) => setRisk(e.target.value as 'classic' | RiskLevel)}
              className="w-full rounded-xl border border-white/10 bg-[#121822] px-3 py-2.5 text-sm font-semibold text-white"
            >
              <option value="classic">Classic</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </label>
          <label className="space-y-1">
            <div className="flex justify-between text-xs text-slate-400">
              <span>Board Size</span>
              <span className="font-mono text-white tabular-nums">{boardSize}</span>
            </div>
            <input
              type="range"
              min={30}
              max={60}
              step={10}
              value={boardSize}
              onChange={(e) => {
                setBoardSize(Number(e.target.value));
                setSelected((prev) => prev.filter((n) => n <= Number(e.target.value)));
                setDrawn([]);
              }}
              className="w-full accent-[#2fe382]"
            />
          </label>
        </>
      }
    />
  );
}
