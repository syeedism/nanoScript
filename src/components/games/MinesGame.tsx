import { useState } from 'react';
import { Shuffle } from 'lucide-react';
import type { GameEngineContext } from '../../sdk/pluginAdapters';
import { computeMinesMultiplier, pickMinesFromFloats } from '../../utils/gameMath';
import { GameShell, PrimaryBetButton, ProfitReadout } from './GameShell';
import { useAutoBet, type AutoRoundOutcome } from './AutoBetPanel';

interface MinesGameProps {
  engine: GameEngineContext;
  onBack?: () => void;
}

function GemSvg({ dim = false }: { dim?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" className={`h-9 w-9 sm:h-11 sm:w-11 ${dim ? 'opacity-35' : 'drop-shadow-[0_0_12px_rgba(47,227,130,0.6)]'}`}>
      <polygon points="18,12 46,12 58,28 32,56 6,28" fill="#10b981" />
      <polygon points="18,12 46,12 38,28 26,28" fill="#6ee7b7" />
      <polygon points="6,28 26,28 32,56" fill="#059669" />
      <polygon points="58,28 38,28 32,56" fill="#047857" />
      <polygon points="26,28 38,28 32,56" fill="#34d399" />
    </svg>
  );
}

function BombSvg({ exploded = false }: { exploded?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" className={`h-9 w-9 sm:h-11 sm:w-11 ${exploded ? 'drop-shadow-[0_0_14px_rgba(244,63,94,0.8)]' : 'opacity-50'}`}>
      <circle cx="32" cy="36" r="18" fill={exploded ? '#ef4444' : '#334155'} stroke={exploded ? '#fecaca' : '#64748b'} strokeWidth="2.5" />
      <rect x="27" y="13" width="10" height="7" rx="2" fill="#94a3b8" />
      <path d="M32 13 Q38 6 46 8" fill="none" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round" />
      <circle cx="47" cy="8" r="3.5" fill="#fde047" />
      <circle cx="26" cy="33" r="2.5" fill="#0f172a" />
      <circle cx="38" cy="33" r="2.5" fill="#0f172a" />
    </svg>
  );
}

