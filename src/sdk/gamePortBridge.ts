import type { CurrencyCode, GamePort, GamePortAdapter, GamePortCategory } from '../types/platform';

export const BRIDGE_PROTOCOL = 'NANOVAULT_GAME_PORT_V1';

export type PortInboundMessageType =
  | 'PORT_INIT'
  | 'GET_BALANCE'
  | 'GET_FAIRNESS_SEED'
  | 'REQUEST_ROUND'
  | 'PLACE_BET'
  | 'SETTLE_BET';

export interface PortInboundMessage {
  protocol: typeof BRIDGE_PROTOCOL;
  type: PortInboundMessageType;
  requestId: string;
  portId: string;
  payload?: {
    currency?: CurrencyCode;
    wagerAmount?: number;
    payoutAmount?: number;
    targetMultiplier?: number;
    houseEdge?: number;
    label?: string;
    roundId?: string;
  };
}

export interface PortOutboundMessage {
  protocol: typeof BRIDGE_PROTOCOL;
  type: `${PortInboundMessageType}_RESULT` | 'BALANCE_UPDATE' | 'ERROR';
  requestId: string;
  portId: string;
  ok: boolean;
  data?: Record<string, unknown>;
  error?: string;
}

const VALID_INBOUND_TYPES = new Set<PortInboundMessageType>([
  'PORT_INIT',
  'GET_BALANCE',
  'GET_FAIRNESS_SEED',
  'REQUEST_ROUND',
  'PLACE_BET',
  'SETTLE_BET',
]);

export function sanitizeMountUrl(rawUrl: string): { valid: boolean; url: string; error?: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: true, url: '' };
  }

  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return { valid: true, url: trimmed };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return { valid: true, url: parsed.toString() };
    }
    return {
      valid: false,
      url: '',
      error: 'Only http://, https://, or relative /path URLs are allowed.',
    };
  } catch {
    return {
      valid: false,
      url: '',
      error: 'Enter a valid URL (e.g., https://example.com/game or /games/crash/index.html).',
    };
  }
}

export function slugifyPortId(input: string): string {
  const base = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!base) {
    return '';
  }
  return base.startsWith('port-') ? base : `port-${base}`;
}

export function validatePortBridgeMessage(data: unknown): PortInboundMessage | null {
  if (!data || typeof data !== 'object') {
    return null;
  }
  const msg = data as Partial<PortInboundMessage>;
  if (msg.protocol !== BRIDGE_PROTOCOL) {
    return null;
  }
  if (!msg.type || !VALID_INBOUND_TYPES.has(msg.type)) {
    return null;
  }
  if (typeof msg.requestId !== 'string' || !msg.requestId.trim()) {
    return null;
  }
  if (typeof msg.portId !== 'string' || !msg.portId.trim()) {
    return null;
  }
  return {
    protocol: BRIDGE_PROTOCOL,
    type: msg.type,
    requestId: msg.requestId,
    portId: msg.portId,
    payload: msg.payload && typeof msg.payload === 'object' ? msg.payload : {},
  };
}

export function buildSandboxAttribute(port: GamePort): string {
  const tokens = ['allow-scripts', 'allow-same-origin'];
  if (port.sandboxAllowForms) tokens.push('allow-forms');
  if (port.sandboxAllowPopups) tokens.push('allow-popups');
  return tokens.join(' ');
}

