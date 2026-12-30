import { useState } from 'react';
import {
  MessageSquare,
  Bell,
  Mail,
  HelpCircle,
  Plus,
  PiggyBank,
  Rocket,
  Tag,
  Disc,
  Lock,
} from 'lucide-react';
import type { AppView, GamePort } from '../types/platform';
import type { WalletTab } from './WalletModal';
import { PortArtwork } from './PortArtwork';

interface LobbyViewProps {
  gamePorts: GamePort[];
  chatCount: number;
  disabledGameIds?: string[];
  pauseAllBetting?: boolean;
  onNavigate: (view: AppView) => void;
  onOpenPort: (portId: string) => void;
  onOpenWalletModal: (tab: WalletTab) => void;
  onOpenChat: () => void;
  onOpenRegisterPort: () => void;
}

type LobbyTab = 'lobby' | 'originals' | 'slots' | 'live';

export function LobbyView({
  gamePorts,
  chatCount,
  disabledGameIds = [],
  pauseAllBetting = false,
  onNavigate,
  onOpenPort,
  onOpenWalletModal,
  onOpenChat,
  onOpenRegisterPort,
}: LobbyViewProps) {
  const [activeTab, setActiveTab] = useState<LobbyTab>('lobby');

  const visiblePorts = gamePorts.filter((p) => {
    if (activeTab === 'lobby') return true;
    if (activeTab === 'originals') return p.category === 'originals' || p.category === 'table';
    if (activeTab === 'slots') return p.category === 'slots';
    return p.category === 'live';
  });

  const featuredPort = gamePorts.find((p) => p.id === 'port-mines') || gamePorts[0];

  return (
    <div className="space-y-5">
      {/* Quick Action Bar matching Screenshot 4 */}
      <div className="flex items-center justify-between gap-2 pb-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenPort('port-wheel')}
            aria-label="Play Wheel"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#252830] hover:bg-[#30343e] transition-colors shrink-0"
          >
            <Disc className="h-5 w-5 text-amber-400" />
          </button>
          <button
            type="button"
            onClick={() => onOpenWalletModal('vault')}
            aria-label="Open Vault Pro"
            className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-[#252830] hover:bg-[#30343e] transition-colors shrink-0"
          >
            <PiggyBank className="h-5 w-5 text-amber-300" />
            <Lock className="absolute -top-1 -right-1 h-3.5 w-3.5 rounded-full bg-[#1c1e22] p-0.5 text-ink-muted" />
          </button>
          <button
            type="button"
            onClick={() => onOpenPort('port-limbo')}
            aria-label="Play Limbo"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#252830] hover:bg-[#30343e] transition-colors shrink-0"
          >
            <Rocket className="h-5 w-5 text-emerald-400" />
          </button>
          <button
            type="button"
            onClick={() => onOpenWalletModal('swap')}
            aria-label="Open NGSwap"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#252830] hover:bg-[#30343e] transition-colors shrink-0"
          >
            <Tag className="h-5 w-5 text-[#5ec916]" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => onNavigate('sdk')}
            aria-label="Integration SDK docs"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-secondary hover:bg-[#252830] hover:text-white transition-colors"
          >
            <Mail className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('ledger')}
            aria-label="View transactions"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-secondary hover:bg-[#252830] hover:text-white transition-colors"
          >
            <Bell className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={onOpenChat}
            aria-label="Open lobby chat"
            className="relative flex h-10 w-10 items-center justify-center rounded-xl text-ink-secondary hover:bg-[#252830] hover:text-white transition-colors"
          >
            <MessageSquare className="h-5 w-5" />
            <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#5ec916] px-1 text-[10px] font-bold text-[#111318]">
              {chatCount}
            </span>
          </button>
        </div>
      </div>

      {/* Category Tabs — Screenshot 5 */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 overflow-x-auto rounded-full bg-[#24272d] p-1 border border-white/5">
          {([
            { id: 'lobby', label: 'Lobby' },
            { id: 'originals', label: 'Original' },
            { id: 'slots', label: 'Slots' },
            { id: 'live', label: 'Live' },
          ] as Array<{ id: LobbyTab; label: string }>).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`rounded-full px-4 py-1.5 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === t.id ? 'bg-[#363a44] text-white' : 'text-ink-secondary hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onOpenRegisterPort}
          className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#252830] px-4 py-2 text-xs font-semibold text-white hover:bg-[#31353f] transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5 text-[#5ec916]" />
          <span>Register Port</span>
        </button>
      </div>

      {/* Featured In-House Banner — Screenshot 5 */}
      {featuredPort && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h1 className="font-display text-sm sm:text-base font-extrabold italic uppercase tracking-wide text-white">
              <span className="text-rose-500">NV</span> Originals ({gamePorts.length})
            </h1>
            <button
              type="button"
              onClick={onOpenRegisterPort}
              className="sm:hidden inline-flex items-center gap-1 rounded-full border border-white/10 bg-[#252830] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#31353f] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-3 w-3 text-[#5ec916]" />
              <span>Port</span>
            </button>
          </div>

          <div
            className="relative overflow-hidden rounded-2xl p-6 sm:p-8 flex items-center justify-between gap-6 border border-white/10"
            style={{
              background: 'linear-gradient(125deg, #271547 0%, #522382 42%, #b55f1d 100%)',
            }}
          >
            <div className="relative z-10 space-y-2 max-w-md">
              <h2 className="font-display text-2xl sm:text-4xl font-extrabold italic tracking-tight text-white">
                {featuredPort.name.toUpperCase()}
              </h2>
              <p className="text-xs sm:text-sm text-white/85">
                Play 17 provably fair local originals wired to pluggable Fairness, Wallet, and Database adapter hooks.
              </p>
              <div className="pt-2 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onOpenPort(featuredPort.id)}
                  className="rounded-full bg-[#f59e0b] px-6 py-2.5 text-xs sm:text-sm font-extrabold text-[#141519] hover:bg-[#fbbf24] transition-colors whitespace-nowrap"
                >
                  Play Now
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('fairness')}
                  className="rounded-full bg-black/35 border border-white/20 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-black/50 transition-colors whitespace-nowrap"
                >
                  Local Fairness
                </button>
              </div>
            </div>

            {/* Graphic burst matching Screenshot 5 */}
            <svg viewBox="0 0 180 140" className="hidden sm:block h-32 w-44 shrink-0" aria-hidden="true">
              <polygon points="90,8 112,42 152,32 132,68 168,94 126,102 124,136 90,114 54,134 56,98 16,86 52,64 34,30 74,40" fill="#facc15" opacity="0.92" />
              <polygon points="90,26 106,50 132,44 118,70 142,88 112,94 110,118 90,102 68,116 70,92 42,82 66,66 54,42 78,48" fill="#fb923c" />
              <text x="90" y="80" textAnchor="middle" fill="#18181b" fontSize="26" fontWeight="900" fontFamily="Outfit, sans-serif" transform="rotate(-10 90 74)">
                999×
              </text>
            </svg>
          </div>
        </section>
      )}

      {/* Vibrant 2-Col Mobile / 4-to-5 Col Desktop Game Port Grid — Screenshot 4 */}
      <section className="space-y-3">
        {visiblePorts.length === 0 ? (
          <div className="rounded-2xl bg-[#24272d] p-10 text-center border border-white/5">
            <p className="text-sm font-semibold text-white">No open ports in this category</p>
            <button
              type="button"
              onClick={onOpenRegisterPort}
              className="btn-ng-green mt-4 rounded-full px-5 py-2 text-xs font-bold"
            >
              Register Port
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
            {visiblePorts.map((port) => {
              const isPaused = pauseAllBetting || disabledGameIds.includes(port.id);
              return (
                <div key={port.id} className="flex flex-col min-w-0">
                  <button
                    type="button"
                    onClick={() => onOpenPort(port.id)}
                    className={`relative group overflow-hidden rounded-2xl border border-white/5 text-left focus-visible:outline-2 ${isPaused ? 'opacity-65' : ''}`}
                  >
                    <PortArtwork port={port} className="aspect-square w-full" />
                    {isPaused && (
                      <div className="absolute inset-0 bg-black/55 backdrop-blur-[1px] flex items-center justify-center">
                        <span className="rounded-md bg-rose-500/90 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white shadow-lg">
                          Paused
                        </span>
                      </div>
                    )}
                  </button>
                  <div className="mt-2 flex items-center justify-between gap-2 px-1">
                    <button
                      type="button"
                      onClick={() => onOpenPort(port.id)}
                      className="text-xs font-medium text-ink-secondary hover:text-white truncate text-left"
                    >
                      {port.name}
                    </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('fairness')}
                    aria-label={`${port.name} fairness details`}
                    className="text-ink-muted hover:text-[#5ec916] transition-colors shrink-0"
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
