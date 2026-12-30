import { createContext, useContext, useState, type ReactNode } from 'react';
import {
  ShieldCheck,
  Settings,
  BarChart2,
  Heart,
  Zap,
  ChevronLeft,
  Plug,
} from 'lucide-react';
import type { GameEngineContext } from '../../sdk/pluginAdapters';
import { formatCoinAmount } from '../../utils/wallet';

export const GameShellEmbedContext = createContext<{
  embedded: boolean;
  showPlugins: boolean;
  togglePlugins: () => void;
} | null>(null);

interface GameShellProps {
  title: string;
  gameId: string;
  engine: GameEngineContext;
  stage: ReactNode;
  controls: ReactNode;
  betAmount?: number;
  onChangeBet?: (value: number) => void;
  showBetInput?: boolean;
  showModeTabs?: boolean;
  mode?: 'manual' | 'auto';
  onModeChange?: (mode: 'manual' | 'auto') => void;
  turbo?: boolean;
  onToggleTurbo?: () => void;
  autoPanel?: ReactNode;
  sessionWins?: number;
  sessionLosses?: number;
  sessionProfit?: number;
  onBack?: () => void;
}

export function GameShell({
  title,
  gameId,
  engine,
  stage,
  controls,
  betAmount = 10,
  onChangeBet,
  showBetInput = true,
  showModeTabs = true,
  mode = 'manual',
  onModeChange,
  turbo = false,
  onToggleTurbo,
  autoPanel,
  sessionWins = 0,
  sessionLosses = 0,
  sessionProfit = 0,
  onBack,
}: GameShellProps) {
  const embedCtx = useContext(GameShellEmbedContext);
  const [favorite, setFavorite] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [localShowPlugins, setLocalShowPlugins] = useState(false);
  const showPlugins = embedCtx ? embedCtx.showPlugins : localShowPlugins;
  const togglePlugins = embedCtx ? embedCtx.togglePlugins : () => setLocalShowPlugins((s) => !s);

  const cur = engine.currency;
  const bal = engine.balance;

  return (
    <div className="w-full space-y-3">
      {/* Compact back / title strip (hidden when embedded in PortWorkspaceView header) */}
      {!embedCtx?.embedded && (
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label="Back to lobby"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1d2532] text-slate-300 hover:bg-[#273142] hover:text-white transition-colors shrink-0"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            )}
            <h1 className="font-display text-base sm:text-lg font-bold text-white truncate">
              {title}
            </h1>
            <span className="hidden sm:inline rounded-md bg-[#1d2532] px-2 py-0.5 font-mono text-[10px] text-slate-400">
              {gameId}
            </span>
          </div>

          <button
            type="button"
            onClick={togglePlugins}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#1a2230] px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:border-emerald-400/50 hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Plug className="h-3.5 w-3.5 text-[#22d37a]" />
            <span>Plugins</span>
          </button>
        </div>
      )}

      {/* Plugin connection drawer showing active injectable Fairness/Wallet/DB adapters */}
      {showPlugins && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-xl border border-white/10 bg-[#141b26] p-3 text-xs">
          <div className="rounded-lg bg-[#1c2533] p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Fairness Hook</div>
            <div className="mt-0.5 font-semibold text-white truncate">{engine.registryInfo.fairness.label}</div>
            <div className="mt-0.5 font-mono text-[10px] text-[#22d37a]">{engine.registryInfo.fairness.id}</div>
          </div>
          <div className="rounded-lg bg-[#1c2533] p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Wallet Hook</div>
            <div className="mt-0.5 font-semibold text-white truncate">{engine.registryInfo.wallet.label}</div>
            <div className="mt-0.5 font-mono text-[10px] text-[#22d37a]">{engine.registryInfo.wallet.id}</div>
          </div>
          <div className="rounded-lg bg-[#1c2533] p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Database Hook</div>
            <div className="mt-0.5 font-semibold text-white truncate">{engine.registryInfo.database.label}</div>
            <div className="mt-0.5 font-mono text-[10px] text-[#22d37a]">{engine.registryInfo.database.id}</div>
          </div>
        </div>
      )}

      {/* Main Game Frame matching Gamba dark slate aesthetic */}
      <div className="overflow-hidden rounded-2xl border border-white/5 bg-[#1b2230] shadow-2xl">
        <div className="flex flex-col lg:flex-row-reverse">
          {/* Animated Stage */}
          <div className="relative flex-1 min-w-0 bg-[#141b26] p-3 sm:p-5 flex flex-col items-center justify-center min-h-[290px] sm:min-h-[380px] lg:min-h-[480px]">
            {stage}
          </div>

          {/* Control Sidebar / Mobile Stacked Controls */}
          <div className="w-full lg:w-[340px] shrink-0 bg-[#1d2534] p-3.5 sm:p-4 flex flex-col gap-3 border-t lg:border-t-0 lg:border-r border-white/5">
            {controls}

            {showBetInput && onChangeBet && (
              <BetAmountField
                value={betAmount}
                currency={cur}
                balance={bal}
                onChange={onChangeBet}
              />
            )}

            {mode === 'auto' && autoPanel}

            {showModeTabs && onModeChange && (
              <div className="flex items-center gap-1 rounded-xl bg-[#141b26] p-1 border border-white/5">
                <button
                  type="button"
                  onClick={() => onModeChange('manual')}
                  className={`flex-1 rounded-lg py-2 text-xs font-semibold transition-colors ${
                    mode === 'manual' ? 'bg-[#2a3447] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Manual
                </button>
                <button
                  type="button"
                  onClick={() => onModeChange('auto')}
                  className={`flex-1 rounded-lg py-2 text-xs font-semibold transition-colors ${
                    mode === 'auto' ? 'bg-[#2a3447] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Auto
                </button>
                {onToggleTurbo && (
                  <button
                    type="button"
                    onClick={onToggleTurbo}
                    aria-label="Toggle turbo mode"
                    aria-pressed={turbo}
                    title="Turbo mode (faster rounds)"
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-[11px] font-bold transition-colors border whitespace-nowrap shrink-0 ${
                      turbo
                        ? 'bg-[#22d37a]/20 text-[#22d37a] border-[#22d37a]/40 shadow-[0_0_12px_rgba(34,211,122,0.2)]'
                        : 'border-transparent text-slate-400 hover:text-white hover:bg-[#212a3b]'
                    }`}
                  >
                    <Zap className="h-3.5 w-3.5" fill={turbo ? 'currentColor' : 'none'} />
                    <span>Turbo</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Optional compact session stats drawer */}
        {showStats && (
          <div className="grid grid-cols-3 gap-2 border-t border-white/5 bg-[#151c28] px-4 py-2.5 text-center text-xs">
            <div>
              <div className="text-[10px] text-slate-400">Wins</div>
              <div className="font-mono font-bold text-[#22d37a] tabular-nums">{sessionWins}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Losses</div>
              <div className="font-mono font-bold text-rose-400 tabular-nums">{sessionLosses}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Session Net</div>
              <div className={`font-mono font-bold tabular-nums ${sessionProfit >= 0 ? 'text-[#22d37a]' : 'text-rose-400'}`}>
                {sessionProfit >= 0 ? '+' : ''}
                {formatCoinAmount(sessionProfit, cur)} {cur}
              </div>
            </div>
          </div>
        )}

        {/* Bottom Utility Bar matching screenshots */}
        <div className="flex items-center justify-between border-t border-white/5 bg-[#18202c] px-3.5 py-2.5">
          <div className="flex items-center gap-3 text-slate-400">
            <button
              type="button"
              onClick={togglePlugins}
              aria-label="Plugin settings"
              className="hover:text-white transition-colors"
            >
              <Settings className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowStats((s) => !s)}
              aria-label="Toggle live session stats"
              className={`transition-colors ${showStats ? 'text-[#22d37a]' : 'hover:text-white'}`}
            >
              <BarChart2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setFavorite((f) => !f)}
              aria-label="Favorite game"
              className={`transition-colors ${favorite ? 'text-rose-500' : 'hover:text-white'}`}
            >
              <Heart className="h-4 w-4" fill={favorite ? 'currentColor' : 'none'} />
            </button>
          </div>

          <button
            type="button"
            onClick={engine.onOpenFairness}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#273142] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#323f54] transition-colors"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-slate-300" />
            <span>Fairness</span>
          </button>
        </div>
      </div>
    </div>
  );
}

interface BetAmountFieldProps {
  label?: string;
  value: number;
  currency: string;
  balance: number;
  onChange: (next: number) => void;
}

export function BetAmountField({
  label = 'Bet Amount',
  value,
  currency,
  balance,
  onChange,
}: BetAmountFieldProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-400 font-medium">{label}</span>
        <span className="font-mono text-slate-300 tabular-nums">
          {balance.toFixed(4)} {currency}
        </span>
      </div>
      <div className="flex items-center rounded-xl border border-white/10 bg-[#121822] overflow-hidden focus-within:border-[#22d37a]/60">
        <span className="pl-3 pr-1 text-xs font-bold text-slate-500">$</span>
        <input
          type="number"
          min="0"
          step="any"
          value={value}
          onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))}
          aria-label={label}
          className="w-full min-w-0 bg-transparent py-2.5 pr-2 font-mono text-sm font-semibold text-white tabular-nums focus:outline-none"
        />
        <div className="flex items-center divide-x divide-white/10 bg-[#232c3d] shrink-0">
          <button
            type="button"
            onClick={() => onChange(Number(Math.max(0.01, value / 2).toFixed(4)))}
            className="px-2.5 py-2.5 text-xs font-semibold text-slate-200 hover:bg-[#2e3a50] transition-colors"
          >
            ½
          </button>
          <button
            type="button"
            onClick={() => onChange(Number(Math.min(balance, Math.max(0.01, value * 2)).toFixed(4)))}
            className="px-2.5 py-2.5 text-xs font-semibold text-slate-200 hover:bg-[#2e3a50] transition-colors"
          >
            x2
          </button>
          <button
            type="button"
            onClick={() => onChange(Number(Math.max(0, balance).toFixed(4)))}
            className="px-2.5 py-2.5 text-xs font-semibold text-slate-200 hover:bg-[#2e3a50] transition-colors"
          >
            Max
          </button>
        </div>
      </div>
    </div>
  );
}

export function ProfitReadout({
  label,
  value,
  currency,
}: {
  label: string;
  value: number;
  currency: string;
}) {
  return (
    <div className="w-full space-y-1.5">
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="text-slate-400 font-medium truncate">{label}</span>
        <span className="font-mono text-slate-400 tabular-nums whitespace-nowrap shrink-0">
          {value.toFixed(4)} {currency}
        </span>
      </div>
      <div className="flex items-center gap-2 rounded-xl border border-white/5 bg-[#252f41] px-3 py-2.5">
        <span className="text-xs font-bold text-slate-400">$</span>
        <span className="font-mono text-sm font-bold text-white tabular-nums">
          {value.toFixed(2)}
        </span>
      </div>
    </div>
  );
}

export function PrimaryBetButton({
  label,
  disabled,
  onClick,
  variant = 'green',
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  variant?: 'green' | 'slate';
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`w-full rounded-xl py-3 text-sm font-bold tracking-wide transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed ${
        variant === 'green'
          ? 'bg-[#2fe382] text-[#091c12] hover:bg-[#49ec95] shadow-[0_6px_22px_rgba(47,227,130,0.25)]'
          : 'bg-[#2b3547] text-white hover:bg-[#364259]'
      }`}
    >
      {label}
    </button>
  );
}
