import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AdminAuditEntry,
  AdminFeatureFlags,
  AdminSiteSettings,
  ChatMessage,
  CurrencyCode,
  FairnessRoll,
  GamePort,
  LedgerEntry,
  ManagedUserRecord,
  PlatformSnapshot,
  PortBridgeEventLog,
  SeedPair,
  UserProfile,
  WalletBalances,
} from '../types/platform';
import {
  SWAP_FEE_RATE,
  CURRENCY_MAP,
  applyDeposit,
  applyGameRoundSettlement,
  applySwap,
  applyVaultTransfer,
  applyWithdraw,
  createInitialVaultBalances,
  createInitialWalletBalances,
  createSeedLedger,
  roundToDecimals,
} from '../utils/wallet';
import {
  createDeterministicFallbackSeedPair,
  createSeedPair,
  generateRandomClientSeed,
  verifyProvablyFairRound,
} from '../utils/fairness';
import {
  computeClaimableRakebackUsd,
  computeXpFromWager,
  getNextVipTier,
  getVipTierByLevel,
  getVipTierByXp,
} from '../utils/vip';
import {
  BRIDGE_PROTOCOL,
  createDefaultGamePorts,
  validatePortBridgeMessage,
  type PortInboundMessage,
  type PortOutboundMessage,
} from '../sdk/gamePortBridge';
import {
  createLocalDatabaseProvider,
  createLocalFairnessProvider,
  pluginHost,
  type GameEngineContext,
  type RoundSettlementInput,
  type RoundSettlementResult,
  type WalletProvider,
} from '../sdk/pluginAdapters';
import { recordAdminAudit, submitLogout } from '../sdk/authClient';

const STORAGE_KEY = 'nanovault_platform_state_v4';
const LEGACY_STORAGE_KEY = 'nanovault_platform_state_v3';
const SNAPSHOT_VERSION = 4;

export interface ToastNotice {
  id: string;
  title: string;
  description?: string;
  tone: 'success' | 'info' | 'error';
}

export function createDefaultAdminSettings(): AdminSiteSettings {
  return {
    flags: {
      maintenanceMode: false,
      allowRegistrations: true,
      enableChat: true,
      enableSwap: true,
      enableVault: true,
      enableDeposits: true,
      enableWithdrawals: true,
      enableVipRewards: true,
      pauseAllBetting: false,
    },
    announcement: {
      enabled: false,
      text: 'Double VIP XP weekend is live across all 17 originals.',
      tone: 'promo',
    },
    swapFeePct: Number((SWAP_FEE_RATE * 100).toFixed(2)),
    vaultAprPct: 5,
    xpMultiplier: 1,
    maxBetUsd: 5000,
    disabledGameIds: [],
  };
}

function createDefaultUserProfile(): UserProfile {
  const now = new Date().toISOString();
  const initialXp = 340;
  const tier = getVipTierByXp(initialXp);
  const next = getNextVipTier(tier.level);
  return {
    id: 'usr_local_player',
    signedIn: true,
    username: 'demo_player',
    email: 'demo@nanovault.local',
    role: 'user',
    status: 'active',
    bio: 'Exploring NanoVault originals & provably fair seeds.',
    avatarAccent: 'from-violet-500 to-indigo-700',
    hideStats: false,
    vipLevel: tier.level,
    vipXp: initialXp,
    vipNextXp: next ? next.minXp : tier.minXp,
    twoFactorEnabled: false,
    totalWageredUsd: 420,
    totalRounds: 18,
    totalWins: 9,
    claimedVipTiers: [1],
    claimedRakebackUsd: 0,
    joinedAt: '2026-11-12T10:00:00.000Z',
    lastActiveAt: now,
  };
}

function createDefaultManagedUsers(): ManagedUserRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'usr_admin_syeedly',
      username: 'syeedly',
      email: 'syeedly@gmail.com',
      role: 'admin',
      status: 'active',
      vipLevel: 9,
      vipXp: 64200,
      twoFactorEnabled: true,
      balanceUsdt: 25000,
      totalWageredUsd: 18420,
      totalRounds: 612,
      totalWins: 318,
      joinedAt: '2026-08-01T08:00:00.000Z',
      lastActiveAt: now,
    },
    {
      id: 'usr_local_player',
      username: 'demo_player',
      email: 'demo@nanovault.local',
      role: 'user',
      status: 'active',
      vipLevel: 2,
      vipXp: 340,
      twoFactorEnabled: false,
      balanceUsdt: 1250,
      totalWageredUsd: 420,
      totalRounds: 18,
      totalWins: 9,
      joinedAt: '2026-11-12T10:00:00.000Z',
      lastActiveAt: now,
    },
    {
      id: 'usr_aria',
      username: 'aria_nova',
      email: 'aria.nova@example.com',
      role: 'user',
      status: 'active',
      vipLevel: 6,
      vipXp: 7850,
      twoFactorEnabled: true,
      balanceUsdt: 8420.5,
      totalWageredUsd: 12650,
      totalRounds: 422,
      totalWins: 204,
      joinedAt: '2026-09-18T14:22:00.000Z',
      lastActiveAt: now,
    },
    {
      id: 'usr_kairo',
      username: 'kairo_v',
      email: 'kairo@example.com',
      role: 'moderator',
      status: 'active',
      vipLevel: 5,
      vipXp: 3920,
      twoFactorEnabled: true,
      balanceUsdt: 3190.25,
      totalWageredUsd: 6410,
      totalRounds: 215,
      totalWins: 112,
      joinedAt: '2026-10-03T19:05:00.000Z',
      lastActiveAt: now,
    },
    {
      id: 'usr_milo',
      username: 'milo_spins',
      email: 'milo.spins@example.com',
      role: 'user',
      status: 'suspended',
      vipLevel: 1,
      vipXp: 165,
      twoFactorEnabled: false,
      balanceUsdt: 412.8,
      totalWageredUsd: 890,
      totalRounds: 67,
      totalWins: 28,
      joinedAt: '2026-11-28T06:40:00.000Z',
      lastActiveAt: '2026-12-28T21:14:00.000Z',
      banReason: 'Pending review for rapid automated faucet requests.',
    },
  ];
}

function createDefaultAuditLog(): AdminAuditEntry[] {
  return [
    {
      id: 'aud_init',
      timestamp: new Date().toISOString(),
      actorEmail: 'syeedly@gmail.com',
      action: 'SYSTEM_READY',
      target: 'platform',
      detail: 'Initialized 17 game ports, 10-tier VIP engine, and admin controls.',
    },
  ];
}

function createDefaultChatMessages(): ChatMessage[] {
  return [
    {
      id: 'msg_welcome',
      channel: 'English',
      author: 'NanoVault',
      vipLevel: 9,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      text: 'Welcome to the local lobby chat. Messages and port integration test results stay in your browser.',
    },
  ];
}

function createDefaultSnapshot(): PlatformSnapshot {
  return {
    version: SNAPSHOT_VERSION,
    activeCurrency: 'USDT',
    displayInUsd: false,
    hiddenCurrencies: [],
    walletBalances: createInitialWalletBalances(),
    vaultBalances: createInitialVaultBalances(),
    ledger: createSeedLedger(),
    activeSeedPair: createDeterministicFallbackSeedPair(),
    revealedSeedPairs: [],
    rollHistory: [],
    gamePorts: createDefaultGamePorts(),
    userProfile: createDefaultUserProfile(),
    chatMessages: createDefaultChatMessages(),
    adminSettings: createDefaultAdminSettings(),
    managedUsers: createDefaultManagedUsers(),
    adminAuditLog: createDefaultAuditLog(),
  };
}

