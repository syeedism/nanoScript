import { useState } from 'react';
import { ChevronsRight, ArrowUp, ArrowDown } from 'lucide-react';
import type { GameEngineContext } from '../../sdk/pluginAdapters';
import {
  cardFromFloat,
  computeHiloOdds,
  type PlayingCard,
} from '../../utils/gameMath';
import { GameShell, PrimaryBetButton, ProfitReadout } from './GameShell';
import { useAutoBet, type AutoRoundOutcome } from './AutoBetPanel';
import { PlayingCardView } from './PlayingCardView';

interface HiloGameProps {
  engine: GameEngineContext;
  onBack?: () => void;
}

export function HiloGame({ engine, onBack }: HiloGameProps) {
  const [betAmount, setBetAmount] = useState(10);
  const [autoSteps, setAutoSteps] = useState(2);
  const [active, setActive] = useState(false);
  const [currentCard, setCurrentCard] = useState<PlayingCard>({ rank: 2, suit: 'hearts' });
  const [history, setHistory] = useState<PlayingCard[]>([{ rank: 2, suit: 'hearts' }]);
  const [totalMult, setTotalMult] = useState(1);
  const [roundMeta, setRoundMeta] = useState<{ float: number; hmac: string; nonce: number } | null>(null);
  const [wins, setWins] = useState(0);
  const [losses, setLosses] = useState(0);
  const [net, setNet] = useState(0);
  const [error, setError] = useState('');

  const odds = computeHiloOdds(currentCard.rank);

  const startRound = async () => {
    setError('');
    if (betAmount <= 0 || betAmount > engine.balance) {
      setError('Invalid bet amount');
      return;
    }
    const deb = engine.debitForActiveRound(betAmount, 'hilo', 'Hilo start');
    if (!deb.ok) {
      setError(deb.error || 'Insufficient balance');
      return;
    }
    const { float, hmacHex, nonce } = await engine.fairness.rollFloat('hilo-start');
    const card = cardFromFloat(float);
    setCurrentCard(card);
    setHistory([card]);
    setTotalMult(1);
    setRoundMeta({ float, hmac: hmacHex, nonce });
    setActive(true);
  };

  const skipCard = async () => {
    const { float } = await engine.fairness.rollFloat(`hilo-skip-${history.length}`);
    const card = cardFromFloat(float);
    setCurrentCard(card);
    if (active) setHistory((h) => [...h, card].slice(-6));
    else setHistory([card]);
  };

  const guess = async (dir: 'higher' | 'lower') => {
    if (!active || !roundMeta) return;
    const { float, hmacHex, nonce } = await engine.fairness.rollFloat(`hilo-${history.length}`);
    const next = cardFromFloat(float);
    const won = dir === 'higher' ? next.rank >= currentCard.rank : next.rank <= currentCard.rank;
    setCurrentCard(next);
    setHistory((h) => [...h, next].slice(-6));
    setRoundMeta({ float, hmac: hmacHex, nonce });

    if (won) {
      const multStep = dir === 'higher' ? odds.higherMult : odds.lowerMult;
      setTotalMult((m) => Number((m * multStep).toFixed(2)));
    } else {
      await engine.creditForActiveRound(0, betAmount, 'hilo', `Hilo BUST on ${dir}`, 0, float, hmacHex, nonce);
      setActive(false);
      setLosses((l) => l + 1);
      setNet((n) => n - betAmount);
      setError('Card did not match prediction!');
    }
  };

  const cashout = async () => {
    if (!active || history.length <= 1 || !roundMeta) return;
    const payout = Number((betAmount * totalMult).toFixed(6));
    await engine.creditForActiveRound(payout, betAmount, 'hilo', `Hilo cashout ${totalMult.toFixed(2)}×`, totalMult, roundMeta.float, roundMeta.hmac, roundMeta.nonce);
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
    const deb = engine.debitForActiveRound(betAmount, 'hilo', 'Hilo auto');
    if (!deb.ok) {
      setError(deb.error || 'Insufficient balance');
      return { ok: false };
    }
    const startRoll = await engine.fairness.rollFloat('hilo-start');
    let card = cardFromFloat(startRoll.float);
    const localHistory: PlayingCard[] = [card];
    let mult = 1;
    let lastMeta = { float: startRoll.float, hmac: startRoll.hmacHex, nonce: startRoll.nonce };
    setCurrentCard(card);
    setHistory(localHistory);
    setTotalMult(1);
    setRoundMeta(lastMeta);

    const stepsTarget = Math.max(1, Math.min(10, autoSteps));
    for (let i = 0; i < stepsTarget; i += 1) {
      if (!isTurbo) await new Promise((r) => setTimeout(r, 180));
      const dir: 'higher' | 'lower' = card.rank <= 7 ? 'higher' : 'lower';
      const stepOdds = computeHiloOdds(card.rank);
      const { float, hmacHex, nonce } = await engine.fairness.rollFloat(`hilo-${i + 1}`);
      const next = cardFromFloat(float);
      const won = dir === 'higher' ? next.rank >= card.rank : next.rank <= card.rank;
      lastMeta = { float, hmac: hmacHex, nonce };
      localHistory.push(next);
      setCurrentCard(next);
      setHistory([...localHistory].slice(-6));
      setRoundMeta(lastMeta);

      if (!won) {
        await engine.creditForActiveRound(0, betAmount, 'hilo', `Hilo auto BUST on ${dir}`, 0, float, hmacHex, nonce);
        setLosses((l) => l + 1);
        setNet((n) => n - betAmount);
        return { ok: true, won: false, profitDelta: -betAmount };
      }
      const multStep = dir === 'higher' ? stepOdds.higherMult : stepOdds.lowerMult;
      mult = Number((mult * multStep).toFixed(2));
      setTotalMult(mult);
      card = next;
    }

    const payout = Number((betAmount * mult).toFixed(6));
    await engine.creditForActiveRound(payout, betAmount, 'hilo', `Hilo auto cashout ${mult.toFixed(2)}×`, mult, lastMeta.float, lastMeta.hmac, lastMeta.nonce);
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

  return (
    <GameShell
      title="Hilo"
      gameId="hilo"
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
        <div className="w-full max-w-lg flex flex-col gap-5">
          {/* Card Arena matching screenshot */}
          <div className="flex items-center justify-around gap-3 py-2">
            <div className="hidden sm:flex flex-col items-center gap-1 text-slate-500 text-xs font-bold">
              <span>K</span>
              <ArrowUp className="h-10 w-4" />
            </div>

            <div className="relative">
              {/* Stacked deck shadow layers */}
              <div className="absolute -bottom-2 inset-x-1 h-full rounded-2xl bg-slate-400/20 border border-white/10" />
              <div className="absolute -bottom-1 inset-x-0.5 h-full rounded-2xl bg-slate-300/30 border border-white/20" />
              <PlayingCardView key={`${currentCard.rank}-${currentCard.suit}-${history.length}`} card={currentCard} size="lg" className="relative anim-card-deal" />
              <button
                type="button"
                onClick={() => void skipCard()}
                aria-label="Skip card"
                className="absolute -top-2 -right-3 flex h-8 w-8 items-center justify-center rounded-lg bg-[#2f3b52] text-white border border-white/15 hover:bg-[#3f4e6b] shadow-lg"
              >
                <ChevronsRight className="h-4 w-4" />
              </button>
            </div>

            {/* Blue Up Pentagon / Gold Down Pentagon */}
            <div className="flex flex-col gap-2.5 w-32">
              <button
                type="button"
                disabled={!active}
                onClick={() => void guess('higher')}
                className="flex flex-col items-center justify-center py-4 px-2 text-center bg-[#2f75c9] hover:bg-[#3a84dc] text-white transition-all disabled:opacity-65 cursor-pointer"
                style={{ clipPath: 'polygon(50% 0%, 100% 24%, 100% 100%, 0% 100%, 0% 24%)' }}
              >
                <span className="text-[11px] font-bold leading-tight mt-2">Higher or<br />Same</span>
                <span className="mt-1 font-mono text-xs font-black tabular-nums">{odds.higherChance.toFixed(2)}%</span>
              </button>
              <button
                type="button"
                disabled={!active}
                onClick={() => void guess('lower')}
                className="flex flex-col items-center justify-center py-4 px-2 text-center bg-[#8d7924] hover:bg-[#a68f2c] text-white transition-all disabled:opacity-65 cursor-pointer"
                style={{ clipPath: 'polygon(0% 0%, 100% 0%, 100% 76%, 50% 100%, 0% 76%)' }}
              >
                <span className="text-[11px] font-bold leading-tight">Lower or<br />Same</span>
                <span className="mt-1 font-mono text-xs font-black mb-2 tabular-nums">{odds.lowerChance.toFixed(2)}%</span>
              </button>
            </div>

            <div className="hidden sm:flex flex-col items-center gap-1 text-slate-500 text-xs font-bold">
              <ArrowDown className="h-10 w-4" />
              <span>A</span>
            </div>
          </div>

          <ProfitReadout label={`Total Profit (${totalMult.toFixed(2)}×)`} value={active ? Number((betAmount * totalMult).toFixed(4)) : 0} currency={engine.currency} />

          {/* Start Card history strip */}
          <div className="rounded-xl bg-[#0e131b] p-3 border border-white/5 flex items-center gap-2 overflow-x-auto">
            {history.map((c, i) => (
              <div key={i} className="flex flex-col items-center gap-1 shrink-0">
                <PlayingCardView card={c} size="sm" />
                {i === 0 && (
                  <span className="rounded bg-[#2fe382] px-1.5 py-0.5 text-[9px] font-bold text-[#091c12] whitespace-nowrap">
                    Start Card
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      }
      controls={
        <>
          <PrimaryBetButton
            label={
              auto.mode === 'auto'
                ? (auto.autoRunning ? 'Stop Auto' : 'Start Auto')
                : active
                  ? (history.length > 1 ? `Cashout ${totalMult.toFixed(2)}×` : 'Predict Higher / Lower')
                  : 'Bet'
            }
            disabled={auto.mode === 'manual' && active && history.length <= 1}
            onClick={() => (auto.mode === 'auto' ? auto.toggleAuto() : active ? void cashout() : void startRound())}
          />
          {error && <p className="text-xs text-rose-400 font-medium">{error}</p>}
          {auto.mode === 'auto' ? (
            <label className="space-y-1">
              <span className="text-xs text-slate-400 font-medium">Target Cards (Smart Hi/Lo)</span>
              <input
                type="number"
                min={1}
                max={10}
                disabled={auto.autoRunning}
                value={autoSteps}
                onChange={(e) => setAutoSteps(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
                aria-label="Auto cards before cashout"
                className="w-full rounded-xl border border-white/10 bg-[#121822] px-3 py-2 font-mono text-sm font-bold text-[#2fe382] tabular-nums"
              />
            </label>
          ) : (
            <button
              type="button"
              onClick={() => void skipCard()}
              className="w-full rounded-xl bg-[#273142] py-2.5 text-xs font-semibold text-white hover:bg-[#323f54]"
            >
              Skip Card »
            </button>
          )}
        </>
      }
    />
  );
}
