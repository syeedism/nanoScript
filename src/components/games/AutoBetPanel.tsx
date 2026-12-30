import { useCallback, useEffect, useRef, useState } from 'react';
import { Infinity as InfinityIcon, Zap } from 'lucide-react';

export interface AutoBetConfig {
  maxBets: number; // 0 = unlimited
  stopProfit: number; // 0 = disabled
  stopLoss: number; // 0 = disabled
  onWinPct: number; // 0 = keep/reset base bet
  onLossPct: number; // 0 = keep/reset base bet
}

export const DEFAULT_AUTO_CONFIG: AutoBetConfig = {
  maxBets: 10,
  stopProfit: 0,
  stopLoss: 0,
  onWinPct: 0,
  onLossPct: 0,
};

export interface AutoRoundOutcome {
  ok: boolean;
  won?: boolean;
  profitDelta?: number; // payout - wager for this round
}

interface UseAutoBetOptions {
  baseBet: number;
  balance: number;
  onChangeBet: (next: number) => void;
  sessionProfit: number;
  runRound: (turbo: boolean) => Promise<AutoRoundOutcome>;
  delayMs?: { normal: number; turbo: number };
  onError?: (msg: string) => void;
}

export function useAutoBet({
  baseBet,
  balance,
  onChangeBet,
  sessionProfit,
  runRound,
  delayMs = { normal: 460, turbo: 140 },
  onError,
}: UseAutoBetOptions) {
  const [mode, setMode] = useState<'manual' | 'auto'>('manual');
  const [turbo, setTurbo] = useState(false);
  const [autoRunning, setAutoRunning] = useState(false);
  const [autoConfig, setAutoConfig] = useState<AutoBetConfig>(DEFAULT_AUTO_CONFIG);
  const [autoCount, setAutoCount] = useState(0);

  const runningRef = useRef(false);
  const inFlightRef = useRef(false);
  const roundFnRef = useRef(runRound);
  const configRef = useRef(autoConfig);
  const turboRef = useRef(turbo);
  const balanceRef = useRef(balance);
  const betRef = useRef(baseBet);
  const startBetRef = useRef(baseBet);
  const onChangeBetRef = useRef(onChangeBet);
  const onErrorRef = useRef(onError);
  const sessionProfitRef = useRef(sessionProfit);
  const startNetRef = useRef(0);
  const completedRef = useRef(0);

  roundFnRef.current = runRound;
  configRef.current = autoConfig;
  turboRef.current = turbo;
  balanceRef.current = balance;
  betRef.current = baseBet;
  onChangeBetRef.current = onChangeBet;
  onErrorRef.current = onError;
  sessionProfitRef.current = sessionProfit;

  const stopAuto = useCallback(() => {
    runningRef.current = false;
    setAutoRunning(false);
  }, []);

  const startAuto = useCallback(() => {
    if (betRef.current <= 0 || betRef.current > balanceRef.current) {
      onErrorRef.current?.('Invalid bet amount');
      return;
    }
    startBetRef.current = betRef.current;
    startNetRef.current = sessionProfitRef.current;
    completedRef.current = 0;
    setAutoCount(0);
    runningRef.current = true;
    setAutoRunning(true);
  }, []);

  const toggleAuto = useCallback(() => {
    if (runningRef.current) stopAuto();
    else startAuto();
  }, [startAuto, stopAuto]);

  const handleModeChange = useCallback(
    (next: 'manual' | 'auto') => {
      setMode(next);
      if (next === 'manual') stopAuto();
    },
    [stopAuto],
  );

  useEffect(() => {
    if (!autoRunning) return;
    let cancelled = false;
    let timer: number | undefined;

    const loop = async () => {
      if (cancelled || !runningRef.current) return;
      if (inFlightRef.current) {
        timer = window.setTimeout(loop, 60);
        return;
      }

      const cfg = configRef.current;
      if (cfg.maxBets > 0 && completedRef.current >= cfg.maxBets) {
        stopAuto();
        return;
      }
      if (betRef.current <= 0 || betRef.current > balanceRef.current) {
        onErrorRef.current?.('AutoBet stopped: insufficient balance');
        stopAuto();
        return;
      }

      inFlightRef.current = true;
      let outcome: AutoRoundOutcome = { ok: false };
      try {
        outcome = await roundFnRef.current(turboRef.current);
      } catch {
        outcome = { ok: false };
      } finally {
        inFlightRef.current = false;
      }

      if (cancelled || !runningRef.current) return;
      if (!outcome.ok) {
        stopAuto();
        return;
      }

      completedRef.current += 1;
      setAutoCount(completedRef.current);

      // Compute next bet from win/loss progression
      const pct = outcome.won ? cfg.onWinPct : cfg.onLossPct;
      if (pct > 0) {
        const nextBet = Number(
          Math.min(balanceRef.current, Math.max(0.01, betRef.current * (1 + pct / 100))).toFixed(4),
        );
        if (nextBet > 0) onChangeBetRef.current(nextBet);
      } else if (startBetRef.current > 0 && betRef.current !== startBetRef.current) {
        onChangeBetRef.current(startBetRef.current);
      }

      // Evaluate stop-profit / stop-loss relative to auto session start
      const delta = (sessionProfitRef.current - startNetRef.current) + (outcome.profitDelta ?? 0);
      if (cfg.stopProfit > 0 && delta >= cfg.stopProfit) {
        stopAuto();
        return;
      }
      if (cfg.stopLoss > 0 && -delta >= cfg.stopLoss) {
        stopAuto();
        return;
      }
      if (cfg.maxBets > 0 && completedRef.current >= cfg.maxBets) {
        stopAuto();
        return;
      }

      timer = window.setTimeout(loop, turboRef.current ? delayMs.turbo : delayMs.normal);
    };

    timer = window.setTimeout(loop, 40);

    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [autoRunning, delayMs.normal, delayMs.turbo, stopAuto]);

  useEffect(() => {
    return () => {
      runningRef.current = false;
    };
  }, []);

  const panel = (
    <AutoBetPanel
      config={autoConfig}
      onChange={setAutoConfig}
      running={autoRunning}
      completed={autoCount}
      turbo={turbo}
      disabled={autoRunning}
    />
  );

  return {
    mode,
    setMode: handleModeChange,
    turbo,
    setTurbo,
    toggleTurbo: () => setTurbo((t) => !t),
    autoRunning,
    autoConfig,
    setAutoConfig,
    autoCount,
    startAuto,
    stopAuto,
    toggleAuto,
    panel,
  };
}

interface AutoBetPanelProps {
  config: AutoBetConfig;
  onChange: (next: AutoBetConfig) => void;
  running: boolean;
  completed: number;
  turbo: boolean;
  disabled?: boolean;
}

export function AutoBetPanel({
  config,
  onChange,
  running,
  completed,
  turbo,
  disabled = false,
}: AutoBetPanelProps) {
  const update = (patch: Partial<AutoBetConfig>) => onChange({ ...config, ...patch });

  return (
    <div className="rounded-xl border border-white/8 bg-[#141b26] p-3 space-y-2.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-slate-300">AutoBet Settings</span>
        <div className="flex items-center gap-1.5">
          {turbo && (
            <span className="inline-flex items-center gap-1 rounded-md bg-[#22d37a]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#22d37a]">
              <Zap className="h-2.5 w-2.5" />
              Turbo
            </span>
          )}
          {running && (
            <span className="rounded-md bg-amber-400/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300 tabular-nums">
              {completed}
              {config.maxBets > 0 ? `/${config.maxBets}` : ''}
            </span>
          )}
        </div>
      </div>

      {/* Number of Bets + quick chips */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span>Number of Bets</span>
          <span className="inline-flex items-center gap-1 text-[10px] text-slate-500">
            0 = <InfinityIcon className="h-3 w-3" />
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <input
            type="number"
            min={0}
            max={10000}
            disabled={disabled}
            value={config.maxBets}
            onChange={(e) => update({ maxBets: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
            aria-label="Number of auto bets"
            className="w-20 min-w-0 rounded-lg border border-white/10 bg-[#1d2534] px-2.5 py-1.5 font-mono text-xs font-semibold text-white tabular-nums focus:border-[#22d37a]/60 focus:outline-none disabled:opacity-60"
          />
          <div className="flex flex-1 items-center gap-1">
            {[
              { label: '∞', value: 0 },
              { label: '10', value: 10 },
              { label: '25', value: 25 },
              { label: '100', value: 100 },
            ].map((chip) => (
              <button
                key={chip.label}
                type="button"
                disabled={disabled}
                onClick={() => update({ maxBets: chip.value })}
                className={`flex-1 rounded-lg py-1.5 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                  config.maxBets === chip.value
                    ? 'bg-[#2fe382] text-[#091c12]'
                    : 'bg-[#222b3b] text-slate-300 hover:bg-[#2c384d]'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* On Win / On Loss Increase % */}
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-[11px] text-slate-400">On Win (%)</span>
          <input
            type="number"
            min={0}
            max={500}
            step="1"
            disabled={disabled}
            value={config.onWinPct}
            onChange={(e) => update({ onWinPct: Math.max(0, Math.min(500, Number(e.target.value) || 0)) })}
            aria-label="Increase bet on win percent"
            className="w-full rounded-lg border border-white/10 bg-[#1d2534] px-2.5 py-1.5 font-mono text-xs font-semibold text-white tabular-nums focus:border-[#22d37a]/60 focus:outline-none disabled:opacity-60"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-slate-400">On Loss (%)</span>
          <input
            type="number"
            min={0}
            max={500}
            step="1"
            disabled={disabled}
            value={config.onLossPct}
            onChange={(e) => update({ onLossPct: Math.max(0, Math.min(500, Number(e.target.value) || 0)) })}
            aria-label="Increase bet on loss percent"
            className="w-full rounded-lg border border-white/10 bg-[#1d2534] px-2.5 py-1.5 font-mono text-xs font-semibold text-white tabular-nums focus:border-[#22d37a]/60 focus:outline-none disabled:opacity-60"
          />
        </label>
      </div>

      {/* Stop Profit / Stop Loss */}
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-[11px] text-slate-400">Stop Profit ($)</span>
          <input
            type="number"
            min={0}
            step="any"
            disabled={disabled}
            value={config.stopProfit}
            onChange={(e) => update({ stopProfit: Math.max(0, Number(e.target.value) || 0) })}
            aria-label="Stop on profit"
            className="w-full rounded-lg border border-white/10 bg-[#1d2534] px-2.5 py-1.5 font-mono text-xs font-semibold text-white tabular-nums focus:border-[#22d37a]/60 focus:outline-none disabled:opacity-60"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-slate-400">Stop Loss ($)</span>
          <input
            type="number"
            min={0}
            step="any"
            disabled={disabled}
            value={config.stopLoss}
            onChange={(e) => update({ stopLoss: Math.max(0, Number(e.target.value) || 0) })}
            aria-label="Stop on loss"
            className="w-full rounded-lg border border-white/10 bg-[#1d2534] px-2.5 py-1.5 font-mono text-xs font-semibold text-white tabular-nums focus:border-[#22d37a]/60 focus:outline-none disabled:opacity-60"
          />
        </label>
      </div>
    </div>
  );
}
