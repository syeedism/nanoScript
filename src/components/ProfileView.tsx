import { useMemo, useState } from 'react';
import {
  Copy,
  Check,
  ShieldCheck,
  Edit3,
  Crown,
  Gift,
  Lock,
  Sparkles,
  TrendingUp,
  Award,
  EyeOff,
  Eye,
  Wallet,
  Calendar,
  Activity,
  ChevronRight,
  Shield,
} from 'lucide-react';
import type {
  AppView,
  FairnessRoll,
  GamePort,
  LedgerEntry,
  UserProfile,
  WalletBalances,
} from '../types/platform';
import {
  VIP_TIERS,
  computeClaimableRakebackUsd,
  getVipProgress,
} from '../utils/vip';
import {
  calculatePortfolioUsd as computeTotalUsdValue,
  formatCoinAmount,
  formatUsdValue as formatUsd,
} from '../utils/wallet';

interface ProfileViewProps {
  user: UserProfile;
  isAdminSession: boolean;
  walletBalances: WalletBalances;
  vaultBalances: WalletBalances;
  rollHistory: FairnessRoll[];
  ledger: LedgerEntry[];
  gamePorts: GamePort[];
  vipRewardsEnabled: boolean;
  onUpdateProfile: (patch: Partial<Pick<UserProfile, 'username' | 'bio' | 'avatarAccent' | 'hideStats'>>) => void;
  onClaimLevelBonus: (level: number) => void;
  onClaimRakeback: () => void;
  onToggleTwoFactor: () => void;
  onNavigate: (view: AppView) => void;
  onOpenLogin: () => void;
}

const AVATAR_GRADIENTS = [
  'from-violet-500 to-indigo-700',
  'from-emerald-400 to-teal-700',
  'from-amber-400 to-orange-600',
  'from-sky-400 to-blue-700',
  'from-rose-400 to-pink-700',
  'from-lime-400 to-green-700',
];

