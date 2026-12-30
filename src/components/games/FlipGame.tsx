import { useState } from 'react';
import { Shuffle } from 'lucide-react';
import type { GameEngineContext } from '../../sdk/pluginAdapters';
import { TARGET_RTP } from '../../utils/gameMath';
import { GameShell, PrimaryBetButton, ProfitReadout } from './GameShell';
import { useAutoBet, type AutoRoundOutcome } from './AutoBetPanel';

type CoinSide = 'heads' | 'tails';

interface FlipGameProps {
  engine: GameEngineContext;
  onBack?: () => void;
}

export function FlipGame({ engine, onBack }: FlipGameProps) {
  const [betAmount, setBetAmount] = useState(10);
  const [autoSide, setAutoSide] = useState<'heads' | 'tails' | 'random'>('heads');
  const [autoFlips, setAutoFlips] = useState(1);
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

  const multiplier = streak > 0 ? Number((TARGET_RTP * Math.pow(2, streak)).toFixed(2)) : 1;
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

  const guessSide = async (side: CoinSide, isTurbo = false) => {
    if (!active || flipping) return;
    setFlipping(true);
    const { float, hmacHex, nonce } = await engine.fairness.rollFloat(`flip-${streak}`);
    const landed: CoinSide = float < 0.5 ? 'heads' : 'tails';

    await new Promise((r) => setTimeout(r, isTurbo ? 80 : 520));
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

  const runAutoRound = async (isTurbo: boolean): Promise<AutoRoundOutcome> => {
    setError('');
    if (betAmount <= 0 || betAmount > engine.balance) {
      setError('Invalid bet amount');
      return { ok: false };
    }
    const deb = engine.debitForActiveRound(betAmount, 'flip', `Flip auto (${autoFlips}x)`);
    if (!deb.ok) {
      setError(deb.error || 'Insufficient balance');
      return { ok: false };
    }

    setHistory([]);
    let currentStreak = 0;
    let lastMeta = { float: 0, hmac: '', nonce: 0 };
    const flipsTarget = Math.max(1, Math.min(10, autoFlips));

    for (let i = 0; i < flipsTarget; i += 1) {
      const pick: CoinSide =
        autoSide === 'random' ? (Math.random() < 0.5 ? 'heads' : 'tails') : autoSide;
      setFlipping(true);
      const { float, hmacHex, nonce } = await engine.fairness.rollFloat(`flip-${i}`);
      const landed: CoinSide = float < 0.5 ? 'heads' : 'tails';
      await new Promise((r) => setTimeout(r, isTurbo ? 75 : 320));
      setFlipping(false);
      setCurrentSide(landed);
      lastMeta = { float, hmac: hmacHex, nonce };
      setRoundMeta(lastMeta);
      setHistory((h) => [...h.slice(-11), landed]);

      if (landed !== pick) {
        await engine.creditForActiveRound(0, betAmount, 'flip', `Flip auto BUST at ${i + 1}`, 0, float, hmacHex, nonce);
        setStreak(0);
        setLosses((l) => l + 1);
        setNet((n) => n - betAmount);
        return { ok: true, won: false, profitDelta: -betAmount };
      }
      currentStreak += 1;
      setStreak(currentStreak);
    }

    const finalMult = Number((TARGET_RTP * Math.pow(2, currentStreak)).toFixed(2));
    const payout = Number((betAmount * finalMult).toFixed(6));
    await engine.creditForActiveRound(payout, betAmount, 'flip', `Flip auto cashout ${finalMult}×`, finalMult, lastMeta.float, lastMeta.hmac, lastMeta.nonce);
    const delta = payout - betAmount;
    setWins((w) => w + 1);
    setNet((n) => n + delta);
    setStreak(0);
    return { ok: true, won: true, profitDelta: delta };
  };

  const auto = useAutoBet({
    baseBet: betAmount,
    balance: engine.balance,
    onChangeBet: setBetAmount,
    sessionProfit: net,
    runRound: (isTurbo) => runAutoRound(isTurbo),
    delayMs: { normal: 460, turbo: 110 },
    onError: setError,
  });

  return (
    <GameShell
      title="Flip"
      gameId="flip"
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
          {auto.mode === 'manual' ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!active || flipping}
                  onClick={() => void guessSide('heads', auto.turbo)}
                  className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#273142] py-3 text-sm font-semibold text-white hover:bg-[#323f54] disabled:opacity-50"
                >
                  <span>Heads</span>
                  <span className="h-3 w-3 rounded-xs bg-blue-500 rotate-45 inline-block" />
                </button>
                <button
                  type="button"
                  disabled={!active || flipping}
                  onClick={() => void guessSide('tails', auto.turbo)}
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
                  onClick={() => void guessSide(Math.random() < 0.5 ? 'heads' : 'tails', auto.turbo)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#242e40] py-2.5 text-xs font-semibold text-slate-200 hover:bg-[#2f3b52] disabled:opacity-50"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  <span>Pick Random Side</span>
                </button>
              )}
            </>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-xs text-slate-400 font-medium">Auto Side</span>
                <select
                  disabled={auto.autoRunning}
                  value={autoSide}
                  onChange={(e) => setAutoSide(e.target.value as 'heads' | 'tails' | 'random')}
                  className="w-full rounded-xl border border-white/10 bg-[#121822] px-3 py-2 text-xs font-semibold text-white"
                >
                  <option value="heads">Heads</option>
                  <option value="tails">Tails</option>
                  <option value="random">Random</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-xs text-slate-400 font-medium">Streak Target</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  disabled={auto.autoRunning}
                  value={autoFlips}
                  onChange={(e) => setAutoFlips(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
                  aria-label="Auto flip streak target"
                  className="w-full rounded-xl border border-white/10 bg-[#121822] px-3 py-2 font-mono text-xs font-bold text-[#2fe382] tabular-nums"
                />
              </label>
            </div>
          )}
          <PrimaryBetButton
            label={
              auto.mode === 'auto'
                ? (auto.autoRunning ? 'Stop Auto' : 'Start Auto')
                : active
                  ? (streak > 0 ? `Cashout ${multiplier.toFixed(2)}×` : 'Pick Side...')
                  : 'Bet'
            }
            disabled={auto.mode === 'manual' && active && streak === 0}
            onClick={() => (auto.mode === 'auto' ? auto.toggleAuto() : active ? void cashout() : startRound())}
          />
          {error && <p className="text-xs text-rose-400 font-medium">{error}</p>}
        </>
      }
    />
  );
}
