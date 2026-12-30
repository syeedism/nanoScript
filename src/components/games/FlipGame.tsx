import { useState } from 'react';
import { Shuffle } from 'lucide-react';
import type { GameEngineContext } from '../../sdk/pluginAdapters';
import { GameShell, PrimaryBetButton, ProfitReadout } from './GameShell';

type CoinSide = 'heads' | 'tails';

interface FlipGameProps {
  engine: GameEngineContext;
  onBack?: () => void;
}

export function FlipGame({ engine, onBack }: FlipGameProps) {
  const [betAmount, setBetAmount] = useState(10);
  const [active, setActive] = useState(false);
  const [streak, setStreak] = useState(0);
  const [currentSide, setCurrentSide] = useState<CoinSide>('tails');
  const [flipping, setFlipping] = useState(false);
  const [history, setHistory] = useState<CoinSide[]>(['heads', 'heads', 'tails']);
  const [roundMeta, setRoundMeta] = useState<{ float: number; hmac: string; nonce: number } | null>(null);
  const [wins, setWins] = useState(0);
  const [losses, setLosses] = useState(0);
  const [net, setNet] = useState(0);
  const [error, setError] = useState('');

  const multiplier = streak > 0 ? Number((0.98 * Math.pow(2, streak)).toFixed(2)) : 1;
  const totalProfit = Number((betAmount * multiplier).toFixed(4));

  const startRound = () => {
    setError('');
    if (betAmount <= 0 || betAmount > engine.balance) {
      setError('Invalid bet amount');
      return;
    }
    const deb = engine.debitForActiveRound(betAmount, 'flip', `Flip streak start (${betAmount})`);
    if (!deb.ok) {
      setError(deb.error || 'Insufficient balance');
      return;
    }
    setActive(true);
    setStreak(0);
    setHistory([]);
    setRoundMeta(null);
  };

  const guessSide = async (side: CoinSide) => {
    if (!active || flipping) return;
    setFlipping(true);
    const { float, hmacHex, nonce } = await engine.fairness.rollFloat(`flip-${streak}`);
    const landed: CoinSide = float < 0.5 ? 'heads' : 'tails';

    await new Promise((r) => setTimeout(r, 520));
    setCurrentSide(landed);
    setFlipping(false);
    setRoundMeta({ float, hmac: hmacHex, nonce });
    setHistory((h) => [...h.slice(-11), landed]);

    if (landed === side) {
      setStreak((s) => s + 1);
    } else {
      // Bust!
      await engine.creditForActiveRound(0, betAmount, 'flip', `Flip BUST on streak ${streak}`, 0, float, hmacHex, nonce);
      setActive(false);
      setLosses((l) => l + 1);
      setNet((n) => n - betAmount);
      setError(`Landed ${landed.toUpperCase()} — streak busted!`);
    }
  };

  const cashout = async () => {
    if (!active || streak === 0 || !roundMeta) return;
    const payout = Number((betAmount * multiplier).toFixed(6));
    await engine.creditForActiveRound(
      payout,
      betAmount,
      'flip',
      `Flip cashout ${multiplier}× (${streak} streak)`,
      multiplier,
      roundMeta.float,
      roundMeta.hmac,
      roundMeta.nonce,
    );
    setActive(false);
    setWins((w) => w + 1);
    setNet((n) => n + (payout - betAmount));
    setStreak(0);
  };

  return (
    <GameShell
      title="Flip"
      gameId="flip"
      engine={engine}
      betAmount={betAmount}
      onChangeBet={(v) => !active && setBetAmount(v)}
      showModeTabs={false}
      sessionWins={wins}
      sessionLosses={losses}
      sessionProfit={net}
      onBack={onBack}
      stage={
        <div className="w-full max-w-md flex flex-col items-center gap-6">
          {/* Glowing Gold-Rimmed Coin */}
          <div className="relative flex h-44 w-44 items-center justify-center">
            <div className="absolute inset-0 rounded-full bg-amber-400/15 blur-2xl" />
            <div
              className={`relative flex h-36 w-36 items-center justify-center rounded-full border-[8px] border-[#f2c84b] bg-[#13171f] shadow-[0_0_32px_rgba(242,200,75,0.35),inset_0_0_24px_rgba(255,255,255,0.08)] ${
                flipping ? 'anim-coin-flip' : ''
              }`}
            >
              {currentSide === 'heads' ? (
                <svg viewBox="0 0 80 80" className="h-16 w-16" aria-label="Heads hexagon">
                  <polygon points="40,8 68,24 68,56 40,72 12,56 12,24" fill="#2563eb" stroke="#93c5fd" strokeWidth="3" />
                </svg>
              ) : (
                <svg viewBox="0 0 80 80" className="h-16 w-16" aria-label="Tails triangle">
                  <polygon points="40,12 70,66 10,66" fill="#e5b842" stroke="#fef08a" strokeWidth="2.5" />
                </svg>
              )}
            </div>
          </div>

          <div className="w-full max-w-sm">
            <ProfitReadout label={`Total Profit (${multiplier.toFixed(2)}×)`} value={active ? totalProfit : 0} currency={engine.currency} />
          </div>

          {/* History strip matching screenshot */}
          <div className="w-full max-w-sm rounded-xl bg-[#1d2534] p-2.5 border border-white/5">
            <div className="text-[11px] font-medium text-slate-400 mb-1.5">History</div>
            <div className="flex items-center gap-1.5 overflow-x-auto min-h-[24px]">
              {history.map((s, i) => (
                <span key={i} className="flex h-6 w-6 items-center justify-center rounded bg-[#141b26] shrink-0">
                  {s === 'heads' ? (
                    <span className="h-3.5 w-3.5 rounded-xs bg-blue-500 rotate-45 inline-block" />
                  ) : (
                    <span className="text-amber-400 text-sm leading-none">▲</span>
                  )}
                </span>
              ))}
              {history.length === 0 && <span className="text-[11px] text-slate-500">Pick Heads or Tails to begin</span>}
            </div>
          </div>
        </div>
      }
      controls={
        <>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!active || flipping}
              onClick={() => void guessSide('heads')}
              className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#273142] py-3 text-sm font-semibold text-white hover:bg-[#323f54] disabled:opacity-50"
            >
              <span>Heads</span>
              <span className="h-3 w-3 rounded-xs bg-blue-500 rotate-45 inline-block" />
            </button>
            <button
              type="button"
              disabled={!active || flipping}
              onClick={() => void guessSide('tails')}
              className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#273142] py-3 text-sm font-semibold text-white hover:bg-[#323f54] disabled:opacity-50"
            >
              <span>Tails</span>
              <span className="text-amber-400 text-sm">▲</span>
            </button>
          </div>
          {active && (
            <button
              type="button"
              disabled={flipping}
              onClick={() => void guessSide(Math.random() < 0.5 ? 'heads' : 'tails')}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#242e40] py-2.5 text-xs font-semibold text-slate-200 hover:bg-[#2f3b52] disabled:opacity-50"
            >
              <Shuffle className="h-3.5 w-3.5" />
              <span>Pick Random Side</span>
            </button>
          )}
          <PrimaryBetButton
            label={active ? (streak > 0 ? `Cashout ${multiplier.toFixed(2)}×` : 'Pick Side...') : 'Bet'}
            disabled={active && streak === 0}
            onClick={() => (active ? void cashout() : startRound())}
          />
          {error && <p className="text-xs text-rose-400 font-medium">{error}</p>}
        </>
      }
    />
  );
}