export function createDefaultGamePorts(): GamePort[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'port-classic-dice',
      name: 'Classic Dice',
      category: 'originals',
      description: 'Open 0.00–99.99 roll integration port wired to the local wallet and HMAC-SHA256 engine.',
      adapter: 'iframe-postmessage',
      status: 'open',
      mountUrl: '',
      aspectRatio: '16/9',
      defaultHouseEdge: 0.01,
      artworkKey: 'dice',
      sandboxAllowForms: false,
      sandboxAllowPopups: false,
      isBuiltInSlot: true,
      roundsExecuted: 0,
      createdAt: now,
    },
    {
      id: 'port-crash-trenball',
      name: 'Crash Trenball',
      category: 'originals',
      description: 'Open multiplayer-style trendball multiplier port ready for your custom client bundle.',
      adapter: 'iframe-postmessage',
      status: 'open',
      mountUrl: '',
      aspectRatio: '16/9',
      defaultHouseEdge: 0.01,
      artworkKey: 'trenball',
      sandboxAllowForms: false,
      sandboxAllowPopups: false,
      isBuiltInSlot: true,
      roundsExecuted: 0,
      createdAt: now,
    },
    {
      id: 'port-mines',
      name: 'Mines',
      category: 'originals',
      description: 'Open 5×5 grid slot with deterministic cursor-extended Fisher-Yates mine placement.',
      adapter: 'iframe-postmessage',
      status: 'open',
      mountUrl: '',
      aspectRatio: '16/10',
      defaultHouseEdge: 0.01,
      artworkKey: 'mines',
      sandboxAllowForms: false,
      sandboxAllowPopups: false,
      isBuiltInSlot: true,
      roundsExecuted: 0,
      createdAt: now,
    },
    {
      id: 'port-ultimate-dice',
      name: 'Ultimate Dice',
      category: 'originals',
      description: 'Open dual-slider high-multiplier range port wired to local provably fair floats.',
      adapter: 'iframe-postmessage',
      status: 'open',
      mountUrl: '',
      aspectRatio: '16/9',
      defaultHouseEdge: 0.01,
      artworkKey: 'ultimate-dice',
      sandboxAllowForms: false,
      sandboxAllowPopups: false,
      isBuiltInSlot: true,
      roundsExecuted: 0,
      createdAt: now,
    },
    {
      id: 'port-beauties',
      name: 'Oriental Beauties',
      category: 'slots',
      description: 'Open reel-based slot integration port ready for an HTML5 or Canvas bundle.',
      adapter: 'iframe-postmessage',
      status: 'open',
      mountUrl: '',
      aspectRatio: '16/10',
      defaultHouseEdge: 0.025,
      artworkKey: 'beauties',
      sandboxAllowForms: false,
      sandboxAllowPopups: false,
      isBuiltInSlot: true,
      roundsExecuted: 0,
      createdAt: now,
    },
    {
      id: 'port-plinko',
      name: 'Plinko',
      category: 'originals',
      description: 'Open peg-board drop slot ready for an imported Canvas or WebGL renderer.',
      adapter: 'iframe-postmessage',
      status: 'open',
      mountUrl: '',
      aspectRatio: '4/3',
      defaultHouseEdge: 0.01,
      artworkKey: 'plinko',
      sandboxAllowForms: false,
      sandboxAllowPopups: false,
      isBuiltInSlot: true,
      roundsExecuted: 0,
      createdAt: now,
    },
    {
      id: 'port-crash',
      name: 'Crash',
      category: 'originals',
      description: 'Open multiplier-curve integration slot wired to local HMAC-SHA256 crash point derivation.',
      adapter: 'iframe-postmessage',
      status: 'open',
      mountUrl: '',
      aspectRatio: '16/9',
      defaultHouseEdge: 0.01,
      artworkKey: 'crash',
      sandboxAllowForms: false,
      sandboxAllowPopups: false,
      isBuiltInSlot: true,
      roundsExecuted: 0,
      createdAt: now,
    },
    {
      id: 'port-cave',
      name: 'Cave',
      category: 'originals',
      description: 'Open progressive cavern multiplier port ready for a custom game module.',
      adapter: 'iframe-postmessage',
      status: 'open',
      mountUrl: '',
      aspectRatio: '16/10',
      defaultHouseEdge: 0.01,
      artworkKey: 'cave',
      sandboxAllowForms: false,
      sandboxAllowPopups: false,
      isBuiltInSlot: true,
      roundsExecuted: 0,
      createdAt: now,
    },
    {
      id: 'port-wheel',
      name: 'Wheel',
      category: 'table',
      description: 'Open radial segment spinner slot accepting external iframe or same-origin React mounts.',
      adapter: 'iframe-postmessage',
      status: 'open',
      mountUrl: '',
      aspectRatio: '4/3',
      defaultHouseEdge: 0.02,
      artworkKey: 'wheel',
      sandboxAllowForms: false,
      sandboxAllowPopups: false,
      isBuiltInSlot: true,
      roundsExecuted: 0,
      createdAt: now,
    },
    {
      id: 'port-sword',
      name: 'Sword',
      category: 'slots',
      description: 'Open bonus-reel slot integration port ready for external bundle mounting.',
      adapter: 'iframe-postmessage',
      status: 'open',
      mountUrl: '',
      aspectRatio: '16/9',
      defaultHouseEdge: 0.02,
      artworkKey: 'sword',
      sandboxAllowForms: false,
      sandboxAllowPopups: false,
      isBuiltInSlot: true,
      roundsExecuted: 0,
      createdAt: now,
    },
    {
      id: 'port-roulette',
      name: 'Roulette',
      category: 'live',
      description: 'Open European wheel table slot connected to wallet bet and payout hooks.',
      adapter: 'iframe-postmessage',
      status: 'open',
      mountUrl: '',
      aspectRatio: '16/10',
      defaultHouseEdge: 0.027,
      artworkKey: 'roulette',
      sandboxAllowForms: false,
      sandboxAllowPopups: false,
      isBuiltInSlot: true,
      roundsExecuted: 0,
      createdAt: now,
    },
    {
      id: 'port-video-poker',
      name: 'Video Poker',
      category: 'table',
      description: 'Open 5-card draw poker port ready for deterministic deck shuffle streams.',
      adapter: 'iframe-postmessage',
      status: 'open',
      mountUrl: '',
      aspectRatio: '16/10',
      defaultHouseEdge: 0.015,
      artworkKey: 'video-poker',
      sandboxAllowForms: false,
      sandboxAllowPopups: false,
      isBuiltInSlot: true,
      roundsExecuted: 0,
      createdAt: now,
    },
    {
      id: 'port-limbo',
      name: 'Limbo',
      category: 'originals',
      description: 'Open target-multiplier port ready for a lightweight instant-round client module.',
      adapter: 'es-module',
      status: 'open',
      mountUrl: '',
      aspectRatio: '16/9',
      defaultHouseEdge: 0.01,
      artworkKey: 'limbo',
      sandboxAllowForms: false,
      sandboxAllowPopups: false,
      isBuiltInSlot: true,
      roundsExecuted: 0,
      createdAt: now,
    },
  ];
}

