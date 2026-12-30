import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { GamePort, GamePortAdapter, GamePortCategory } from '../types/platform';
import { slugifyPortId, validateNewPortInput } from '../sdk/gamePortBridge';

interface RegisterPortModalProps {
  open: boolean;
  existingPorts: GamePort[];
  editingPort?: GamePort | null;
  onClose: () => void;
  onSave: (port: GamePort, isEdit: boolean) => void;
}

export function RegisterPortModal({
  open,
  existingPorts,
  editingPort,
  onClose,
  onSave,
}: RegisterPortModalProps) {
  const [name, setName] = useState('');
  const [portId, setPortId] = useState('');
  const [category, setCategory] = useState<GamePortCategory>('custom');
  const [adapter, setAdapter] = useState<GamePortAdapter>('iframe-postmessage');
  const [mountUrl, setMountUrl] = useState('');
  const [description, setDescription] = useState('');
  const [aspectRatio, setAspectRatio] = useState<GamePort['aspectRatio']>('16/9');
  const [houseEdgePct, setHouseEdgePct] = useState('1');
  const [allowForms, setAllowForms] = useState(false);
  const [allowPopups, setAllowPopups] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    if (editingPort) {
      setName(editingPort.name);
      setPortId(editingPort.id);
      setCategory(editingPort.category);
      setAdapter(editingPort.adapter);
      setMountUrl(editingPort.mountUrl);
      setDescription(editingPort.description);
      setAspectRatio(editingPort.aspectRatio);
      setHouseEdgePct(String(editingPort.defaultHouseEdge * 100));
      setAllowForms(editingPort.sandboxAllowForms);
      setAllowPopups(editingPort.sandboxAllowPopups);
    } else {
      setName('');
      setPortId('');
      setCategory('custom');
      setAdapter('iframe-postmessage');
      setMountUrl('');
      setDescription('');
      setAspectRatio('16/9');
      setHouseEdgePct('1');
      setAllowForms(false);
      setAllowPopups(false);
    }
    setErrors({});
  }, [open, editingPort]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const edgeDecimal = Number(houseEdgePct) / 100;
    const validation = validateNewPortInput(
      {
        name,
        id: portId,
        category,
        adapter,
        mountUrl,
        defaultHouseEdge: edgeDecimal,
      },
      existingPorts,
      editingPort?.id,
    );

    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    const nextPort: GamePort = {
      id: editingPort ? editingPort.id : validation.cleanId,
      name: name.trim(),
      category,
      description: description.trim() || `Open integration slot ready for ${name.trim()} client module.`,
      adapter,
      status: validation.cleanUrl ? 'mounted' : 'open',
      mountUrl: validation.cleanUrl,
      aspectRatio,
      defaultHouseEdge: edgeDecimal,
      artworkKey: editingPort?.artworkKey || 'custom',
      sandboxAllowForms: allowForms,
      sandboxAllowPopups: allowPopups,
      isBuiltInSlot: editingPort?.isBuiltInSlot ?? false,
      roundsExecuted: editingPort?.roundsExecuted ?? 0,
      lastTestedAt: editingPort?.lastTestedAt,
      createdAt: editingPort?.createdAt || new Date().toISOString(),
    };

    onSave(nextPort, Boolean(editingPort));
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="register-port-title"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-border-subtle bg-surface p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="register-port-title" className="text-lg font-semibold text-ink-primary">
              {editingPort ? `Configure ${editingPort.name}` : 'Register Open Game Port'}
            </h2>
            <p className="mt-1 text-xs text-ink-secondary">
              Reserve an integration slot or mount an external/local game URL into the wallet bridge.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close port dialog"
            className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-hover hover:text-ink-primary transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="port-name" className="block text-xs font-medium text-ink-secondary mb-1.5">
                Port Name
              </label>
              <input
                id="port-name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!editingPort && !portId) {
                    // keep slug preview reactive via placeholder
                  }
                  setErrors((prev) => ({ ...prev, name: '' }));
                }}
                placeholder="e.g. Tower Climb"
                className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none"
              />
              {errors.name && <p className="mt-1 text-xs text-rose-400">{errors.name}</p>}
            </div>

            <div>
              <label htmlFor="port-id" className="block text-xs font-medium text-ink-secondary mb-1.5">
                Port Slug ID
              </label>
              <input
                id="port-id"
                type="text"
                disabled={Boolean(editingPort)}
                value={portId}
                onChange={(e) => {
                  setPortId(e.target.value);
                  setErrors((prev) => ({ ...prev, id: '' }));
                }}
                placeholder={slugifyPortId(name) || 'port-tower'}
                className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 font-mono text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none disabled:opacity-60"
              />
              {errors.id && <p className="mt-1 text-xs text-rose-400">{errors.id}</p>}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="port-category" className="block text-xs font-medium text-ink-secondary mb-1.5">
                Category
              </label>
              <select
                id="port-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as GamePortCategory)}
                className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 text-sm text-ink-primary focus:border-accent focus:outline-none"
              >
                <option value="originals">Originals</option>
                <option value="slots">Slots</option>
                <option value="live">Live</option>
                <option value="table">Table</option>
                <option value="custom">Custom</option>
              </select>
            </div>

            <div>
              <label htmlFor="port-adapter" className="block text-xs font-medium text-ink-secondary mb-1.5">
                Adapter
              </label>
              <select
                id="port-adapter"
                value={adapter}
                onChange={(e) => setAdapter(e.target.value as GamePortAdapter)}
                className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 text-sm text-ink-primary focus:border-accent focus:outline-none"
              >
                <option value="iframe-postmessage">iframe postMessage</option>
                <option value="es-module">ES Module</option>
                <option value="sdk-hook">SDK Hook</option>
              </select>
            </div>

            <div>
              <label htmlFor="port-edge" className="block text-xs font-medium text-ink-secondary mb-1.5">
                House Edge (%)
              </label>
              <input
                id="port-edge"
                type="number"
                step="0.1"
                min="0"
                max="25"
                value={houseEdgePct}
                onChange={(e) => setHouseEdgePct(e.target.value)}
                className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 font-mono text-sm tabular-nums text-ink-primary focus:border-accent focus:outline-none"
              />
              {errors.defaultHouseEdge && (
                <p className="mt-1 text-xs text-rose-400">{errors.defaultHouseEdge}</p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="port-mount-url" className="block text-xs font-medium text-ink-secondary mb-1.5">
              Mount URL (optional — leave blank to keep port open)
            </label>
            <input
              id="port-mount-url"
              type="text"
              value={mountUrl}
              onChange={(e) => {
                setMountUrl(e.target.value);
                setErrors((prev) => ({ ...prev, mountUrl: '' }));
              }}
              placeholder="/games/my-game/index.html or https://..."
              className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 font-mono text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none"
            />
            {errors.mountUrl && <p className="mt-1 text-xs text-rose-400">{errors.mountUrl}</p>}
          </div>

          <div>
            <label htmlFor="port-desc" className="block text-xs font-medium text-ink-secondary mb-1.5">
              Integration Notes
            </label>
            <textarea
              id="port-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the expected game bundle or fairness formula..."
              className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none resize-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 items-center">
            <div>
              <label htmlFor="port-aspect" className="block text-xs font-medium text-ink-secondary mb-1.5">
                Viewport Ratio
              </label>
              <select
                id="port-aspect"
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as GamePort['aspectRatio'])}
                className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 text-sm text-ink-primary focus:border-accent focus:outline-none"
              >
                <option value="16/9">16:9 Widescreen</option>
                <option value="16/10">16:10 Standard</option>
                <option value="4/3">4:3 Arcade</option>
              </select>
            </div>

            <div className="space-y-2 pt-4">
              <label className="flex items-center gap-2 text-xs text-ink-secondary cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowForms}
                  onChange={(e) => setAllowForms(e.target.checked)}
                  className="rounded border-border-subtle accent-emerald-500"
                />
                Allow sandbox forms
              </label>
              <label className="flex items-center gap-2 text-xs text-ink-secondary cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowPopups}
                  onChange={(e) => setAllowPopups(e.target.checked)}
                  className="rounded border-border-subtle accent-emerald-500"
                />
                Allow sandbox popups
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-border-subtle">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-border-subtle px-4 py-2 text-sm font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink-primary transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-accent px-5 py-2 text-sm font-semibold text-accent-ink hover:bg-accent-hover transition-colors whitespace-nowrap"
            >
              {editingPort ? 'Save Changes' : 'Register Port'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
