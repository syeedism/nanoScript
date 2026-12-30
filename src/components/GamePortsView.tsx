import { useMemo, useState } from 'react';
import { Plus, Search, PlugZap, ExternalLink, Settings2 } from 'lucide-react';
import type { GamePort, GamePortCategory } from '../types/platform';
import { PortArtwork } from './PortArtwork';

interface GamePortsViewProps {
  gamePorts: GamePort[];
  onOpenPort: (portId: string) => void;
  onEditPort: (port: GamePort) => void;
  onOpenRegisterPort: () => void;
}

type FilterTab = 'all' | 'open' | 'mounted' | GamePortCategory;

export function GamePortsView({
  gamePorts,
  onOpenPort,
  onEditPort,
  onOpenRegisterPort,
}: GamePortsViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterTab>('all');

  const filteredPorts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return gamePorts.filter((port) => {
      if (filter === 'open' && port.status !== 'open') return false;
      if (filter === 'mounted' && port.status !== 'mounted') return false;
      if (
        (filter === 'originals' ||
          filter === 'slots' ||
          filter === 'live' ||
          filter === 'table' ||
          filter === 'custom') &&
        port.category !== filter
      ) {
        return false;
      }
      if (q) {
        const hay = `${port.name} ${port.id} ${port.description} ${port.adapter}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [gamePorts, search, filter]);

  const tabs: Array<{ id: FilterTab; label: string }> = [
    { id: 'all', label: 'All Ports' },
    { id: 'open', label: 'Open' },
    { id: 'mounted', label: 'Mounted' },
    { id: 'originals', label: 'Originals' },
    { id: 'slots', label: 'Slots' },
    { id: 'live', label: 'Live' },
    { id: 'table', label: 'Table' },
    { id: 'custom', label: 'Custom' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
            Game Port Registry
          </h1>
          <p className="mt-1 text-sm text-ink-secondary max-w-2xl">
            Every slot is left open for your own game modules. Connect any hosted URL or local bundle to share the active wallet, swap credits, and provably fair seed engine.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenRegisterPort}
          className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-accent-ink hover:bg-accent-hover transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Register Port
        </button>
      </div>

      {/* Controls row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 overflow-x-auto rounded-lg border border-border-subtle bg-surface p-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? 'bg-surface-elevated text-ink-primary'
                  : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72 shrink-0">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <label htmlFor="port-search-input" className="sr-only">
            Search game ports
          </label>
          <input
            id="port-search-input"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or port ID..."
            className="w-full rounded-lg border border-border-subtle bg-surface py-2 pl-9 pr-3 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none"
          />
        </div>
      </div>

      {/* Grid */}
      {filteredPorts.length === 0 ? (
        <div className="rounded-xl border border-border-subtle bg-surface p-12 text-center">
          <PlugZap className="mx-auto h-8 w-8 text-ink-muted" />
          <h2 className="mt-3 text-base font-semibold text-ink-primary">No matching ports</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Try clearing your search filter or register a new integration port.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setFilter('all');
            }}
            className="mt-4 rounded-lg border border-border-subtle px-4 py-2 text-xs font-medium text-ink-primary hover:bg-surface-hover transition-colors"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {filteredPorts.map((port) => (
            <article
              key={port.id}
              className="group flex flex-col overflow-hidden rounded-xl border border-border-subtle bg-surface hover:border-border-strong transition-colors"
            >
              <button
                type="button"
                onClick={() => onOpenPort(port.id)}
                className="text-left focus-visible:outline-2"
              >
                <PortArtwork port={port} className="aspect-[4/3] w-full" />
              </button>

              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="font-display text-base font-semibold text-ink-primary truncate">
                      {port.name}
                    </h2>
                    <p className="mt-0.5 font-mono text-xs text-ink-muted truncate">
                      {port.id}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                      port.status === 'mounted' ? 'text-emerald-400' : 'text-ink-secondary'
                    }`}
                  >
                    {port.status === 'mounted' ? 'Mounted' : 'Open'}
                  </span>
                </div>

                <p className="mt-2.5 text-xs leading-relaxed text-ink-secondary line-clamp-2 flex-1">
                  {port.description}
                </p>

                <div className="mt-3 pt-3 border-t border-border-subtle flex items-center justify-between gap-2 text-xs text-ink-muted">
                  <span className="truncate">
                    {port.category} · {(port.defaultHouseEdge * 100).toFixed(1)}% edge · {port.roundsExecuted} test{port.roundsExecuted === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenPort(port.id)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-surface-elevated border border-border-subtle py-2 text-xs font-medium text-ink-primary hover:bg-surface-hover transition-colors whitespace-nowrap"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open Port
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditPort(port)}
                    aria-label={`Configure ${port.name} port`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle text-ink-secondary hover:bg-surface-hover hover:text-ink-primary transition-colors shrink-0"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
