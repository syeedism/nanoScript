import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ChatMessage,
  CurrencyCode,
  FairnessRoll,
  GamePort,
  LedgerEntry,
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
  BRIDGE_PROTOCOL,
  createDefaultGamePorts,
  validatePortBridgeMessage,
  type PortInboundMessage,
  type PortOutboundMessage,
} from '../sdk/gamePortBridge';

const STORAGE_KEY = 'nanovault_platform_state_v2';
const SNAPSHOT_VERSION = 2;

export interface ToastNotice {
  id: string;
  title: string;
  description?: string;
  tone: 'success' | 'info' | 'error';
}

function createDefaultUserProfile(): UserProfile {
  return {
    signedIn: true,
    username: 'demo_player',
    email: 'demo@nanovault.local',
    vipLevel: 2,
    vipXp: 34,
    vipNextXp: 100,
    twoFactorEnabled: false,
  };
}

function createDefaultChatMessages(): ChatMessage[] {
  return [
    {
      id: 'msg_welcome',
      channel: 'English',
      author: 'NanoVault',
      vipLevel: 10,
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
  };
}

function loadSnapshotFromStorage(): { snapshot: PlatformSnapshot; needsCryptoSeed: boolean } {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { snapshot: createDefaultSnapshot(), needsCryptoSeed: true };
    }
    const parsed = JSON.parse(raw) as Partial<PlatformSnapshot>;
    if (!parsed || typeof parsed !== 'object' || !parsed.walletBalances) {
      return { snapshot: createDefaultSnapshot(), needsCryptoSeed: true };
    }
    const fallback = createDefaultSnapshot();
    const activeSeed = parsed.activeSeedPair?.serverSeed ? parsed.activeSeedPair : fallback.activeSeedPair;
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
        userProfile: parsed.userProfile ? { ...fallback.userProfile, ...parsed.userProfile } : fallback.userProfile,
        chatMessages: Array.isArray(parsed.chatMessages) && parsed.chatMessages.length > 0
          ? parsed.chatMessages
          : fallback.chatMessages,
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

      setState((prev) => ({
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
          vipXp: Math.min(prev.userProfile.vipNextXp, prev.userProfile.vipXp + 4),
        },
      }));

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

  const signInLocal = useCallback(
    (email: string, username?: string) => {
      const cleanEmail = email.trim();
      const handle = (username && username.trim()) || cleanEmail.split('@')[0] || 'demo_player';
      setState((prev) => ({
        ...prev,
        userProfile: { ...prev.userProfile, signedIn: true, email: cleanEmail, username: handle },
      }));
      notify('Signed in', `Welcome back, ${handle}.`, 'success');
    },
    [notify],
  );

  const signOutLocal = useCallback(() => {
    setState((prev) => ({
      ...prev,
      userProfile: { ...prev.userProfile, signedIn: false },
    }));
    notify('Signed out', 'Demo session signed out. Sign in anytime.', 'info');
  }, [notify]);

  const sendChatMessage = useCallback((channel: string, text: string) => {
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
  }, []);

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
            ? { ...fallback.userProfile, ...parsed.userProfile }
            : fallback.userProfile,
          chatMessages: Array.isArray(parsed.chatMessages) ? parsed.chatMessages : fallback.chatMessages,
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

  return {
    state,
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
    handleBridgeMessage,
    upsertGamePort,
    deleteGamePort,
    toggleTwoFactor,
    signInLocal,
    signOutLocal,
    sendChatMessage,
    clearBridgeLogs,
    exportStateJson,
    importStateJson,
    resetPlatformData,
  };
}

export type PlatformStore = ReturnType<typeof usePlatformStore>;
export type { LedgerEntry, WalletBalances };
