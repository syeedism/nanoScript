import { useMemo, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import type { GameEngineContext } from '../../sdk/pluginAdapters';
import {
  computeDiceMultiplier,
  computeDiceWinChance,
  evaluateDiceRoll,
  generateBlocksGrid,
  type DifficultyLevel,
} from '../../utils/gameMath';
import { GameShell, PrimaryBetButton } from './GameShell';
import { useAutoBet, type AutoRoundOutcome } from './AutoBetPanel';

interface BlocksGameProps {
  engine: GameEngineContext;
  onBack?: () => void;
}

export function BlocksGame({ engine, onBack }: BlocksGameProps) {
  const [betAmount, setBetAmount] = useState(10);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('easy');
  const [target, setTarget] = useState(50);
  const [activeIdx, setActiveIdx] = useState<number | null>(28);
  const [rolling, setRolling] = useState(false);
  const [wins, setWins] = useState(0);
  const [losses, setLosses] = useState(0);
  const [net, setNet] = useState(0);
  const [error, setError] = useState('');

  const tiles = useMemo(() => generateBlocksGrid(difficulty), [difficulty]);
  const winChance = 100 - target;
  const multiplier = computeDiceMultiplier(winChance);

  const play = async (isTurbo = false): Promise<AutoRoundOutcome> => {
    if (rolling) return { ok: false };
    setError('');
    if (betAmount <= 0 || betAmount > engine.balance) {
      setError('Invalid bet amount');
      return { ok: false };
    }

    setRolling(true);
    const { floats, hmacHex, nonce } = await engine.fairness.rollFloats(2, 'blocks');
    const rollVal = (floats[0] ?? 0) * 100;
    const hitTileIdx = Math.floor((floats[1] ?? 0) * tiles.length) % tiles.length;

    if (!isTurbo) {
      await new Promise((r) => setTimeout(r, 220));
    }
    setActiveIdx(hitTileIdx);
    const hitSlider = evaluateDiceRoll(rollVal, target, 'over');
    const tileMult = tiles[hitTileIdx] ?? 0.3;
    const finalMult = hitSlider ? Number((tileMult * multiplier).toFixed(2)) : 0;
    const payout = Number((betAmount * finalMult).toFixed(6));

    const res = await engine.settleAndLog({
      gameId: 'blocks',
      label: `Blocks (${tileMult.toFixed(2)}× tile, roll ${rollVal.toFixed(1)})`,
      wagerAmount: betAmount,
      payoutAmount: payout,
      multiplier: finalMult,
      floatValue: floats[0] ?? 0,
      hmacHex,
      nonce,
    });
    setRolling(false);

    if (!res.ok) {
      setError(res.error || 'Bet rejected');
      return { ok: false };
    }

    const delta = payout - betAmount;
    if (finalMult > 0) setWins((w) => w + 1);
    else setLosses((l) => l + 1);
    setNet((n) => n + delta);
    return { ok: true, won: finalMult >= 1, profitDelta: delta };
  };

  const auto = useAutoBet({
    baseBet: betAmount,
    balance: engine.balance,
    onChangeBet: setBetAmount,
    sessionProfit: net,
    runRound: (isTurbo) => play(isTurbo),
    delayMs: { normal: 420, turbo: 110 },
    onError: setError,
  });

  return (
    <GameShell
      title="Blocks"
      gameId="blocks"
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
        <div className="w-full max-w-[460px] space-y-4">
          {/* 8x7 Multiplier Tile Grid matching screenshot */}
          <div className="grid grid-cols-8 gap-1">
            {tiles.map((m, i) => {
              const isHigh = m >= 2;
              const isActive = activeIdx === i;
              return (
                <div
                  key={i}
                  className={`rounded-md py-2 text-center font-mono text-[9px] sm:text-[10px] font-bold tabular-nums border transition-all ${
                    isActive
                      ? 'bg-[#364156] border-[#2fe382] text-white scale-105 z-10'
                      : 'bg-[#222a38] border-white/5'
                  } ${isHigh ? 'text-[#2fe382]' : m >= 1 ? 'text-emerald-300' : 'text-rose-400/90'}`}
                >
                  {m.toFixed(2)}×
                </div>
              );
            })}
          </div>

          {/* Slider bar */}
          <div className="space-y-1.5">
            <div className="relative rounded-full bg-[#242e40] p-2 border border-white/10">
              <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-[#e14b4b]">
                <div
                  className="absolute inset-y-0 right-0 bg-[#2fe382]"
                  style={{ width: `${100 - target}%` }}
                />
              </div>
              <div
                className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-5 w-5 rotate-45 rounded-xs bg-[#2fe382] border-2 border-[#a7f3d0]"
                style={{ left: `calc(8px + ${target}% * (100% - 16px) / 100%)` }}
              />
              <input
                type="range"
                min="5"
                max="95"
                value={target}
                onChange={(e) => setTarget(Number(e.target.value))}
                aria-label="Blocks slider target"
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
            </div>
            <div className="flex justify-between font-mono text-[11px] font-semibold text-slate-400 tabular-nums">
              <span>1</span>
              <span>25</span>
              <span>50</span>
              <span>75</span>
              <span>100</span>
            </div>
          </div>

          {/* Linked Inputs */}
          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-1">
              <span className="text-[11px] text-slate-400">Multiplier</span>
              <div className="flex items-center rounded-lg bg-[#121822] px-2.5 py-2 border border-white/10">
                <input
                  type="number"
                  step="0.1"
                  value={multiplier}
                  onChange={(e) => setTarget(Math.max(5, Math.min(95, Number((100 - computeDiceWinChance(Number(e.target.value) || 2)).toFixed(0)))))}
                  className="w-full min-w-0 bg-transparent font-mono text-xs font-bold text-white tabular-nums focus:outline-none"
                />
                <X className="h-3 w-3 text-slate-500" />
              </div>
            </label>
            <div className="space-y-1">
              <span className="text-[11px] text-slate-400">Roll Over</span>
              <div className="flex items-center justify-between rounded-lg bg-[#121822] px-2.5 py-2 border border-white/10 font-mono text-xs font-bold text-white tabular-nums">
                <span>{target}</span>
                <RefreshCw className="h-3 w-3 text-slate-400" />
              </div>
            </div>
            <label className="space-y-1">
              <span className="text-[11px] text-slate-400">Win Chance</span>
              <div className="flex items-center rounded-lg bg-[#121822] px-2.5 py-2 border border-white/10">
                <input
                  type="number"
                  min={5}
                  max={95}
                  value={winChance}
                  onChange={(e) => setTarget(100 - Math.max(5, Math.min(95, Number(e.target.value) || 50)))}
                  className="w-full min-w-0 bg-transparent font-mono text-xs font-bold text-white tabular-nums focus:outline-none"
                />
                <span className="text-[11px] text-slate-500">%</span>
              </div>
            </label>
          </div>
        </div>
      }
      controls={
        <>
          <PrimaryBetButton
            label={auto.autoRunning ? 'Stop Auto' : auto.mode === 'auto' ? 'Start Auto' : rolling ? 'Rolling...' : 'Bet'}
            disabled={auto.mode === 'manual' && rolling}
            onClick={() => (auto.mode === 'auto' ? auto.toggleAuto() : void play(auto.turbo))}
          />
          {error && <p className="text-xs text-rose-400 font-medium">{error}</p>}
          <label className="space-y-1">
            <span className="text-xs text-slate-400 font-medium">Difficulty</span>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
              className="w-full rounded-xl border border-white/10 bg-[#121822] px-3 py-2.5 text-sm font-semibold text-white"
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </label>
        </>
      }
    />
  );
}