export function ProfileView({
  user,
  isAdminSession,
  walletBalances,
  vaultBalances,
  rollHistory,
  ledger,
  gamePorts,
  vipRewardsEnabled,
  onUpdateProfile,
  onClaimLevelBonus,
  onClaimRakeback,
  onToggleTwoFactor,
  onNavigate,
  onOpenLogin,
}: ProfileViewProps) {
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(user.username);
  const [draftBio, setDraftBio] = useState(user.bio);
  const [draftAccent, setDraftAccent] = useState(user.avatarAccent);
  const [copiedId, setCopiedId] = useState(false);

  const vip = getVipProgress(user.vipXp);
  const claimableRakeback = computeClaimableRakebackUsd(
    user.totalWageredUsd,
    user.vipLevel,
    user.claimedRakebackUsd,
  );

  const totalPortfolioUsd =
    computeTotalUsdValue(walletBalances) + computeTotalUsdValue(vaultBalances);
  const winRate = user.totalRounds > 0 ? Math.round((user.totalWins / user.totalRounds) * 100) : 0;

  const favoriteGames = useMemo(() => {
    const counts = new Map<string, { rounds: number; wagered: number; won: number }>();
    for (const r of rollHistory) {
      const key = r.portId.replace(/^port-/, '');
      const prev = counts.get(key) || { rounds: 0, wagered: 0, won: 0 };
      counts.set(key, {
        rounds: prev.rounds + 1,
        wagered: prev.wagered + r.wagerAmount,
        won: prev.won + (r.payoutAmount > r.wagerAmount ? 1 : 0),
      });
    }
    return Array.from(counts.entries())
      .map(([id, data]) => {
        const port = gamePorts.find((p) => p.id === `port-${id}` || p.id === id);
        return { id, name: port?.name || id, ...data };
      })
      .sort((a, b) => b.rounds - a.rounds)
      .slice(0, 4);
  }, [gamePorts, rollHistory]);

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(user.id);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1600);
    } catch {
      setCopiedId(false);
    }
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile({
      username: draftName,
      bio: draftBio,
      avatarAccent: draftAccent,
    });
    setEditing(false);
  };

  const openEditor = () => {
    setDraftName(user.username);
    setDraftBio(user.bio);
    setDraftAccent(user.avatarAccent);
    setEditing(true);
  };

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
            User Profile &amp; VIP Club
          </h1>
          <p className="text-xs sm:text-sm text-ink-secondary mt-0.5">
            Track your tier progress, claim rakeback and level-up rewards, and manage account preferences.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isAdminSession && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-400/40 px-4 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 transition-colors"
            >
              <Shield className="h-3.5 w-3.5" />
              <span>Open Admin Console</span>
            </button>
          )}
          {!user.signedIn && (
            <button
              type="button"
              onClick={onOpenLogin}
              className="btn-ng-purple rounded-full px-5 py-2 text-xs font-bold"
            >
              Sign In
            </button>
          )}
        </div>
      </div>

      {/* Hero User Info Profile Card */}
      <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#1b1f27] shadow-xl">
        <div
          className="h-24 sm:h-28 w-full relative"
          style={{
            background: `linear-gradient(120deg, #1b1730 0%, ${vip.currentTier.accentHex}33 55%, #16241f 100%)`,
          }}
        >
          <div className="absolute right-4 top-4 flex items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${vip.currentTier.badgeBgClass}`}>
              <Crown className="h-3.5 w-3.5" />
              VIP {vip.currentTier.level} · {vip.currentTier.name}
            </span>
          </div>
        </div>

        <div className="relative z-10 px-5 sm:px-7 pb-6">
          <div className="-mt-11 flex flex-wrap items-end justify-between gap-4">
            <div className="flex items-end gap-4 min-w-0">
              <div
                className={`relative z-10 flex h-20 w-20 sm:h-24 sm:w-24 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${user.avatarAccent} ring-4 ${vip.currentTier.ringClass} border-4 border-[#1b1f27] text-2xl sm:text-3xl font-display font-extrabold text-white shadow-xl`}
              >
                {user.username.slice(0, 2).toUpperCase()}
              </div>
              <div className="pb-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-white truncate">
                    {user.signedIn ? user.username : 'Guest Player'}
                  </h2>
                  {isAdminSession && (
                    <span className="rounded-md bg-amber-500/20 border border-amber-400/40 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200">
                      Admin
                    </span>
                  )}
                  {user.status !== 'active' && (
                    <span className="rounded-md bg-rose-500/20 border border-rose-400/40 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-200">
                      {user.status}
                    </span>
                  )}
                </div>
                <p className="text-xs text-ink-secondary truncate mt-0.5">{user.email}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pb-1">
              <button
                type="button"
                onClick={openEditor}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#272c37] border border-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#323947] transition-colors"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>Edit Profile</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateProfile({ hideStats: !user.hideStats })}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#272c37] border border-white/10 px-3 py-2 text-xs font-medium text-ink-secondary hover:text-white transition-colors"
              >
                {user.hideStats ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                <span>{user.hideStats ? 'Stats Hidden' : 'Stats Public'}</span>
              </button>
              <button
                type="button"
                onClick={onToggleTwoFactor}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                  user.twoFactorEnabled
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-white/10 bg-[#272c37] text-ink-secondary hover:text-white'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>2FA {user.twoFactorEnabled ? 'On' : 'Off'}</span>
              </button>
            </div>
          </div>

          <p className="mt-4 text-sm text-slate-300 max-w-2xl leading-relaxed">
            {user.bio || 'No bio added yet. Click Edit Profile to personalize your NanoVault player card.'}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-4 text-[11px] text-ink-muted border-t border-white/5 pt-4">
            <button
              type="button"
              onClick={() => void handleCopyId()}
              className="inline-flex items-center gap-1.5 font-mono hover:text-white transition-colors"
            >
              <span>ID: {user.id}</span>
              {copiedId ? <Check className="h-3 w-3 text-[#2fe382]" /> : <Copy className="h-3 w-3" />}
            </button>
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5" />
              Joined {new Date(user.joinedAt).toLocaleDateString()}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5 text-[#2fe382]" />
              Active {new Date(user.lastActiveAt).toLocaleDateString()}
            </span>
          </div>

          {/* Inline Profile Editor */}
          {editing && (
            <form
              onSubmit={handleSaveEdit}
              className="mt-5 rounded-xl border border-white/10 bg-[#14171e] p-4 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="profile-name" className="block text-xs font-medium text-ink-secondary mb-1">
                    Display Name
                  </label>
                  <input
                    id="profile-name"
                    type="text"
                    maxLength={28}
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    className="w-full rounded-lg bg-[#1d222d] border border-white/10 px-3 py-2 text-sm text-white focus:border-[#2fe382] focus:outline-none"
                  />
                </div>
                <div>
                  <span className="block text-xs font-medium text-ink-secondary mb-1">Avatar Color</span>
                  <div className="flex items-center gap-2 pt-0.5">
                    {AVATAR_GRADIENTS.map((grad) => (
                      <button
                        key={grad}
                        type="button"
                        onClick={() => setDraftAccent(grad)}
                        aria-label={`Select avatar theme ${grad}`}
                        className={`h-8 w-8 rounded-full bg-gradient-to-br ${grad} transition-transform ${
                          draftAccent === grad ? 'ring-2 ring-white scale-110' : 'opacity-70 hover:opacity-100'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="profile-bio" className="block text-xs font-medium text-ink-secondary mb-1">
                  Bio / Tagline
                </label>
                <textarea
                  id="profile-bio"
                  rows={2}
                  maxLength={160}
                  value={draftBio}
                  onChange={(e) => setDraftBio(e.target.value)}
                  className="w-full rounded-lg bg-[#1d222d] border border-white/10 px-3 py-2 text-sm text-white focus:border-[#2fe382] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="rounded-lg px-4 py-2 text-xs font-semibold text-ink-secondary hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#2fe382] px-4 py-2 text-xs font-bold text-[#091c12] hover:bg-[#49ec95]"
                >
                  Save Profile
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* 4 Key Activity KPIs */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-white/5 bg-[#1b1f27] p-4">
          <div className="flex items-center gap-2 text-xs text-ink-muted">
            <Wallet className="h-3.5 w-3.5 text-[#2fe382]" />
            <span>Portfolio Value</span>
          </div>
          <div className="mt-2 font-mono text-xl sm:text-2xl font-bold text-white tabular-nums">
            {user.hideStats ? '••••' : formatUsd(totalPortfolioUsd)}
          </div>
        </div>
        <div className="rounded-2xl border border-white/5 bg-[#1b1f27] p-4">
          <div className="flex items-center gap-2 text-xs text-ink-muted">
            <TrendingUp className="h-3.5 w-3.5 text-violet-400" />
            <span>Total Wagered</span>
          </div>
          <div className="mt-2 font-mono text-xl sm:text-2xl font-bold text-white tabular-nums">
            {user.hideStats ? '••••' : formatUsd(user.totalWageredUsd)}
          </div>
        </div>
        <div className="rounded-2xl border border-white/5 bg-[#1b1f27] p-4">
          <div className="flex items-center gap-2 text-xs text-ink-muted">
            <Sparkles className="h-3.5 w-3.5 text-amber-400" />
            <span>Rounds Played</span>
          </div>
          <div className="mt-2 font-mono text-xl sm:text-2xl font-bold text-white tabular-nums">
            {user.hideStats ? '••••' : user.totalRounds.toLocaleString()}
          </div>
        </div>
        <div className="rounded-2xl border border-white/5 bg-[#1b1f27] p-4">
          <div className="flex items-center gap-2 text-xs text-ink-muted">
            <Award className="h-3.5 w-3.5 text-sky-400" />
            <span>Win Rate</span>
          </div>
          <div className="mt-2 font-mono text-xl sm:text-2xl font-bold text-white tabular-nums">
            {user.hideStats ? '••••' : `${winRate}%`}
          </div>
        </div>
      </section>

      {/* VIP Progress + Claimable Rakeback */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 rounded-2xl border border-white/5 bg-[#1b1f27] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Crown className="h-5 w-5" style={{ color: vip.currentTier.accentHex }} />
                VIP {vip.currentTier.level} · {vip.currentTier.name}
              </h2>
              <p className="text-xs text-ink-secondary mt-0.5">
                {vip.isMaxTier
                  ? 'Maximum SVIP Apex rank reached — all rewards unlocked.'
                  : `${vip.xpRemaining.toLocaleString()} XP needed to reach VIP ${vip.nextTier?.level} (${vip.nextTier?.name}).`}
              </p>
            </div>
            <span className="font-mono text-sm font-bold text-white tabular-nums">
              {user.vipXp.toLocaleString()} XP
            </span>
          </div>

          <div className="space-y-2">
            <div className="h-3.5 w-full overflow-hidden rounded-full bg-[#11141a] border border-white/5">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${vip.percent}%`,
                  background: `linear-gradient(90deg, ${vip.currentTier.accentHex} 0%, #2fe382 100%)`,
                }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-ink-muted font-mono tabular-nums">
              <span>{vip.currentTier.minXp.toLocaleString()} XP</span>
              <span className="text-white font-semibold">{vip.percent}%</span>
              <span>{vip.nextTier ? `${vip.nextTier.minXp.toLocaleString()} XP` : 'MAX'}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            <div className="rounded-xl bg-[#232833] p-3">
              <div className="text-[10px] uppercase tracking-wider text-ink-muted">Rakeback</div>
              <div className="mt-1 font-mono text-base font-bold text-[#2fe382]">{vip.currentTier.rakebackPct}%</div>
            </div>
            <div className="rounded-xl bg-[#232833] p-3">
              <div className="text-[10px] uppercase tracking-wider text-ink-muted">Cashback</div>
              <div className="mt-1 font-mono text-base font-bold text-white">{vip.currentTier.cashbackPct}%</div>
            </div>
            <div className="rounded-xl bg-[#232833] p-3">
              <div className="text-[10px] uppercase tracking-wider text-ink-muted">Swap Discount</div>
              <div className="mt-1 font-mono text-base font-bold text-violet-300">{vip.currentTier.swapFeeDiscountPct}%</div>
            </div>
            <div className="rounded-xl bg-[#232833] p-3">
              <div className="text-[10px] uppercase tracking-wider text-ink-muted">Vault APR +</div>
              <div className="mt-1 font-mono text-base font-bold text-amber-300">+{vip.currentTier.vaultAprBonusPct}%</div>
            </div>
          </div>
        </div>

        {/* Claimable Rakeback Card */}
        <div className="lg:col-span-4 rounded-2xl border border-[#2fe382]/25 bg-gradient-to-b from-[#172821] to-[#171c23] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2fe382]">
              <Gift className="h-4 w-4" />
              <span>Instant Rakeback</span>
            </div>
            <div className="mt-3 font-mono text-3xl font-black text-white tabular-nums">
              {claimableRakeback.toFixed(2)} <span className="text-base text-slate-400">USDT</span>
            </div>
            <p className="mt-2 text-xs text-slate-300 leading-relaxed">
              Earned automatically on every wager across all 17 originals based on your VIP {vip.currentTier.level} rakeback rate ({vip.currentTier.rakebackPct}%).
            </p>
          </div>

          <button
            type="button"
            disabled={!vipRewardsEnabled || claimableRakeback < 0.01}
            onClick={onClaimRakeback}
            className="w-full rounded-xl bg-[#2fe382] py-3 text-sm font-bold text-[#091c12] hover:bg-[#49ec95] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
          >
            {!vipRewardsEnabled
              ? 'Claims Paused by Admin'
              : claimableRakeback >= 0.01
                ? 'Claim Rakeback'
                : 'Wager to Earn Rakeback'}
          </button>
        </div>
      </section>

      {/* Complete 10-Tier VIP Club Ladder */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-white">VIP Level Ladder (V0 – V9)</h2>
          <span className="text-xs text-ink-muted">Claim level-up USDT bonuses as you advance</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {VIP_TIERS.map((tier) => {
            const unlocked = user.vipLevel >= tier.level;
            const claimed = user.claimedVipTiers.includes(tier.level);
            const isCurrent = user.vipLevel === tier.level;
            return (
              <div
                key={tier.level}
                className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                  isCurrent
                    ? 'border-[#2fe382]/60 bg-[#1c2628]'
                    : unlocked
                      ? 'border-white/10 bg-[#1c2029]'
                      : 'border-white/5 bg-[#161920] opacity-80'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold" style={{ color: tier.accentHex }}>
                      VIP {tier.level}
                    </span>
                    {isCurrent && (
                      <span className="rounded bg-[#2fe382]/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#2fe382]">
                        Current
                      </span>
                    )}
                    {!unlocked && <Lock className="h-3.5 w-3.5 text-ink-muted" />}
                  </div>
                  <div className="mt-0.5 text-sm font-bold text-white">{tier.name}</div>
                  <div className="text-[11px] font-mono text-ink-muted mt-0.5">
                    {tier.minXp.toLocaleString()} XP
                  </div>

                  <ul className="mt-3 space-y-1 text-[11px] text-slate-300">
                    <li>Rakeback: <strong className="text-white">{tier.rakebackPct}%</strong></li>
                    <li>Cashback: <strong className="text-white">{tier.cashbackPct}%</strong></li>
                    <li>Swap off: <strong className="text-white">{tier.swapFeeDiscountPct}%</strong></li>
                    <li>Bonus: <strong className="text-[#2fe382]">{tier.levelUpBonusUsd} USDT</strong></li>
                  </ul>
                </div>

                {tier.levelUpBonusUsd > 0 && (
                  <button
                    type="button"
                    disabled={!unlocked || claimed || !vipRewardsEnabled}
                    onClick={() => onClaimLevelBonus(tier.level)}
                    className={`w-full rounded-lg py-1.5 text-[11px] font-bold transition-colors ${
                      claimed
                        ? 'bg-white/5 text-ink-muted cursor-default'
                        : unlocked && vipRewardsEnabled
                          ? 'bg-[#2fe382] text-[#091c12] hover:bg-[#49ec95]'
                          : 'bg-white/5 text-ink-muted cursor-not-allowed'
                    }`}
                  >
                    {claimed ? 'Claimed' : unlocked ? `Claim ${tier.levelUpBonusUsd} USDT` : 'Locked'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Bottom Split: Favorite Games + Recent Activity */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 rounded-2xl border border-white/5 bg-[#1b1f27] p-5 space-y-3">
          <h2 className="font-display text-base font-bold text-white">Most Played Games</h2>
          {favoriteGames.length === 0 ? (
            <p className="text-xs text-ink-muted py-4">
              Play a few rounds in any of the 17 originals to populate your personal game breakdown.
            </p>
          ) : (
            <div className="space-y-2.5">
              {favoriteGames.map((g) => (
                <div key={g.id} className="flex items-center justify-between rounded-xl bg-[#232833] px-3.5 py-2.5 text-xs">
                  <div>
                    <div className="font-semibold text-white">{g.name}</div>
                    <div className="text-[11px] text-ink-muted">{g.rounds} rounds · {g.won} wins</div>
                  </div>
                  <span className="font-mono font-bold text-slate-200 tabular-nums">{g.wagered.toFixed(2)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-white/5 bg-[#1b1f27] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-white">Recent Account Activity</h2>
            <button
              type="button"
              onClick={() => onNavigate('ledger')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2fe382] hover:underline"
            >
              <span>Full Ledger</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="divide-y divide-white/5">
            {ledger.slice(0, 6).map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-white truncate">{item.note}</div>
                  <div className="text-[10px] text-ink-muted font-mono">
                    {new Date(item.timestamp).toLocaleString()} · {item.type}
                  </div>
                </div>
                <span
                  className={`font-mono font-bold tabular-nums whitespace-nowrap shrink-0 ${
                    item.type === 'bet' || item.type === 'withdraw' || item.type === 'swap_out'
                      ? 'text-rose-400'
                      : 'text-[#2fe382]'
                  }`}
                >
                  {item.type === 'bet' || item.type === 'withdraw' || item.type === 'swap_out' ? '-' : '+'}
                  {formatCoinAmount(item.amount, item.currency)} {item.currency}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