export function MinesGame({ engine, onBack }: MinesGameProps) {
  const [betAmount, setBetAmount] = useState(10);
  const [mineCount, setMineCount] = useState(3);
  const [autoPicks, setAutoPicks] = useState(3);
  const [active, setActive] = useState(false);
  const [mines, setMines] = useState<number[]>([]);
  const [revealed, setRevealed] = useState<number[]>([]);
  const [bustedAt, setBustedAt] = useState<number | null>(null);
  const [cashoutBanner, setCashoutBanner] = useState<{ mult: number; amount: number } | null>(null);
  const [roundMeta, setRoundMeta] = useState<{ float: number; hmac: string; nonce: number } | null>(null);
  const [wins, setWins] = useState(0);
  const [losses, setLosses] = useState(0);
  const [net, setNet] = useState(0);
  const [error, setError] = useState('');

  const gemsLeft = 25 - mineCount - revealed.length;
  const currentMult = computeMinesMultiplier(mineCount, revealed.length);
  const nextMult = computeMinesMultiplier(mineCount, revealed.length + 1);
  const currentProfit = Number((betAmount * currentMult).toFixed(4));

  const startRound = async () => {
    setError('');
    if (betAmount <= 0 || betAmount > engine.balance) {
      setError('Invalid bet amount');
      return;
    }
    const deb = engine.debitForActiveRound(betAmount, 'mines', `Mines start (${mineCount} mines)`);
    if (!deb.ok) {
      setError(deb.error || 'Insufficient balance');
      return;
    }
    const { floats, hmacHex, nonce } = await engine.fairness.rollFloats(mineCount, 'mines');
    setMines(pickMinesFromFloats(floats, mineCount, 25));
    setRevealed([]);
    setBustedAt(null);
    setCashoutBanner(null);
    setRoundMeta({ float: floats[0] ?? 0, hmac: hmacHex, nonce });
    setActive(true);
  };

  const revealTile = async (idx: number) => {
    if (!active || revealed.includes(idx) || !roundMeta) return;
    if (mines.includes(idx)) {
      setBustedAt(idx);
      setActive(false);
      await engine.creditForActiveRound(0, betAmount, 'mines', `Mines HIT bomb`, 0, roundMeta.float, roundMeta.hmac, roundMeta.nonce);
      setLosses((l) => l + 1);
      setNet((n) => n - betAmount);
      return;
    }
    const nextRevealed = [...revealed, idx];
    setRevealed(nextRevealed);
    if (nextRevealed.length === 25 - mineCount) {
      const m = computeMinesMultiplier(mineCount, nextRevealed.length);
      const payout = Number((betAmount * m).toFixed(6));
      await engine.creditForActiveRound(payout, betAmount, 'mines', `Mines FULL CLEAR ${m}×`, m, roundMeta.float, roundMeta.hmac, roundMeta.nonce);
      setActive(false);
      setCashoutBanner({ mult: m, amount: payout });
      setWins((w) => w + 1);
      setNet((n) => n + (payout - betAmount));
    }
  };

  const cashout = async () => {
    if (!active || revealed.length === 0 || !roundMeta) return;
    const payout = Number((betAmount * currentMult).toFixed(6));
    await engine.creditForActiveRound(payout, betAmount, 'mines', `Mines cashout ${currentMult}×`, currentMult, roundMeta.float, roundMeta.hmac, roundMeta.nonce);
    setActive(false);
    setCashoutBanner({ mult: currentMult, amount: payout });
    setWins((w) => w + 1);
    setNet((n) => n + (payout - betAmount));
  };

  const pickRandom = () => {
    if (!active) return;
    const closed = Array.from({ length: 25 }, (_, i) => i).filter((i) => !revealed.includes(i));
    if (closed.length === 0) return;
    void revealTile(closed[Math.floor(Math.random() * closed.length)]);
  };

  const runAutoRound = async (isTurbo: boolean): Promise<AutoRoundOutcome> => {
    setError('');
    if (betAmount <= 0 || betAmount > engine.balance) {
      setError('Invalid bet amount');
      return { ok: false };
    }
    const deb = engine.debitForActiveRound(betAmount, 'mines', `Mines auto (${mineCount} mines)`);
    if (!deb.ok) {
      setError(deb.error || 'Insufficient balance');
      return { ok: false };
    }
    const { floats, hmacHex, nonce } = await engine.fairness.rollFloats(mineCount, 'mines');
    const roundMines = pickMinesFromFloats(floats, mineCount, 25);
    const targetPicks = Math.min(autoPicks, Math.max(1, 25 - mineCount));
    const pool = Array.from({ length: 25 }, (_, i) => i);
    const picks: number[] = [];
    for (let i = 0; i < targetPicks; i += 1) {
      const rIdx = Math.floor(Math.random() * pool.length);
      picks.push(pool[rIdx]);
      pool.splice(rIdx, 1);
    }

    setMines(roundMines);
    setRevealed([]);
    setBustedAt(null);
    setCashoutBanner(null);
    setRoundMeta({ float: floats[0] ?? 0, hmac: hmacHex, nonce });

    const opened: number[] = [];
    for (const tile of picks) {
      if (!isTurbo) await new Promise((r) => setTimeout(r, 110));
      if (roundMines.includes(tile)) {
        setRevealed(opened);
        setBustedAt(tile);
        await engine.creditForActiveRound(0, betAmount, 'mines', 'Mines auto HIT bomb', 0, floats[0] ?? 0, hmacHex, nonce);
        setLosses((l) => l + 1);
        setNet((n) => n - betAmount);
        return { ok: true, won: false, profitDelta: -betAmount };
      }
      opened.push(tile);
      setRevealed([...opened]);
    }

    const mult = computeMinesMultiplier(mineCount, opened.length);
    const payout = Number((betAmount * mult).toFixed(6));
    await engine.creditForActiveRound(payout, betAmount, 'mines', `Mines auto cashout ${mult.toFixed(2)}×`, mult, floats[0] ?? 0, hmacHex, nonce);
    const delta = payout - betAmount;
    setCashoutBanner({ mult, amount: payout });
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
    delayMs: { normal: 520, turbo: 120 },
    onError: setError,
  });

  const revealAll = !active && roundMeta !== null;

  return (
    <GameShell
      title="Mines"
      gameId="mines"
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
        <div className="relative w-full max-w-[390px]">
          <div className="grid grid-cols-5 gap-2">
            {Array.from({ length: 25 }, (_, idx) => {
              const isRevealed = revealed.includes(idx);
              const isMine = mines.includes(idx);
              const isBoom = bustedAt === idx;
              const showMine = isBoom || (revealAll && isMine);
              const showDimGem = revealAll && !isMine && !isRevealed;

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={!active && !isRevealed}
                  onClick={() => void revealTile(idx)}
                  aria-label={`Tile ${idx + 1}`}
                  className={`aspect-square rounded-xl border transition-all flex items-center justify-center ${
                    isBoom
                      ? 'bg-[#3b1520] border-rose-500 anim-shake'
                      : isRevealed
                        ? 'bg-[#0f1722] border-[#2fe382]/30 anim-pop-in'
                        : showMine || showDimGem
                          ? 'bg-[#121924] border-white/5'
                          : 'bg-[#2c3547] border-b-[4px] border-b-[#19202e] border-white/10 hover:bg-[#364156] active:translate-y-0.5 cursor-pointer'
                  }`}
                >
                  {isRevealed && <GemSvg />}
                  {showMine && <BombSvg exploded={isBoom} />}
                  {showDimGem && <GemSvg dim />}
                </button>
              );
            })}
          </div>

          {cashoutBanner && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="rounded-2xl border-2 border-[#2fe382] bg-[#16202e]/95 px-7 py-5 text-center shadow-[0_0_40px_rgba(47,227,130,0.4)] anim-pop-in">
                <div className="font-display text-3xl font-black text-[#2fe382] tabular-nums">
                  {cashoutBanner.mult.toFixed(2)}×
                </div>
                <div className="mt-1.5 border-t border-white/10 pt-1.5 font-mono text-sm font-bold text-white tabular-nums">
                  {cashoutBanner.amount.toFixed(2)} {engine.currency}
                </div>
              </div>
            </div>
          )}
        </div>
      }
      controls={
        <>
          {auto.mode === 'manual' && active && (
            <button
              type="button"
              onClick={pickRandom}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#273142] py-2.5 text-xs font-semibold text-white hover:bg-[#334057]"
            >
              <Shuffle className="h-3.5 w-3.5" />
              <span>Pick Random Tile</span>
            </button>
          )}
          <PrimaryBetButton
            label={
              auto.mode === 'auto'
                ? (auto.autoRunning ? 'Stop Auto' : 'Start Auto')
                : active
                  ? (revealed.length > 0 ? `Cashout ${currentMult.toFixed(2)}×` : 'Select Tile...')
                  : 'Bet'
            }
            disabled={auto.mode === 'manual' && active && revealed.length === 0}
            onClick={() => (auto.mode === 'auto' ? auto.toggleAuto() : active ? void cashout() : void startRound())}
          />
          {error && <p className="text-xs text-rose-400 font-medium">{error}</p>}
          <div className={`grid gap-2.5 ${auto.mode === 'auto' ? 'grid-cols-3' : 'grid-cols-2'}`}>
            <label className="space-y-1">
              <span className="text-xs text-slate-400 font-medium">Mines</span>
              <input
                type="number"
                min={1}
                max={24}
                disabled={active || auto.autoRunning}
                value={mineCount}
                onChange={(e) => setMineCount(Math.max(1, Math.min(24, Number(e.target.value) || 1)))}
                className="w-full rounded-xl border border-white/10 bg-[#121822] px-3 py-2 font-mono text-sm font-bold text-white tabular-nums"
              />
            </label>
            <div className="space-y-1">
              <span className="text-xs text-slate-400 font-medium">Gems</span>
              <div className="rounded-xl border border-white/5 bg-[#252f41] px-3 py-2 font-mono text-sm font-bold text-white tabular-nums">
                {Math.max(0, gemsLeft)}
              </div>
            </div>
            {auto.mode === 'auto' && (
              <label className="space-y-1">
                <span className="text-xs text-slate-400 font-medium">Picks</span>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, 25 - mineCount)}
                  disabled={auto.autoRunning}
                  value={Math.min(autoPicks, Math.max(1, 25 - mineCount))}
                  onChange={(e) => setAutoPicks(Math.max(1, Math.min(25 - mineCount, Number(e.target.value) || 1)))}
                  aria-label="Auto picks before cashout"
                  className="w-full rounded-xl border border-white/10 bg-[#121822] px-3 py-2 font-mono text-sm font-bold text-[#2fe382] tabular-nums"
                />
              </label>
            )}
          </div>
          <input
            type="range"
            min={1}
            max={24}
            disabled={active}
            value={mineCount}
            onChange={(e) => setMineCount(Number(e.target.value))}
            aria-label="Mines count slider"
            className="w-full accent-[#2fe382]"
          />
          {active && (
            <div className="grid grid-cols-2 gap-2">
              <ProfitReadout label={`Profit (${currentMult.toFixed(2)}×)`} value={currentProfit} currency={engine.currency} />
              <ProfitReadout label={`Next (${nextMult.toFixed(2)}×)`} value={Number((betAmount * nextMult).toFixed(4))} currency={engine.currency} />
            </div>
          )}
        </>
      }
    />
  );
}