function loadSnapshotFromStorage(): { snapshot: PlatformSnapshot; needsCryptoSeed: boolean } {
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ||
      window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) {
      return { snapshot: createDefaultSnapshot(), needsCryptoSeed: true };
    }
    const parsed = JSON.parse(raw) as Partial<PlatformSnapshot>;
    if (!parsed || typeof parsed !== 'object' || !parsed.walletBalances) {
      return { snapshot: createDefaultSnapshot(), needsCryptoSeed: true };
    }
    const fallback = createDefaultSnapshot();
    const activeSeed = parsed.activeSeedPair?.serverSeed ? parsed.activeSeedPair : fallback.activeSeedPair;
    const mergedUser: UserProfile = {
      ...fallback.userProfile,
      ...(parsed.userProfile || {}),
      // Never auto-grant admin role solely from localStorage; require server auth each session
      role: parsed.userProfile?.role === 'moderator' ? 'moderator' : 'user',
    };
    const tier = getVipTierByXp(mergedUser.vipXp);
    const nextTier = getNextVipTier(tier.level);
    mergedUser.vipLevel = tier.level;
    mergedUser.vipNextXp = nextTier ? nextTier.minXp : tier.minXp;

    return {
      snapshot: {
        version: SNAPSHOT_VERSION,
        activeCurrency:
          parsed.activeCurrency && CURRENCY_MAP[parsed.activeCurrency] ? parsed.activeCurrency : 'USDT',
        displayInUsd: Boolean(parsed.displayInUsd),
        hiddenCurrencies: Array.isArray(parsed.hiddenCurrencies) ? parsed.hiddenCurrencies : [],
        walletBalances: { ...fallback.walletBalances, ...parsed.walletBalances },
        vaultBalances: { ...fallback.vaultBalances, ...(parsed.vaultBalances || {}) },
        ledger: Array.isArray(parsed.ledger) ? parsed.ledger : fallback.ledger,
        activeSeedPair: activeSeed,
        revealedSeedPairs: Array.isArray(parsed.revealedSeedPairs) ? parsed.revealedSeedPairs : [],
        rollHistory: Array.isArray(parsed.rollHistory) ? parsed.rollHistory : [],
        gamePorts:
          Array.isArray(parsed.gamePorts) && parsed.gamePorts.length > 0
            ? parsed.gamePorts
            : fallback.gamePorts,
        userProfile: mergedUser,
        chatMessages: Array.isArray(parsed.chatMessages) && parsed.chatMessages.length > 0
          ? parsed.chatMessages
          : fallback.chatMessages,
        adminSettings: parsed.adminSettings
          ? {
              ...fallback.adminSettings,
              ...parsed.adminSettings,
              flags: { ...fallback.adminSettings.flags, ...(parsed.adminSettings.flags || {}) },
              announcement: {
                ...fallback.adminSettings.announcement,
                ...(parsed.adminSettings.announcement || {}),
              },
              disabledGameIds: Array.isArray(parsed.adminSettings.disabledGameIds)
                ? parsed.adminSettings.disabledGameIds
                : [],
            }
          : fallback.adminSettings,
        managedUsers:
          Array.isArray(parsed.managedUsers) && parsed.managedUsers.length > 0
            ? parsed.managedUsers
            : fallback.managedUsers,
        adminAuditLog:
          Array.isArray(parsed.adminAuditLog) && parsed.adminAuditLog.length > 0
            ? parsed.adminAuditLog
            : fallback.adminAuditLog,
      },
      needsCryptoSeed: activeSeed.id === 'seed_bootstrap',
    };
  } catch {
    return { snapshot: createDefaultSnapshot(), needsCryptoSeed: true };
  }
}

