import { useState } from 'react';
import { Undo2, Trash2 } from 'lucide-react';
import type { GameEngineContext } from '../../sdk/pluginAdapters';
import {
  RED_NUMBERS,
  evaluateRoulettePayout,
  type RouletteBetKey,
} from '../../utils/gameMath';
import { GameShell, PrimaryBetButton } from './GameShell';
import { useAutoBet, type AutoRoundOutcome } from './AutoBetPanel';

interface RouletteGameProps {
  engine: GameEngineContext;
  onBack?: () => void;
}

export function RouletteGame({ engine, onBack }: RouletteGameProps) {
  const [chipValue, setChipValue] = useState(5);
  const [bets, setBets] = useState<Partial<Record<RouletteBetKey, number>>>({});
  const [betStack, setBetStack] = useState<RouletteBetKey[]>([]);
  const [spinning, setSpinning] = useState(false);
  const [resultNum, setResultNum] = useState<number | null>(null);
  const [wins, setWins] = useState(0);
  const [losses, setLosses] = useState(0);
  const [net, setNet] = useState(0);
  const [error, setError] = useState('');

  const totalBet = Object.values(bets).reduce<number>((s, v) => s + (v ?? 0), 0);

  const addChip = (key: RouletteBetKey) => {
    if (spinning) return;
    setBets((prev) => ({ ...prev, [key]: (prev[key] || 0) + chipValue }));
    setBetStack((s) => [...s, key]);
  };

  const undo = () => {
    if (betStack.length === 0 || spinning) return;
    const lastKey = betStack[betStack.length - 1];
    setBetStack((s) => s.slice(0, -1));
    setBets((prev) => {
      const nextVal = Math.max(0, (prev[lastKey] || 0) - chipValue);
      const copy = { ...prev };
      if (nextVal <= 0) delete copy[lastKey];
      else copy[lastKey] = nextVal;
      return copy;
    });
  };

  const spin = async (isTurbo = false): Promise<AutoRoundOutcome> => {
    if (spinning) return { ok: false };
    setError('');
    if (totalBet <= 0 || totalBet > engine.balance) {
      setError(totalBet <= 0 ? 'Place chips on the board first' : 'Insufficient balance');
      return { ok: false };
    }

    setSpinning(true);
    const { float, hmacHex, nonce } = await engine.fairness.rollFloat('roulette');
    const winningNum = Math.floor(float * 37);

    // Quick number shuffle animation (skipped in Turbo mode)
    if (!isTurbo) {
      for (let i = 0; i < 8; i += 1) {
        setResultNum(Math.floor(Math.random() * 37));
        await new Promise((r) => setTimeout(r, 75));
      }
    }
    setResultNum(winningNum);

    const payout = evaluateRoulettePayout(bets, winningNum);
    const mult = totalBet > 0 ? Number((payout / totalBet).toFixed(2)) : 0;
    const res = await engine.settleAndLog({
      gameId: 'roulette',
      label: `Roulette #${winningNum} (${payout > 0 ? `WON ${payout}` : 'LOSS'})`,
      wagerAmount: totalBet,
      payoutAmount: payout,
      multiplier: mult,
      floatValue: float,
      hmacHex,
      nonce,
    });
    setSpinning(false);

    if (!res.ok) {
      setError(res.error || 'Bet rejected');
      return { ok: false };
    }

    const delta = payout - totalBet;
    if (payout > 0) setWins((w) => w + 1);
    else setLosses((l) => l + 1);
    setNet((n) => n + delta);
    return { ok: true, won: payout >= totalBet, profitDelta: delta };
  };

  const scaleBetsToTotal = (nextTotal: number) => {
    if (totalBet <= 0 || nextTotal <= 0) return;
    const factor = nextTotal / totalBet;
    setBets((prev) => {
      const next: Partial<Record<RouletteBetKey, number>> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (v && v > 0) next[k as RouletteBetKey] = Number(Math.max(0.01, v * factor).toFixed(2));
      }
      return next;
    });
  };

  const auto = useAutoBet({
    baseBet: totalBet,
    balance: engine.balance,
    onChangeBet: scaleBetsToTotal,
    sessionProfit: net,
    runRound: (isTurbo) => spin(isTurbo),
    delayMs: { normal: 460, turbo: 120 },
    onError: (msg) => setError(msg === 'Invalid bet amount' ? 'Place chips on the board first' : msg),
  });

  const chipBadge = (key: RouletteBetKey) => {
    const val = bets[key];
    if (!val) return null;
    return (
      <span className="absolute -top-1 -right-1 z-10 rounded-full bg-[#38bdf8] px-1.5 py-0.2 font-mono text-[9px] font-black text-[#091c12] shadow">
        {val}
      </span>
    );
  };

  return (
    <GameShell
      title="Roulette"
      gameId="roulette"
      engine={engine}
      betAmount={chipValue}
      onChangeBet={setChipValue}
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
        <div className="w-full max-w-md space-y-3">
          {resultNum !== null && (
            <div className="flex items-center justify-center gap-2">
              <span
                className={`rounded-full px-4 py-1 font-display text-lg font-black text-white shadow-lg tabular-nums ${
                  resultNum === 0
                    ? 'bg-[#2fe382] text-[#091c12]'
                    : RED_NUMBERS.has(resultNum)
                      ? 'bg-[#ea4d4d]'
                      : 'bg-[#2a3447]'
                }`}
              >
                {resultNum}
              </span>
            </div>
          )}

          {/* Vertical Felt Table matching screenshot */}
          <div className="flex gap-1.5">
            {/* Outside side columns */}
            <div className="flex flex-col gap-1 w-10 shrink-0">
              {([
                ['low', '1-18'],
                ['even', 'Even'],
                ['red', '◆'],
                ['black', '◆'],
                ['odd', 'Odd'],
                ['high', '19-36'],
              ] as Array<[RouletteBetKey, string]>).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => addChip(key)}
                  className={`relative flex-1 rounded-md border border-white/10 text-[10px] font-bold transition-colors ${
                    key === 'red'
                      ? 'bg-[#263042] text-[#ef4444]'
                      : key === 'black'
                        ? 'bg-[#263042] text-slate-400'
                        : 'bg-[#232c3d] text-slate-200 hover:bg-[#2f3b52]'
                  }`}
                >
                  {label}
                  {chipBadge(key)}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-1 w-10 shrink-0">
              {([
                ['dozen:1', '1-12'],
                ['dozen:2', '13-24'],
                ['dozen:3', '25-36'],
              ] as Array<[RouletteBetKey, string]>).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => addChip(key)}
                  className="relative flex-1 rounded-md border border-white/10 bg-[#232c3d] text-[10px] font-bold text-slate-200 hover:bg-[#2f3b52]"
                >
                  {label}
                  {chipBadge(key)}
                </button>
              ))}
            </div>

            {/* 0 + 1..36 Number Grid */}
            <div className="flex-1 space-y-1">
              <button
                type="button"
                onClick={() => addChip('num:0')}
                className={`relative w-full rounded-md py-1.5 font-mono text-xs font-black text-[#091c12] bg-[#2fe382] hover:bg-[#49ec95] ${
                  resultNum === 0 ? 'ring-2 ring-white' : ''
                }`}
              >
                0
                {chipBadge('num:0')}
              </button>

              <div className="grid grid-cols-3 gap-1">
                {Array.from({ length: 36 }, (_, i) => {
                  const n = i + 1;
                  const isRed = RED_NUMBERS.has(n);
                  const key: RouletteBetKey = `num:${n}`;
                  return (
                    <button
                      key={n}
                      type="button"
                      onClick={() => addChip(key)}
                      className={`relative rounded-md py-1.5 font-mono text-xs font-bold text-white transition-transform hover:scale-105 ${
                        isRed ? 'bg-[#ea4d4d]' : 'bg-[#2a3344]'
                      } ${resultNum === n ? 'ring-2 ring-[#facc15] scale-105 z-10' : ''}`}
                    >
                      {n}
                      {chipBadge(key)}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-1">
                {([1, 2, 3] as const).map((col) => {
                  const key: RouletteBetKey = `col:${col}`;
                  return (
                    <button
                      key={col}
                      type="button"
                      onClick={() => addChip(key)}
                      className="relative rounded-md bg-[#232c3d] py-1.5 font-mono text-[10px] font-bold text-slate-300 hover:bg-[#2f3b52]"
                    >
                      2:1
                      {chipBadge(key)}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={undo}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#273142] px-3 py-2 text-xs font-semibold text-white hover:bg-[#323f54]"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Undo
            </button>
            <button
              type="button"
              onClick={() => {
                setBets({});
                setBetStack([]);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#273142] px-3 py-2 text-xs font-semibold text-white hover:bg-[#323f54]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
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
          <div className="rounded-xl bg-[#252f41] px-3 py-2.5 flex items-center justify-between text-xs">
            <span className="text-slate-400">Total Bet</span>
            <span className="font-mono font-bold text-white tabular-nums">
              {totalBet.toFixed(2)} {engine.currency}
            </span>
          </div>
        </>
      }
    />
  );
}
