import { useState } from 'react';
import type { GameEngineContext } from '../../sdk/pluginAdapters';
import {
  cardFromFloat,
  scoreBlackjackHand,
  type PlayingCard,
} from '../../utils/gameMath';
import { GameShell, PrimaryBetButton } from './GameShell';
import { useAutoBet, type AutoRoundOutcome } from './AutoBetPanel';
import { PlayingCardView } from './PlayingCardView';

interface BlackjackGameProps {
  engine: GameEngineContext;
  onBack?: () => void;
}

export function BlackjackGame({ engine, onBack }: BlackjackGameProps) {
  const [betAmount, setBetAmount] = useState(10);
  const [handsMode, setHandsMode] = useState<1 | 2 | 3>(1);
  const [active, setActive] = useState(false);
  const [dealerCards, setDealerCards] = useState<PlayingCard[]>([
    { rank: 10, suit: 'diamonds' },
    { rank: 7, suit: 'clubs' },
  ]);
  const [playerCards, setPlayerCards] = useState<PlayingCard[]>([
    { rank: 13, suit: 'spades' },
    { rank: 4, suit: 'spades' },
  ]);
  const [dealerHidden, setDealerHidden] = useState(true);
  const [outcome, setOutcome] = useState<string>('');
  const [roundMeta, setRoundMeta] = useState<{ float: number; hmac: string; nonce: number } | null>(null);
  const [activeWager, setActiveWager] = useState(10);
  const [wins, setWins] = useState(0);
  const [losses, setLosses] = useState(0);
  const [net, setNet] = useState(0);
  const [error, setError] = useState('');

  const playerScore = scoreBlackjackHand(playerCards);
  const dealerVisibleScore = dealerHidden
    ? scoreBlackjackHand([dealerCards[0]]).total
    : scoreBlackjackHand(dealerCards).total;

  const deal = async () => {
    setError('');
    setOutcome('');
    if (betAmount <= 0 || betAmount > engine.balance) {
      setError('Invalid bet amount');
      return;
    }
    const deb = engine.debitForActiveRound(betAmount, 'blackjack', 'Blackjack deal');
    if (!deb.ok) {
      setError(deb.error || 'Insufficient balance');
      return;
    }
    const { floats, hmacHex, nonce } = await engine.fairness.rollFloats(4, 'bj-deal');
    const pHand = [cardFromFloat(floats[0]), cardFromFloat(floats[2])];
    const dHand = [cardFromFloat(floats[1]), cardFromFloat(floats[3])];
    setPlayerCards(pHand);
    setDealerCards(dHand);
    setDealerHidden(true);
    setActiveWager(betAmount);
    setRoundMeta({ float: floats[0], hmac: hmacHex, nonce });
    setActive(true);

    const pScore = scoreBlackjackHand(pHand);
    if (pScore.isBlackjack) {
      setDealerHidden(false);
      const payout = Number((betAmount * 2.5).toFixed(6));
      await engine.creditForActiveRound(payout, betAmount, 'blackjack', 'BLACKJACK 3:2!', 2.5, floats[0], hmacHex, nonce);
      setActive(false);
      setOutcome('Blackjack! Pays 3 to 2');
      setWins((w) => w + 1);
      setNet((n) => n + (payout - betAmount));
    }
  };

  const finishDealer = async (pHand: PlayingCard[], wager: number) => {
    if (!roundMeta) return;
    setDealerHidden(false);
    const dHand = [...dealerCards];
    let step = 0;
    while (scoreBlackjackHand(dHand).total < 17 && step < 6) {
      const { float } = await engine.fairness.rollFloat(`bj-dealer-${step}`);
      dHand.push(cardFromFloat(float));
      step += 1;
    }
    setDealerCards(dHand);

    const pTotal = scoreBlackjackHand(pHand).total;
    const dScore = scoreBlackjackHand(dHand);
    let mult = 0;
    let msg = 'Dealer wins';

    if (pTotal > 21) {
      mult = 0;
      msg = 'Bust!';
    } else if (dScore.isBust || pTotal > dScore.total) {
      mult = 2;
      msg = 'You win!';
    } else if (pTotal === dScore.total) {
      mult = 1;
      msg = 'Push (Tie)';
    }

    const payout = Number((wager * mult).toFixed(6));
    await engine.creditForActiveRound(payout, wager, 'blackjack', `Blackjack: ${msg}`, mult, roundMeta.float, roundMeta.hmac, roundMeta.nonce);
    setActive(false);
    setOutcome(msg);
    if (mult > 1) setWins((w) => w + 1);
    else if (mult === 0) setLosses((l) => l + 1);
    setNet((n) => n + (payout - wager));
  };

  const hit = async () => {
    if (!active) return;
    const { float } = await engine.fairness.rollFloat(`bj-hit-${playerCards.length}`);
    const next = [...playerCards, cardFromFloat(float)];
    setPlayerCards(next);
    if (scoreBlackjackHand(next).isBust) {
      await finishDealer(next, activeWager);
    }
  };

  const doubleDown = async () => {
    if (!active || playerCards.length !== 2) return;
    const deb = engine.debitForActiveRound(activeWager, 'blackjack', 'Blackjack double down');
    if (!deb.ok) {
      setError('Insufficient balance to double');
      return;
    }
    const doubled = activeWager * 2;
    setActiveWager(doubled);
    const { float } = await engine.fairness.rollFloat('bj-double');
    const next = [...playerCards, cardFromFloat(float)];
    setPlayerCards(next);
    await finishDealer(next, doubled);
  };

  const runAutoRound = async (isTurbo: boolean): Promise<AutoRoundOutcome> => {
    setError('');
    setOutcome('');
    if (betAmount <= 0 || betAmount > engine.balance) {
      setError('Invalid bet amount');
      return { ok: false };
    }
    const deb = engine.debitForActiveRound(betAmount, 'blackjack', 'Blackjack auto deal');
    if (!deb.ok) {
      setError(deb.error || 'Insufficient balance');
      return { ok: false };
    }

    const { floats, hmacHex, nonce } = await engine.fairness.rollFloats(4, 'bj-auto-deal');
    const pHand = [cardFromFloat(floats[0]), cardFromFloat(floats[2])];
    const dHand = [cardFromFloat(floats[1]), cardFromFloat(floats[3])];
    setPlayerCards([...pHand]);
    setDealerCards([...dHand]);
    setDealerHidden(true);
    setRoundMeta({ float: floats[0], hmac: hmacHex, nonce });

    if (scoreBlackjackHand(pHand).isBlackjack) {
      setDealerHidden(false);
      const payout = Number((betAmount * 2.5).toFixed(6));
      await engine.creditForActiveRound(payout, betAmount, 'blackjack', 'BLACKJACK 3:2! (auto)', 2.5, floats[0], hmacHex, nonce);
      const delta = payout - betAmount;
      setOutcome('Blackjack! Pays 3 to 2');
      setWins((w) => w + 1);
      setNet((n) => n + delta);
      return { ok: true, won: true, profitDelta: delta };
    }

    // Basic strategy: hit while under 17
    let step = 0;
    while (scoreBlackjackHand(pHand).total < 17 && step < 6) {
      if (!isTurbo) await new Promise((r) => setTimeout(r, 150));
      const { float } = await engine.fairness.rollFloat(`bj-auto-hit-${step}`);
      pHand.push(cardFromFloat(float));
      setPlayerCards([...pHand]);
      step += 1;
    }

    setDealerHidden(false);
    let dStep = 0;
    while (scoreBlackjackHand(pHand).total <= 21 && scoreBlackjackHand(dHand).total < 17 && dStep < 6) {
      if (!isTurbo) await new Promise((r) => setTimeout(r, 140));
      const { float } = await engine.fairness.rollFloat(`bj-auto-dealer-${dStep}`);
      dHand.push(cardFromFloat(float));
      setDealerCards([...dHand]);
      dStep += 1;
    }

    const pTotal = scoreBlackjackHand(pHand).total;
    const dScore = scoreBlackjackHand(dHand);
    let mult = 0;
    let msg = 'Dealer wins';
    if (pTotal > 21) {
      mult = 0;
      msg = 'Bust!';
    } else if (dScore.isBust || pTotal > dScore.total) {
      mult = 2;
      msg = 'You win!';
    } else if (pTotal === dScore.total) {
      mult = 1;
      msg = 'Push (Tie)';
    }

    const payout = Number((betAmount * mult).toFixed(6));
    await engine.creditForActiveRound(payout, betAmount, 'blackjack', `Blackjack auto: ${msg}`, mult, floats[0], hmacHex, nonce);
    const delta = payout - betAmount;
    setOutcome(msg);
    if (mult > 1) setWins((w) => w + 1);
    else if (mult === 0) setLosses((l) => l + 1);
    setNet((n) => n + delta);
    return { ok: true, won: mult >= 1, profitDelta: delta };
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

  return (
    <GameShell
      title="Blackjack"
      gameId="blackjack"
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
        <div className="w-full max-w-md flex flex-col items-center justify-between gap-7 py-2">
          {/* Dealer */}
          <div className="flex flex-col items-center gap-2">
            <span className="rounded-full bg-[#2b3547] px-3 py-0.5 font-mono text-xs font-bold text-white tabular-nums">
              {dealerVisibleScore}
            </span>
            <div className="flex items-center -space-x-6">
              {dealerCards.map((c, i) => (
                <PlayingCardView key={i} card={c} hidden={dealerHidden && i === 1} className="anim-card-deal" />
              ))}
            </div>
          </div>

          {/* Center felt banner */}
          <div className="rounded-lg bg-[#232c3d] px-4 py-1.5 text-center border border-white/5">
            <div className="text-[10px] font-bold tracking-wider text-slate-300 uppercase">
              Blackjack Pays 3 to 2
            </div>
            <div className="text-[9px] text-slate-400 uppercase">
              Insurance Pays 2 to 1
            </div>
          </div>

          {/* Player */}
          <div className="flex flex-col items-center gap-2">
            <div className="flex items-center -space-x-6">
              {playerCards.map((c, i) => (
                <PlayingCardView key={i} card={c} className="anim-card-deal" />
              ))}
            </div>
            <span className="rounded-full bg-[#2b3547] px-3 py-0.5 font-mono text-xs font-bold text-white tabular-nums">
              {playerScore.total}
            </span>
          </div>

          {outcome && (
            <div className="rounded-xl bg-[#192838] border border-[#2fe382]/40 px-4 py-1.5 text-sm font-bold text-[#2fe382] anim-pop-in">
              {outcome}
            </div>
          )}
        </div>
      }
      controls={
        <>
          {auto.mode === 'manual' ? (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!active}
                onClick={() => void hit()}
                className="rounded-xl bg-[#273142] py-2.5 text-xs font-bold text-white hover:bg-[#323f54] disabled:opacity-45"
              >
                Hit
              </button>
              <button
                type="button"
                disabled={!active}
                onClick={() => void finishDealer(playerCards, activeWager)}
                className="rounded-xl bg-[#273142] py-2.5 text-xs font-bold text-white hover:bg-[#323f54] disabled:opacity-45"
              >
                Stand
              </button>
              <button
                type="button"
                disabled
                className="rounded-xl bg-[#222a38] py-2.5 text-xs font-bold text-slate-500 cursor-not-allowed"
              >
                Split
              </button>
              <button
                type="button"
                disabled={!active || playerCards.length !== 2}
                onClick={() => void doubleDown()}
                className="rounded-xl bg-[#273142] py-2.5 text-xs font-bold text-white hover:bg-[#323f54] disabled:opacity-45"
              >
                Double
              </button>
            </div>
          ) : (
            <div className="rounded-xl bg-[#141b26] border border-white/5 px-3 py-2 text-[11px] text-slate-300">
              Auto strategy: <span className="font-semibold text-[#2fe382]">Hit &lt; 17 · Stand 17+</span>
            </div>
          )}
          <PrimaryBetButton
            label={auto.mode === 'auto' ? (auto.autoRunning ? 'Stop Auto' : 'Start Auto') : active ? 'Hand Active...' : 'Bet'}
            disabled={auto.mode === 'manual' && active}
            onClick={() => (auto.mode === 'auto' ? auto.toggleAuto() : void deal())}
          />
          {error && <p className="text-xs text-rose-400 font-medium">{error}</p>}
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#141b26] p-1 border border-white/5">
            {([1, 2, 3] as const).map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setHandsMode(h)}
                className={`rounded-lg py-1.5 text-[11px] font-semibold transition-colors ${
                  handsMode === h ? 'bg-[#2a3447] text-white' : 'text-slate-400'
                }`}
              >
                {h} {h === 1 ? 'Hand' : 'Hands'}
              </button>
            ))}
          </div>
        </>
      }
    />
  );
}
