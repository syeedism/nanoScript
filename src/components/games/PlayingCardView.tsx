import type { PlayingCard } from '../../utils/gameMath';
import { rankLabel } from '../../utils/gameMath';

interface PlayingCardViewProps {
  card?: PlayingCard;
  hidden?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SUIT_SYMBOL: Record<PlayingCard['suit'], string> = {
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
  spades: '♠',
};

export function PlayingCardView({
  card,
  hidden = false,
  size = 'md',
  className = '',
}: PlayingCardViewProps) {
  const dims =
    size === 'sm'
      ? 'h-16 w-11 text-sm rounded-lg'
      : size === 'lg'
        ? 'h-40 w-28 text-3xl rounded-2xl'
        : 'h-24 w-16 text-lg rounded-xl';

  if (hidden || !card) {
    return (
      <div
        className={`relative flex items-center justify-center border-2 border-[#2fe382]/80 bg-[#141a24] shadow-lg overflow-hidden ${dims} ${className}`}
      >
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage: 'repeating-linear-gradient(45deg, #2fe382 0px, #2fe382 2px, transparent 2px, transparent 10px)',
          }}
        />
        <span className="relative font-display font-black italic text-[#2fe382] text-sm sm:text-base">
          NV
        </span>
      </div>
    );
  }

  const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
  const color = isRed ? 'text-[#9e1b32]' : 'text-[#111827]';

  return (
    <div
      className={`relative flex flex-col justify-between bg-[#f1f3f5] p-2 shadow-[0_10px_28px_rgba(0,0,0,0.45)] border border-white/80 select-none ${dims} ${color} ${className}`}
    >
      <div className="flex flex-col items-start leading-none font-display font-black">
        <span>{rankLabel(card.rank)}</span>
      </div>
      <div className="flex-1 flex items-center justify-center">
        <span className={size === 'lg' ? 'text-6xl leading-none' : size === 'sm' ? 'text-xl leading-none' : 'text-3xl leading-none'}>
          {SUIT_SYMBOL[card.suit]}
        </span>
      </div>
    </div>
  );
}
