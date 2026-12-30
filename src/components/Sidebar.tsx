import { useState } from 'react';
import {
  Home,
  Dices,
  Bomb,
  CircleDot,
  Sparkles,
  Rocket,
  Mountain,
  Disc,
  Spade,
  ChevronDown,
  ChevronUp,
  Ticket,
  Tag,
  Tv,
  ShieldCheck,
  ReceiptText,
  Code2,
  X,
  Flame,
  Coins,
  TrendingUp,
  Layers,
  Footprints,
  GitBranch,
  Wind,
  Hash,
  Crown,
  Shield,
} from 'lucide-react';
import type { AppView, GamePort } from '../types/platform';

interface SidebarProps {
  activeView: AppView;
  mobileOpen: boolean;
  gamePorts: GamePort[];
  isAdminSession?: boolean;
  onNavigate: (view: AppView) => void;
  onOpenPort: (portId: string) => void;
  onCloseMobile: () => void;
}

const TILE_ICONS: Array<{ match: string; label: string; icon: typeof Flame }> = [
  { match: 'port-dice', label: 'Dice', icon: Dices },
  { match: 'port-plinko', label: 'Plinko', icon: CircleDot },
  { match: 'port-mines', label: 'Mines', icon: Bomb },
  { match: 'port-limbo', label: 'Limbo', icon: TrendingUp },
  { match: 'port-keno', label: 'Keno', icon: Hash },
  { match: 'port-blackjack', label: 'Blackjack', icon: Spade },
  { match: 'port-roulette', label: 'Roulette', icon: Disc },
  { match: 'port-chicken', label: 'Chicken', icon: Footprints },
  { match: 'port-flip', label: 'Flip', icon: Coins },
  { match: 'port-wheel', label: 'Wheel', icon: Disc },
  { match: 'port-pump', label: 'Pump', icon: Wind },
  { match: 'port-hilo', label: 'Hilo', icon: Layers },
  { match: 'port-lines', label: 'Lines', icon: GitBranch },
  { match: 'port-snakes', label: 'Snakes', icon: Sparkles },
  { match: 'port-slide', label: 'Slide', icon: Rocket },
  { match: 'port-marble-race', label: 'Marbles', icon: CircleDot },
  { match: 'port-blocks', label: 'Blocks', icon: Mountain },
];

