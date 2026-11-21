const COLORS = [
  'from-violet-500 to-fuchsia-500',
  'from-cyan-400 to-blue-500',
  'from-amber-400 to-orange-500',
  'from-emerald-400 to-teal-500',
  'from-pink-500 to-rose-500',
  'from-lime-400 to-green-500',
];

function colorFor(seed: string) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

export function Avatar({ emoji, size = 'md', dim = false }: { emoji: string; size?: 'sm' | 'md' | 'lg'; dim?: boolean }) {
  const s = { sm: 'h-9 w-9 text-xl', md: 'h-14 w-14 text-3xl', lg: 'h-20 w-20 text-5xl' }[size];
  return (
    <div
      className={`grid shrink-0 place-items-center rounded-2xl bg-gradient-to-br ${colorFor(emoji)} ${s} ${
        dim ? 'opacity-40 grayscale' : ''
      }`}
    >
      <span className="drop-shadow">{emoji}</span>
    </div>
  );
}
