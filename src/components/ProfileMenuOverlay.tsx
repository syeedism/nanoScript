import {
  User,
  BarChart2,
  ReceiptText,
  ShieldCheck,
  Code2,
  Wallet,
  ArrowLeftRight,
  Landmark,
  Gift,
  Diamond,
  LogOut,
  Settings,
} from 'lucide-react';
import type { AppView, UserProfile } from '../types/platform';
import type { WalletTab } from './WalletModal';

interface ProfileMenuOverlayProps {
  open: boolean;
  user: UserProfile;
  onClose: () => void;
  onNavigate: (view: AppView) => void;
  onOpenWallet: (tab: WalletTab) => void;
  onOpenLogin: () => void;
  onSignOut: () => void;
}

export function ProfileMenuOverlay({
  open,
  user,
  onClose,
  onNavigate,
  onOpenWallet,
  onOpenLogin,
  onSignOut,
}: ProfileMenuOverlayProps) {
  if (!open) return null;

  const pct = Math.min(100, Math.round((user.vipXp / Math.max(1, user.vipNextXp)) * 100));
  const needed = Math.max(0, user.vipNextXp - user.vipXp);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex justify-center sm:justify-end sm:pr-4 pt-14"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Account menu"
    >
      <div
        className="w-full max-w-[420px] self-start bg-[#1e2024] sm:rounded-2xl border-b sm:border border-white/10 shadow-2xl p-5 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* User Row — Screenshot 5 */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-indigo-700 text-lg font-display font-bold text-white border-2 border-white/15">
              {user.username.slice(0, 2).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="font-display text-base font-bold text-white truncate">
                {user.signedIn ? user.username : 'Guest'}
              </p>
              <div className="mt-1 flex items-center gap-1">
                {Array.from({ length: 6 }).map((_, i) => (
                  <span
                    key={i}
                    className={`h-2.5 w-2.5 rotate-45 rounded-[2px] ${
                      i < user.vipLevel ? 'bg-slate-200' : 'bg-[#353942]'
                    }`}
                    aria-hidden="true"
                  />
                ))}
                <span className="ml-1.5 rounded bg-[#2f333c] px-1.5 py-0.5 text-[10px] font-bold text-ink-secondary">
                  V{user.vipLevel}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigate('wallet');
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-white whitespace-nowrap"
          >
            <Settings className="h-3.5 w-3.5" />
            <span>Global Settings</span>
          </button>
        </div>

        {/* VIP Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-white">vip {user.vipLevel}</span>
            <span>
              <span className="text-ink-muted">Need {needed} xp </span>
              <span className="font-semibold text-white ml-1">vip {user.vipLevel + 1}</span>
            </span>
          </div>
          <div className="flex items-center gap-3">
            <div className="h-2.5 flex-1 rounded-full bg-[#30343d] overflow-hidden">
              <div
                className="h-full rounded-full bg-slate-200 transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="font-mono text-xs tabular-nums text-ink-secondary">{pct}%</span>
          </div>
        </div>

        {/* 2-Column Action Menu Card */}
        <div className="rounded-2xl bg-[#272a30] p-4 grid grid-cols-2 gap-x-4 gap-y-1">
          {[
            { label: 'User Info', icon: User, action: () => (user.signedIn ? onNavigate('wallet') : onOpenLogin()) },
            { label: 'Wallet', icon: Wallet, action: () => onOpenWallet('deposit') },
            { label: 'Statistics', icon: BarChart2, action: () => onNavigate('fairness') },
            { label: 'NGSwap', icon: ArrowLeftRight, action: () => onOpenWallet('swap') },
            { label: 'Transactions', icon: ReceiptText, action: () => onNavigate('ledger') },
            { label: 'Vault Pro', icon: Landmark, action: () => onOpenWallet('vault') },
            { label: 'Fairness', icon: ShieldCheck, action: () => onNavigate('fairness') },
            { label: 'Reward', icon: Gift, action: () => onOpenWallet('deposit') },
            { label: 'Port SDK', icon: Code2, action: () => onNavigate('sdk') },
            { label: 'VIP Club', icon: Diamond, action: () => onNavigate('ports') },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  onClose();
                  item.action();
                }}
                className="flex items-center gap-2.5 rounded-lg px-2 py-2.5 text-left text-xs font-medium text-ink-secondary hover:bg-surface-hover hover:text-white transition-colors"
              >
                <Icon className="h-4 w-4 shrink-0 text-ink-muted" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Logout / Sign In */}
        <div className="flex items-center justify-between pt-1">
          {user.signedIn ? (
            <button
              type="button"
              onClick={() => {
                onSignOut();
                onClose();
              }}
              className="inline-flex items-center gap-2.5 rounded-lg px-2 py-2 text-xs font-medium text-ink-secondary hover:text-white transition-colors"
            >
              <LogOut className="h-4 w-4" />
              <span>Logout</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenLogin();
              }}
              className="btn-ng-purple w-full rounded-full py-2.5 text-xs font-bold"
            >
              Sign in / Switch account
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
