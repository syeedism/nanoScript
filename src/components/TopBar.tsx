import { ChevronDown, Menu, Wallet, AlignRight, Shield } from 'lucide-react';
import type { CurrencyCode, UserProfile, WalletBalances } from '../types/platform';
import { formatDimmedBalance, formatUsdValue, coinToUsd } from '../utils/wallet';
import { CurrencyIcon } from './CurrencyIcon';

interface TopBarProps {
  activeCurrency: CurrencyCode;
  displayInUsd: boolean;
  walletBalances: WalletBalances;
  user: UserProfile;
  isAdminSession?: boolean;
  onGoHome: () => void;
  onOpenCurrencyPicker: () => void;
  onOpenWalletModal: () => void;
  onOpenProfileMenu: () => void;
  onOpenLogin: () => void;
  onOpenMobileMenu: () => void;
}

export function TopBar({
  activeCurrency,
  displayInUsd,
  walletBalances,
  user,
  isAdminSession = false,
  onGoHome,
  onOpenCurrencyPicker,
  onOpenWalletModal,
  onOpenProfileMenu,
  onOpenLogin,
  onOpenMobileMenu,
}: TopBarProps) {
  const balance = walletBalances[activeCurrency] || 0;
  const split = formatDimmedBalance(balance, activeCurrency);
  const usdStr = formatUsdValue(coinToUsd(balance, activeCurrency));

  return (
    <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between gap-2 bg-[#23262b] px-3 sm:px-5 border-b border-white/5">
      {/* Left: Gradient Brand Mark + Hamburger */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onGoHome}
          aria-label="NanoVault home"
          className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <svg viewBox="0 0 36 24" className="h-6 w-8 shrink-0" aria-hidden="true">
            <defs>
              <linearGradient id="nv-logo-g" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#f97316" />
                <stop offset="50%" stopColor="#a855f7" />
                <stop offset="100%" stopColor="#6366f1" />
              </linearGradient>
            </defs>
            <path
              d="M4 17V9a5 5 0 0 1 10 0v6a5 5 0 0 0 10 0V9a5 5 0 0 1 8-4"
              fill="none"
              stroke="url(#nv-logo-g)"
              strokeWidth="4.2"
              strokeLinecap="round"
            />
          </svg>
          <span className="hidden md:inline font-display text-base font-extrabold tracking-tight text-white">
            NanoVault
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="inline-flex lg:hidden h-9 w-9 items-center justify-center rounded-full bg-[#2e3239] text-ink-secondary hover:text-white transition-colors shrink-0"
        >
          <Menu className="h-4 w-4" />
        </button>
      </div>

      {/* Center: Balance Capsule + Signature Purple Wallet Pill — Screenshots 4 & 5 */}
      <div className="flex min-w-0 items-center rounded-full bg-[#191b1f] p-0.5 pl-1 border border-white/5">
        <button
          type="button"
          onClick={onOpenCurrencyPicker}
          aria-label={`Active currency ${activeCurrency}, balance ${displayInUsd ? usdStr : `${split.main}${split.muted}`}`}
          className="flex min-w-0 items-center gap-2 rounded-l-full px-2 sm:px-3 py-1 text-left hover:bg-white/5 transition-colors"
        >
          <CurrencyIcon code={activeCurrency} size={22} />
          <span className="flex flex-col leading-none min-w-0">
            <span className="flex items-center gap-1 text-[10px] font-semibold text-ink-secondary">
              <span>{activeCurrency}</span>
              <ChevronDown className="h-3 w-3 text-ink-muted" />
            </span>
            <span className="mt-0.5 font-mono text-xs sm:text-sm tabular-nums truncate">
              {displayInUsd ? (
                <span className="font-bold text-white">{usdStr}</span>
              ) : (
                <>
                  <span className="font-bold text-white">{split.main}</span>
                  <span className="text-ink-muted/70">{split.muted}</span>
                </>
              )}
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenWalletModal}
          aria-label="Wallet"
          className="btn-ng-purple inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 sm:px-5 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0"
        >
          <Wallet className="h-4 w-4 shrink-0" />
          <span className="hidden sm:inline">Wallet</span>
        </button>
      </div>

      {/* Right: Avatar + Profile Menu / Sign In */}
      <div className="flex items-center shrink-0">
        {user.signedIn ? (
          <button
            type="button"
            onClick={onOpenProfileMenu}
            aria-label="Open profile menu"
            className="flex items-center gap-1.5 rounded-full bg-[#2e3239] p-0.5 pr-2.5 hover:bg-[#383d46] transition-colors shrink-0"
          >
            <span className={`relative flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br ${user.avatarAccent || 'from-violet-500 to-indigo-700'} text-[11px] font-bold text-white border border-white/20`}>
              {user.username.slice(0, 2).toUpperCase()}
              {isAdminSession && (
                <span className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-amber-400 text-[#141519] border border-[#23262b]">
                  <Shield className="h-2 w-2" />
                </span>
              )}
            </span>
            <AlignRight className="h-4 w-4 text-ink-secondary hidden sm:block" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenLogin}
            className="btn-ng-purple rounded-full px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0"
          >
            Sign in
          </button>
        )}
      </div>
    </header>
  );
}
