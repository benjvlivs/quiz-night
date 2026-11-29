import { CARD_COLORS, type Card } from '@shared/types';

const GRADIENT: Record<string, string> = {
  feu: 'from-red-400 to-red-700',
  eau: 'from-sky-400 to-blue-700',
  plante: 'from-lime-400 to-green-700',
  eclair: 'from-yellow-300 to-amber-600',
};

/** Symbole affiché au centre de la carte. */
export function cardSymbol(card: Card): string {
  switch (card.value) {
    case 'saute':
      return '⛔';
    case 'sens':
      return '🔄';
    case 'joker':
      return '🌈';
    case 'echange':
      return '🔀';
    default:
      return card.value; // chiffres, +2, +4
  }
}

const SIZES = {
  sm: 'h-16 w-11 text-xl rounded-lg',
  md: 'h-24 w-16 text-3xl rounded-xl sm:h-28 sm:w-20 sm:text-4xl',
  lg: 'h-32 w-24 text-5xl rounded-2xl sm:h-40 sm:w-28 sm:text-6xl',
};

interface Props {
  card: Card;
  size?: keyof typeof SIZES;
  playable?: boolean;
  dim?: boolean;
  onClick?: () => void;
}

/** Une carte de « Boum ! » : dégradé de la famille, emblème dans les coins, symbole au centre. */
export function PlayingCard({ card, size = 'md', playable, dim, onClick }: Props) {
  const meta = CARD_COLORS.find((c) => c.id === card.color);
  const wild = card.color === null;
  const symbol = cardSymbol(card);
  return (
    <button
      type="button"
      disabled={!onClick}
      onClick={onClick}
      className={`relative shrink-0 select-none overflow-hidden border-2 border-white/80 font-black text-white shadow-lg transition ${SIZES[size]} ${
        wild ? 'bg-slate-900' : `bg-gradient-to-br ${GRADIENT[card.color!]}`
      } ${playable ? '-translate-y-2 cursor-pointer ring-4 ring-white/70 hover:-translate-y-4' : ''} ${dim ? 'opacity-40 saturate-50' : ''} disabled:cursor-default`}
      style={wild ? { backgroundImage: 'conic-gradient(from 45deg, #ef4444, #eab308, #22c55e, #3b82f6, #ef4444)' } : undefined}
      aria-label={`${card.value} ${meta?.label ?? 'joker'}`}
      data-playable={playable ? 'true' : undefined}
    >
      {wild && <span className="absolute inset-1.5 rounded-[inherit] bg-slate-900/85" />}
      <span className="absolute left-1 top-0.5 text-[0.45em] leading-none drop-shadow">{meta?.emoji ?? '✨'}</span>
      <span className="absolute bottom-0.5 right-1 rotate-180 text-[0.45em] leading-none drop-shadow">{meta?.emoji ?? '✨'}</span>
      <span className={`relative grid h-full place-items-center drop-shadow-[0_2px_2px_rgba(0,0,0,0.5)] ${symbol.length > 2 ? 'text-[0.8em]' : ''}`}>
        {symbol}
      </span>
    </button>
  );
}

/** Dos de carte (pioche, cartes des adversaires). */
export function CardBack({ size = 'md', onClick, highlight }: { size?: keyof typeof SIZES; onClick?: () => void; highlight?: boolean }) {
  return (
    <button
      type="button"
      disabled={!onClick}
      onClick={onClick}
      className={`relative grid shrink-0 place-items-center border-2 border-white/70 bg-gradient-to-br from-violet-600 to-fuchsia-700 shadow-lg transition ${SIZES[size]} ${
        highlight ? 'animate-pulse cursor-pointer ring-4 ring-amber-300 hover:scale-105' : ''
      } disabled:cursor-default`}
      aria-label="Pioche"
    >
      <span className="absolute inset-1.5 rounded-[inherit] border border-white/30 bg-[repeating-linear-gradient(45deg,transparent,transparent_6px,rgba(255,255,255,0.08)_6px,rgba(255,255,255,0.08)_12px)]" />
      <span className="relative text-[0.8em]">💥</span>
    </button>
  );
}
