import { useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { GameEngineContext } from '../../sdk/pluginAdapters';
import {
  computeDiceMultiplier,
  computeDiceWinChance,
  floatToLimboMultiplier,
} from '../../utils/gameMath';
import { GameShell, PrimaryBetButton, ProfitReadout } from './GameShell';
import { useAutoBet, type AutoRoundOutcome } from './AutoBetPanel';

interface LimboGameProps {
  engine: GameEngineContext;
  onBack?: () => void;
}

export function LimboGame({ engine, onBack }: LimboGameProps) {
  const [targetMult, setTargetMult] = useState(2.0);
  const [betAmount, setBetAmount] = useState(10);
  const [displayMult, setDisplayMult] = useState(88.52);
  const [lastWon, setLastWon] = useState<boolean | null>(true);
  const [history, setHistory] = useState<Array<{ mult: number; won: boolean }>>([
    { mult: 5.34, won: true },
    { mult: 1.11, won: false },
    { mult: 1.07, won: false },
    { mult: 1.23, won: false },
    { mult: 105.07, won: true },
    { mult: 88.52, won: true },
  ]);
  const [wins, setWins] = useState(0);
  const [losses, setLosses] = useState(0);
  const [net, setNet] = useState(0);
  const [error, setError] = useState('');
  const runningRef = useRef(false);

  const winChance = computeDiceWinChance(targetMult);
  const profitOnWin = Number((betAmount * (targetMult - 1)).toFixed(4));

  const runBet = async (isTurbo = false): Promise<AutoRoundOutcome> => {
    if (runningRef.current) return { ok: false };
    setError('');
    if (betAmount <= 0 || betAmount > engine.balance) {
      setError('Invalid bet amount');
      return { ok: false };
    }

    runningRef.current = true;
    const { float, hmacHex, nonce } = await engine.fairness.rollFloat('limbo');
    const result = floatToLimboMultiplier(float);
    const won = result >= targetMult;
    const payout = won ? Number((betAmount * targetMult).toFixed(6)) : 0;

    if (!isTurbo) {
      const steps = 8;
      for (let i = 1; i <= steps; i += 1) {
        setDisplayMult(Number((1 + ((result - 1) * i) / steps).toFixed(2)));
        await new Promise((r) => setTimeout(r, 24));
      }
    }
    setDisplayMult(result);

    const res = await engine.settleAndLog({
      gameId: 'limbo',
      label: `Limbo ${result.toFixed(2)}× (target ${targetMult.toFixed(2)}×)`,
      wagerAmount: betAmount,
      payoutAmount: payout,
      multiplier: won ? targetMult : 0,
      floatValue: float,
      hmacHex,
      nonce,
    });
    runningRef.current = false;

    if (!res.ok) {
      setError(res.error || 'Bet rejected');
      return { ok: false };
    }

    const delta = payout - betAmount;
    setLastWon(won);
    setHistory((h) => [...h.slice(-7), { mult: result, won }]);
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
    runRound: (isTurbo) => runBet(isTurbo),
    delayMs: { normal: 400, turbo: 100 },
    onError: setError,
  });

  return (
    <GameShell
      title="Limbo"
      gameId="limbo"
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
        <div className="w-full max-w-xl flex flex-col items-center justify-between gap-8">
          <div className="flex w-full items-center justify-end gap-1.5 overflow-x-auto pb-1">
            {history.map((item, i) => (
              <span
                key={i}
                className={`rounded-lg px-2.5 py-1 font-mono text-xs font-bold whitespace-nowrap tabular-nums shrink-0 ${
                  item.won
                    ? 'bg-[#2fe382] text-[#091c12]'
                    : 'bg-[#263142] text-slate-300'
                }`}
              >
                {item.mult.toFixed(2)}×
              </span>
            ))}
          </div>

          <div
            className={`font-display text-6xl sm:text-8xl font-black tracking-tight tabular-nums transition-colors ${
              lastWon === null ? 'text-white' : lastWon ? 'text-[#2fe382]' : 'text-rose-400'
            }`}
          >
            {displayMult.toFixed(2)}×
          </div>

          <div className="grid w-full grid-cols-2 gap-3 rounded-2xl bg-[#1d2534] p-3.5 border border-white/5">
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-slate-400">Target Multiplier</span>
              <div className="flex items-center rounded-xl bg-[#121822] px-3 py-2.5 border border-white/10">
                <input
                  type="number"
                  step="0.1"
                  min="1.01"
                  max="1000000"
                  value={targetMult}
                  onChange={(e) => setTargetMult(Math.max(1.01, Number(e.target.value) || 2))}
                  className="w-full min-w-0 bg-transparent font-mono text-sm font-bold text-white tabular-nums focus:outline-none"
                />
                <X className="h-4 w-4 text-slate-500 shrink-0" />
              </div>
            </label>

            <label className="space-y-1.5">
              <span className="text-xs font-medium text-slate-400">Win Chance</span>
              <div className="flex items-center rounded-xl bg-[#121822] px-3 py-2.5 border border-white/10">
                <input
                  type="number"
                  step="0.1"
                  min="0.01"
                  max="98"
                  value={Number(winChance.toFixed(8))}
                  onChange={(e) => setTargetMult(computeDiceMultiplier(Number(e.target.value) || 50))}
                  className="w-full min-w-0 bg-transparent font-mono text-sm font-bold text-white tabular-nums focus:outline-none"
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
            label={auto.autoRunning ? 'Stop Auto' : auto.mode === 'auto' ? 'Start Auto' : 'Bet'}
            onClick={() => (auto.mode === 'auto' ? auto.toggleAuto() : void runBet(auto.turbo))}
          />
          {error && <p className="text-xs text-rose-400 font-medium">{error}</p>}
          <ProfitReadout label="Profit on Win" value={profitOnWin} currency={engine.currency} />
        </>
      }
    />
  );
}
