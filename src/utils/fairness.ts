import type { SeedPair } from '../types/platform';

const textEncoder = new TextEncoder();

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export function generateRandomHex(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(bytes);
}

export function generateRandomClientSeed(): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let seed = 'nv_';
  for (let i = 0; i < bytes.length; i += 1) {
    seed += alphabet[bytes[i] % alphabet.length];
  }
  return seed;
}

export async function sha256Hex(message: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', textEncoder.encode(message));
  return bytesToHex(new Uint8Array(digest));
}

export async function hmacSha256Hex(secretKey: string, message: string): Promise<string> {
  const cryptoKey = await globalThis.crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secretKey),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await globalThis.crypto.subtle.sign('HMAC', cryptoKey, textEncoder.encode(message));
  return bytesToHex(new Uint8Array(sig));
}

/**
 * Converts the first 8 hex chars (32-bit unsigned integer) of an HMAC-SHA256 digest
 * into a uniform floating point number in [0, 1).
 */
export function hmacHexToFloat(hmacHex: string): number {
  const slice = hmacHex.slice(0, 8);
  const intValue = parseInt(slice, 16);
  if (!Number.isFinite(intValue)) {
    return 0;
  }
  return intValue / 0x100000000;
}

/**
 * Derives a Dice / HashDice roll in [0.00, 99.99].
 */
export function floatToDice(floatValue: number): number {
  const clamped = Math.max(0, Math.min(0.99999999, floatValue));
  return Math.floor(clamped * 10000) / 100;
}

/**
 * Derives a classic Crash point multiplier >= 1.00 using a configurable house edge.
 * Uses the standard provably fair formula: floor((1 - houseEdge) / (1 - float) * 100) / 100
 */
export function floatToCrashPoint(floatValue: number, houseEdge = 0.01): number {
  const edge = Math.max(0, Math.min(0.25, houseEdge));
  const clamped = Math.max(0, Math.min(0.99999999, floatValue));
  // Instant crash at 1.00x with probability equal to houseEdge
  if (clamped < edge) {
    return 1.0;
  }
  const raw = (1 - edge) / (1 - clamped);
  const capped = Math.min(10000, Math.max(1.0, Math.floor(raw * 100) / 100));
  return capped;
}

/**
 * Derives a Limbo multiplier >= 1.00.
 */
export function floatToLimbo(floatValue: number, houseEdge = 0.01): number {
  const edge = Math.max(0, Math.min(0.25, houseEdge));
  const clamped = Math.max(0, Math.min(0.99999999, floatValue));
  const raw = ((1 - edge) / (1 - clamped));
  return Math.min(1000000, Math.max(1.0, Math.floor(raw * 100) / 100));
}

/**
 * Derives deterministic mine positions on a 25-tile (5x5) board using Fisher-Yates
 * driven by cursor-extended HMAC-SHA256 digests.
 */
export async function deriveMinesPositions(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  mineCount: number,
  boardSize = 25,
): Promise<number[]> {
  const safeCount = Math.max(1, Math.min(boardSize - 1, Math.floor(mineCount)));
  const pool = Array.from({ length: boardSize }, (_, idx) => idx);
  let cursor = 0;
  let hexBuffer = '';

  const nextFloat = async (): Promise<number> => {
    if (hexBuffer.length < 8) {
      const digest = await hmacSha256Hex(serverSeed, `${clientSeed}:${nonce}:${cursor}`);
      hexBuffer += digest;
      cursor += 1;
    }
    const chunk = hexBuffer.slice(0, 8);
    hexBuffer = hexBuffer.slice(8);
    return parseInt(chunk, 16) / 0x100000000;
  };

  for (let i = pool.length - 1; i > 0; i -= 1) {
    const r = await nextFloat();
    const j = Math.floor(r * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }

  return pool.slice(0, safeCount).sort((a, b) => a - b);
}

export interface RoundVerificationResult {
  serverSeed: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
  houseEdge: number;
  message: string;
  hmacHex: string;
  firstFourBytesHex: string;
  uint32Value: number;
  floatValue: number;
  diceResult: number;
  crashPoint: number;
  limboResult: number;
  minesPositions: number[];
}

export async function verifyProvablyFairRound(params: {
  serverSeed: string;
  clientSeed: string;
  nonce: number;
  houseEdge?: number;
  mineCount?: number;
}): Promise<RoundVerificationResult> {
  const serverSeed = params.serverSeed.trim();
  const clientSeed = params.clientSeed.trim();
  const nonce = Math.max(0, Math.floor(Number.isFinite(params.nonce) ? params.nonce : 0));
  const houseEdge = params.houseEdge ?? 0.01;
  const mineCount = params.mineCount ?? 5;
  const message = `${clientSeed}:${nonce}`;

  const [serverSeedHash, hmacHex, minesPositions] = await Promise.all([
    sha256Hex(serverSeed),
    hmacSha256Hex(serverSeed, message),
    deriveMinesPositions(serverSeed, clientSeed, nonce, mineCount, 25),
  ]);

  const firstFourBytesHex = hmacHex.slice(0, 8);
  const uint32Value = parseInt(firstFourBytesHex, 16);
  const floatValue = hmacHexToFloat(hmacHex);

  return {
    serverSeed,
    serverSeedHash,
    clientSeed,
    nonce,
    houseEdge,
    message,
    hmacHex,
    firstFourBytesHex,
    uint32Value,
    floatValue,
    diceResult: floatToDice(floatValue),
    crashPoint: floatToCrashPoint(floatValue, houseEdge),
    limboResult: floatToLimbo(floatValue, houseEdge),
    minesPositions,
  };
}

export async function createSeedPair(customClientSeed?: string): Promise<SeedPair> {
  const serverSeed = generateRandomHex(32);
  const serverSeedHash = await sha256Hex(serverSeed);
  const clientSeed = (customClientSeed && customClientSeed.trim()) || generateRandomClientSeed();
  return {
    id: `seed_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    serverSeed,
    serverSeedHash,
    clientSeed,
    nonce: 0,
    createdAt: new Date().toISOString(),
    isActive: true,
  };
}

export function createDeterministicFallbackSeedPair(): SeedPair {
  // Used synchronously only for initial placeholder state before async Web Crypto hydration finishes.
  // Immediately replaced on mount with a real CSPRNG SHA-256 seed pair.
  return {
    id: 'seed_bootstrap',
    serverSeed: '0'.repeat(64),
    serverSeedHash: 'f5a5fd42d16a20302798ef6ed309979b43003d2320d9f0e8ea9831a92759fb4b',
    clientSeed: 'nv_initial_seed',
    nonce: 0,
    createdAt: new Date().toISOString(),
    isActive: true,
  };
}

export function maskHash(hash: string, prefixLen = 10, suffixLen = 8): string {
  if (!hash || hash.length <= prefixLen + suffixLen + 3) {
    return hash;
  }
  return `${hash.slice(0, prefixLen)}...${hash.slice(-suffixLen)}`;
}
