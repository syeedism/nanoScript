import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  Loader2,
  OctagonAlert,
  Play,
  RefreshCw,
  Send,
  ShieldCheck,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  actOnWithdrawal,
  fetchAutoOpsState,
  runAutoWithdrawPolicy,
  simulateDepositEvent,
  sweepDepositToMother,
  updateAutoOpsRules,
  type AutoOpsMetrics,
  type AutoOpsRules,
  type ConsoleDepositItem,
  type ConsoleWithdrawalItem,
  type ConsoleWithdrawalStatus,
} from '../sdk/autoOpsClient';
import { formatUsdValue as formatUsd } from '../utils/wallet';

const WD_STATUS_STYLE: Record<ConsoleWithdrawalStatus, string> = {
  pending_review: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
  auto_approved: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  approved: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  broadcast: 'bg-sky-500/15 text-sky-300 border-sky-400/30',
  completed: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
  rejected: 'bg-rose-500/15 text-rose-300 border-rose-400/30',
};

const DEP_STATUS_STYLE = {
  confirming: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
  credited: 'bg-sky-500/15 text-sky-300 border-sky-400/30',
  swept: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  held: 'bg-rose-500/15 text-rose-300 border-rose-400/30',
};

export function AutoWdDepositConsole() {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [supabaseConnected, setSupabaseConnected] = useState(false);
  const [rules, setRules] = useState<AutoOpsRules | null>(null);
  const [metrics, setMetrics] = useState<AutoOpsMetrics | null>(null);
  const [withdrawals, setWithdrawals] = useState<ConsoleWithdrawalItem[]>([]);
  const [deposits, setDeposits] = useState<ConsoleDepositItem[]>([]);
  const [wdFilter, setWdFilter] = useState<'all' | ConsoleWithdrawalStatus>('all');
  const [txDrafts, setTxDrafts] = useState<Record<string, string>>({});
  const [broadcastingId, setBroadcastingId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError('');
    const data = await fetchAutoOpsState();
    if (!data?.ok) {
      setError('Unable to load Auto WD & Deposit Console. Sign in as admin first.');
      setLoading(false);
      return;
    }
    setSupabaseConnected(data.supabaseConnected);
    setRules(data.rules);
    setMetrics(data.metrics);
    setWithdrawals(data.withdrawals);
    setDeposits(data.deposits);
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const flash = (msg: string) => {
    setNotice(msg);
    setError('');
    setTimeout(() => setNotice((c) => (c === msg ? '' : c)), 3500);
  };

  const handleSaveRules = async (patch?: Partial<AutoOpsRules>) => {
    if (!rules) return;
    setBusy(true);
    setError('');
    const res = await updateAutoOpsRules(patch ?? rules);
    setBusy(false);
    if (!res.ok || !res.rules) {
      setError(res.error || 'Failed to save automation policy.');
      return;
    }
    setRules(res.rules);
    if (res.metrics) setMetrics(res.metrics);
    flash(patch?.emergencyHalt !== undefined ? (res.rules.emergencyHalt ? 'Emergency Halt ACTIVATED.' : 'Emergency Halt cleared.') : 'Automation policy saved.');
  };

  const handleRunAuto = async () => {
    setBusy(true);
    const res = await runAutoWithdrawPolicy();
    setBusy(false);
    if (!res.ok || !res.summary) {
      setError(res.error || 'Auto policy run failed.');
      return;
    }
    if (res.metrics) setMetrics(res.metrics);
    if (res.withdrawals) setWithdrawals(res.withdrawals);
    flash(
      `Policy scan complete: ${res.summary.autoApproved} auto-approved, ${res.summary.keptManual} kept manual, ${res.summary.blocked} blocked.`,
    );
  };

  const handleWdAction = async (
    id: string,
    action: 'approve' | 'broadcast' | 'complete' | 'reject',
    extra: { txHash?: string; reason?: string } = {},
  ) => {
    setBusy(true);
    const res = await actOnWithdrawal(id, action, extra);
    setBusy(false);
    if (!res.ok) {
      setError(res.error || 'Action failed.');
      return;
    }
    if (res.metrics) setMetrics(res.metrics);
    if (res.withdrawals) setWithdrawals(res.withdrawals);
    if (action === 'broadcast') setBroadcastingId(null);
    flash(`Withdrawal ${id} marked ${action}.`);
  };

  const handleSimulateDeposit = async () => {
    if (!rules) return;
    setBusy(true);
    const res = await simulateDepositEvent({
      currency: 'USDT',
      network: 'ERC20',
      amount: 150,
      confirmations: rules.depositMinConfirmations,
      userEmail: 'test.user@example.com',
    });
    setBusy(false);
    if (!res.ok || !res.event) {
      setError(res.error || 'Failed to simulate deposit.');
      return;
    }
    if (res.metrics) setMetrics(res.metrics);
    if (res.deposits) setDeposits(res.deposits);
    flash(`Test deposit ${res.event.amount} ${res.event.currency} -> ${res.event.status}.`);
  };

  const handleSweep = async (id: string) => {
    setBusy(true);
    const res = await sweepDepositToMother(id);
    setBusy(false);
    if (!res.ok) {
      setError(res.error || 'Sweep failed.');
      return;
    }
    if (res.metrics) setMetrics(res.metrics);
    if (res.deposits) setDeposits(res.deposits);
    flash(`Deposit ${id} swept to Mother Wallet.`);
  };

  const filteredWithdrawals = useMemo(
    () => (wdFilter === 'all' ? withdrawals : withdrawals.filter((w) => w.status === wdFilter)),
    [wdFilter, withdrawals],
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-white/5 bg-[#1b1f27] py-16 text-sm text-ink-secondary">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#2fe382]" />
        Loading Auto WD &amp; Deposit Console...
      </div>
    );
  }

  if (!rules || !metrics) {
    return (
      <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-sm text-rose-200">
        {error || 'Console unavailable.'}
      </div>
    );
  }

  const dailyPct =
    rules.autoWdMaxDailyUsd > 0
      ? Math.min(100, (metrics.dailyAutoApprovedUsd / rules.autoWdMaxDailyUsd) * 100)
      : 0;

  return (
    <div className="space-y-5">
      {/* Top Control & Emergency Halt Bar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${
          rules.emergencyHalt
            ? 'border-rose-400/60 bg-rose-500/15'
            : 'border-white/5 bg-[#1b1f27]'
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
              rules.emergencyHalt
                ? 'border-rose-400/50 bg-rose-500/20 text-rose-200'
                : 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300'
            }`}
          >
            {rules.emergencyHalt ? <OctagonAlert className="h-5 w-5" /> : <ShieldCheck className="h-5 w-5" />}
          </div>
          <div>
            <div className="text-sm font-bold text-white">
              {rules.emergencyHalt ? 'EMERGENCY HALT ACTIVE — Payouts & Sweeps Paused' : 'Auto WD & Deposit Console'}
            </div>
            <div className="text-[11px] text-ink-secondary">
              {supabaseConnected ? 'Synced with Supabase wallet queue' : 'Preview queue mode (Supabase env optional)'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#232833] px-3 py-2 text-xs font-semibold text-white hover:bg-[#2d3442]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSaveRules({ emergencyHalt: !rules.emergencyHalt })}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
              rules.emergencyHalt
                ? 'bg-[#2fe382] text-[#091c12] hover:bg-[#49ec95]'
                : 'bg-rose-500/20 border border-rose-400/40 text-rose-200 hover:bg-rose-500/30'
            }`}
          >
            <OctagonAlert className="h-3.5 w-3.5" />
            <span>{rules.emergencyHalt ? 'Resume Operations' : 'Emergency Halt'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-4 py-2.5 text-xs font-medium text-rose-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-2.5 text-xs font-medium text-emerald-200">
          {notice}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-white/5 bg-[#1b1f27] p-4">
          <div className="text-[11px] font-medium text-ink-secondary">Pending Withdrawals</div>
          <div className="mt-1 font-display text-xl font-bold text-white tabular-nums">
            {metrics.pendingWithdrawalCount}
          </div>
          <div className="font-mono text-[11px] text-amber-300">{formatUsd(metrics.pendingWithdrawalUsd)}</div>
        </div>
        <div className="rounded-2xl border border-white/5 bg-[#1b1f27] p-4">
          <div className="text-[11px] font-medium text-ink-secondary">Daily Auto-WD Used</div>
          <div className="mt-1 font-display text-xl font-bold text-white tabular-nums">
            {formatUsd(metrics.dailyAutoApprovedUsd)}
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#13161c]">
            <div className="h-full bg-[#2fe382]" style={{ width: `${dailyPct}%` }} />
          </div>
          <div className="mt-1 font-mono text-[10px] text-ink-secondary">
            Cap {formatUsd(rules.autoWdMaxDailyUsd)}
          </div>
        </div>
        <div className="rounded-2xl border border-white/5 bg-[#1b1f27] p-4">
          <div className="text-[11px] font-medium text-ink-secondary">Credited Deposits</div>
          <div className="mt-1 font-display text-xl font-bold text-white tabular-nums">
            {metrics.creditedDepositCount}
          </div>
          <div className="font-mono text-[11px] text-sky-300">{formatUsd(metrics.creditedDepositUsd)}</div>
        </div>
        <div className="rounded-2xl border border-white/5 bg-[#1b1f27] p-4">
          <div className="text-[11px] font-medium text-ink-secondary">Ready to Sweep</div>
          <div className="mt-1 font-display text-xl font-bold text-white tabular-nums">
            {metrics.readyToSweepCount}
          </div>
          <div className="font-mono text-[11px] text-[#2fe382]">{formatUsd(metrics.readyToSweepUsd)}</div>
        </div>
      </div>

      {/* Policy Controls Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Auto-Withdraw Policy */}
        <section className="rounded-2xl border border-white/5 bg-[#1b1f27] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-300">
                <ArrowUpFromLine className="h-4 w-4" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-white">Auto-Withdraw Policy</h2>
                <p className="text-[11px] text-ink-secondary">Fail-safe caps before automatic approval</p>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={rules.autoWdEnabled}
                onChange={(e) => setRules({ ...rules, autoWdEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#2fe382]"
              />
              <span className="text-xs font-bold text-white">{rules.autoWdEnabled ? 'ON' : 'OFF'}</span>
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <label className="space-y-1">
              <span className="text-[11px] text-ink-secondary">Max / Tx (USD)</span>
              <input
                type="number"
                min={0}
                value={rules.autoWdMaxUsdPerTx}
                onChange={(e) => setRules({ ...rules, autoWdMaxUsdPerTx: Number(e.target.value) || 0 })}
                className="w-full rounded-xl border border-white/10 bg-[#13161c] px-2.5 py-2 font-mono text-xs text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-ink-secondary">Daily Cap (USD)</span>
              <input
                type="number"
                min={0}
                value={rules.autoWdMaxDailyUsd}
                onChange={(e) => setRules({ ...rules, autoWdMaxDailyUsd: Number(e.target.value) || 0 })}
                className="w-full rounded-xl border border-white/10 bg-[#13161c] px-2.5 py-2 font-mono text-xs text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-ink-secondary">Cooldown (sec)</span>
              <input
                type="number"
                min={0}
                value={rules.autoWdCooldownSec}
                onChange={(e) => setRules({ ...rules, autoWdCooldownSec: Number(e.target.value) || 0 })}
                className="w-full rounded-xl border border-white/10 bg-[#13161c] px-2.5 py-2 font-mono text-xs text-white"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-4 text-xs text-white">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={rules.autoWdWhitelistOnly}
                onChange={(e) => setRules({ ...rules, autoWdWhitelistOnly: e.target.checked })}
                className="h-4 w-4 accent-[#2fe382]"
              />
              <span>Whitelist-only addresses</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={rules.autoWdPauseOnLowGas}
                onChange={(e) => setRules({ ...rules, autoWdPauseOnLowGas: e.target.checked })}
                className="h-4 w-4 accent-[#2fe382]"
              />
              <span>Pause on low Gas Wallet</span>
            </label>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSaveRules()}
              className="flex-1 rounded-xl bg-[#2fe382] py-2 text-xs font-bold text-[#091c12] hover:bg-[#49ec95] disabled:opacity-50"
            >
              Save WD Policy
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleRunAuto()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#232833] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2d3442] disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5 text-[#2fe382]" />
              <span>Run Auto Scan</span>
            </button>
          </div>
        </section>

        {/* Auto-Deposit & Sweep Policy */}
        <section className="rounded-2xl border border-white/5 bg-[#1b1f27] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 border border-sky-400/30 text-sky-300">
                <ArrowDownToLine className="h-4 w-4" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-white">Deposit &amp; Sweep Policy</h2>
                <p className="text-[11px] text-ink-secondary">Confirmation gates &amp; Mother Wallet sweeps</p>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={rules.autoDepositEnabled}
                onChange={(e) => setRules({ ...rules, autoDepositEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#2fe382]"
              />
              <span className="text-xs font-bold text-white">{rules.autoDepositEnabled ? 'ON' : 'OFF'}</span>
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <label className="space-y-1">
              <span className="text-[11px] text-ink-secondary">Min Confirmations</span>
              <input
                type="number"
                min={1}
                value={rules.depositMinConfirmations}
                onChange={(e) => setRules({ ...rules, depositMinConfirmations: Math.max(1, Number(e.target.value) || 1) })}
                className="w-full rounded-xl border border-white/10 bg-[#13161c] px-2.5 py-2 font-mono text-xs text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-ink-secondary">Min Deposit (USD)</span>
              <input
                type="number"
                min={0}
                value={rules.depositMinUsd}
                onChange={(e) => setRules({ ...rules, depositMinUsd: Number(e.target.value) || 0 })}
                className="w-full rounded-xl border border-white/10 bg-[#13161c] px-2.5 py-2 font-mono text-xs text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-ink-secondary">Sweep Min (USD)</span>
              <input
                type="number"
                min={0}
                value={rules.autoSweepMinUsd}
                onChange={(e) => setRules({ ...rules, autoSweepMinUsd: Number(e.target.value) || 0 })}
                className="w-full rounded-xl border border-white/10 bg-[#13161c] px-2.5 py-2 font-mono text-xs text-white"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-4 text-xs text-white">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={rules.autoSweepEnabled}
                onChange={(e) => setRules({ ...rules, autoSweepEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#2fe382]"
              />
              <span>Auto-sweep to Mother Wallet</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={rules.gasAutoTopupEnabled}
                onChange={(e) => setRules({ ...rules, gasAutoTopupEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#2fe382]"
              />
              <span>Auto gas top-up</span>
            </label>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSaveRules()}
              className="flex-1 rounded-xl bg-[#2fe382] py-2 text-xs font-bold text-[#091c12] hover:bg-[#49ec95] disabled:opacity-50"
            >
              Save Deposit Policy
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSimulateDeposit()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#232833] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2d3442] disabled:opacity-50"
            >
              <Zap className="h-3.5 w-3.5 text-sky-300" />
              <span>Test Deposit</span>
            </button>
          </div>
        </section>
      </div>

      {/* Withdrawal Queue Table */}
      <section className="rounded-2xl border border-white/5 bg-[#1b1f27] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold text-white">Withdrawal Queue</h3>
          <div className="flex flex-wrap items-center gap-1">
            {(['all', 'pending_review', 'auto_approved', 'approved', 'broadcast', 'completed', 'rejected'] as const).map(
              (f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setWdFilter(f)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold capitalize transition-colors ${
                    wdFilter === f ? 'bg-[#2fe382] text-[#091c12]' : 'bg-[#232833] text-ink-secondary hover:text-white'
                  }`}
                >
                  {f.replace('_', ' ')}
                </button>
              ),
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/5 text-[11px] text-ink-secondary">
                <th className="py-2 pr-3">ID / User</th>
                <th className="py-2 pr-3">Network &amp; Address</th>
                <th className="py-2 pr-3">Amount</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Policy Note</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredWithdrawals.map((w) => (
                <tr key={w.id} className="hover:bg-white/[0.02]">
                  <td className="py-2.5 pr-3">
                    <div className="font-mono font-semibold text-white">{w.id}</div>
                    <div className="text-[11px] text-ink-secondary">{w.userEmail}</div>
                  </td>
                  <td className="py-2.5 pr-3">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-[#232833] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                        {w.network}
                      </span>
                      {w.whitelisted && (
                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                          WL
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-ink-secondary truncate max-w-[190px]">
                      {w.destinationAddress}
                    </div>
                  </td>
                  <td className="py-2.5 pr-3">
                    <div className="font-mono font-bold text-white tabular-nums">
                      {w.amount} {w.currency}
                    </div>
                    <div className="text-[11px] text-ink-secondary">{formatUsd(w.usdValue)}</div>
                  </td>
                  <td className="py-2.5 pr-3">
                    <span className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${WD_STATUS_STYLE[w.status]}`}>
                      {w.status.replace('_', ' ')}
                    </span>
                    {w.txHash && (
                      <div className="mt-0.5 font-mono text-[10px] text-sky-300 truncate max-w-[130px]">
                        {w.txHash}
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 pr-3 text-[11px] text-ink-secondary max-w-[200px]">{w.note}</td>
                  <td className="py-2.5 text-right whitespace-nowrap">
                    {w.status === 'pending_review' && (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleWdAction(w.id, 'approve')}
                          className="rounded-lg bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/30"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleWdAction(w.id, 'reject', { reason: 'Rejected in console' })}
                          className="rounded-lg bg-rose-500/20 border border-rose-400/40 p-1 text-rose-200 hover:bg-rose-500/30"
                          aria-label={`Reject ${w.id}`}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                    {(w.status === 'auto_approved' || w.status === 'approved') && (
                      broadcastingId === w.id ? (
                        <div className="inline-flex items-center gap-1">
                          <input
                            type="text"
                            placeholder="tx hash (16+ chars)"
                            value={txDrafts[w.id] ?? ''}
                            onChange={(e) => setTxDrafts((p) => ({ ...p, [w.id]: e.target.value }))}
                            className="w-36 rounded-lg border border-white/10 bg-[#13161c] px-2 py-1 font-mono text-[10px] text-white"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleWdAction(w.id, 'broadcast', { txHash: txDrafts[w.id] ?? '' })}
                            className="rounded-lg bg-sky-500/25 border border-sky-400/40 px-2 py-1 text-[10px] font-bold text-sky-200"
                          >
                            Send
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setBroadcastingId(w.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-sky-500/20 border border-sky-400/40 px-2.5 py-1 text-[11px] font-bold text-sky-200 hover:bg-sky-500/30"
                        >
                          <Send className="h-3 w-3" />
                          <span>Broadcast</span>
                        </button>
                      )
                    )}
                    {w.status === 'broadcast' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleWdAction(w.id, 'complete')}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/30"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        <span>Complete</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {filteredWithdrawals.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-xs text-ink-secondary">
                    No withdrawals match this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Deposit & Sweep Pipeline Table */}
      <section className="rounded-2xl border border-white/5 bg-[#1b1f27] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-white">Deposit &amp; Sweep Console</h3>
          <span className="text-[11px] text-ink-secondary">{deposits.length} tracked events</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/5 text-[11px] text-ink-secondary">
                <th className="py-2 pr-3">TX / User</th>
                <th className="py-2 pr-3">Amount</th>
                <th className="py-2 pr-3">Confirmations</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 text-right">Sweep</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {deposits.map((d) => {
                const confPct = Math.min(100, (d.confirmations / Math.max(1, d.requiredConfirmations)) * 100);
                return (
                  <tr key={d.id} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 pr-3">
                      <div className="font-mono text-[11px] text-white truncate max-w-[200px]">{d.externalTxId}</div>
                      <div className="text-[11px] text-ink-secondary">
                        {d.userEmail} · {d.network}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 font-mono font-bold text-white tabular-nums">
                      {d.amount} {d.currency}
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="font-mono text-[11px] text-white">
                        {d.confirmations} / {d.requiredConfirmations}
                      </div>
                      <div className="mt-1 h-1.5 w-20 overflow-hidden rounded-full bg-[#13161c]">
                        <div
                          className={`h-full ${confPct >= 100 ? 'bg-[#2fe382]' : 'bg-amber-400'}`}
                          style={{ width: `${confPct}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${DEP_STATUS_STYLE[d.status]}`}>
                        {d.status}
                      </span>
                      {d.sweepTxHash && (
                        <div className="mt-0.5 font-mono text-[10px] text-emerald-300 truncate max-w-[140px]">
                          {d.sweepTxHash}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 text-right">
                      {d.status === 'credited' ? (
                        <button
                          type="button"
                          disabled={busy || rules.emergencyHalt}
                          onClick={() => void handleSweep(d.id)}
                          className="rounded-lg bg-[#2fe382] px-3 py-1.5 text-[11px] font-bold text-[#091c12] hover:bg-[#49ec95] disabled:opacity-40"
                        >
                          Sweep to Mother
                        </button>
                      ) : (
                        <span className="text-[11px] text-ink-secondary">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
