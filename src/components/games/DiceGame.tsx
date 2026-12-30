import { useEffect, useRef, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import type { GameEngineContext } from '../../sdk/pluginAdapters';
import {
  computeDiceMultiplier,
  computeDiceWinChance,
  evaluateDiceRoll,
} from '../../utils/gameMath';
import { GameShell, PrimaryBetButton, ProfitReadout } from './GameShell';
import { DieFace } from './DieFace';

interface DiceGameProps {
  engine: GameEngineContext;
  onBack?: () => void;
}

export function DiceGame({ engine, onBack }: DiceGameProps) {
  const [target, setTarget] = useState(50.5);
  const [direction, setDirection] = useState<'over' | 'under'>('over');
  const [betAmount, setBetAmount] = useState(10);
  const [mode, setMode] = useState<'manual' | 'auto'>('manual');
  const [turbo, setTurbo] = useState(false);
  const [rolling, setRolling] = useState(false);
  const [autoRunning, setAutoRunning] = useState(false);
  const [lastRoll, setLastRoll] = useState<number | null>(51.8);
  const [lastWon, setLastWon] = useState<boolean | null>(true);
  const [history, setHistory] = useState<Array<{ roll: number; won: boolean }>>([]);
  const [wins, setWins] = useState(0);
  const [losses, setLosses] = useState(0);
  const [net, setNet] = useState(0);
  const [error, setError] = useState('');
  const autoRef = useRef(false);

  const winChance = direction === 'over' ? 100 - target : target;
  const multiplier = computeDiceMultiplier(winChance);
  const profitOnWin = Number((betAmount * (multiplier - 1)).toFixed(4));

  const runRoll = async () => {
    if (rolling) return;
    setError('');
    if (betAmount <= 0 || betAmount > engine.balance) {
      setError('Invalid bet amount');
      setAutoRunning(false);
      autoRef.current = false;
      return;
    }

    setRolling(true);
    const { float, hmacHex, nonce } = await engine.fairness.rollFloat('dice');
    const rollVal = Number((Math.floor(float * 10001) / 100).toFixed(2));
    const won = evaluateDiceRoll(rollVal, target, direction);
    const payout = won ? Number((betAmount * multiplier).toFixed(6)) : 0;

    if (!turbo) {
      await new Promise((r) => setTimeout(r, 220));
    }

    const res = await engine.settleAndLog({
      gameId: 'dice',
      label: `Dice ${direction === 'over' ? '>' : '<'} ${target.toFixed(1)} (${rollVal.toFixed(2)})`,
      wagerAmount: betAmount,
      payoutAmount: payout,
      multiplier: won ? multiplier : 0,
      floatValue: float,
      hmacHex,
      nonce,
      metadata: { target, direction, roll: rollVal },
    });

    setRolling(false);
    if (!res.ok) {
      setError(res.error || 'Bet rejected');
      setAutoRunning(false);
      autoRef.current = false;
      return;
    }

    setLastRoll(rollVal);
    setLastWon(won);
    setHistory((h) => [{ roll: rollVal, won }, ...h].slice(0, 10));
    if (won) setWins((w) => w + 1);
    else setLosses((l) => l + 1);
    setNet((n) => n + (payout - betAmount));
  };

  useEffect(() => {
    if (!autoRunning) return;
    autoRef.current = true;
    const timer = window.setInterval(() => {
      if (!autoRef.current) return;
      void runRoll();
    }, turbo ? 260 : 750);
    return () => {
      autoRef.current = false;
      window.clearInterval(timer);
    };
  }, [autoRunning, target, direction, betAmount, turbo]);

  const handleAction = () => {
    if (mode === 'auto') {
      setAutoRunning((r) => !r);
    } else {
      void runRoll();
    }
  };

  const trackPercent = Math.max(0, Math.min(100, target));
  const rollPercent = lastRoll !== null ? Math.max(2, Math.min(98, lastRoll)) : 50;

  return (
    <GameShell
      title="Dice"
      gameId="dice"
      engine={engine}
      betAmount={betAmount}
      onChangeBet={setBetAmount}
      mode={mode}
      onModeChange={(m) => {
        setMode(m);
        setAutoRunning(false);
      }}
      turbo={turbo}
      onToggleTurbo={() => setTurbo((t) => !t)}
      sessionWins={wins}
      sessionLosses={losses}
      sessionProfit={net}
      onBack={onBack}
      stage={
        <div className="w-full max-w-xl flex flex-col gap-6">
          {/* History chips */}
          <div className="flex items-center justify-end gap-1.5 min-h-[28px] overflow-hidden">
            {history.length === 0 && lastRoll !== null ? (
              <span className="rounded-lg bg-[#2fe382] px-2.5 py-1 font-mono text-xs font-bold text-[#091c12] tabular-nums">
                {lastRoll.toFixed(2)}
              </span>
            ) : (
              history.map((item, i) => (
                <span
                  key={i}
                  className={`rounded-lg px-2.5 py-1 font-mono text-xs font-bold tabular-nums anim-pop-in ${
                    item.won
                      ? 'bg-[#2fe382] text-[#091c12]'
                      : 'bg-[#263142] text-slate-300'
                  }`}
                >
                  {item.roll.toFixed(2)}
                </span>
              ))
            )}
          </div>

          {/* Slider Arena with floating Die + Result Pill */}
          <div className="relative pt-20 pb-8 px-2">
            {/* Floating result die */}
            {lastRoll !== null && (
              <div
                className="pointer-events-none absolute top-0 -translate-x-1/2 flex flex-col items-center gap-1.5 transition-all duration-300 ease-out"
                style={{ left: `${rollPercent}%` }}
              >
                <span
                  className={`rounded-lg px-2 py-0.5 font-mono text-xs font-extrabold tabular-nums shadow-lg ${
                    lastWon ? 'bg-[#193b2a] text-[#2fe382] border border-[#2fe382]/40' : 'bg-[#3b1c22] text-rose-400 border border-rose-500/40'
                  }`}
                >
                  {lastRoll.toFixed(2)}
                </span>
                <DieFace value={Math.max(1, Math.min(6, Math.ceil((lastRoll / 100) * 6)))} size={40} rolling={rolling} />
              </div>
            )}

            {/* Track */}
            <div className="relative rounded-full bg-[#242e40] p-2.5 border border-white/10 shadow-inner">
              <div className="relative h-3 w-full overflow-hidden rounded-full bg-[#e14b4b]">
                <div
                  className={`absolute inset-y-0 transition-all duration-150 ${
                    direction === 'over' ? 'right-0 bg-[#2fe382]' : 'left-0 bg-[#2fe382]'
                  }`}
                  style={
                    direction === 'over'
                      ? { width: `${100 - trackPercent}%` }
                      : { width: `${trackPercent}%` }
                  }
                />
              </div>

              {/* Diamond thumb */}
              <div
                className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-6 w-6 rotate-45 rounded-sm bg-[#2fe382] border-2 border-[#a7f3d0] shadow-[0_0_16px_rgba(47,227,130,0.65)] transition-all duration-75"
                style={{ left: `calc(10px + ${trackPercent}% * (100% - 20px) / 100%)` }}
              />

              <input
                type="range"
                min="2"
                max="98"
                step="0.5"
                value={target}
                onChange={(e) => setTarget(Number(e.target.value))}
                aria-label="Dice target threshold"
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
            </div>

            <div className="mt-3 flex justify-between px-1 font-mono text-xs font-semibold text-slate-400 tabular-nums">
              <span>0</span>
              <span>25</span>
              <span>50</span>
              <span>75</span>
              <span>100</span>
            </div>
          </div>

          {/* Linked Multiplier / Roll Over / Win Chance Card */}
          <div className="grid grid-cols-3 gap-2.5 rounded-2xl bg-[#1d2534] p-3 border border-white/5">
            <label className="space-y-1">
              <span className="text-[11px] font-medium text-slate-400">Multiplier</span>
              <div className="flex items-center rounded-lg bg-[#121822] px-2.5 py-2 border border-white/10">
                <input
                  type="number"
                  step="0.01"
                  value={multiplier}
                  onChange={(e) => {
                    const wc = computeDiceWinChance(Number(e.target.value) || 2);
                    setTarget(direction === 'over' ? Number((100 - wc).toFixed(2)) : Number(wc.toFixed(2)));
                  }}
                  className="w-full min-w-0 bg-transparent font-mono text-xs sm:text-sm font-bold text-white tabular-nums focus:outline-none"
                />
                <X className="h-3.5 w-3.5 text-slate-500 shrink-0" />
              </div>
            </label>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-slate-400">
                {direction === 'over' ? 'Roll Over' : 'Roll Under'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setDirection((d) => (d === 'over' ? 'under' : 'over'));
                  setTarget((t) => Number((100 - t).toFixed(2)));
                }}
                className="flex w-full items-center justify-between rounded-lg bg-[#121822] px-2.5 py-2 border border-white/10 font-mono text-xs sm:text-sm font-bold text-white tabular-nums hover:border-[#2fe382]/50 transition-colors"
              >
                <span>{target.toFixed(1)}</span>
                <RefreshCw className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              </button>
            </div>

            <label className="space-y-1">
              <span className="text-[11px] font-medium text-slate-400">Win Chance</span>
              <div className="flex items-center rounded-lg bg-[#121822] px-2.5 py-2 border border-white/10">
                <input
                  type="number"
                  step="0.1"
                  min="1"
                  max="98"
                  value={Number(winChance.toFixed(4))}
                  onChange={(e) => {
                    const wc = Math.max(2, Math.min(98, Number(e.target.value) || 50));
                    setTarget(direction === 'over' ? Number((100 - wc).toFixed(2)) : wc);
                  }}
                  className="w-full min-w-0 bg-transparent font-mono text-xs sm:text-sm font-bold text-white tabular-nums focus:outline-none"
                />
                <span className="text-xs font-bold text-slate-500">%</span>
              </div>
            </label>
          </div>
        </div>
      }
      controls={
        <>
          <PrimaryBetButton
            label={autoRunning ? 'Stop Auto' : mode === 'auto' ? 'Start Auto' : rolling ? 'Rolling...' : 'Bet'}
            onClick={handleAction}
          />
          {error && <p className="text-xs text-rose-400 font-medium">{error}</p>}
          <ProfitReadout label="Profit on Win" value={profitOnWin} currency={engine.currency} />
        </>
      }
    />
  );
}
