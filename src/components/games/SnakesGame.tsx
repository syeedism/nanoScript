import { useMemo, useState } from 'react';
import type { GameEngineContext } from '../../sdk/pluginAdapters';
import {
  generateSnakesBoard,
  type DifficultyLevel,
} from '../../utils/gameMath';
import { GameShell, PrimaryBetButton, ProfitReadout } from './GameShell';
import { useAutoBet, type AutoRoundOutcome } from './AutoBetPanel';
import { DieFace } from './DieFace';

interface SnakesGameProps {
  engine: GameEngineContext;
  onBack?: () => void;
}

export function SnakesGame({ engine, onBack }: SnakesGameProps) {
  const [betAmount, setBetAmount] = useState(10);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('medium');
  const [diceCount, setDiceCount] = useState(2);
  const [autoRolls, setAutoRolls] = useState(2);
  const [active, setActive] = useState(false);
  const [position, setPosition] = useState(0);
  const [diceValues, setDiceValues] = useState<number[]>([3, 2]);
  const [rolling, setRolling] = useState(false);
  const [totalMult, setTotalMult] = useState(1);
  const [roundMeta, setRoundMeta] = useState<{ float: number; hmac: string; nonce: number } | null>(null);
  const [wins, setWins] = useState(0);
  const [losses, setLosses] = useState(0);
  const [net, setNet] = useState(0);
  const [error, setError] = useState('');

  const board = useMemo(() => generateSnakesBoard(difficulty, diceCount), [difficulty, diceCount]);

  const roll = async (isTurbo = false) => {
    if (rolling) return;
    setError('');
    if (!active) {
      if (betAmount <= 0 || betAmount > engine.balance) {
        setError('Invalid bet amount');
        return;
      }
      const deb = engine.debitForActiveRound(betAmount, 'snakes', `Snakes start (${difficulty})`);
      if (!deb.ok) {
        setError(deb.error || 'Insufficient balance');
        return;
      }
      setActive(true);
      setTotalMult(1);
      setPosition(0);
    }

    setRolling(true);
    const { floats, hmacHex, nonce } = await engine.fairness.rollFloats(diceCount, `snakes-${position}`);
    const rolled = floats.map((f) => Math.floor(f * 6) + 1);
    const sum = rolled.reduce((a, b) => a + b, 0);
    await new Promise((r) => setTimeout(r, isTurbo ? 50 : 340));
    setDiceValues(rolled);
    setRolling(false);
    setRoundMeta({ float: floats[0] ?? 0, hmac: hmacHex, nonce });

    const nextPos = (position + sum) % 12;
    setPosition(nextPos);
    const landed = board[nextPos];

    if (landed.isSnake) {
      await engine.creditForActiveRound(0, betAmount, 'snakes', 'Snakes BUST', 0, floats[0] ?? 0, hmacHex, nonce);
      setActive(false);
      setLosses((l) => l + 1);
      setNet((n) => n - betAmount);
      setError('Landed on a snake!');
    } else {
      setTotalMult((m) => Number((m * landed.multiplier).toFixed(2)));
    }
  };

  const cashout = async () => {
    if (!active || totalMult <= 1 || !roundMeta) return;
    const payout = Number((betAmount * totalMult).toFixed(6));
    await engine.creditForActiveRound(payout, betAmount, 'snakes', `Snakes cashout ${totalMult.toFixed(2)}×`, totalMult, roundMeta.float, roundMeta.hmac, roundMeta.nonce);
    setActive(false);
    setWins((w) => w + 1);
    setNet((n) => n + (payout - betAmount));
  };

  const runAutoRound = async (isTurbo: boolean): Promise<AutoRoundOutcome> => {
    setError('');
    if (betAmount <= 0 || betAmount > engine.balance) {
      setError('Invalid bet amount');
      return { ok: false };
    }
    const deb = engine.debitForActiveRound(betAmount, 'snakes', `Snakes auto (${difficulty})`);
    if (!deb.ok) {
      setError(deb.error || 'Insufficient balance');
      return { ok: false };
    }
    let pos = 0;
    let mult = 1;
    let lastMeta = { float: 0, hmac: '', nonce: 0 };
    setPosition(0);
    setTotalMult(1);

    const rollsTarget = Math.max(1, Math.min(6, autoRolls));
    for (let i = 0; i < rollsTarget; i += 1) {
      setRolling(true);
      const { floats, hmacHex, nonce } = await engine.fairness.rollFloats(diceCount, `snakes-auto-${i}-${pos}`);
      const rolled = floats.map((f) => Math.floor(f * 6) + 1);
      const sum = rolled.reduce((a, b) => a + b, 0);
      await new Promise((r) => setTimeout(r, isTurbo ? 50 : 260));
      setDiceValues(rolled);
      setRolling(false);
      lastMeta = { float: floats[0] ?? 0, hmac: hmacHex, nonce };
      setRoundMeta(lastMeta);

      pos = (pos + sum) % 12;
      setPosition(pos);
      const landed = board[pos];
      if (landed.isSnake) {
        await engine.creditForActiveRound(0, betAmount, 'snakes', 'Snakes auto BUST', 0, lastMeta.float, lastMeta.hmac, lastMeta.nonce);
        setLosses((l) => l + 1);
        setNet((n) => n - betAmount);
        return { ok: true, won: false, profitDelta: -betAmount };
      }
      mult = Number((mult * landed.multiplier).toFixed(2));
      setTotalMult(mult);
    }

    const payout = Number((betAmount * mult).toFixed(6));
    await engine.creditForActiveRound(payout, betAmount, 'snakes', `Snakes auto cashout ${mult.toFixed(2)}×`, mult, lastMeta.float, lastMeta.hmac, lastMeta.nonce);
    const delta = payout - betAmount;
    setWins((w) => w + 1);
    setNet((n) => n + delta);
    return { ok: true, won: true, profitDelta: delta };
  };

  const auto = useAutoBet({
    baseBet: betAmount,
    balance: engine.balance,
    onChangeBet: setBetAmount,
    sessionProfit: net,
    runRound: (isTurbo) => runAutoRound(isTurbo),
    delayMs: { normal: 460, turbo: 120 },
    onError: setError,
  });

  const renderTile = (tileIdx: number) => {
    const t = board[tileIdx];
    const isHere = position === tileIdx;
    return (
      <div
        key={tileIdx}
        className={`flex aspect-square flex-col items-center justify-center rounded-xl border font-mono text-xs font-bold transition-all ${
          isHere && !t.isSnake
            ? 'bg-[#2fe382] text-[#091c12] border-[#a7f3d0] scale-105 shadow-[0_0_20px_rgba(47,227,130,0.45)]'
            : isHere && t.isSnake
              ? 'bg-rose-600 text-white border-rose-300 anim-shake'
              : t.isSnake
                ? 'bg-[#263042] text-white border-white/5'
                : 'bg-[#273142] text-slate-200 border-white/5'
        }`}
      >
        {tileIdx === 0 ? '▶' : t.isSnake ? (
          <svg viewBox="0 0 32 32" className="h-7 w-7 fill-current">
            <path d="M16 4c-5 0-8 3.5-8 8 0 3.2 2 6 4 8l2 8h4l2-8c2-2 4-4.8 4-8 0-4.5-3-8-8-8zm-3 8a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm6 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z" />
          </svg>
        ) : `${t.multiplier.toFixed(2)}×`}
      </div>
    );
  };

  return (
    <GameShell
      title="Snakes"
      gameId="snakes"
      engine={engine}
      betAmount={betAmount}
      onChangeBet={(v) => !active && setBetAmount(v)}
      mode={auto.mode}
      onModeChange={(m) => { if (!active) auto.setMode(m); }}
      turbo={auto.turbo}
      onToggleTurbo={auto.toggleTurbo}
      autoPanel={auto.panel}
      sessionWins={wins}
      sessionLosses={losses}
      sessionProfit={net}
      onBack={onBack}
      stage={
        <div className="w-full max-w-[340px] grid grid-cols-4 gap-2">
          {/* Top row: 0, 1, 2, 3 */}
          {[0, 1, 2, 3].map(renderTile)}

          {/* Left: 11 | Center Dice Arena (2x2) | Right: 4 */}
          {renderTile(11)}
          <div className="col-span-2 row-span-2 rounded-2xl bg-[#19212e] border border-white/10 flex flex-col items-center justify-center gap-3 p-2">
            <div className="flex items-center justify-center gap-2 flex-wrap">
              {diceValues.map((v, i) => (
                <DieFace key={i} value={v} size={diceValues.length > 2 ? 32 : 42} rolling={rolling} />
              ))}
            </div>
            <span className="rounded-lg bg-[#0f1621] border border-[#2fe382]/35 px-3 py-1 font-mono text-sm font-black text-[#2fe382] tabular-nums">
              {totalMult.toFixed(2)}×
            </span>
          </div>
          {renderTile(4)}

          {/* Left: 10 | Right: 5 */}
          {renderTile(10)}
          {renderTile(5)}

          {/* Bottom row: 9, 8, 7, 6 */}
          {[9, 8, 7, 6].map(renderTile)}
        </div>
      }
      controls={
        <>
          {auto.mode === 'manual' && active && totalMult > 1 && (
            <PrimaryBetButton label={`Cashout ${totalMult.toFixed(2)}×`} onClick={() => void cashout()} />
          )}
          <PrimaryBetButton
            variant={auto.mode === 'manual' && active && totalMult > 1 ? 'slate' : 'green'}
            label={
              auto.mode === 'auto'
                ? (auto.autoRunning ? 'Stop Auto' : 'Start Auto')
                : rolling
                  ? 'Rolling...'
                  : 'Roll'
            }
            onClick={() => (auto.mode === 'auto' ? auto.toggleAuto() : void roll(auto.turbo))}
          />
          {error && <p className="text-xs text-rose-400 font-medium">{error}</p>}
          <div className={`grid gap-2 ${auto.mode === 'auto' ? 'grid-cols-3' : 'grid-cols-2'}`}>
            <label className="space-y-1">
              <span className="text-xs text-slate-400 font-medium">Dice</span>
              <select
                disabled={active || auto.autoRunning}
                value={diceCount}
                onChange={(e) => setDiceCount(Number(e.target.value))}
                className="w-full rounded-xl border border-white/10 bg-[#121822] px-3 py-2 text-sm font-semibold text-white"
              >
                {[1, 2, 3, 4].map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-400 font-medium">Difficulty</span>
              <select
                disabled={active || auto.autoRunning}
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                className="w-full rounded-xl border border-white/10 bg-[#121822] px-3 py-2 text-sm font-semibold text-white"
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
                <option value="expert">Expert</option>
              </select>
            </label>
            {auto.mode === 'auto' && (
              <label className="space-y-1">
                <span className="text-xs text-slate-400 font-medium">Rolls</span>
                <input
                  type="number"
                  min={1}
                  max={6}
                  disabled={auto.autoRunning}
                  value={autoRolls}
                  onChange={(e) => setAutoRolls(Math.max(1, Math.min(6, Number(e.target.value) || 1)))}
                  aria-label="Auto rolls before cashout"
                  className="w-full rounded-xl border border-white/10 bg-[#121822] px-3 py-2 font-mono text-sm font-bold text-[#2fe382] tabular-nums"
                />
              </label>
            )}
          </div>
          <ProfitReadout label={`Total Profit (${totalMult.toFixed(2)}×)`} value={active ? Number((betAmount * totalMult).toFixed(4)) : 0} currency={engine.currency} />
        </>
      }
    />
  );
}
