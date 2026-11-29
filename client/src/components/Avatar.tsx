import { avatarUri, useAvatarStyles } from '../lib/avatars';

const SIZES = {
  sm: 'h-9 w-9 text-xl rounded-xl',
  md: 'h-14 w-14 text-3xl rounded-2xl',
  lg: 'h-20 w-20 text-5xl rounded-3xl',
  xl: 'h-28 w-28 text-6xl rounded-[2rem]',
};

/** Avatar d'un joueur : illustration DiceBear (« style:graine ») ou ancien emoji. */
export function Avatar({ emoji, size = 'md', dim = false }: { emoji: string; size?: keyof typeof SIZES; dim?: boolean }) {
  useAvatarStyles();
  const uri = avatarUri(emoji);
  const illustrated = emoji.includes(':');
  return (
    <div
      className={`relative grid shrink-0 place-items-center overflow-hidden bg-gradient-to-br from-violet-200 to-pink-200 shadow-md ring-2 ring-white/70 ${SIZES[size]} ${
        dim ? 'opacity-40 grayscale' : ''
      }`}
    >
      {uri ? (
        <img src={uri} alt="" draggable={false} className="h-full w-full select-none" />
      ) : illustrated ? (
        <span className="h-1/2 w-1/2 animate-pulse rounded-full bg-white/50" />
      ) : (
        <span className="drop-shadow">{emoji}</span>
      )}
    </div>
  );
}
