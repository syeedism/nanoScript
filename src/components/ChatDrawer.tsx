import { useState } from 'react';
import { X, Trophy, AlertCircle, Send, ChevronRight, Smile } from 'lucide-react';
import type { ChatMessage, FairnessRoll } from '../types/platform';
import { formatCoinAmount } from '../utils/wallet';

interface ChatDrawerProps {
  open: boolean;
  messages: ChatMessage[];
  rollHistory: FairnessRoll[];
  onClose: () => void;
  onSendMessage: (channel: string, text: string) => void;
}

export function ChatDrawer({ open, messages, rollHistory, onClose, onSendMessage }: ChatDrawerProps) {
  const [channel, setChannel] = useState('English');
  const [draft, setDraft] = useState('');

  if (!open) return null;

  const biggestWin = rollHistory.reduce<FairnessRoll | null>(
    (best, r) => (r.payoutAmount > (best?.payoutAmount || 0) ? r : best),
    null,
  );

  const channelMessages = messages.filter((m) => m.channel === channel);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    onSendMessage(channel, draft);
    setDraft('');
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[1px]" onClick={onClose}>
      <aside
        aria-label="Lobby chat"
        className="flex h-full w-full max-w-[360px] flex-col bg-[#1b1d22] border-l border-white/10 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Channel header — Screenshot 8 */}
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-white/5 px-4">
          <button
            type="button"
            onClick={() => setChannel((c) => (c === 'English' ? 'Devs' : 'English'))}
            className="inline-flex items-center gap-1.5 h-full border-b-2 border-[#56b915] px-1 text-sm font-bold text-white"
          >
            <span>{channel}</span>
            <ChevronRight className="h-3.5 w-3.5 text-ink-muted" />
          </button>

          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-ink-muted" aria-hidden="true" />
            <Trophy className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close chat drawer"
              className="rounded-lg p-1 text-ink-secondary hover:bg-surface-hover hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Biggest Winner Today Card */}
        <div className="p-3 shrink-0">
          <div className="rounded-2xl bg-[#292d34] px-4 py-3 space-y-2 border border-white/5">
            <p className="text-center text-[11px] font-bold tracking-wider text-ink-secondary uppercase">
              Biggest Winner Today
            </p>
            {biggestWin ? (
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white truncate">
                  {biggestWin.label}
                </span>
                <span className="rounded-full bg-[#1a2c1c] px-3 py-1 font-mono text-xs font-bold tabular-nums text-[#5ec916] whitespace-nowrap">
                  +{formatCoinAmount(biggestWin.payoutAmount, biggestWin.currency, true)} {biggestWin.currency}
                </span>
              </div>
            ) : (
              <p className="text-center text-xs text-ink-muted">
                Run a dry-run round in any Game Port to record today&apos;s top payout.
              </p>
            )}
          </div>
        </div>

        {/* Message stream */}
        <div className="flex-1 overflow-y-auto px-3 py-2 space-y-4">
          {channelMessages.length === 0 ? (
            <p className="text-center text-xs text-ink-muted pt-6">
              No messages in {channel} yet.
            </p>
          ) : (
            channelMessages.map((msg) => (
              <div key={msg.id} className="flex items-start gap-2.5">
                <div className="flex flex-col items-center gap-1 shrink-0">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-teal-700 text-xs font-bold text-white">
                    {msg.author.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="rounded bg-[#6d28d9] px-1.5 py-0.2 text-[9px] font-bold text-white">
                    V{msg.vipLevel}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-ink-secondary truncate">{msg.author}</span>
                    <span className="text-[10px] text-ink-muted font-mono">{msg.time}</span>
                  </div>
                  <div className="mt-1 inline-block max-w-full rounded-xl rounded-tl-sm bg-[#272b32] px-3.5 py-2 text-xs leading-relaxed text-ink-primary break-words">
                    {msg.text}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Composer */}
        <form onSubmit={handleSubmit} className="shrink-0 border-t border-white/5 bg-[#202228] p-3">
          <div className="flex items-center gap-2 rounded-xl bg-surface-sunken px-3 py-2 border border-white/5">
            <label htmlFor="chat-draft" className="sr-only">Your message</label>
            <input
              id="chat-draft"
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Your Message"
              className="min-w-0 flex-1 bg-transparent text-sm text-white placeholder:text-ink-muted focus:outline-none"
            />
            <Smile className="h-4 w-4 text-ink-muted shrink-0" aria-hidden="true" />
            <button
              type="submit"
              aria-label="Send message"
              className="rounded-lg bg-[#56b915] p-1.5 text-white hover:bg-[#62cd1c] transition-colors shrink-0"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}