export function validateNewPortInput(
  input: {
    name: string;
    id: string;
    category: GamePortCategory;
    adapter: GamePortAdapter;
    mountUrl: string;
    defaultHouseEdge: number;
  },
  existingPorts: GamePort[],
  editingPortId?: string,
): { valid: boolean; errors: Record<string, string>; cleanId: string; cleanUrl: string } {
  const errors: Record<string, string> = {};
  const name = input.name.trim();
  const cleanId = slugifyPortId(input.id || name);

  if (name.length < 2) {
    errors.name = 'Port name must be at least 2 characters.';
  }
  if (!cleanId) {
    errors.id = 'Enter a valid alphanumeric Port ID.';
  } else if (existingPorts.some((p) => p.id === cleanId && p.id !== editingPortId)) {
    errors.id = `Port ID "${cleanId}" is already registered.`;
  }

  const urlCheck = sanitizeMountUrl(input.mountUrl);
  if (!urlCheck.valid) {
    errors.mountUrl = urlCheck.error || 'Invalid URL.';
  }

  if (!Number.isFinite(input.defaultHouseEdge) || input.defaultHouseEdge < 0 || input.defaultHouseEdge > 0.25) {
    errors.defaultHouseEdge = 'House edge must be between 0% and 25%.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    cleanId,
    cleanUrl: urlCheck.url,
  };
}

export function generateIntegrationSnippet(port: GamePort): string {
  return `// Drop this inside your imported game (${port.name})
const PORT_ID = '${port.id}';
const PROTOCOL = '${BRIDGE_PROTOCOL}';

function callHost(type, payload = {}) {
  return new Promise((resolve, reject) => {
    const requestId = crypto.randomUUID();
    const onMessage = (event) => {
      const msg = event.data;
      if (!msg || msg.protocol !== PROTOCOL || msg.requestId !== requestId) return;
      window.removeEventListener('message', onMessage);
      msg.ok ? resolve(msg.data) : reject(new Error(msg.error || 'Bridge error'));
    };
    window.addEventListener('message', onMessage);
    window.parent.postMessage({ protocol: PROTOCOL, type, requestId, portId: PORT_ID, payload }, '*');
  });
}

// 1. Handshake & fetch active wallet currency/balance
const session = await callHost('PORT_INIT');
// -> { activeCurrency, balance, balances, serverSeedHash, clientSeed, nonce }

// 2. Request a provably fair local round + atomic wager settlement
const round = await callHost('REQUEST_ROUND', {
  currency: session.activeCurrency,
  wagerAmount: 10,
  targetMultiplier: 2.0,
  houseEdge: ${port.defaultHouseEdge},
  label: '${port.name}',
});
// -> { floatValue, diceResult, crashPoint, limboResult, payoutAmount, balanceAfter }`;
}
