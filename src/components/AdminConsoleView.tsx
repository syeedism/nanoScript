import { useEffect, useMemo, useState } from 'react';
import {
  Shield,
  LayoutDashboard,
  Sliders,
  Users,
  Activity,
  FileText,
  Lock,
  Search,
  Plus,
  Trash2,
  Download,
  RotateCcw,
  Megaphone,
  PauseCircle,
  PlayCircle,
  Edit3,
  X,
  MessageSquare,
  CheckCircle2,
  AlertTriangle,
  Server,
  KeyRound,
  ArrowLeftRight,
} from 'lucide-react';
import { CustodyPortsPanel } from './CustodyPortsPanel';
import { AutoWdDepositConsole } from './AutoWdDepositConsole';
import type {
  AdminAuditEntry,
  AdminFeatureFlags,
  AdminSiteSettings,
  ChatMessage,
  FairnessRoll,
  GamePort,
  LedgerEntry,
  ManagedUserRecord,
  UserRole,
  UserStatus,
} from '../types/platform';
import { fetchAdminOverview, type AdminServerOverview } from '../sdk/authClient';
import { formatUsdValue as formatUsd } from '../utils/wallet';

interface AdminConsoleViewProps {
  isAdminSession: boolean;
  adminSettings: AdminSiteSettings;
  managedUsers: ManagedUserRecord[];
  gamePorts: GamePort[];
  ledger: LedgerEntry[];
  rollHistory: FairnessRoll[];
  chatMessages: ChatMessage[];
  auditLog: AdminAuditEntry[];
  onOpenLogin: () => void;
  onUpdateFlag: (key: keyof AdminFeatureFlags, value: boolean) => void;
  onUpdateAnnouncement: (patch: Partial<AdminSiteSettings['announcement']>) => void;
  onUpdateEconomy: (patch: Partial<Pick<AdminSiteSettings, 'swapFeePct' | 'vaultAprPct' | 'xpMultiplier' | 'maxBetUsd'>>) => void;
  onToggleGame: (portId: string) => void;
  onUpdateGameEdge: (portId: string, edgePct: number) => void;
  onResetSettings: () => void;
  onUpdateUser: (userId: string, patch: Partial<ManagedUserRecord>) => void;
  onAdjustBalance: (userId: string, deltaUsdt: number, reason: string) => void;
  onCreateUser: (input: { username: string; email: string; role: UserRole; vipLevel: number; balanceUsdt: number }) => void;
  onDeleteUser: (userId: string) => void;
  onDeleteChat: (messageId: string) => void;
}

type AdminTab = 'overview' | 'controls' | 'custody' | 'auto_ops' | 'users' | 'activity' | 'audit';

const FLAG_META: Array<{ key: keyof AdminFeatureFlags; label: string; desc: string }> = [
  { key: 'maintenanceMode', label: 'Maintenance Mode', desc: 'Displays a maintenance notice across the lobby and pauses actions.' },
  { key: 'pauseAllBetting', label: 'Pause All Betting', desc: 'Emergency switch to temporarily block bets across all 17 games.' },
  { key: 'allowRegistrations', label: 'Allow New Sign-Ups', desc: 'Enable or disable new account creation in the login modal.' },
  { key: 'enableChat', label: 'Lobby Chat', desc: 'Allow users to post messages inside the live lobby chat drawer.' },
  { key: 'enableSwap', label: 'NGSwap Desk', desc: 'Allow currency swaps across USDT, BTC, ETH, SOL, and demo tokens.' },
  { key: 'enableVault', label: 'Vault Pro (APR)', desc: 'Enable lock and unlock transfers inside the Vault Pro savings tab.' },
  { key: 'enableDeposits', label: 'Demo Deposits / Faucet', desc: 'Allow players to mint demo faucet credits into their wallet.' },
  { key: 'enableWithdrawals', label: 'Withdrawals', desc: 'Allow simulated outbound payout entries in the wallet modal.' },
  { key: 'enableVipRewards', label: 'VIP Rewards & Rakeback', desc: 'Allow players to claim rakeback and VIP level-up USDT bonuses.' },
];