export function Sidebar({
  activeView,
  mobileOpen,
  gamePorts,
  isAdminSession = false,
  onNavigate,
  onOpenPort,
  onCloseMobile,
}: SidebarProps) {
  const [section, setSection] = useState<'casino' | 'sports'>('casino');
  const [originalsOpen, setOriginalsOpen] = useState(true);

  const renderInner = (isDrawer: boolean) => (
    <div className="flex h-full flex-col bg-[#1b1d22] border-r border-white/5 text-ink-secondary">
      {/* Top Casino / Sports pill switcher — Screenshot 6 */}
      <div className="flex h-16 shrink-0 items-center justify-between gap-2 px-3.5 border-b border-white/5">
        <div className="flex flex-1 items-center rounded-full bg-[#24272e] p-1">
          <button
            type="button"
            onClick={() => setSection('casino')}
            className={`flex-1 rounded-full py-1.5 text-xs font-semibold transition-colors ${
              section === 'casino' ? 'bg-[#343842] text-white' : 'text-ink-secondary hover:text-white'
            }`}
          >
            Casino
          </button>
          <button
            type="button"
            onClick={() => setSection('sports')}
            className={`flex-1 rounded-full py-1.5 text-xs font-semibold transition-colors ${
              section === 'sports' ? 'bg-[#343842] text-white' : 'text-ink-secondary hover:text-white'
            }`}
          >
            Sports
          </button>
        </div>

        {isDrawer && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-ink-secondary hover:bg-surface-hover hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Scrollable menu */}
      <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3.5 py-4 space-y-4">
        <button
          type="button"
          onClick={() => {
            onNavigate('lobby');
            if (isDrawer) onCloseMobile();
          }}
          className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${
            activeView === 'lobby' ? 'bg-[#262a32] text-white' : 'hover:bg-[#262a32]/70 hover:text-white'
          }`}
        >
          <Home className="h-5 w-5 text-[#56b915] shrink-0" />
          <span>Home</span>
        </button>

        {section === 'sports' ? (
          <div className="rounded-2xl bg-[#23262d] p-4 text-xs leading-relaxed text-ink-secondary">
            <p className="font-semibold text-white">Sportsbook Port Slot</p>
            <p className="mt-1">
              Open integration slot reserved for an external sportsbook feed. Switch back to Casino to browse registered game ports.
            </p>
            <button
              type="button"
              onClick={() => {
                onNavigate('ports');
                if (isDrawer) onCloseMobile();
              }}
              className="mt-3 rounded-lg bg-[#30343d] px-3 py-2 font-semibold text-white hover:bg-[#3a3f4a]"
            >
              Manage Ports
            </button>
          </div>
        ) : (
          <>
            {/* NG Originals expandable 3x4 icon tile grid */}
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setOriginalsOpen((o) => !o)}
                className="flex w-full items-center justify-between px-2 py-1 text-sm font-semibold text-white"
              >
                <span className="flex items-center gap-2.5">
                  <Dices className="h-5 w-5 text-orange-500" />
                  <span>NG Originals</span>
                </span>
                {originalsOpen ? (
                  <ChevronUp className="h-4 w-4 text-ink-muted" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-ink-muted" />
                )}
              </button>

              {originalsOpen && (
                <div className="grid grid-cols-3 gap-2">
                  {TILE_ICONS.map((tile) => {
                    const Icon = tile.icon;
                    const port = gamePorts.find((p) => p.id === tile.match);
                    return (
                      <button
                        key={tile.match}
                        type="button"
                        onClick={() => {
                          if (port) onOpenPort(port.id);
                          else onNavigate('ports');
                          if (isDrawer) onCloseMobile();
                        }}
                        className="flex flex-col items-center justify-center gap-1.5 rounded-xl bg-[#252830] py-3 px-1 text-[10px] font-medium text-ink-secondary hover:bg-[#2f333e] hover:text-white transition-colors"
                      >
                        <Icon className="h-4 w-4 text-ink-secondary" />
                        <span className="truncate w-full text-center">{tile.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  onNavigate('ports');
                  if (isDrawer) onCloseMobile();
                }}
                className="w-full rounded-full bg-[#2a2e36] py-2.5 text-xs font-semibold text-ink-secondary hover:bg-[#343944] hover:text-white transition-colors"
              >
                View More ({gamePorts.length})
              </button>
            </div>

            {/* Category Links matching Screenshot 6 */}
            <div className="space-y-1 pt-2 border-t border-white/5">
              <button
                type="button"
                onClick={() => {
                  onNavigate('ports');
                  if (isDrawer) onCloseMobile();
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-[#262a32] hover:text-white transition-colors"
              >
                <Sparkles className="h-4 w-4 text-purple-400 shrink-0" />
                <span>Slots</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onNavigate('ports');
                  if (isDrawer) onCloseMobile();
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-[#262a32] hover:text-white transition-colors"
              >
                <Tv className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>Live Casino</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onNavigate('swap');
                  if (isDrawer) onCloseMobile();
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold italic text-[#5ec916] hover:bg-[#262a32] transition-colors"
              >
                <Tag className="h-4 w-4 shrink-0" />
                <span>Swap Desk</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onNavigate('ports');
                  if (isDrawer) onCloseMobile();
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-[#262a32] hover:text-white transition-colors"
              >
                <Ticket className="h-4 w-4 text-lime-400 shrink-0" />
                <span>Lottery Ports</span>
              </button>
            </div>

            {/* Platform Tools */}
            <div className="space-y-1 pt-2 border-t border-white/5">
              <button
                type="button"
                onClick={() => {
                  onNavigate('fairness');
                  if (isDrawer) onCloseMobile();
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  activeView === 'fairness' ? 'bg-[#262a32] text-white' : 'hover:bg-[#262a32] hover:text-white'
                }`}
              >
                <ShieldCheck className="h-4 w-4 text-sky-400 shrink-0" />
                <span>Local Fairness</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onNavigate('ledger');
                  if (isDrawer) onCloseMobile();
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  activeView === 'ledger' ? 'bg-[#262a32] text-white' : 'hover:bg-[#262a32] hover:text-white'
                }`}
              >
                <ReceiptText className="h-4 w-4 text-amber-400 shrink-0" />
                <span>Transactions</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onNavigate('sdk');
                  if (isDrawer) onCloseMobile();
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  activeView === 'sdk' ? 'bg-[#262a32] text-white' : 'hover:bg-[#262a32] hover:text-white'
                }`}
              >
                <Code2 className="h-4 w-4 text-violet-400 shrink-0" />
                <span>Integration SDK</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onNavigate('profile');
                  if (isDrawer) onCloseMobile();
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  activeView === 'profile' ? 'bg-[#262a32] text-white' : 'hover:bg-[#262a32] hover:text-white'
                }`}
              >
                <Crown className="h-4 w-4 text-amber-300 shrink-0" />
                <span>Profile &amp; VIP</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onNavigate('admin');
                  if (isDrawer) onCloseMobile();
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  activeView === 'admin'
                    ? 'bg-amber-500/15 text-amber-200 border border-amber-400/25'
                    : isAdminSession
                      ? 'text-amber-200/90 hover:bg-amber-500/10'
                      : 'hover:bg-[#262a32] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Shield className={`h-4 w-4 shrink-0 ${isAdminSession ? 'text-amber-300' : 'text-ink-muted'}`} />
                  <span className="truncate">Admin Console</span>
                </span>
                {isAdminSession && (
                  <span className="h-2 w-2 rounded-full bg-amber-400 shrink-0" aria-hidden="true" />
                )}
              </button>
            </div>
          </>
        )}
      </nav>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block sticky top-0 h-screen w-[256px] shrink-0">
        {renderInner(false)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/70 backdrop-blur-xs" onClick={onCloseMobile} aria-hidden="true" />
          <aside className="relative z-10 h-full w-[290px] max-w-[85vw] shadow-2xl">
            {renderInner(true)}
          </aside>
        </div>
      )}
    </>
  );
}
