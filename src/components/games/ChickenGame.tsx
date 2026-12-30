import { useMemo, useState } from 'react';
import type { GameEngineContext } from '../../sdk/pluginAdapters';
import {
  getChickenMultipliers,
  getChickenSurvivalProb,
  type DifficultyLevel,
} from '../../utils/gameMath';
import { GameShell, PrimaryBetButton, ProfitReadout } from './GameShell';
import { useAutoBet, type AutoRoundOutcome } from './AutoBetPanel';

interface ChickenGameProps {
  engine: GameEngineContext;
  onBack?: () => void;
}

export function ChickenGame({ engine, onBack }: ChickenGameProps) {
  const [betAmount, setBetAmount] = useState(10);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('easy');
  const [autoSteps, setAutoSteps] = useState(2);
  const [active, setActive] = useState(false);
  const [lane, setLane] = useState(0); // 0 = sidewalk, 1..N = road lanes
  const [hitLane, setHitLane] = useState<number | null>(null);
  const [hopping, setHopping] = useState(false);
  const [roundMeta, setRoundMeta] = useState<{ float: number; hmac: string; nonce: number } | null>(null);
  const [wins, setWins] = useState(0);
  const [losses, setLosses] = useState(0);
  const [net, setNet] = useState(0);
  const [error, setError] = useState('');

  const mults = useMemo(() => getChickenMultipliers(difficulty, 12), [difficulty]);
  const survProb = getChickenSurvivalProb(difficulty);
  const currentMult = lane > 0 ? mults[lane - 1] ?? mults[mults.length - 1] : 1;

  const jump = async (isTurbo = false) => {
    if (hopping) return;
    setError('');
    if (!active) {
      if (betAmount <= 0 || betAmount > engine.balance) {
        setError('Invalid bet amount');
        return;
      }
      const deb = engine.debitForActiveRound(betAmount, 'chicken', `Chicken start (${difficulty})`);
      if (!deb.ok) {
        setError(deb.error || 'Insufficient balance');
        return;
      }
      setActive(true);
      setLane(0);
      setHitLane(null);
    }

    setHopping(true);
    const { float, hmacHex, nonce } = await engine.fairness.rollFloat(`chicken-${lane}`);
    setRoundMeta({ float, hmac: hmacHex, nonce });
    const nextLane = lane + 1;
    await new Promise((r) => setTimeout(r, isTurbo ? 40 : 220));
    setHopping(false);

    if (float < survProb) {
      setLane(nextLane);
      if (nextLane >= mults.length) {
        const m = mults[mults.length - 1];
        const payout = Number((betAmount * m).toFixed(6));
        await engine.creditForActiveRound(payout, betAmount, 'chicken', `Chicken CLEARED ${m}×`, m, float, hmacHex, nonce);
        setActive(false);
        setWins((w) => w + 1);
        setNet((n) => n + (payout - betAmount));
      }
    } else {
      setHitLane(nextLane);
      setActive(false);
      await engine.creditForActiveRound(0, betAmount, 'chicken', `Chicken HIT on lane ${nextLane}`, 0, float, hmacHex, nonce);
      setLosses((l) => l + 1);
      setNet((n) => n - betAmount);
      setError(`Hit on lane ${nextLane}!`);
    }
  };

  const cashout = async () => {
    if (!active || lane === 0 || !roundMeta) return;
    const payout = Number((betAmount * currentMult).toFixed(6));
    await engine.creditForActiveRound(payout, betAmount, 'chicken', `Chicken cashout ${currentMult}×`, currentMult, roundMeta.float, roundMeta.hmac, roundMeta.nonce);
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
    const deb = engine.debitForActiveRound(betAmount, 'chicken', `Chicken auto (${difficulty})`);
    if (!deb.ok) {
      setError(deb.error || 'Insufficient balance');
      return { ok: false };
    }
    setHitLane(null);
    setLane(0);
    const targetLanes = Math.max(1, Math.min(mults.length, autoSteps));
    let curLane = 0;
    let lastMeta = { float: 0, hmac: '', nonce: 0 };

    for (let i = 0; i < targetLanes; i += 1) {
      setHopping(true);
      const { float, hmacHex, nonce } = await engine.fairness.rollFloat(`chicken-${i}`);
      lastMeta = { float, hmac: hmacHex, nonce };
      setRoundMeta(lastMeta);
      await new Promise((r) => setTimeout(r, isTurbo ? 40 : 190));
      setHopping(false);
      const nextLane = curLane + 1;
      if (float >= survProb) {
        setHitLane(nextLane);
        await engine.creditForActiveRound(0, betAmount, 'chicken', `Chicken auto HIT on lane ${nextLane}`, 0, float, hmacHex, nonce);
        setLosses((l) => l + 1);
        setNet((n) => n - betAmount);
        return { ok: true, won: false, profitDelta: -betAmount };
      }
      curLane = nextLane;
      setLane(curLane);
    }

    const finalMult = mults[curLane - 1] ?? mults[mults.length - 1];
    const payout = Number((betAmount * finalMult).toFixed(6));
    await engine.creditForActiveRound(payout, betAmount, 'chicken', `Chicken auto cashout ${finalMult}×`, finalMult, lastMeta.float, lastMeta.hmac, lastMeta.nonce);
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

  const visibleStart = Math.max(0, lane - 2);
  const visibleLanes = mults.slice(visibleStart, visibleStart + 4);

  return (
    <GameShell
      title="Chicken Cross"
      gameId="chicken"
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
        <div className="relative w-full max-w-lg overflow-hidden rounded-2xl bg-[#18202c] border border-white/10 h-64 flex">
          {/* Grass + Traffic Light Sidewalk */}
          <div className="relative w-24 shrink-0 bg-[#2a5c46] flex flex-col items-center justify-between py-4 border-r-[6px] border-[#334155]">
            <div className="flex flex-col gap-1 rounded-lg bg-[#1e293b] p-1.5 border border-white/10">
              <span className="h-3.5 w-3.5 rounded-full bg-rose-500/35" />
              <span className={`h-3.5 w-3.5 rounded-full ${active ? 'bg-[#2fe382] shadow-[0_0_8px_#2fe382]' : 'bg-emerald-500/35'}`} />
            </div>

            {lane === 0 && (
              <div className={`text-4xl select-none ${hopping ? 'anim-hop' : ''}`} aria-label="Chicken">
                🐔
              </div>
            )}

            <div className="rounded bg-[#facc15] px-1.5 py-0.5 text-[9px] font-black text-[#111318] rotate-45">
              GO
            </div>
          </div>

          {/* Road Lanes with Manholes */}
          <div className="flex-1 grid grid-cols-4 divide-x-2 divide-dashed divide-white/15">
            {visibleLanes.map((m, idx) => {
              const actualLane = visibleStart + idx + 1;
              const isHere = lane === actualLane;
              const isHit = hitLane === actualLane;
              const passed = lane > actualLane;

              return (
                <div
                  key={actualLane}
                  className={`relative flex flex-col items-center justify-center gap-3 p-2 transition-colors ${
                    isHit ? 'bg-rose-950/60' : passed ? 'bg-[#192b27]' : 'bg-[#1b2330]'
                  }`}
                >
                  {isHere && (
                    <div className={`absolute top-6 text-4xl select-none ${hopping ? 'anim-hop' : 'anim-pop-in'}`}>
                      🐔
                    </div>
                  )}
                  {isHit && (
                    <div className="absolute top-6 text-3xl anim-shake">
                      🚗
                    </div>
                  )}

                  {/* Manhole cover */}
                  <div className={`mt-14 h-12 w-12 rounded-full border-4 flex items-center justify-center ${
                    passed || isHere
                      ? 'border-[#2fe382] bg-[#0f241c]'
                      : 'border-[#334155] bg-[#111722]'
                  }`}>
                    <div className="h-5 w-7 border-y-2 border-white/15" />
                  </div>

                  <span
                    className={`rounded-md px-2 py-1 font-mono text-[10px] font-bold tabular-nums ${
                      passed || isHere
                        ? 'bg-[#2fe382] text-[#091c12]'
                        : 'bg-[#283346] text-slate-200'
                    }`}
                  >
                    {m.toFixed(2)}×
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      }
      controls={
        <>
          {auto.mode === 'manual' && active && lane > 0 && (
            <PrimaryBetButton label={`Cashout ${currentMult.toFixed(2)}×`} onClick={() => void cashout()} />
          )}
          <PrimaryBetButton
            variant={auto.mode === 'manual' && active && lane > 0 ? 'slate' : 'green'}
            label={
              auto.mode === 'auto'
                ? (auto.autoRunning ? 'Stop Auto' : 'Start Auto')
                : active
                  ? 'Jump'
                  : 'Start / Jump'
            }
            onClick={() => (auto.mode === 'auto' ? auto.toggleAuto() : void jump(auto.turbo))}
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
                <span className="text-xs text-slate-400 font-medium">Target Lanes</span>
                <input
                  type="number"
                  min={1}
                  max={mults.length}
                  disabled={auto.autoRunning}
                  value={autoSteps}
                  onChange={(e) => setAutoSteps(Math.max(1, Math.min(mults.length, Number(e.target.value) || 1)))}
                  aria-label="Auto lanes before cashout"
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
