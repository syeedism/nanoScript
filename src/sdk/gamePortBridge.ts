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
  const base = (
    id: string,
    name: string,
    category: GamePortCategory,
    artworkKey: NonNullable<GamePort['artworkKey']>,
    description: string,
    defaultHouseEdge = 0.03,
  ): GamePort => ({
    id,
    name,
    category,
    description,
    adapter: 'sdk-hook',
    status: 'mounted',
    mountUrl: '',
    aspectRatio: '16/10',
    defaultHouseEdge,
    artworkKey,
    sandboxAllowForms: false,
    sandboxAllowPopups: false,
    isBuiltInSlot: true,
    roundsExecuted: 0,
    createdAt: now,
  });

  return [
    base('port-dice', 'Dice', 'originals', 'dice', '0.00–100.00 roll-over/under slider with linked multiplier and instant local HMAC-SHA256 verification.'),
    base('port-plinko', 'Plinko', 'originals', 'plinko', 'Animated 8–16 row peg pyramid with deterministic ball paths and multiplier buckets.'),
    base('port-mines', 'Mines', 'originals', 'mines', '5×5 grid of gems and bombs with Fisher-Yates fair placement and instant cashout.'),
    base('port-limbo', 'Limbo', 'originals', 'limbo', 'High-speed target multiplier game with animated rollout and history strip.'),
    base('port-keno', 'Keno', 'originals', 'keno', 'Adjustable 30–60 tile Keno board with Auto Pick and animated draw reveals.'),
    base('port-blackjack', 'Blackjack', 'table', 'blackjack', 'Playable 3:2 Blackjack with Hit, Stand, Double Down, and fair card dealing.', 0.049),
    base('port-roulette', 'Roulette', 'live', 'roulette', 'Full vertical European roulette felt table with chips, Undo, Clear, and 0–36 spins.', 0.027),
    base('port-chicken', 'Chicken Cross', 'originals', 'chicken', 'Hop across manhole road lanes to multiply payouts—cash out before traffic hits.'),
    base('port-lines', 'Lines', 'originals', 'lines', 'Stack up to 4 dual-color range sliders with combined multiplier targeting.'),
    base('port-snakes', 'Snakes', 'originals', 'snakes', '4×4 ring board dice adventure with animated dice rolls and snake hazard tiles.'),
    base('port-slide', 'Slide', 'originals', 'slide', 'Horizontal scrolling metallic multiplier card reel stopping at the center needle.'),
    base('port-flip', 'Flip', 'originals', 'flip', '3D glowing gold coin flip streak game with Heads hexagon and Tails triangle.'),
    base('port-marble-race', 'Marble Race', 'originals', 'marble-race', 'Inclined ramp marble race with live timer and Winner, Top 2, Podium, and Last odds.'),
    base('port-wheel', 'Wheel', 'table', 'wheel', 'Hollow segmented multiplier wheel with Risk and Segment customization.', 0.03),
    base('port-pump', 'Pump', 'originals', 'pump', 'Inflate the balloon step by step to raise your multiplier and cash out before it pops.'),
    base('port-hilo', 'Hilo', 'table', 'hilo', 'Predict Higher or Lower card ranks with deck stack visuals, Skip, and live Start Card history.'),
    base('port-blocks', 'Blocks', 'originals', 'blocks', '8×7 multiplier tile grid paired with a linked Over/Under dice slider.'),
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