export function usePlatformStore() {
  const initialRef = useRef<{ snapshot: PlatformSnapshot; needsCryptoSeed: boolean } | null>(null);
  if (initialRef.current === null) {
    initialRef.current = loadSnapshotFromStorage();
  }

  const [state, setState] = useState<PlatformSnapshot>(initialRef.current.snapshot);
  const [bridgeLogs, setBridgeLogs] = useState<PortBridgeEventLog[]>([]);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  // Server-verified admin flag kept strictly in React memory (never persisted in localStorage)
  const [isAdminSession, setIsAdminSession] = useState(false);

  const stateRef = useRef(state);
  stateRef.current = state;

  const notify = useCallback((title: string, description?: string, tone: ToastNotice['tone'] = 'info') => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [{ id, title, description, tone }, ...prev].slice(0, 4));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushBridgeLog = useCallback((entry: Omit<PortBridgeEventLog, 'id' | 'timestamp'>) => {
    setBridgeLogs((prev) =>
      [
        {
          ...entry,
          id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          timestamp: new Date().toISOString(),
        },
        ...prev,
      ].slice(0, 80),
    );
  }, []);

  useEffect(() => {
    if (!initialRef.current?.needsCryptoSeed) return;
    let cancelled = false;
    createSeedPair().then((pair) => {
      if (cancelled) return;
      setState((prev) =>
        prev.activeSeedPair.id === 'seed_bootstrap' ? { ...prev, activeSeedPair: pair } : prev,
      );
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors gracefully
    }
  }, [state]);

  const setActiveCurrency = useCallback((currency: CurrencyCode) => {
    setState((prev) => ({ ...prev, activeCurrency: currency }));
  }, []);

  const toggleDisplayInUsd = useCallback(() => {
    setState((prev) => ({ ...prev, displayInUsd: !prev.displayInUsd }));
  }, []);

  const toggleHiddenCurrency = useCallback((currency: CurrencyCode) => {
    setState((prev) => {
      const exists = prev.hiddenCurrencies.includes(currency);
      const next = exists
        ? prev.hiddenCurrencies.filter((c) => c !== currency)
        : currency === prev.activeCurrency
          ? prev.hiddenCurrencies
          : [...prev.hiddenCurrencies, currency];
      return { ...prev, hiddenCurrencies: next };
    });
  }, []);

  const depositCredits = useCallback(
    (currency: CurrencyCode, amount: number, note?: string) => {
      const res = applyDeposit(
        stateRef.current.walletBalances,
        stateRef.current.vaultBalances,
        currency,
        amount,
        note,
      );
      if (!res.ok) {
        notify('Deposit failed', res.error, 'error');
        return res;
      }
      setState((prev) => ({
        ...prev,
        walletBalances: res.walletBalances,
        ledger: [...res.entries, ...prev.ledger],
      }));
      notify('Credits deposited', `Added ${amount} ${currency} to your demo wallet.`, 'success');
      return res;
    },
    [notify],
  );

  const withdrawCredits = useCallback(
    (currency: CurrencyCode, amount: number, address: string) => {
      const res = applyWithdraw(
        stateRef.current.walletBalances,
        stateRef.current.vaultBalances,
        currency,
        amount,
        address,
      );
      if (!res.ok) {
        notify('Withdrawal failed', res.error, 'error');
        return res;
      }
      setState((prev) => ({
        ...prev,
        walletBalances: res.walletBalances,
        ledger: [...res.entries, ...prev.ledger],
      }));
      notify('Withdrawal simulated', `Recorded ${amount} ${currency} payout in ledger.`, 'success');
      return res;
    },
    [notify],
  );

  const transferVault = useCallback(
    (currency: CurrencyCode, amount: number, direction: 'lock' | 'unlock') => {
      const res = applyVaultTransfer(
        stateRef.current.walletBalances,
        stateRef.current.vaultBalances,
        currency,
        amount,
        direction,
      );
      if (!res.ok) {
        notify('Vault transfer failed', res.error, 'error');
        return res;
      }
      setState((prev) => ({
        ...prev,
        walletBalances: res.walletBalances,
        vaultBalances: res.vaultBalances,
        ledger: [...res.entries, ...prev.ledger],
      }));
      notify(
        direction === 'lock' ? 'Transferred to Vault Pro' : 'Transferred from Vault Pro',
        `${amount} ${currency} moved successfully.`,
        'success',
      );
      return res;
    },
    [notify],
  );

  const executeSwap = useCallback(
    (fromCurrency: CurrencyCode, toCurrency: CurrencyCode, fromAmount: number) => {
      const res = applySwap(
        stateRef.current.walletBalances,
        stateRef.current.vaultBalances,
        fromCurrency,
        toCurrency,
        fromAmount,
        SWAP_FEE_RATE,
      );
      if (!res.ok || !res.quote) {
        notify('Swap failed', res.error, 'error');
        return res;
      }
      setState((prev) => ({
        ...prev,
        walletBalances: res.walletBalances,
        ledger: [...res.entries, ...prev.ledger],
      }));
      notify(
        'Swap complete',
        `${fromAmount} ${fromCurrency} → ${res.quote.netToAmount} ${toCurrency}`,
        'success',
      );
      return res;
    },
    [notify],
  );

  const updateClientSeed = useCallback(
    (nextClientSeed: string) => {
      const clean = nextClientSeed.trim();
      if (!clean) {
        notify('Client seed required', 'Enter a non-empty string for the client seed.', 'error');
        return false;
      }
      setState((prev) => ({
        ...prev,
        activeSeedPair: { ...prev.activeSeedPair, clientSeed: clean },
      }));
      notify('Client seed updated', 'Future rounds will hash with your new client seed.', 'success');
      return true;
    },
    [notify],
  );

  const rotateSeedPair = useCallback(
    async (nextClientSeed?: string) => {
      const current = stateRef.current.activeSeedPair;
      const revealed: SeedPair = {
        ...current,
        isActive: false,
        revealedAt: new Date().toISOString(),
      };
      const nextPair = await createSeedPair(nextClientSeed || generateRandomClientSeed());
      setState((prev) => ({
        ...prev,
        activeSeedPair: nextPair,
        revealedSeedPairs: [revealed, ...prev.revealedSeedPairs],
      }));
      notify('Seed pair rotated', 'Previous server seed is now unhashed in Audit History.', 'success');
      return { revealed, nextPair };
    },
    [notify],
  );

  const executePortRound = useCallback(
    async (params: {
      portId: string;
      currency?: CurrencyCode;
      wagerAmount: number;
      targetMultiplier?: number;
      houseEdge?: number;
      label?: string;
    }): Promise<{ ok: boolean; error?: string; roll?: FairnessRoll; balanceAfter?: number }> => {
      const snapshot = stateRef.current;
      const currency =
        params.currency && CURRENCY_MAP[params.currency] ? params.currency : snapshot.activeCurrency;
      const port = snapshot.gamePorts.find((p) => p.id === params.portId);
      const houseEdge = params.houseEdge ?? port?.defaultHouseEdge ?? 0.01;
      const targetMultiplier = Math.max(1.01, Math.min(100, params.targetMultiplier ?? 2.0));
      const label = params.label || port?.name || params.portId;
      const cfg = CURRENCY_MAP[currency];

      if (!Number.isFinite(params.wagerAmount) || params.wagerAmount <= 0) {
        return { ok: false, error: 'Wager amount must be greater than zero.' };
      }
      if (params.wagerAmount > (snapshot.walletBalances[currency] || 0) + 1e-12) {
        return { ok: false, error: `Insufficient ${currency} balance.` };
      }

      const activeSeed = snapshot.activeSeedPair;
      const verification = await verifyProvablyFairRound({
        serverSeed: activeSeed.serverSeed,
        clientSeed: activeSeed.clientSeed,
        nonce: activeSeed.nonce,
        houseEdge,
      });

      const won = verification.crashPoint >= targetMultiplier;
      const payoutAmount = won ? roundToDecimals(params.wagerAmount * targetMultiplier, cfg.decimals) : 0;

      const latest = stateRef.current;
      const settled = applyGameRoundSettlement(
        latest.walletBalances,
        latest.vaultBalances,
        currency,
        params.wagerAmount,
        payoutAmount,
        params.portId,
        label,
      );
      if (!settled.ok) {
        return { ok: false, error: settled.error };
      }

      const roll: FairnessRoll = {
        id: `roll_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        seedPairId: activeSeed.id,
        serverSeedHash: activeSeed.serverSeedHash,
        clientSeed: activeSeed.clientSeed,
        nonce: activeSeed.nonce,
        hmacHex: verification.hmacHex,
        floatValue: verification.floatValue,
        diceResult: verification.diceResult,
        crashPoint: verification.crashPoint,
        limboResult: verification.limboResult,
        houseEdge,
        portId: params.portId,
        currency,
        wagerAmount: roundToDecimals(params.wagerAmount, cfg.decimals),
        payoutAmount,
        multiplier: won ? targetMultiplier : 0,
        label,
      };

      setState((prev) => {
        const wagerUsd = params.wagerAmount * (cfg.usdRate || 1);
        const xpGain = computeXpFromWager(wagerUsd, prev.adminSettings.xpMultiplier);
        const nextXp = prev.userProfile.vipXp + xpGain;
        const nextTier = getVipTierByXp(nextXp);
        const nextTarget = getNextVipTier(nextTier.level);
        return {
          ...prev,
          walletBalances: settled.walletBalances,
          ledger: [...settled.entries, ...prev.ledger],
          activeSeedPair: { ...prev.activeSeedPair, nonce: prev.activeSeedPair.nonce + 1 },
          rollHistory: [roll, ...prev.rollHistory].slice(0, 100),
          gamePorts: prev.gamePorts.map((p) =>
            p.id === params.portId
              ? { ...p, roundsExecuted: p.roundsExecuted + 1, lastTestedAt: roll.timestamp }
              : p,
          ),
          userProfile: {
            ...prev.userProfile,
            vipXp: nextXp,
            vipLevel: nextTier.level,
            vipNextXp: nextTarget ? nextTarget.minXp : nextTier.minXp,
            totalWageredUsd: Number((prev.userProfile.totalWageredUsd + wagerUsd).toFixed(2)),
            totalRounds: prev.userProfile.totalRounds + 1,
            totalWins: prev.userProfile.totalWins + (won ? 1 : 0),
            lastActiveAt: roll.timestamp,
          },
        };
      });

      return { ok: true, roll, balanceAfter: settled.walletBalances[currency] };
    },
    [],
  );

  const handleBridgeMessage = useCallback(
    async (msg: PortInboundMessage): Promise<PortOutboundMessage> => {
      pushBridgeLog({
        direction: 'inbound',
        portId: msg.portId,
        action: msg.type,
        summary: `Request ${msg.requestId.slice(0, 8)}`,
        status: 'ok',
        payload: JSON.stringify(msg.payload || {}),
      });

      const snap = stateRef.current;
      let response: PortOutboundMessage;

      try {
        switch (msg.type) {
          case 'PORT_INIT': {
            response = {
              protocol: BRIDGE_PROTOCOL,
              type: 'PORT_INIT_RESULT',
              requestId: msg.requestId,
              portId: msg.portId,
              ok: true,
              data: {
                activeCurrency: snap.activeCurrency,
                balance: snap.walletBalances[snap.activeCurrency],
                balances: snap.walletBalances,
                serverSeedHash: snap.activeSeedPair.serverSeedHash,
                clientSeed: snap.activeSeedPair.clientSeed,
                nonce: snap.activeSeedPair.nonce,
              },
            };
            break;
          }
          case 'GET_BALANCE': {
            const cur =
              msg.payload?.currency && CURRENCY_MAP[msg.payload.currency]
                ? msg.payload.currency
                : snap.activeCurrency;
            response = {
              protocol: BRIDGE_PROTOCOL,
              type: 'GET_BALANCE_RESULT',
              requestId: msg.requestId,
              portId: msg.portId,
              ok: true,
              data: { currency: cur, balance: snap.walletBalances[cur], balances: snap.walletBalances },
            };
            break;
          }
          case 'GET_FAIRNESS_SEED': {
            response = {
              protocol: BRIDGE_PROTOCOL,
              type: 'GET_FAIRNESS_SEED_RESULT',
              requestId: msg.requestId,
              portId: msg.portId,
              ok: true,
              data: {
                seedPairId: snap.activeSeedPair.id,
                serverSeedHash: snap.activeSeedPair.serverSeedHash,
                clientSeed: snap.activeSeedPair.clientSeed,
                nonce: snap.activeSeedPair.nonce,
              },
            };
            break;
          }
          case 'REQUEST_ROUND': {
            const roundRes = await executePortRound({
              portId: msg.portId,
              currency: msg.payload?.currency,
              wagerAmount: Number(msg.payload?.wagerAmount ?? 0),
              targetMultiplier: msg.payload?.targetMultiplier,
              houseEdge: msg.payload?.houseEdge,
              label: msg.payload?.label,
            });
            response =
              roundRes.ok && roundRes.roll
                ? {
                    protocol: BRIDGE_PROTOCOL,
                    type: 'REQUEST_ROUND_RESULT',
                    requestId: msg.requestId,
                    portId: msg.portId,
                    ok: true,
                    data: { ...roundRes.roll, balanceAfter: roundRes.balanceAfter },
                  }
                : {
                    protocol: BRIDGE_PROTOCOL,
                    type: 'ERROR',
                    requestId: msg.requestId,
                    portId: msg.portId,
                    ok: false,
                    error: roundRes.error || 'Round failed',
                  };
            break;
          }
          case 'PLACE_BET': {
            const cur =
              msg.payload?.currency && CURRENCY_MAP[msg.payload.currency]
                ? msg.payload.currency
                : snap.activeCurrency;
            const amount = Number(msg.payload?.wagerAmount ?? 0);
            const settled = applyGameRoundSettlement(
              snap.walletBalances,
              snap.vaultBalances,
              cur,
              amount,
              0,
              msg.portId,
              msg.payload?.label || `${msg.portId} bet`,
            );
            if (!settled.ok) {
              response = {
                protocol: BRIDGE_PROTOCOL,
                type: 'ERROR',
                requestId: msg.requestId,
                portId: msg.portId,
                ok: false,
                error: settled.error,
              };
            } else {
              setState((prev) => ({
                ...prev,
                walletBalances: settled.walletBalances,
                ledger: [...settled.entries, ...prev.ledger],
              }));
              response = {
                protocol: BRIDGE_PROTOCOL,
                type: 'PLACE_BET_RESULT',
                requestId: msg.requestId,
                portId: msg.portId,
                ok: true,
                data: { currency: cur, debited: amount, balanceAfter: settled.walletBalances[cur] },
              };
            }
            break;
          }
          case 'SETTLE_BET': {
            const cur =
              msg.payload?.currency && CURRENCY_MAP[msg.payload.currency]
                ? msg.payload.currency
                : snap.activeCurrency;
            const payout = Number(msg.payload?.payoutAmount ?? 0);
            if (!Number.isFinite(payout) || payout < 0) {
              response = {
                protocol: BRIDGE_PROTOCOL,
                type: 'ERROR',
                requestId: msg.requestId,
                portId: msg.portId,
                ok: false,
                error: 'Invalid payout amount.',
              };
            } else if (payout === 0) {
              response = {
                protocol: BRIDGE_PROTOCOL,
                type: 'SETTLE_BET_RESULT',
                requestId: msg.requestId,
                portId: msg.portId,
                ok: true,
                data: { currency: cur, credited: 0, balanceAfter: snap.walletBalances[cur] },
              };
            } else {
              const dep = applyDeposit(
                snap.walletBalances,
                snap.vaultBalances,
                cur,
                payout,
                `${msg.payload?.label || msg.portId} settlement`,
              );
              setState((prev) => ({
                ...prev,
                walletBalances: dep.walletBalances,
                ledger: [
                  ...dep.entries.map((e) => ({ ...e, type: 'win' as const, portId: msg.portId })),
                  ...prev.ledger,
                ],
              }));
              response = {
                protocol: BRIDGE_PROTOCOL,
                type: 'SETTLE_BET_RESULT',
                requestId: msg.requestId,
                portId: msg.portId,
                ok: true,
                data: { currency: cur, credited: payout, balanceAfter: dep.walletBalances[cur] },
              };
            }
            break;
          }
        }
      } catch (err) {
        response = {
          protocol: BRIDGE_PROTOCOL,
          type: 'ERROR',
          requestId: msg.requestId,
          portId: msg.portId,
          ok: false,
          error: err instanceof Error ? err.message : 'Unexpected bridge error.',
        };
      }

      pushBridgeLog({
        direction: 'outbound',
        portId: msg.portId,
        action: response.type,
        summary: response.ok ? 'Responded ok' : response.error || 'Rejected',
        status: response.ok ? 'ok' : 'error',
        payload: JSON.stringify(response.data || { error: response.error }),
      });

      return response;
    },
    [executePortRound, pushBridgeLog],
  );

  useEffect(() => {
    const onMessage = async (event: MessageEvent) => {
      const validated = validatePortBridgeMessage(event.data);
      if (!validated) return;
      const result = await handleBridgeMessage(validated);
      if (event.source && 'postMessage' in event.source) {
        try {
          (event.source as Window).postMessage(result, event.origin === 'null' ? '*' : event.origin || '*');
        } catch {
          // Ignore detached iframe post failures
        }
      }
    };
    window.addEventListener('message', onMessage);
    (window as unknown as Record<string, unknown>).NanoVaultSDK = {
      protocol: BRIDGE_PROTOCOL,
      getState: () => ({
        activeCurrency: stateRef.current.activeCurrency,
        balances: { ...stateRef.current.walletBalances },
        serverSeedHash: stateRef.current.activeSeedPair.serverSeedHash,
        clientSeed: stateRef.current.activeSeedPair.clientSeed,
        nonce: stateRef.current.activeSeedPair.nonce,
        ports: stateRef.current.gamePorts.map((p) => ({ id: p.id, name: p.name, status: p.status })),
      }),
      send: (type: PortInboundMessage['type'], portId: string, payload?: PortInboundMessage['payload']) =>
        handleBridgeMessage({
          protocol: BRIDGE_PROTOCOL,
          type,
          requestId: `sdk_${Date.now().toString(36)}`,
          portId,
          payload,
        }),
    };
    return () => {
      window.removeEventListener('message', onMessage);
      delete (window as unknown as Record<string, unknown>).NanoVaultSDK;
    };
  }, [handleBridgeMessage]);

  const upsertGamePort = useCallback(
    (port: GamePort, isEdit: boolean) => {
      setState((prev) => {
        const exists = prev.gamePorts.some((p) => p.id === port.id);
        const nextPorts = exists
          ? prev.gamePorts.map((p) => (p.id === port.id ? port : p))
          : [port, ...prev.gamePorts];
        return { ...prev, gamePorts: nextPorts };
      });
      notify(isEdit ? 'Port updated' : 'Port registered', `${port.name} (${port.id}) is saved.`, 'success');
    },
    [notify],
  );

  const deleteGamePort = useCallback(
    (portId: string) => {
      const target = stateRef.current.gamePorts.find((p) => p.id === portId);
      setState((prev) => ({
        ...prev,
        gamePorts: prev.gamePorts.filter((p) => p.id !== portId),
      }));
      notify('Port removed', target ? `${target.name} removed from registry.` : 'Port deleted.', 'info');
    },
    [notify],
  );

  const toggleTwoFactor = useCallback(() => {
    setState((prev) => {
      const next = !prev.userProfile.twoFactorEnabled;
      notify(
        next ? '2FA enabled (demo)' : '2FA disabled',
        next ? 'Local security badge updated on your account.' : 'Two-factor toggle turned off.',
        'success',
      );
      return { ...prev, userProfile: { ...prev.userProfile, twoFactorEnabled: next } };
    });
  }, [notify]);

  const appendAudit = useCallback((action: string, target: string, detail: string) => {
    const actorEmail = stateRef.current.userProfile.email || 'admin@nanovault.local';
    const entry: AdminAuditEntry = {
      id: `aud_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      actorEmail,
      action,
      target,
      detail,
    };
    setState((prev) => ({
      ...prev,
      adminAuditLog: [entry, ...prev.adminAuditLog].slice(0, 150),
    }));
    void recordAdminAudit(action, target, detail);
  }, []);

  const signInLocal = useCallback(
    (email: string, username?: string, role: 'user' | 'admin' = 'user') => {
      const cleanEmail = email.trim().toLowerCase();
      const handle = (username && username.trim()) || cleanEmail.split('@')[0] || 'demo_player';
      const now = new Date().toISOString();
      const isAdmin = role === 'admin';
      setIsAdminSession(isAdmin);

      setState((prev) => {
        const existingManaged = prev.managedUsers.find((u) => u.email.toLowerCase() === cleanEmail);
        const nextXp = existingManaged ? existingManaged.vipXp : prev.userProfile.vipXp;
        const tier = getVipTierByXp(nextXp);
        const nextTier = getNextVipTier(tier.level);
        const updatedProfile: UserProfile = {
          ...prev.userProfile,
          id: existingManaged?.id || `usr_${handle.replace(/[^a-z0-9]/gi, '_').toLowerCase()}`,
          signedIn: true,
          email: cleanEmail,
          username: existingManaged?.username || handle,
          role: isAdmin ? 'admin' : existingManaged?.role === 'moderator' ? 'moderator' : 'user',
          status: existingManaged?.status || 'active',
          vipXp: nextXp,
          vipLevel: tier.level,
          vipNextXp: nextTier ? nextTier.minXp : tier.minXp,
          twoFactorEnabled: existingManaged?.twoFactorEnabled ?? prev.userProfile.twoFactorEnabled,
          lastActiveAt: now,
        };
        const updatedManaged = existingManaged
          ? prev.managedUsers.map((u) => (u.id === existingManaged.id ? { ...u, lastActiveAt: now } : u))
          : [
              {
                id: updatedProfile.id,
                username: updatedProfile.username,
                email: cleanEmail,
                role: updatedProfile.role,
                status: 'active' as const,
                vipLevel: tier.level,
                vipXp: nextXp,
                twoFactorEnabled: false,
                balanceUsdt: prev.walletBalances.USDT || 0,
                totalWageredUsd: 0,
                totalRounds: 0,
                totalWins: 0,
                joinedAt: now,
                lastActiveAt: now,
              },
              ...prev.managedUsers,
            ];
        return { ...prev, userProfile: updatedProfile, managedUsers: updatedManaged };
      });
      notify(
        isAdmin ? 'Admin signed in' : 'Signed in',
        isAdmin ? `Administrator console unlocked for ${cleanEmail}.` : `Welcome back, ${handle}.`,
        'success',
      );
    },
    [notify],
  );

  const signOutLocal = useCallback(() => {
    void submitLogout();
    setIsAdminSession(false);
    setState((prev) => ({
      ...prev,
      userProfile: { ...prev.userProfile, signedIn: false, role: 'user' },
    }));
    notify('Signed out', 'Session ended cleanly.', 'info');
  }, [notify]);

  const updateUserProfile = useCallback(
    (patch: Partial<Pick<UserProfile, 'username' | 'bio' | 'avatarAccent' | 'hideStats'>>) => {
      setState((prev) => {
        const cleanUsername = (patch.username ?? prev.userProfile.username).trim().slice(0, 28) || prev.userProfile.username;
        const cleanBio = (patch.bio ?? prev.userProfile.bio).slice(0, 160);
        const nextProfile: UserProfile = {
          ...prev.userProfile,
          username: cleanUsername,
          bio: cleanBio,
          avatarAccent: patch.avatarAccent ?? prev.userProfile.avatarAccent,
          hideStats: patch.hideStats ?? prev.userProfile.hideStats,
        };
        return {
          ...prev,
          userProfile: nextProfile,
          managedUsers: prev.managedUsers.map((u) =>
            u.email.toLowerCase() === prev.userProfile.email.toLowerCase()
              ? { ...u, username: cleanUsername }
              : u,
          ),
        };
      });
      notify('Profile updated', 'Your account card changes have been saved.', 'success');
    },
    [notify],
  );

  const claimVipLevelBonus = useCallback(
    (level: number) => {
      const snap = stateRef.current;
      if (!snap.adminSettings.flags.enableVipRewards) {
        notify('VIP rewards paused', 'Claims are currently disabled by the administrator.', 'error');
        return;
      }
      const tier = getVipTierByLevel(level);
      if (snap.userProfile.vipLevel < tier.level) {
        notify('Tier locked', `Reach VIP ${tier.level} (${tier.name}) to unlock this reward.`, 'error');
        return;
      }
      if (snap.userProfile.claimedVipTiers.includes(tier.level) || tier.levelUpBonusUsd <= 0) {
        return;
      }
      const res = applyDeposit(
        snap.walletBalances,
        snap.vaultBalances,
        'USDT',
        tier.levelUpBonusUsd,
        `VIP ${tier.level} (${tier.name}) Level-Up Bonus`,
      );
      setState((prev) => ({
        ...prev,
        walletBalances: res.walletBalances,
        ledger: [...res.entries, ...prev.ledger].slice(0, 300),
        userProfile: {
          ...prev.userProfile,
          claimedVipTiers: [...prev.userProfile.claimedVipTiers, tier.level],
        },
      }));
      notify('VIP bonus claimed', `+${tier.levelUpBonusUsd} USDT added to your wallet.`, 'success');
    },
    [notify],
  );

  const claimVipRakeback = useCallback(() => {
    const snap = stateRef.current;
    if (!snap.adminSettings.flags.enableVipRewards) {
      notify('VIP rewards paused', 'Rakeback claims are temporarily paused by admin.', 'error');
      return;
    }
    const claimable = computeClaimableRakebackUsd(
      snap.userProfile.totalWageredUsd,
      snap.userProfile.vipLevel,
      snap.userProfile.claimedRakebackUsd,
    );
    if (claimable < 0.01) {
      notify('Nothing to claim yet', 'Wager more volume to accumulate claimable rakeback.', 'info');
      return;
    }
    const res = applyDeposit(
      snap.walletBalances,
      snap.vaultBalances,
      'USDT',
      claimable,
      `VIP ${snap.userProfile.vipLevel} Rakeback Claim`,
    );
    setState((prev) => ({
      ...prev,
      walletBalances: res.walletBalances,
      ledger: [...res.entries, ...prev.ledger].slice(0, 300),
      userProfile: {
        ...prev.userProfile,
        claimedRakebackUsd: Number((prev.userProfile.claimedRakebackUsd + claimable).toFixed(4)),
      },
    }));
    notify('Rakeback claimed', `+${claimable.toFixed(2)} USDT credited to your demo wallet.`, 'success');
  }, [notify]);

  const updateAdminFlag = useCallback(
    (key: keyof AdminFeatureFlags, value: boolean) => {
      if (!isAdminSession) return;
      setState((prev) => ({
        ...prev,
        adminSettings: {
          ...prev.adminSettings,
          flags: { ...prev.adminSettings.flags, [key]: value },
        },
      }));
      appendAudit('FEATURE_FLAG', key, `Set ${key} to ${value ? 'ENABLED' : 'DISABLED'}.`);
    },
    [appendAudit, isAdminSession],
  );

  const updateAnnouncement = useCallback(
    (patch: Partial<AdminSiteSettings['announcement']>) => {
      if (!isAdminSession) return;
      setState((prev) => ({
        ...prev,
        adminSettings: {
          ...prev.adminSettings,
          announcement: { ...prev.adminSettings.announcement, ...patch },
        },
      }));
      appendAudit('ANNOUNCEMENT', 'banner', patch.text ? `Updated banner: "${patch.text.slice(0, 60)}"` : `Banner enabled=${String(patch.enabled)}`);
    },
    [appendAudit, isAdminSession],
  );

  const updateEconomySettings = useCallback(
    (patch: Partial<Pick<AdminSiteSettings, 'swapFeePct' | 'vaultAprPct' | 'xpMultiplier' | 'maxBetUsd'>>) => {
      if (!isAdminSession) return;
      setState((prev) => ({
        ...prev,
        adminSettings: {
          ...prev.adminSettings,
          swapFeePct: patch.swapFeePct !== undefined ? Math.max(0, Math.min(10, patch.swapFeePct)) : prev.adminSettings.swapFeePct,
          vaultAprPct: patch.vaultAprPct !== undefined ? Math.max(0, Math.min(50, patch.vaultAprPct)) : prev.adminSettings.vaultAprPct,
          xpMultiplier: patch.xpMultiplier !== undefined ? Math.max(0.5, Math.min(10, patch.xpMultiplier)) : prev.adminSettings.xpMultiplier,
          maxBetUsd: patch.maxBetUsd !== undefined ? Math.max(10, Math.min(1000000, patch.maxBetUsd)) : prev.adminSettings.maxBetUsd,
        },
      }));
      appendAudit('ECONOMY_TUNING', 'settings', `Updated economy config: ${JSON.stringify(patch)}`);
    },
    [appendAudit, isAdminSession],
  );

  const toggleGameEnabled = useCallback(
    (portId: string) => {
      if (!isAdminSession) return;
      setState((prev) => {
        const disabled = prev.adminSettings.disabledGameIds.includes(portId);
        const nextIds = disabled
          ? prev.adminSettings.disabledGameIds.filter((id) => id !== portId)
          : [...prev.adminSettings.disabledGameIds, portId];
        return {
          ...prev,
          adminSettings: { ...prev.adminSettings, disabledGameIds: nextIds },
        };
      });
      appendAudit('GAME_TOGGLE', portId, 'Toggled game availability status.');
    },
    [appendAudit, isAdminSession],
  );

  const updateGameHouseEdge = useCallback(
    (portId: string, edgePct: number) => {
      if (!isAdminSession) return;
      const safeEdge = Math.max(0, Math.min(0.15, edgePct / 100));
      setState((prev) => ({
        ...prev,
        gamePorts: prev.gamePorts.map((p) => (p.id === portId ? { ...p, defaultHouseEdge: safeEdge } : p)),
      }));
      appendAudit('GAME_EDGE', portId, `Set house edge to ${(safeEdge * 100).toFixed(2)}%.`);
    },
    [appendAudit, isAdminSession],
  );

  const resetAdminSettings = useCallback(() => {
    if (!isAdminSession) return;
    setState((prev) => ({ ...prev, adminSettings: createDefaultAdminSettings() }));
    appendAudit('SETTINGS_RESET', 'platform', 'Restored default feature flags and economy parameters.');
    notify('Defaults restored', 'Site controls reset to baseline configuration.', 'info');
  }, [appendAudit, isAdminSession, notify]);

  const updateManagedUser = useCallback(
    (userId: string, patch: Partial<ManagedUserRecord>) => {
      if (!isAdminSession) return;
      setState((prev) => {
        const updated = prev.managedUsers.map((u) => {
          if (u.id !== userId) return u;
          const nextXp = patch.vipXp !== undefined ? Math.max(0, patch.vipXp) : u.vipXp;
          const tier = patch.vipLevel !== undefined ? getVipTierByLevel(patch.vipLevel) : getVipTierByXp(nextXp);
          const resolvedXp = patch.vipLevel !== undefined && patch.vipXp === undefined ? tier.minXp : nextXp;
          return { ...u, ...patch, vipLevel: tier.level, vipXp: resolvedXp };
        });
        const target = updated.find((u) => u.id === userId);
        const syncProfile =
          target && target.email.toLowerCase() === prev.userProfile.email.toLowerCase()
            ? {
                ...prev.userProfile,
                username: target.username,
                status: target.status,
                vipLevel: target.vipLevel,
                vipXp: target.vipXp,
                vipNextXp: (getNextVipTier(target.vipLevel) || getVipTierByLevel(target.vipLevel)).minXp,
                twoFactorEnabled: target.twoFactorEnabled,
              }
            : prev.userProfile;
        return { ...prev, managedUsers: updated, userProfile: syncProfile };
      });
      appendAudit('USER_UPDATED', userId, `Updated fields: ${Object.keys(patch).join(', ')}`);
      notify('User updated', 'Changes saved to managed user directory.', 'success');
    },
    [appendAudit, isAdminSession, notify],
  );

  const adjustManagedUserBalance = useCallback(
    (userId: string, deltaUsdt: number, reason: string) => {
      if (!isAdminSession || !Number.isFinite(deltaUsdt) || deltaUsdt === 0) return;
      setState((prev) => {
        const target = prev.managedUsers.find((u) => u.id === userId);
        if (!target) return prev;
        const nextBal = Math.max(0, Number((target.balanceUsdt + deltaUsdt).toFixed(2)));
        const isCurrentUser = target.email.toLowerCase() === prev.userProfile.email.toLowerCase();
        const nextWallet = isCurrentUser
          ? { ...prev.walletBalances, USDT: Math.max(0, Number(((prev.walletBalances.USDT || 0) + deltaUsdt).toFixed(4))) }
          : prev.walletBalances;
        const ledgerEntry: LedgerEntry = {
          id: `led_adm_${Date.now().toString(36)}`,
          timestamp: new Date().toISOString(),
          type: deltaUsdt >= 0 ? 'deposit' : 'withdraw',
          currency: 'USDT',
          amount: Math.abs(deltaUsdt),
          balanceAfter: isCurrentUser ? nextWallet.USDT : nextBal,
          usdValueAtTx: Math.abs(deltaUsdt),
          note: `Admin adjustment (${target.username}): ${reason || 'Manual credit update'}`,
          txHash: `0xadm${Date.now().toString(16)}`,
        };
        return {
          ...prev,
          walletBalances: nextWallet,
          ledger: [ledgerEntry, ...prev.ledger].slice(0, 300),
          managedUsers: prev.managedUsers.map((u) => (u.id === userId ? { ...u, balanceUsdt: nextBal } : u)),
        };
      });
      appendAudit('BALANCE_ADJUST', userId, `${deltaUsdt >= 0 ? '+' : ''}${deltaUsdt} USDT · ${reason || 'Manual adjustment'}`);
      notify('Balance adjusted', `${deltaUsdt >= 0 ? '+' : ''}${deltaUsdt} USDT applied.`, 'success');
    },
    [appendAudit, isAdminSession, notify],
  );

  const createManagedUser = useCallback(
    (input: { username: string; email: string; role: ManagedUserRecord['role']; vipLevel: number; balanceUsdt: number }) => {
      if (!isAdminSession) return;
      const now = new Date().toISOString();
      const tier = getVipTierByLevel(input.vipLevel);
      const user: ManagedUserRecord = {
        id: `usr_${Date.now().toString(36)}`,
        username: input.username.trim(),
        email: input.email.trim().toLowerCase(),
        role: input.role,
        status: 'active',
        vipLevel: tier.level,
        vipXp: tier.minXp,
        twoFactorEnabled: false,
        balanceUsdt: Math.max(0, input.balanceUsdt),
        totalWageredUsd: 0,
        totalRounds: 0,
        totalWins: 0,
        joinedAt: now,
        lastActiveAt: now,
      };
      setState((prev) => ({ ...prev, managedUsers: [user, ...prev.managedUsers] }));
      appendAudit('USER_CREATED', user.email, `Created ${user.role} profile (${user.username}).`);
      notify('User added', `${user.username} added to directory.`, 'success');
    },
    [appendAudit, isAdminSession, notify],
  );

  const deleteManagedUser = useCallback(
    (userId: string) => {
      if (!isAdminSession) return;
      const target = stateRef.current.managedUsers.find((u) => u.id === userId);
      if (!target || target.email.toLowerCase() === 'syeedly@gmail.com') {
        notify('Protected account', 'The primary admin account cannot be removed.', 'error');
        return;
      }
      setState((prev) => ({
        ...prev,
        managedUsers: prev.managedUsers.filter((u) => u.id !== userId),
      }));
      appendAudit('USER_DELETED', target.email, `Removed managed user ${target.username}.`);
      notify('User removed', `${target.username} deleted from directory.`, 'info');
    },
    [appendAudit, isAdminSession, notify],
  );

  const deleteChatMessage = useCallback(
    (messageId: string) => {
      if (!isAdminSession) return;
      setState((prev) => ({
        ...prev,
        chatMessages: prev.chatMessages.filter((m) => m.id !== messageId),
      }));
      appendAudit('CHAT_MODERATION', messageId, 'Removed chat message from lobby.');
    },
    [appendAudit, isAdminSession],
  );

  const sendChatMessage = useCallback((channel: string, text: string) => {
    if (!stateRef.current.adminSettings.flags.enableChat) {
      notify('Chat paused', 'Lobby chat is currently disabled by an administrator.', 'error');
      return;
    }
    const clean = text.trim();
    if (!clean) return;
    const msg: ChatMessage = {
      id: `chat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      channel,
      author: stateRef.current.userProfile.signedIn ? stateRef.current.userProfile.username : 'Guest',
      vipLevel: stateRef.current.userProfile.vipLevel,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      text: clean,
      isOwn: true,
    };
    setState((prev) => ({
      ...prev,
      chatMessages: [...prev.chatMessages, msg].slice(-80),
    }));
  }, [notify]);

  const clearBridgeLogs = useCallback(() => setBridgeLogs([]), []);

  const exportStateJson = useCallback(() => JSON.stringify(stateRef.current, null, 2), []);

  const importStateJson = useCallback(
    (rawJson: string): { ok: boolean; error?: string } => {
      try {
        const parsed = JSON.parse(rawJson) as Partial<PlatformSnapshot>;
        if (!parsed || typeof parsed !== 'object' || !parsed.walletBalances || !parsed.activeSeedPair) {
          return { ok: false, error: 'Backup JSON is missing required wallet or seed fields.' };
        }
        const fallback = createDefaultSnapshot();
        setState({
          version: SNAPSHOT_VERSION,
          activeCurrency:
            parsed.activeCurrency && CURRENCY_MAP[parsed.activeCurrency] ? parsed.activeCurrency : 'USDT',
          displayInUsd: Boolean(parsed.displayInUsd),
          hiddenCurrencies: Array.isArray(parsed.hiddenCurrencies) ? parsed.hiddenCurrencies : [],
          walletBalances: { ...fallback.walletBalances, ...parsed.walletBalances },
          vaultBalances: { ...fallback.vaultBalances, ...(parsed.vaultBalances || {}) },
          ledger: Array.isArray(parsed.ledger) ? parsed.ledger : [],
          activeSeedPair: parsed.activeSeedPair,
          revealedSeedPairs: Array.isArray(parsed.revealedSeedPairs) ? parsed.revealedSeedPairs : [],
          rollHistory: Array.isArray(parsed.rollHistory) ? parsed.rollHistory : [],
          gamePorts:
            Array.isArray(parsed.gamePorts) && parsed.gamePorts.length > 0
              ? parsed.gamePorts
              : fallback.gamePorts,
          userProfile: parsed.userProfile
            ? { ...fallback.userProfile, ...parsed.userProfile, role: 'user' }
            : fallback.userProfile,
          chatMessages: Array.isArray(parsed.chatMessages) ? parsed.chatMessages : fallback.chatMessages,
          adminSettings: parsed.adminSettings
            ? { ...fallback.adminSettings, ...parsed.adminSettings }
            : fallback.adminSettings,
          managedUsers:
            Array.isArray(parsed.managedUsers) && parsed.managedUsers.length > 0
              ? parsed.managedUsers
              : fallback.managedUsers,
          adminAuditLog:
            Array.isArray(parsed.adminAuditLog) && parsed.adminAuditLog.length > 0
              ? parsed.adminAuditLog
              : fallback.adminAuditLog,
        });
        notify('Backup restored', 'Wallet, fairness seeds, and game ports imported.', 'success');
        return { ok: true };
      } catch {
        return { ok: false, error: 'Invalid JSON file format.' };
      }
    },
    [notify],
  );

  const resetPlatformData = useCallback(async () => {
    const freshSeed = await createSeedPair();
    const fresh: PlatformSnapshot = { ...createDefaultSnapshot(), activeSeedPair: freshSeed };
    setState(fresh);
    setBridgeLogs([]);
    notify('Demo data reset', 'Balances, ledger, seeds, and game ports restored.', 'info');
  }, [notify]);

  const [, setPluginRev] = useState(0);
  const localDbRef = useRef(createLocalDatabaseProvider());

  useEffect(() => pluginHost.subscribe(() => setPluginRev((r) => r + 1)), []);

  const buildGameEngine = useCallback(
    (onOpenFairness: () => void): GameEngineContext => {
      const localFairness = createLocalFairnessProvider(
        () => stateRef.current.activeSeedPair,
        () => {
          const currentNonce = stateRef.current.activeSeedPair.nonce;
          setState((prev) => ({
            ...prev,
            activeSeedPair: { ...prev.activeSeedPair, nonce: prev.activeSeedPair.nonce + 1 },
          }));
          return currentNonce;
        },
        (roll) => {
          setState((prev) => {
            const curCfg = CURRENCY_MAP[roll.currency];
            const wagerUsd = roll.wagerAmount * (curCfg?.usdRate || 1);
            const xpGain = computeXpFromWager(wagerUsd, prev.adminSettings.xpMultiplier);
            const nextXp = prev.userProfile.vipXp + xpGain;
            const prevLevel = prev.userProfile.vipLevel;
            const nextTier = getVipTierByXp(nextXp);
            const nextTarget = getNextVipTier(nextTier.level);
            const won = roll.payoutAmount > roll.wagerAmount;
            if (nextTier.level > prevLevel) {
              notify('VIP Level Up!', `Reached VIP ${nextTier.level} · ${nextTier.name}! Claim your bonus.`, 'success');
            }
            return {
              ...prev,
              rollHistory: [roll, ...prev.rollHistory].slice(0, 100),
              gamePorts: prev.gamePorts.map((p) =>
                p.id === `port-${roll.portId}` || p.id === roll.portId
                  ? { ...p, roundsExecuted: p.roundsExecuted + 1, lastTestedAt: roll.timestamp }
                  : p,
              ),
              userProfile: {
                ...prev.userProfile,
                vipXp: nextXp,
                vipLevel: nextTier.level,
                vipNextXp: nextTarget ? nextTarget.minXp : nextTier.minXp,
                totalWageredUsd: Number((prev.userProfile.totalWageredUsd + wagerUsd).toFixed(2)),
                totalRounds: prev.userProfile.totalRounds + 1,
                totalWins: prev.userProfile.totalWins + (won ? 1 : 0),
                lastActiveAt: roll.timestamp,
              },
              managedUsers: prev.managedUsers.map((u) =>
                u.email.toLowerCase() === prev.userProfile.email.toLowerCase()
                  ? {
                      ...u,
                      vipXp: nextXp,
                      vipLevel: nextTier.level,
                      totalWageredUsd: Number((u.totalWageredUsd + wagerUsd).toFixed(2)),
                      totalRounds: u.totalRounds + 1,
                      totalWins: u.totalWins + (won ? 1 : 0),
                      balanceUsdt: prev.walletBalances.USDT || u.balanceUsdt,
                      lastActiveAt: roll.timestamp,
                    }
                  : u,
              ),
            };
          });
        },
      );

      const localWallet: WalletProvider = {
        id: 'local-demo-wallet',
        label: 'Local Demo Wallet',
        getCurrency: () => stateRef.current.activeCurrency,
        getBalance: (cur) => stateRef.current.walletBalances[cur || stateRef.current.activeCurrency] || 0,
        debitWager: (amount, gameId, label) => {
          const cur = stateRef.current.activeCurrency;
          const settled = applyGameRoundSettlement(
            stateRef.current.walletBalances,
            stateRef.current.vaultBalances,
            cur,
            amount,
            0,
            gameId,
            label,
          );
          if (!settled.ok) return { ok: false, error: settled.error, balanceAfter: stateRef.current.walletBalances[cur] || 0 };
          stateRef.current = { ...stateRef.current, walletBalances: settled.walletBalances };
          setState((prev) => ({
            ...prev,
            walletBalances: settled.walletBalances,
            ledger: [...settled.entries, ...prev.ledger].slice(0, 300),
          }));
          return { ok: true, balanceAfter: settled.walletBalances[cur] };
        },
        creditPayout: (amount, gameId, label) => {
          const cur = stateRef.current.activeCurrency;
          if (amount <= 0) return { ok: true, balanceAfter: stateRef.current.walletBalances[cur] || 0 };
          const dep = applyDeposit(stateRef.current.walletBalances, stateRef.current.vaultBalances, cur, amount, label);
          stateRef.current = { ...stateRef.current, walletBalances: dep.walletBalances };
          setState((prev) => ({
            ...prev,
            walletBalances: dep.walletBalances,
            ledger: [
              ...dep.entries.map((e) => ({ ...e, type: 'win' as const, portId: gameId })),
              ...prev.ledger,
            ].slice(0, 300),
          }));
          return { ok: true, balanceAfter: dep.walletBalances[cur] };
        },
        settleRound: (input: RoundSettlementInput) => {
          const settled = applyGameRoundSettlement(
            stateRef.current.walletBalances,
            stateRef.current.vaultBalances,
            input.currency,
            input.wagerAmount,
            input.payoutAmount,
            input.gameId,
            input.label,
          );
          if (!settled.ok) {
            return { ok: false, error: settled.error, balanceAfter: stateRef.current.walletBalances[input.currency] || 0 };
          }
          stateRef.current = { ...stateRef.current, walletBalances: settled.walletBalances };
          setState((prev) => ({
            ...prev,
            walletBalances: settled.walletBalances,
            ledger: [...settled.entries, ...prev.ledger].slice(0, 300),
          }));
          return { ok: true, balanceAfter: settled.walletBalances[input.currency] };
        },
      };

      const fairness = pluginHost.getFairness(localFairness);
      const wallet = pluginHost.getWallet(localWallet);
      const database = pluginHost.getDatabase(localDbRef.current);
      const currency = wallet.getCurrency();
      const balance = wallet.getBalance(currency);

      return {
        fairness,
        wallet,
        database,
        currency,
        balance,
        onOpenFairness,
        registryInfo: pluginHost.getSnapshot(localFairness, localWallet, localDbRef.current),
        settleAndLog: async (input): Promise<RoundSettlementResult> => {
          const fullInput: RoundSettlementInput = { ...input, currency };
          const wRes = wallet.settleRound(fullInput);
          if (!wRes.ok) return { ok: false, error: wRes.error, balanceAfter: wRes.balanceAfter };
          const roll = fairness.commitRound(fullInput);
          await database.saveRound({
            id: roll.id,
            gameId: input.gameId,
            timestamp: roll.timestamp,
            currency,
            wagerAmount: input.wagerAmount,
            payoutAmount: input.payoutAmount,
            multiplier: input.multiplier,
            won: input.payoutAmount > input.wagerAmount,
            hmacHex: input.hmacHex,
            nonce: input.nonce,
            metadata: input.metadata,
          });
          return { ok: true, balanceAfter: wRes.balanceAfter, roll };
        },
        debitForActiveRound: (amount, gameId, label) => wallet.debitWager(amount, gameId, label),
        creditForActiveRound: async (
          payoutAmount,
          wagerAmount,
          gameId,
          label,
          multiplier,
          floatValue,
          hmacHex,
          nonce,
          metadata,
        ): Promise<RoundSettlementResult> => {
          const wRes = wallet.creditPayout(payoutAmount, gameId, label, multiplier);
          const fullInput: RoundSettlementInput = {
            gameId,
            label,
            currency,
            wagerAmount,
            payoutAmount,
            multiplier,
            floatValue,
            hmacHex,
            nonce,
          };
          const roll = fairness.commitRound(fullInput);
          await database.saveRound({
            id: roll.id,
            gameId,
            timestamp: roll.timestamp,
            currency,
            wagerAmount,
            payoutAmount,
            multiplier,
            won: payoutAmount > wagerAmount,
            hmacHex,
            nonce,
            metadata,
          });
          return { ok: true, balanceAfter: wRes.balanceAfter, roll };
        },
      };
    },
    [],
  );

  return {
    state,
    isAdminSession,
    bridgeLogs,
    toasts,
    dismissToast,
    notify,
    setActiveCurrency,
    toggleDisplayInUsd,
    toggleHiddenCurrency,
    depositCredits,
    withdrawCredits,
    transferVault,
    executeSwap,
    updateClientSeed,
    rotateSeedPair,
    executePortRound,
    buildGameEngine,
    handleBridgeMessage,
    upsertGamePort,
    deleteGamePort,
    toggleTwoFactor,
    signInLocal,
    signOutLocal,
    updateUserProfile,
    claimVipLevelBonus,
    claimVipRakeback,
    updateAdminFlag,
    updateAnnouncement,
    updateEconomySettings,
    toggleGameEnabled,
    updateGameHouseEdge,
    resetAdminSettings,
    updateManagedUser,
    adjustManagedUserBalance,
    createManagedUser,
    deleteManagedUser,
    deleteChatMessage,
    sendChatMessage,
    clearBridgeLogs,
    exportStateJson,
    importStateJson,
    resetPlatformData,
  };
}

export type PlatformStore = ReturnType<typeof usePlatformStore>;
export type { LedgerEntry, WalletBalances };
