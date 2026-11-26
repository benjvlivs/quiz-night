import type { PublicPlayer } from '@shared/types';
import { useMemo } from 'react';
import { Avatar } from '../Avatar';

const STEPS = {
  1: { height: 'h-36 sm:h-44', color: 'from-amber-300 to-amber-500', text: 'text-amber-950', delay: 900, medal: '🥇' },
  2: { height: 'h-24 sm:h-32', color: 'from-slate-200 to-slate-400', text: 'text-slate-800', delay: 500, medal: '🥈' },
  3: { height: 'h-16 sm:h-24', color: 'from-orange-300 to-orange-600', text: 'text-orange-950', delay: 100, medal: '🥉' },
} as const;

/** Podium du top 3 (2e à gauche, 1er au centre, 3e à droite), ex aequo compris. */
export function Podium({ players, me }: { players: PublicPlayer[]; me: string }) {
  const top = useMemo(() => {
    const sorted = [...players].sort((a, b) => b.score - a.score);
    let lastScore = -1;
    let lastRank = 0;
    return sorted
      .map((p, i) => {
        const rank = p.score === lastScore ? lastRank : i + 1;
        lastScore = p.score;
        lastRank = rank;
        return { p, rank: Math.min(rank, 3) as 1 | 2 | 3, place: i };
      })
      .slice(0, 3);
  }, [players]);

  // Ordre d'affichage : 2e, 1er, 3e.
  const order = [top[1], top[0], top[2]].filter(Boolean);

  return (
    <div className="relative">
      <Confetti />
      <div className="relative flex items-end justify-center gap-2 pt-4 sm:gap-4">
        {order.map(({ p, rank }) => {
          const step = STEPS[rank];
          return (
            <div key={p.id} className="flex w-28 flex-col items-center sm:w-36">
              <div
                className="flex animate-pop flex-col items-center [animation-fill-mode:both]"
                style={{ animationDelay: `${step.delay + 350}ms` }}
              >
                {rank === 1 && <span className="mb-1 text-3xl">👑</span>}
                <Avatar emoji={p.avatar} size={rank === 1 ? 'lg' : 'md'} />
                <span
                  className={`mt-2 max-w-full truncate px-1 text-center font-bold ${p.id === me ? 'text-violet-300' : ''}`}
                >
                  {p.pseudo}
                </span>
                <span className="text-sm font-semibold tabular-nums text-slate-300">{p.score} pts</span>
              </div>
              <div
                className={`mt-2 flex w-full origin-bottom animate-rise items-start justify-center rounded-t-xl bg-gradient-to-b pt-2 shadow-lg [animation-fill-mode:both] ${step.height} ${step.color}`}
                style={{ animationDelay: `${step.delay}ms` }}
              >
                <span className={`text-3xl font-black sm:text-4xl ${step.text}`}>{rank}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const CONFETTI_COLORS = ['#a78bfa', '#f472b6', '#22d3ee', '#facc15', '#34d399', '#fb923c'];

/** Quelques confettis qui tombent une fois (animation CSS légère). */
function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 40 }, (_, i) => ({
        left: Math.random() * 100,
        delay: 0.8 + Math.random() * 1.2,
        duration: 2.2 + Math.random() * 1.8,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        size: 6 + Math.random() * 6,
        rotate: Math.random() * 360,
      })),
    [],
  );
  return (
    <div className="pointer-events-none absolute inset-x-0 -top-6 h-[140%] overflow-hidden" aria-hidden>
      {pieces.map((c, i) => (
        <span
          key={i}
          className="absolute top-0 block animate-confetti rounded-sm opacity-0 [animation-fill-mode:forwards]"
          style={{
            left: `${c.left}%`,
            width: c.size,
            height: c.size * 0.45,
            background: c.color,
            animationDelay: `${c.delay}s`,
            animationDuration: `${c.duration}s`,
            transform: `rotate(${c.rotate}deg)`,
          }}
        />
      ))}
    </div>
  );
}
