import { useMemo, useState } from 'react';
import type { GameEngineContext } from '../../sdk/pluginAdapters';
import {
  getPumpMultipliers,
  getPumpSurvivalProb,
  type DifficultyLevel,
} from '../../utils/gameMath';
import { GameShell, PrimaryBetButton, ProfitReadout } from './GameShell';
import { useAutoBet, type AutoRoundOutcome } from './AutoBetPanel';

interface PumpGameProps {
  engine: GameEngineContext;
  onBack?: () => void;
}

export function PumpGame({ engine, onBack }: PumpGameProps) {
  const [betAmount, setBetAmount] = useState(10);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('easy');
  const [autoPumps, setAutoPumps] = useState(2);
  const [active, setActive] = useState(false);
  const [step, setStep] = useState(0);
  const [popped, setPopped] = useState(false);
  const [roundMeta, setRoundMeta] = useState<{ float: number; hmac: string; nonce: number } | null>(null);
  const [wins, setWins] = useState(0);
  const [losses, setLosses] = useState(0);
  const [net, setNet] = useState(0);
  const [error, setError] = useState('');

  const mults = useMemo(() => getPumpMultipliers(difficulty, 10), [difficulty]);
  const currentMult = step > 0 ? mults[step - 1] ?? mults[mults.length - 1] : 1;

  const startAndPump = async () => {
    setError('');
    if (!active) {
      if (betAmount <= 0 || betAmount > engine.balance) {
        setError('Invalid bet amount');
        return;
      }
      const deb = engine.debitForActiveRound(betAmount, 'pump', `Pump start (${difficulty})`);
      if (!deb.ok) {
        setError(deb.error || 'Insufficient balance');
        return;
      }
      setPopped(false);
      setStep(0);
      setActive(true);
    }

    const { float, hmacHex, nonce } = await engine.fairness.rollFloat(`pump-${step}`);
    setRoundMeta({ float, hmac: hmacHex, nonce });
    const survival = getPumpSurvivalProb(difficulty);

    if (float < survival) {
      setStep((s) => Math.min(mults.length, s + 1));
    } else {
      setPopped(true);
      setActive(false);
      await engine.creditForActiveRound(0, betAmount, 'pump', `Pump POPPED at step ${step + 1}`, 0, float, hmacHex, nonce);
      setLosses((l) => l + 1);
      setNet((n) => n - betAmount);
      setError('Balloon popped!');
    }
  };

  const cashout = async () => {
    if (!active || step === 0 || !roundMeta) return;
    const payout = Number((betAmount * currentMult).toFixed(6));
    await engine.creditForActiveRound(payout, betAmount, 'pump', `Pump cashout ${currentMult}×`, currentMult, roundMeta.float, roundMeta.hmac, roundMeta.nonce);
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
    const deb = engine.debitForActiveRound(betAmount, 'pump', `Pump auto (${difficulty})`);
    if (!deb.ok) {
      setError(deb.error || 'Insufficient balance');
      return { ok: false };
    }
    setPopped(false);
    setStep(0);
    const survival = getPumpSurvivalProb(difficulty);
    const targetPumps = Math.max(1, Math.min(mults.length, autoPumps));
    let curStep = 0;
    let lastMeta = { float: 0, hmac: '', nonce: 0 };

    for (let i = 0; i < targetPumps; i += 1) {
      if (!isTurbo) await new Promise((r) => setTimeout(r, 180));
      const { float, hmacHex, nonce } = await engine.fairness.rollFloat(`pump-${i}`);
      lastMeta = { float, hmac: hmacHex, nonce };
      setRoundMeta(lastMeta);
      if (float >= survival) {
        setPopped(true);
        await engine.creditForActiveRound(0, betAmount, 'pump', `Pump auto POPPED at ${i + 1}`, 0, float, hmacHex, nonce);
        setLosses((l) => l + 1);
        setNet((n) => n - betAmount);
        return { ok: true, won: false, profitDelta: -betAmount };
      }
      curStep += 1;
      setStep(curStep);
    }

    const finalMult = mults[curStep - 1] ?? mults[mults.length - 1];
    const payout = Number((betAmount * finalMult).toFixed(6));
    await engine.creditForActiveRound(payout, betAmount, 'pump', `Pump auto cashout ${finalMult}×`, finalMult, lastMeta.float, lastMeta.hmac, lastMeta.nonce);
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

  const balloonScale = 1 + step * 0.1;

  return (
    <GameShell
      title="Pump"
      gameId="pump"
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
        <div className="w-full max-w-lg flex flex-col items-center gap-6">
          {/* Multiplier Pills Row */}
          <div className="flex w-full items-center gap-1.5 overflow-x-auto pb-1">
            {mults.slice(0, 6).map((m, idx) => (
              <div
                key={idx}
                className={`flex-1 min-w-[54px] rounded-lg py-1.5 text-center font-mono text-xs font-bold tabular-nums transition-colors ${
                  step === idx + 1
                    ? 'bg-[#2fe382] text-[#091c12]'
                    : step > idx + 1
                      ? 'bg-[#1f3b2e] text-[#2fe382]'
                      : 'bg-[#252f41] text-slate-300'
                }`}
              >
                {m.toFixed(2)}×
              </div>
            ))}
          </div>

          {/* Pump Silhouette + Inflatable Glowing Balloon */}
          <div className="flex h-60 w-full items-end justify-around pb-4">
            {/* Air pump silhouette */}
            <div className="flex flex-col items-center">
              <div className={`h-3 w-16 rounded-full bg-[#2b3547] transition-transform ${active ? 'translate-y-2' : ''}`} />
              <div className="h-10 w-3 bg-[#232c3d]" />
              <div className="flex h-16 w-24 items-end justify-center gap-1.5 rounded-t-2xl bg-[#252e3f] p-3 border border-white/5">
                {[0, 1, 2, 3].map((d) => (
                  <span
                    key={d}
                    className={`h-2.5 w-2.5 rounded-full ${
                      d < step % 4 + (step > 0 ? 1 : 0) ? 'bg-[#2fe382]' : 'bg-[#384459]'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Balloon */}
            <div className="flex flex-col items-center justify-end h-52">
              <div
                className={`flex flex-col items-center transition-transform duration-300 ease-out ${
                  popped ? 'anim-balloon-pop' : ''
                }`}
                style={{ transform: popped ? undefined : `scale(${balloonScale})`, transformOrigin: 'bottom center' }}
              >
                <div className="relative flex h-28 w-24 items-center justify-center rounded-[50%_50%_50%_50%/58%_58%_42%_42%] bg-[#2fe382] shadow-[0_0_32px_rgba(47,227,130,0.45)]">
                  <span className="font-display text-xl font-black text-[#091c12] tabular-nums">
                    {currentMult.toFixed(2)}×
                  </span>
                </div>
                <div className="h-0 w-0 border-l-[6px] border-r-[6px] border-t-[8px] border-l-transparent border-r-transparent border-t-[#22b866]" />
              </div>
              <div className="h-10 w-2 rounded-b bg-[#232c3d]" />
            </div>
          </div>
        </div>
      }
      controls={
        <>
          {auto.mode === 'manual' && active && step > 0 && (
            <PrimaryBetButton label={`Cashout ${currentMult.toFixed(2)}×`} onClick={() => void cashout()} />
          )}
          <PrimaryBetButton
            variant={auto.mode === 'manual' && active && step > 0 ? 'slate' : 'green'}
            label={
              auto.mode === 'auto'
                ? (auto.autoRunning ? 'Stop Auto' : 'Start Auto')
                : active
                  ? 'Pump'
                  : 'Start / Pump'
            }
            onClick={() => (auto.mode === 'auto' ? auto.toggleAuto() : void startAndPump())}
          />
          {error && <p className="text-xs text-rose-400 font-medium">{error}</p>}
          <div className={`grid gap-2.5 ${auto.mode === 'auto' ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <label className="space-y-1">
              <span className="text-xs text-slate-400 font-medium">Difficulty</span>
              <select
                disabled={active || auto.autoRunning}
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                className="w-full rounded-xl border border-white/10 bg-[#121822] px-3 py-2.5 text-sm font-semibold text-white"
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
                <option value="expert">Expert</option>
              </select>
            </label>
            {auto.mode === 'auto' && (
              <label className="space-y-1">
                <span className="text-xs text-slate-400 font-medium">Target Pumps</span>
                <input
                  type="number"
                  min={1}
                  max={mults.length}
                  disabled={auto.autoRunning}
                  value={autoPumps}
                  onChange={(e) => setAutoPumps(Math.max(1, Math.min(mults.length, Number(e.target.value) || 1)))}
                  aria-label="Auto pumps before cashout"
                  className="w-full rounded-xl border border-white/10 bg-[#121822] px-3 py-2.5 font-mono text-sm font-bold text-[#2fe382] tabular-nums"
                />
              </label>
            )}
          </div>
          <ProfitReadout
            label={`Total Profit (${currentMult.toFixed(2)}×)`}
            value={active ? Number((betAmount * currentMult).toFixed(4)) : 0}
            currency={engine.currency}
          />
        </>
      }
    />
  );
}