export function AdminConsoleView({
  isAdminSession,
  adminSettings,
  managedUsers,
  gamePorts,
  ledger,
  rollHistory,
  chatMessages,
  auditLog,
  onOpenLogin,
  onUpdateFlag,
  onUpdateAnnouncement,
  onUpdateEconomy,
  onToggleGame,
  onUpdateGameEdge,
  onResetSettings,
  onUpdateUser,
  onAdjustBalance,
  onCreateUser,
  onDeleteUser,
  onDeleteChat,
}: AdminConsoleViewProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [serverInfo, setServerInfo] = useState<AdminServerOverview | null>(null);
  const [bannerDraft, setBannerDraft] = useState(adminSettings.announcement.text);

  // Users tab state
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | UserStatus>('all');
  const [editingUser, setEditingUser] = useState<ManagedUserRecord | null>(null);
  const [balanceDelta, setBalanceDelta] = useState('100');
  const [balanceReason, setBalanceReason] = useState('Admin bonus credit');
  const [createOpen, setCreateOpen] = useState(false);
  const [newUser, setNewUser] = useState({ username: '', email: '', role: 'user' as UserRole, vipLevel: 0, balanceUsdt: 500 });

  // Activity tab state
  const [activityFilter, setActivityFilter] = useState<'all' | 'bet' | 'win' | 'deposit' | 'swap' | 'chat'>('all');
  const [activitySearch, setActivitySearch] = useState('');

  useEffect(() => {
    if (!isAdminSession) return;
    let cancelled = false;
    fetchAdminOverview().then((data) => {
      if (!cancelled && data) setServerInfo(data);
    });
    return () => {
      cancelled = true;
    };
  }, [isAdminSession, auditLog.length]);

  useEffect(() => {
    setBannerDraft(adminSettings.announcement.text);
  }, [adminSettings.announcement.text]);

  const metrics = useMemo(() => {
    const totalVolume = managedUsers.reduce((sum, u) => sum + u.totalWageredUsd, 0);
    const totalRounds = gamePorts.reduce((sum, g) => sum + g.roundsExecuted, 0) + managedUsers.reduce((s, u) => s + u.totalRounds, 0);
    const activeUsers = managedUsers.filter((u) => u.status === 'active').length;
    const suspendedUsers = managedUsers.filter((u) => u.status !== 'active').length;
    const enabledGames = gamePorts.filter((g) => !adminSettings.disabledGameIds.includes(g.id)).length;
    const estRevenue = totalVolume * 0.015;
    return { totalVolume, totalRounds, activeUsers, suspendedUsers, enabledGames, estRevenue };
  }, [adminSettings.disabledGameIds, gamePorts, managedUsers]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return managedUsers.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (q && !u.username.toLowerCase().includes(q) && !u.email.toLowerCase().includes(q) && !u.id.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [managedUsers, roleFilter, statusFilter, userSearch]);

  const filteredLedger = useMemo(() => {
    const q = activitySearch.trim().toLowerCase();
    return ledger.filter((l) => {
      if (activityFilter === 'bet' && l.type !== 'bet') return false;
      if (activityFilter === 'win' && l.type !== 'win') return false;
      if (activityFilter === 'deposit' && l.type !== 'deposit' && l.type !== 'withdraw') return false;
      if (activityFilter === 'swap' && l.type !== 'swap_in' && l.type !== 'swap_out') return false;
      if (q && !l.note.toLowerCase().includes(q) && !l.currency.toLowerCase().includes(q) && !l.txHash.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [activityFilter, activitySearch, ledger]);

  const exportActivityJson = () => {
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        users: managedUsers,
        settings: adminSettings,
        ledger: ledger.slice(0, 200),
        rolls: rollHistory.slice(0, 100),
        auditLog,
      },
      null,
      2,
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nanovault-admin-export-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!isAdminSession) {
    return (
      <div className="mx-auto max-w-lg py-12">
        <div className="rounded-2xl border border-amber-400/25 bg-[#1b1f27] p-8 text-center shadow-2xl space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/15 border border-amber-400/40 text-amber-300">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="font-display text-2xl font-bold text-white">Administrator Access Required</h1>
          <p className="text-sm text-ink-secondary leading-relaxed">
            Sign in with the server-verified administrator account (<span className="font-mono text-white">syeedly@gmail.com</span>) to control site features, game availability, user records, and live activity logs.
          </p>
          <button
            type="button"
            onClick={onOpenLogin}
            className="btn-ng-purple mt-2 inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold"
          >
            <Shield className="h-4 w-4" />
            <span>Sign In as Admin</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Admin Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/15 border border-amber-400/40 text-amber-300">
            <Shield className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-2xl font-bold text-white tracking-tight">Admin Console</h1>
              <span className="rounded-md bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                Verified Session
              </span>
            </div>
            <p className="text-xs text-ink-secondary">
              Signed in as <span className="font-mono text-white">syeedly@gmail.com</span> · Full site feature, user &amp; game control
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={exportActivityJson}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#232833] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2d3442]"
          >
            <Download className="h-3.5 w-3.5 text-[#2fe382]" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={onResetSettings}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#232833] px-3.5 py-2 text-xs font-semibold text-ink-secondary hover:text-white hover:bg-[#2d3442]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Controls</span>
          </button>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex items-center gap-1 overflow-x-auto rounded-2xl bg-[#191d25] p-1.5 border border-white/5">
        {([
          { id: 'overview', label: 'Overview', icon: LayoutDashboard },
          { id: 'controls', label: 'Site & Games', icon: Sliders },
          { id: 'custody', label: 'Custody Ports', icon: KeyRound },
          { id: 'auto_ops', label: 'Auto WD & Deposits', icon: ArrowLeftRight },
          { id: 'users', label: `Users (${managedUsers.length})`, icon: Users },
          { id: 'activity', label: 'Activity & Chat', icon: Activity },
          { id: 'audit', label: `Audit (${auditLog.length})`, icon: FileText },
        ] as Array<{ id: AdminTab; label: string; icon: typeof Shield }>).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                active ? 'bg-[#2fe382] text-[#091c12]' : 'text-ink-secondary hover:bg-[#252a35] hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* CUSTODY WALLET PORTS TAB (Mother / Gas / Seed) */}
      {tab === 'custody' && <CustodyPortsPanel />}

      {/* AUTO-WITHDRAW & DEPOSIT CONSOLE TAB */}
      {tab === 'auto_ops' && <AutoWdDepositConsole />}

      {/* OVERVIEW TAB */}
      {tab === 'overview' && (
        <div className="space-y-5">
          {/* Emergency Controls Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => onUpdateFlag('maintenanceMode', !adminSettings.flags.maintenanceMode)}
              className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition-colors ${
                adminSettings.flags.maintenanceMode
                  ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                  : 'border-white/5 bg-[#1b1f27] text-white hover:bg-[#232833]'
              }`}
            >
              <div>
                <div className="text-xs font-bold">Maintenance Mode</div>
                <div className="text-[11px] opacity-80">{adminSettings.flags.maintenanceMode ? 'ACTIVE — Notice shown' : 'Normal live traffic'}</div>
              </div>
              <AlertTriangle className="h-5 w-5 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onUpdateFlag('pauseAllBetting', !adminSettings.flags.pauseAllBetting)}
              className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition-colors ${
                adminSettings.flags.pauseAllBetting
                  ? 'border-rose-400/60 bg-rose-500/15 text-rose-200'
                  : 'border-white/5 bg-[#1b1f27] text-white hover:bg-[#232833]'
              }`}
            >
              <div>
                <div className="text-xs font-bold">Global Betting Switch</div>
                <div className="text-[11px] opacity-80">{adminSettings.flags.pauseAllBetting ? 'PAUSED across 17 games' : 'All betting live'}</div>
              </div>
              {adminSettings.flags.pauseAllBetting ? <PlayCircle className="h-5 w-5" /> : <PauseCircle className="h-5 w-5 text-[#2fe382]" />}
            </button>

            <button
              type="button"
              onClick={() => onUpdateFlag('enableChat', !adminSettings.flags.enableChat)}
              className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition-colors ${
                !adminSettings.flags.enableChat
                  ? 'border-sky-400/60 bg-sky-500/15 text-sky-200'
                  : 'border-white/5 bg-[#1b1f27] text-white hover:bg-[#232833]'
              }`}
            >
              <div>
                <div className="text-xs font-bold">Lobby Chat</div>
                <div className="text-[11px] opacity-80">{adminSettings.flags.enableChat ? 'Open for players' : 'Frozen by admin'}</div>
              </div>
              <MessageSquare className="h-5 w-5" />
            </button>
          </div>

          {/* 6 KPI Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
            {[
              { label: 'Total Users', value: String(managedUsers.length), sub: `${metrics.activeUsers} active · ${metrics.suspendedUsers} flagged`, color: 'text-white' },
              { label: 'Volume (USD)', value: formatUsd(metrics.totalVolume), sub: 'Across directory', color: 'text-[#2fe382]' },
              { label: 'Est. Revenue', value: formatUsd(metrics.estRevenue), sub: '1.5% blended margin', color: 'text-amber-300' },
              { label: 'Total Rounds', value: metrics.totalRounds.toLocaleString(), sub: `${rollHistory.length} local rolls`, color: 'text-sky-300' },
              { label: 'Active Games', value: `${metrics.enabledGames}/${gamePorts.length}`, sub: `${adminSettings.disabledGameIds.length} paused`, color: 'text-violet-300' },
              { label: 'VIP XP Rate', value: `${adminSettings.xpMultiplier.toFixed(1)}×`, sub: `Swap fee ${adminSettings.swapFeePct}%`, color: 'text-white' },
            ].map((card) => (
              <div key={card.label} className="rounded-2xl border border-white/5 bg-[#1b1f27] p-4">
                <div className="text-[11px] text-ink-muted font-medium">{card.label}</div>
                <div className={`mt-1.5 font-mono text-xl font-bold tabular-nums ${card.color}`}>{card.value}</div>
                <div className="mt-1 text-[10px] text-ink-muted truncate">{card.sub}</div>
              </div>
            ))}
          </div>

          {/* Volume Sparkline & Top Games */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 rounded-2xl border border-white/5 bg-[#1b1f27] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-white">Platform Volume Distribution</h2>
                <span className="text-[11px] text-ink-muted font-mono">Managed user totals</span>
              </div>
              <svg viewBox="0 0 420 150" className="w-full h-40">
                <defs>
                  <linearGradient id="nvAdminArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2fe382" stopOpacity="0.35" />
                    <stop offset="100%" stopColor="#2fe382" stopOpacity="0" />
                  </linearGradient>
                </defs>
                {[30, 70, 110].map((y) => (
                  <line key={y} x1="0" y1={y} x2="420" y2={y} stroke="#ffffff" strokeOpacity="0.06" strokeDasharray="4 4" />
                ))}
                <path
                  d="M 10 120 L 75 98 L 140 105 L 205 64 L 270 72 L 335 40 L 410 28 L 410 140 L 10 140 Z"
                  fill="url(#nvAdminArea)"
                />
                <path
                  d="M 10 120 L 75 98 L 140 105 L 205 64 L 270 72 L 335 40 L 410 28"
                  fill="none"
                  stroke="#2fe382"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {[
                  [10, 120],
                  [75, 98],
                  [140, 105],
                  [205, 64],
                  [270, 72],
                  [335, 40],
                  [410, 28],
                ].map(([cx, cy], i) => (
                  <circle key={i} cx={cx} cy={cy} r="4" fill="#141820" stroke="#2fe382" strokeWidth="2.5" />
                ))}
              </svg>
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-white/5 bg-[#1b1f27] p-5 space-y-3">
              <h2 className="font-display text-base font-bold text-white">Game Activity Breakdown</h2>
              <div className="space-y-2.5">
                {gamePorts.slice(0, 6).map((port, idx) => {
                  const weight = Math.max(12, Math.min(100, (port.roundsExecuted + 1) * 16 + (6 - idx) * 10));
                  const disabled = adminSettings.disabledGameIds.includes(port.id);
                  return (
                    <div key={port.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className={disabled ? 'text-rose-300 line-through' : 'text-white font-medium'}>{port.name}</span>
                        <span className="font-mono text-[11px] text-ink-muted">
                          {port.roundsExecuted} rounds · {(port.defaultHouseEdge * 100).toFixed(1)}% edge
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#11141a] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${disabled ? 'bg-rose-500/50' : 'bg-gradient-to-r from-[#7d36ee] to-[#2fe382]'}`}
                          style={{ width: `${weight}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SITE & GAMES CONTROLS TAB */}
      {tab === 'controls' && (
        <div className="space-y-6">
          {/* Feature Flags Grid */}
          <section className="rounded-2xl border border-white/5 bg-[#1b1f27] p-5 space-y-4">
            <h2 className="font-display text-lg font-bold text-white">Global Feature Flags</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {FLAG_META.map((item) => {
                const enabled = adminSettings.flags[item.key];
                const isDangerFlag = item.key === 'maintenanceMode' || item.key === 'pauseAllBetting';
                return (
                  <div
                    key={item.key}
                    className="flex items-start justify-between gap-3 rounded-xl border border-white/5 bg-[#232833] p-3.5"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white">{item.label}</div>
                      <div className="mt-0.5 text-[11px] text-ink-muted leading-snug">{item.desc}</div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      aria-label={`Toggle ${item.label}`}
                      onClick={() => onUpdateFlag(item.key, !enabled)}
                      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                        enabled
                          ? isDangerFlag
                            ? 'bg-rose-500'
                            : 'bg-[#2fe382]'
                          : 'bg-[#3b4252]'
                      }`}
                    >
                      <span
                        className={`absolute left-0 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                          enabled ? 'translate-x-[22px]' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Announcement Banner + Economy Tuning */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <section className="lg:col-span-6 rounded-2xl border border-white/5 bg-[#1b1f27] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
                  <Megaphone className="h-4 w-4 text-amber-400" />
                  Live Announcement Banner
                </h2>
                <button
                  type="button"
                  role="switch"
                  aria-checked={adminSettings.announcement.enabled}
                  onClick={() => onUpdateAnnouncement({ enabled: !adminSettings.announcement.enabled })}
                  className={`relative h-6 w-11 rounded-full transition-colors ${
                    adminSettings.announcement.enabled ? 'bg-[#2fe382]' : 'bg-[#3b4252]'
                  }`}
                >
                  <span className={`absolute left-0 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${adminSettings.announcement.enabled ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
                </button>
              </div>
              <textarea
                rows={2}
                value={bannerDraft}
                onChange={(e) => setBannerDraft(e.target.value)}
                placeholder="Write a message displayed across the top of the app..."
                className="w-full rounded-xl bg-[#13161c] border border-white/10 p-3 text-xs text-white focus:border-[#2fe382] focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {(['info', 'promo', 'warning'] as const).map((tone) => (
                    <button
                      key={tone}
                      type="button"
                      onClick={() => onUpdateAnnouncement({ tone })}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize ${
                        adminSettings.announcement.tone === tone ? 'bg-[#7d36ee] text-white' : 'bg-[#252a35] text-ink-secondary'
                      }`}
                    >
                      {tone}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateAnnouncement({ text: bannerDraft.trim(), enabled: true })}
                  className="rounded-lg bg-[#2fe382] px-4 py-1.5 text-xs font-bold text-[#091c12] hover:bg-[#49ec95]"
                >
                  Publish Banner
                </button>
              </div>
            </section>

            <section className="lg:col-span-6 rounded-2xl border border-white/5 bg-[#1b1f27] p-5 space-y-4">
              <h2 className="font-display text-base font-bold text-white">Economy &amp; Limits</h2>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label htmlFor="adm-swap-fee" className="block text-ink-muted mb-1">Swap Fee (%)</label>
                  <input
                    id="adm-swap-fee"
                    type="number"
                    step="0.1"
                    min="0"
                    max="10"
                    value={adminSettings.swapFeePct}
                    onChange={(e) => onUpdateEconomy({ swapFeePct: Number(e.target.value) })}
                    className="w-full rounded-lg bg-[#13161c] border border-white/10 px-3 py-2 font-mono text-white"
                  />
                </div>
                <div>
                  <label htmlFor="adm-vault-apr" className="block text-ink-muted mb-1">Vault Pro APR (%)</label>
                  <input
                    id="adm-vault-apr"
                    type="number"
                    step="0.5"
                    min="0"
                    max="50"
                    value={adminSettings.vaultAprPct}
                    onChange={(e) => onUpdateEconomy({ vaultAprPct: Number(e.target.value) })}
                    className="w-full rounded-lg bg-[#13161c] border border-white/10 px-3 py-2 font-mono text-white"
                  />
                </div>
                <div>
                  <label htmlFor="adm-xp-mult" className="block text-ink-muted mb-1">VIP XP Multiplier (×)</label>
                  <input
                    id="adm-xp-mult"
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="10"
                    value={adminSettings.xpMultiplier}
                    onChange={(e) => onUpdateEconomy({ xpMultiplier: Number(e.target.value) })}
                    className="w-full rounded-lg bg-[#13161c] border border-white/10 px-3 py-2 font-mono text-white"
                  />
                </div>
                <div>
                  <label htmlFor="adm-max-bet" className="block text-ink-muted mb-1">Max Bet Limit (USD)</label>
                  <input
                    id="adm-max-bet"
                    type="number"
                    step="100"
                    min="10"
                    value={adminSettings.maxBetUsd}
                    onChange={(e) => onUpdateEconomy({ maxBetUsd: Number(e.target.value) })}
                    className="w-full rounded-lg bg-[#13161c] border border-white/10 px-3 py-2 font-mono text-white"
                  />
                </div>
              </div>
            </section>
          </div>

          {/* All 17 Games Control Matrix */}
          <section className="rounded-2xl border border-white/5 bg-[#1b1f27] overflow-hidden">
            <div className="px-5 py-4 border-b border-white/5 flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-white">Game Controls ({gamePorts.length} Ports)</h2>
              <span className="text-xs text-ink-muted">Enable/pause individual games or adjust house edge</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#151921] text-ink-muted uppercase text-[10px]">
                  <tr>
                    <th className="px-4 py-3">Game</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Rounds</th>
                    <th className="px-4 py-3">House Edge %</th>
                    <th className="px-4 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {gamePorts.map((port) => {
                    const isDisabled = adminSettings.disabledGameIds.includes(port.id);
                    return (
                      <tr key={port.id} className="hover:bg-white/[0.02]">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-white">{port.name}</div>
                          <div className="font-mono text-[10px] text-ink-muted">{port.id}</div>
                        </td>
                        <td className="px-4 py-3 capitalize text-ink-secondary">{port.category}</td>
                        <td className="px-4 py-3 font-mono tabular-nums text-white">{port.roundsExecuted}</td>
                        <td className="px-4 py-3">
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            max="15"
                            defaultValue={Number((port.defaultHouseEdge * 100).toFixed(2))}
                            onBlur={(e) => onUpdateGameEdge(port.id, Number(e.target.value))}
                            aria-label={`${port.name} house edge percent`}
                            className="w-20 rounded-md bg-[#13161c] border border-white/10 px-2 py-1 font-mono text-white"
                          />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => onToggleGame(port.id)}
                            className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                              isDisabled
                                ? 'bg-rose-500/20 text-rose-300 hover:bg-rose-500/30'
                                : 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                            }`}
                          >
                            {isDisabled ? 'Paused' : 'Live'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* USERS DIRECTORY TAB */}
      {tab === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
              <div className="relative flex-1 min-w-[180px] max-w-sm">
                <Search className="h-4 w-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search username, email, ID..."
                  className="w-full rounded-xl bg-[#1b1f27] border border-white/10 pl-9 pr-3 py-2 text-xs text-white focus:border-[#2fe382] focus:outline-none"
                />
              </div>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
                className="rounded-xl bg-[#1b1f27] border border-white/10 px-3 py-2 text-xs text-white"
              >
                <option value="all">All Roles</option>
                <option value="admin">Admin</option>
                <option value="moderator">Moderator</option>
                <option value="user">User</option>
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | UserStatus)}
                className="rounded-xl bg-[#1b1f27] border border-white/10 px-3 py-2 text-xs text-white"
              >
                <option value="all">All Status</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
                <option value="banned">Banned</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2fe382] px-4 py-2 text-xs font-bold text-[#091c12] hover:bg-[#49ec95]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add User</span>
            </button>
          </div>

          <div className="rounded-2xl border border-white/5 bg-[#1b1f27] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#151921] text-ink-muted uppercase text-[10px]">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">VIP</th>
                    <th className="px-4 py-3">Balance</th>
                    <th className="px-4 py-3">Wagered</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-white">{u.username}</div>
                        <div className="font-mono text-[10px] text-ink-muted">{u.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                            u.role === 'admin'
                              ? 'bg-amber-500/20 text-amber-200'
                              : u.role === 'moderator'
                                ? 'bg-violet-500/20 text-violet-200'
                                : 'bg-white/10 text-slate-300'
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-white">V{u.vipLevel} ({u.vipXp.toLocaleString()})</td>
                      <td className="px-4 py-3 font-mono tabular-nums text-[#2fe382]">{formatUsd(u.balanceUsdt)}</td>
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-300">{formatUsd(u.totalWageredUsd)}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold capitalize ${
                            u.status === 'active'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : u.status === 'suspended'
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {u.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setEditingUser(u)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#252a35] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#323947] mr-1.5"
                        >
                          <Edit3 className="h-3 w-3" />
                          Manage
                        </button>
                        {u.email.toLowerCase() !== 'syeedly@gmail.com' && (
                          <button
                            type="button"
                            onClick={() => onDeleteUser(u.id)}
                            aria-label={`Delete ${u.username}`}
                            className="inline-flex items-center justify-center rounded-lg bg-rose-500/15 p-1.5 text-rose-300 hover:bg-rose-500/25"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ACTIVITY & CHAT MODERATION TAB */}
      {tab === 'activity' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[#1b1f27] p-1 border border-white/5">
              {(['all', 'bet', 'win', 'deposit', 'swap', 'chat'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setActivityFilter(f)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize ${
                    activityFilter === f ? 'bg-[#7d36ee] text-white' : 'text-ink-secondary hover:text-white'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={activitySearch}
              onChange={(e) => setActivitySearch(e.target.value)}
              placeholder="Filter note, currency, tx hash..."
              className="w-full sm:w-64 rounded-xl bg-[#1b1f27] border border-white/10 px-3 py-2 text-xs text-white focus:border-[#2fe382] focus:outline-none"
            />
          </div>

          {activityFilter === 'chat' ? (
            <div className="rounded-2xl border border-white/5 bg-[#1b1f27] divide-y divide-white/5">
              {chatMessages.map((m) => (
                <div key={m.id} className="flex items-start justify-between gap-3 p-4 text-xs">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white">{m.author}</span>
                      <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-bold text-slate-300">V{m.vipLevel}</span>
                      <span className="text-[10px] text-ink-muted">{m.channel} · {m.time}</span>
                    </div>
                    <p className="mt-1 text-slate-300 break-words">{m.text}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteChat(m.id)}
                    aria-label="Delete message"
                    className="rounded-lg bg-rose-500/15 p-1.5 text-rose-300 hover:bg-rose-500/25 shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {chatMessages.length === 0 && (
                <p className="p-6 text-center text-xs text-ink-muted">No chat messages to moderate.</p>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-white/5 bg-[#1b1f27] divide-y divide-white/5 max-h-[520px] overflow-y-auto">
              {filteredLedger.map((entry) => (
                <div key={entry.id} className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-white truncate">{entry.note}</div>
                    <div className="text-[10px] text-ink-muted font-mono">
                      {new Date(entry.timestamp).toLocaleString()} · {entry.type} · {entry.txHash.slice(0, 12)}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`font-mono font-bold tabular-nums ${entry.type === 'bet' || entry.type === 'withdraw' ? 'text-rose-400' : 'text-[#2fe382]'}`}>
                      {entry.amount} {entry.currency}
                    </div>
                    <div className="text-[10px] text-ink-muted font-mono">{formatUsd(entry.usdValueAtTx)}</div>
                  </div>
                </div>
              ))}
              {filteredLedger.length === 0 && (
                <p className="p-6 text-center text-xs text-ink-muted">No matching activity records found.</p>
              )}
            </div>
          )}
        </div>
      )}

      {/* AUDIT & SECURITY TAB */}
      {tab === 'audit' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl border border-white/5 bg-[#1b1f27] p-4 flex items-start gap-3">
              <Server className="h-5 w-5 text-[#2fe382] shrink-0 mt-0.5" />
              <div className="text-xs">
                <div className="text-ink-muted">Auth Verification Source</div>
                <div className="font-bold text-white mt-0.5">
                  {serverInfo?.authSource === 'env_secret' ? 'Environment Secret' : 'First-Run Scrypt Hash'}
                </div>
              </div>
            </div>
            <div className="rounded-2xl border border-white/5 bg-[#1b1f27] p-4 flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-violet-400 shrink-0 mt-0.5" />
              <div className="text-xs">
                <div className="text-ink-muted">Active Server Sessions</div>
                <div className="font-mono text-lg font-bold text-white">{serverInfo?.activeSessions ?? 1}</div>
              </div>
            </div>
            <div className="rounded-2xl border border-white/5 bg-[#1b1f27] p-4 flex items-start gap-3">
              <Shield className="h-5 w-5 text-amber-300 shrink-0 mt-0.5" />
              <div className="text-xs">
                <div className="text-ink-muted">Protected Admin Account</div>
                <div className="font-mono font-bold text-white mt-0.5 truncate">syeedly@gmail.com</div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-white/5 bg-[#1b1f27] divide-y divide-white/5 max-h-[460px] overflow-y-auto">
            {auditLog.map((item) => (
              <div key={item.id} className="px-4 py-3 text-xs flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                      {item.action}
                    </span>
                    <span className="font-mono text-[11px] text-white">{item.target}</span>
                  </div>
                  <p className="mt-1 text-ink-secondary">{item.detail}</p>
                </div>
                <div className="text-right shrink-0 text-[10px] text-ink-muted font-mono">
                  <div>{item.actorEmail}</div>
                  <div>{new Date(item.timestamp).toLocaleTimeString()}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* User Inspector / Editor Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" onClick={() => setEditingUser(null)}>
          <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#1c2028] p-6 space-y-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-white">Manage {editingUser.username}</h3>
                <p className="font-mono text-[11px] text-ink-muted">{editingUser.email}</p>
              </div>
              <button type="button" onClick={() => setEditingUser(null)} className="rounded-lg p-1.5 text-ink-muted hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-ink-muted mb-1">Role</label>
                <select
                  value={editingUser.role}
                  onChange={(e) => {
                    const role = e.target.value as UserRole;
                    onUpdateUser(editingUser.id, { role });
                    setEditingUser({ ...editingUser, role });
                  }}
                  className="w-full rounded-lg bg-[#13161c] border border-white/10 px-3 py-2 text-white"
                >
                  <option value="user">User</option>
                  <option value="moderator">Moderator</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div>
                <label className="block text-ink-muted mb-1">Status</label>
                <select
                  value={editingUser.status}
                  onChange={(e) => {
                    const status = e.target.value as UserStatus;
                    onUpdateUser(editingUser.id, { status });
                    setEditingUser({ ...editingUser, status });
                  }}
                  className="w-full rounded-lg bg-[#13161c] border border-white/10 px-3 py-2 text-white"
                >
                  <option value="active">Active</option>
                  <option value="suspended">Suspended</option>
                  <option value="banned">Banned</option>
                </select>
              </div>
              <div>
                <label className="block text-ink-muted mb-1">VIP Level (0–9)</label>
                <input
                  type="number"
                  min={0}
                  max={9}
                  value={editingUser.vipLevel}
                  onChange={(e) => {
                    const vipLevel = Math.max(0, Math.min(9, Number(e.target.value) || 0));
                    onUpdateUser(editingUser.id, { vipLevel });
                    setEditingUser({ ...editingUser, vipLevel });
                  }}
                  className="w-full rounded-lg bg-[#13161c] border border-white/10 px-3 py-2 font-mono text-white"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => {
                    const next = !editingUser.twoFactorEnabled;
                    onUpdateUser(editingUser.id, { twoFactorEnabled: next });
                    setEditingUser({ ...editingUser, twoFactorEnabled: next });
                  }}
                  className={`w-full rounded-lg border py-2 text-xs font-semibold ${
                    editingUser.twoFactorEnabled
                      ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-white/10 bg-[#262b36] text-ink-secondary'
                  }`}
                >
                  2FA: {editingUser.twoFactorEnabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>
            </div>

            {/* Balance Adjustment */}
            <div className="rounded-xl bg-[#13161c] p-4 border border-white/5 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">Adjust USDT Balance</span>
                <span className="font-mono text-[#2fe382]">{formatUsd(editingUser.balanceUsdt)}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="number"
                  step="any"
                  value={balanceDelta}
                  onChange={(e) => setBalanceDelta(e.target.value)}
                  placeholder="Amount (use - to debit)"
                  className="rounded-lg bg-[#1c2028] border border-white/10 px-3 py-2 font-mono text-xs text-white"
                />
                <input
                  type="text"
                  value={balanceReason}
                  onChange={(e) => setBalanceReason(e.target.value)}
                  placeholder="Reason"
                  className="rounded-lg bg-[#1c2028] border border-white/10 px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const val = Math.abs(Number(balanceDelta) || 0);
                    if (val <= 0) return;
                    onAdjustBalance(editingUser.id, val, balanceReason);
                    setEditingUser({ ...editingUser, balanceUsdt: editingUser.balanceUsdt + val });
                  }}
                  className="flex-1 rounded-lg bg-[#2fe382] py-2 text-xs font-bold text-[#091c12] hover:bg-[#49ec95]"
                >
                  + Credit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const val = Math.abs(Number(balanceDelta) || 0);
                    if (val <= 0) return;
                    onAdjustBalance(editingUser.id, -val, balanceReason);
                    setEditingUser({ ...editingUser, balanceUsdt: Math.max(0, editingUser.balanceUsdt - val) });
                  }}
                  className="flex-1 rounded-lg bg-rose-500/20 border border-rose-400/40 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/30"
                >
                  − Debit
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create New User Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" onClick={() => setCreateOpen(false)}>
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              if (!newUser.username.trim() || !newUser.email.includes('@')) return;
              onCreateUser(newUser);
              setNewUser({ username: '', email: '', role: 'user', vipLevel: 0, balanceUsdt: 500 });
              setCreateOpen(false);
            }}
            className="w-full max-w-md rounded-2xl border border-white/10 bg-[#1c2028] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">Add Managed User</h3>
              <button type="button" onClick={() => setCreateOpen(false)} className="text-ink-muted hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <input
              type="text"
              required
              placeholder="Username"
              value={newUser.username}
              onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
              className="w-full rounded-xl bg-[#13161c] border border-white/10 px-3 py-2.5 text-sm text-white"
            />
            <input
              type="email"
              required
              placeholder="Email address"
              value={newUser.email}
              onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
              className="w-full rounded-xl bg-[#13161c] border border-white/10 px-3 py-2.5 text-sm text-white"
            />
            <div className="grid grid-cols-3 gap-2 text-xs">
              <select
                value={newUser.role}
                onChange={(e) => setNewUser({ ...newUser, role: e.target.value as UserRole })}
                className="rounded-lg bg-[#13161c] border border-white/10 px-2 py-2 text-white"
              >
                <option value="user">User</option>
                <option value="moderator">Moderator</option>
                <option value="admin">Admin</option>
              </select>
              <input
                type="number"
                min={0}
                max={9}
                value={newUser.vipLevel}
                onChange={(e) => setNewUser({ ...newUser, vipLevel: Number(e.target.value) || 0 })}
                placeholder="VIP"
                className="rounded-lg bg-[#13161c] border border-white/10 px-2 py-2 font-mono text-white"
              />
              <input
                type="number"
                min={0}
                value={newUser.balanceUsdt}
                onChange={(e) => setNewUser({ ...newUser, balanceUsdt: Number(e.target.value) || 0 })}
                placeholder="USDT"
                className="rounded-lg bg-[#13161c] border border-white/10 px-2 py-2 font-mono text-white"
              />
            </div>
            <button type="submit" className="w-full rounded-xl bg-[#2fe382] py-2.5 text-sm font-bold text-[#091c12] hover:bg-[#49ec95]">
              Create User
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
