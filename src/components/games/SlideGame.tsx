import { useState } from 'react';
import { X } from 'lucide-react';
import type { GameEngineContext } from '../../sdk/pluginAdapters';
import { floatToLimboMultiplier } from '../../utils/gameMath';
import { GameShell, PrimaryBetButton } from './GameShell';
import { useAutoBet, type AutoRoundOutcome } from './AutoBetPanel';

interface SlideGameProps {
  engine: GameEngineContext;
  onBack?: () => void;
}

export function SlideGame({ engine, onBack }: SlideGameProps) {
  const [betAmount, setBetAmount] = useState(10);
  const [targetMult, setTargetMult] = useState(2.0);
  const [sliding, setSliding] = useState(false);
  const [cards, setCards] = useState<number[]>([1.05, 24.1, 4.27, 3.06, 1.27, 6.4, 1.12, 2.8, 1.9, 5.5, 1.02]);
  const [history, setHistory] = useState<number[]>([1.0, 1.05, 4.54, 4.59, 4.68, 4.47]);
  const [offsetPx, setOffsetPx] = useState(0);
  const [wins, setWins] = useState(0);
  const [losses, setLosses] = useState(0);
  const [net, setNet] = useState(0);
  const [error, setError] = useState('');

  const runSlide = async (isTurbo = false): Promise<AutoRoundOutcome> => {
    if (sliding) return { ok: false };
    setError('');
    if (betAmount <= 0 || betAmount > engine.balance) {
      setError('Invalid bet amount');
      return { ok: false };
    }

    setSliding(true);
    setOffsetPx(0);
    const { floats, hmacHex, nonce } = await engine.fairness.rollFloats(24, 'slide');
    const deck = floats.map((f) => floatToLimboMultiplier(f));
    const winIdx = 18;
    const result = deck[winIdx];
    setCards(deck);

    // Animate track sliding so card #18 stops under center needle
    requestAnimationFrame(() => {
      setOffsetPx(-(winIdx * 108 - 108 * 2));
    });

    await new Promise((r) => setTimeout(r, isTurbo ? 240 : 2300));
    const won = result >= targetMult;
    const payout = won ? Number((betAmount * targetMult).toFixed(6)) : 0;

    const res = await engine.settleAndLog({
      gameId: 'slide',
      label: `Slide ${result.toFixed(2)}× (target ${targetMult.toFixed(2)}×)`,
      wagerAmount: betAmount,
      payoutAmount: payout,
      multiplier: won ? targetMult : 0,
      floatValue: floats[winIdx] ?? 0,
      hmacHex,
      nonce,
    });
    setSliding(false);

    if (!res.ok) {
      setError(res.error || 'Bet rejected');
      return { ok: false };
    }

    const delta = payout - betAmount;
    setHistory((h) => [...h.slice(-5), result]);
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
    runRound: (isTurbo) => runSlide(isTurbo),
    delayMs: { normal: 460, turbo: 120 },
    onError: setError,
  });

  const cardBg = (m: number) => {
    if (m >= 10) return 'from-[#611d24] to-[#2e0d12] border-rose-500/50 text-rose-100';
    if (m >= 3) return 'from-[#2f3d52] to-[#1a2230] border-sky-400/40 text-sky-100';
    return 'from-[#232b38] to-[#171c26] border-white/10 text-slate-200';
  };

  return (
    <GameShell
      title="Slide"
      gameId="slide"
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
        <div className="w-full max-w-xl flex flex-col gap-5">
          {/* History pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {history.map((m, i) => (
              <span
                key={i}
                className="rounded-full bg-[#242e40] px-2.5 py-1 font-mono text-[11px] font-bold text-slate-200 tabular-nums whitespace-nowrap shrink-0"
              >
                {m.toFixed(2)}×
              </span>
            ))}
          </div>

          {/* Horizontal Slide Track */}
          <div className="relative overflow-hidden rounded-2xl bg-[#101620] py-8 border border-white/5">
            <div
              className="flex items-center gap-2 px-4"
              style={{
                transform: `translateX(${offsetPx}px)`,
                transition: sliding
                  ? `transform ${auto.turbo ? '0.2s' : '2.2s'} cubic-bezier(0.12, 0.9, 0.25, 1)`
                  : 'none',
              }}
            >
              {cards.map((m, i) => (
                <div
                  key={i}
                  className={`flex h-36 w-[100px] shrink-0 flex-col items-center justify-center rounded-xl border bg-gradient-to-b shadow-lg ${cardBg(m)}`}
                >
                  <div className="rounded-lg border border-current/30 bg-black/30 px-2.5 py-2 font-mono text-sm font-black tabular-nums">
                    {m.toFixed(2)}×
                  </div>
                </div>
              ))}
            </div>

            {/* Edge fade masks */}
            <div className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-[#101620] to-transparent" />
            <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[#101620] to-transparent" />

            {/* Center indicator needle */}
            <div className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 flex flex-col items-center justify-end pb-2">
              <div className="h-12 w-0.5 bg-white shadow-[0_0_12px_#fff]" />
              <div className="h-3 w-3 rounded-full bg-white shadow-[0_0_12px_#fff]" />
            </div>
          </div>
        </div>
      }
      controls={
        <>
          <PrimaryBetButton
            label={auto.autoRunning ? 'Stop Auto' : auto.mode === 'auto' ? 'Start Auto' : sliding ? 'Sliding...' : 'Bet'}
            disabled={auto.mode === 'manual' && sliding}
            onClick={() => (auto.mode === 'auto' ? auto.toggleAuto() : void runSlide(auto.turbo))}
          />
          {error && <p className="text-xs text-rose-400 font-medium">{error}</p>}
          <label className="space-y-1">
            <span className="text-xs text-slate-400 font-medium">Target Multiplier</span>
            <div className="flex items-center rounded-xl border border-white/10 bg-[#121822] px-3 py-2.5">
              <input
                type="number"
                step="0.1"
                min="1.01"
                value={targetMult}
                onChange={(e) => setTargetMult(Math.max(1.01, Number(e.target.value) || 2))}
                className="w-full bg-transparent font-mono text-sm font-bold text-white tabular-nums focus:outline-none"
              />
              <X className="h-4 w-4 text-slate-500" />
            </div>
          </label>
        </>
      }
    />
  );
}
