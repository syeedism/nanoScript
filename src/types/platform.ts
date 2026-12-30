export type CurrencyCode =
  | 'NND'
  | 'USDT'
  | 'CUB'
  | 'BTC'
  | 'NANO'
  | 'ETH'
  | 'TRX'
  | 'DOGE'
  | 'LTC'
  | 'BAN'
  | 'SOL';

export type DepositNetwork = 'ERC20' | 'BEP20' | 'TRC20';

export interface CurrencyConfig {
  code: CurrencyCode;
  name: string;
  network: string;
  networks: DepositNetwork[];
  decimals: number;
  usdRate: number;
  accentColor: string;
  faucetPreset: number;
  minSwapAmount: number;
}

export type WalletBalances = Record<CurrencyCode, number>;

export type LedgerEntryType =
  | 'deposit'
  | 'withdraw'
  | 'swap_out'
  | 'swap_in'
  | 'vault_lock'
  | 'vault_unlock'
  | 'bet'
  | 'win';

export interface LedgerEntry {
  id: string;
  timestamp: string;
  type: LedgerEntryType;
  currency: CurrencyCode;
  amount: number;
  balanceAfter: number;
  usdValueAtTx: number;
  note: string;
  refId?: string;
  portId?: string;
  txHash: string;
}

export interface SwapQuote {
  fromCurrency: CurrencyCode;
  toCurrency: CurrencyCode;
  fromAmount: number;
  grossToAmount: number;
  feeRate: number;
  feeAmountInTo: number;
  feeAmountInUsd: number;
  netToAmount: number;
  exchangeRate: number;
  effectiveRate: number;
  minReceived: number;
  fromUsdValue: number;
  toUsdValue: number;
  error?: string;
}

export interface SeedPair {
  id: string;
  serverSeed: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
  createdAt: string;
  revealedAt?: string;
  isActive: boolean;
}

export interface FairnessRoll {
  id: string;
  timestamp: string;
  seedPairId: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
  hmacHex: string;
  floatValue: number;
  diceResult: number;
  crashPoint: number;
  limboResult: number;
  houseEdge: number;
  portId: string;
  currency: CurrencyCode;
  wagerAmount: number;
  payoutAmount: number;
  multiplier: number;
  label: string;
}

export type GamePortCategory = 'originals' | 'slots' | 'live' | 'table' | 'custom';
export type GamePortAdapter = 'iframe-postmessage' | 'es-module' | 'sdk-hook';
export type GamePortStatus = 'open' | 'mounted';

export type PortArtworkKey =
  | 'crash'
  | 'trenball'
  | 'dice'
  | 'ultimate-dice'
  | 'mines'
  | 'plinko'
  | 'beauties'
  | 'cave'
  | 'wheel'
  | 'sword'
  | 'roulette'
  | 'video-poker'
  | 'limbo'
  | 'hashdice'
  | 'keno'
  | 'blackjack'
  | 'chicken'
  | 'lines'
  | 'snakes'
  | 'slide'
  | 'flip'
  | 'marble-race'
  | 'pump'
  | 'hilo'
  | 'blocks'
  | 'custom';

export interface GamePort {
  id: string;
  name: string;
  category: GamePortCategory;
  description: string;
  adapter: GamePortAdapter;
  status: GamePortStatus;
  mountUrl: string;
  aspectRatio: '16/9' | '16/10' | '4/3';
  defaultHouseEdge: number;
  artworkKey?: PortArtworkKey;
  sandboxAllowForms: boolean;
  sandboxAllowPopups: boolean;
  isBuiltInSlot: boolean;
  lastTestedAt?: string;
  roundsExecuted: number;
  createdAt: string;
}

export interface PortBridgeEventLog {
  id: string;
  timestamp: string;
  direction: 'inbound' | 'outbound';
  portId: string;
  action: string;
  summary: string;
  status: 'ok' | 'error';
  payload?: string;
}

export type UserRole = 'user' | 'moderator' | 'admin';
export type UserStatus = 'active' | 'suspended' | 'banned';

export interface UserProfile {
  id: string;
  signedIn: boolean;
  username: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  bio: string;
  avatarAccent: string;
  hideStats: boolean;
  vipLevel: number;
  vipXp: number;
  vipNextXp: number;
  twoFactorEnabled: boolean;
  totalWageredUsd: number;
  totalRounds: number;
  totalWins: number;
  claimedVipTiers: number[];
  claimedRakebackUsd: number;
  joinedAt: string;
  lastActiveAt: string;
}

export interface ManagedUserRecord {
  id: string;
  username: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  vipLevel: number;
  vipXp: number;
  twoFactorEnabled: boolean;
  balanceUsdt: number;
  totalWageredUsd: number;
  totalRounds: number;
  totalWins: number;
  joinedAt: string;
  lastActiveAt: string;
  banReason?: string;
}

export interface AdminFeatureFlags {
  maintenanceMode: boolean;
  allowRegistrations: boolean;
  enableChat: boolean;
  enableSwap: boolean;
  enableVault: boolean;
  enableDeposits: boolean;
  enableWithdrawals: boolean;
  enableVipRewards: boolean;
  pauseAllBetting: boolean;
}

export interface AdminAnnouncement {
  enabled: boolean;
  text: string;
  tone: 'info' | 'warning' | 'promo';
}

export interface AdminSiteSettings {
  flags: AdminFeatureFlags;
  announcement: AdminAnnouncement;
  swapFeePct: number;
  vaultAprPct: number;
  xpMultiplier: number;
  maxBetUsd: number;
  disabledGameIds: string[];
}

export interface AdminAuditEntry {
  id: string;
  timestamp: string;
  actorEmail: string;
  action: string;
  target: string;
  detail: string;
}

export interface ChatMessage {
  id: string;
  channel: string;
  author: string;
  vipLevel: number;
  time: string;
  text: string;
  isOwn?: boolean;
}

export type AppView =
  | 'lobby'
  | 'ports'
  | 'port-workspace'
  | 'wallet'
  | 'swap'
  | 'fairness'
  | 'ledger'
  | 'sdk'
  | 'profile'
  | 'admin';

export interface PlatformSnapshot {
  version: number;
  activeCurrency: CurrencyCode;
  displayInUsd: boolean;
  hiddenCurrencies: CurrencyCode[];
  walletBalances: WalletBalances;
  vaultBalances: WalletBalances;
  ledger: LedgerEntry[];
  activeSeedPair: SeedPair;
  revealedSeedPairs: SeedPair[];
  rollHistory: FairnessRoll[];
  gamePorts: GamePort[];
  userProfile: UserProfile;
  chatMessages: ChatMessage[];
  adminSettings: AdminSiteSettings;
  managedUsers: ManagedUserRecord[];
  adminAuditLog: AdminAuditEntry[];
}
