import type { PublicPlayer } from '@shared/types';
import { Avatar } from '../Avatar';

const MEDALS = ['🥇', '🥈', '🥉'];

/** Classement des joueurs ; `gains` = points gagnés depuis le dernier classement. */
export function Ranking({ players, me, gains }: { players: PublicPlayer[]; me: string; gains?: Record<string, number> }) {
  const sorted = [...players].sort((a, b) => b.score - a.score);
  let lastScore = -1;
  let lastRank = 0;
  return (
    <ol className="space-y-2">
      {sorted.map((p, i) => {
        // Ex aequo : même rang pour le même score.
        const rank = p.score === lastScore ? lastRank : i + 1;
        lastScore = p.score;
        lastRank = rank;
        const gain = gains?.[p.id] ?? 0;
        return (
          <li
            key={p.id}
            style={{ animationDelay: `${i * 60}ms` }}
            className={`flex animate-fade-up items-center gap-3 rounded-xl p-2 pr-4 [animation-fill-mode:both] ${
              p.id === me ? 'bg-violet-500/20 ring-1 ring-violet-400/50' : 'bg-white/5'
            }`}
          >
            <span className="w-9 text-center text-xl font-black text-slate-400">{MEDALS[rank - 1] ?? rank}</span>
            <Avatar emoji={p.avatar} size="sm" dim={!p.connected} />
            <span className="flex-1 truncate font-semibold">{p.pseudo}</span>
            {gain > 0 && <span className="text-sm font-semibold text-emerald-400">+{gain}</span>}
            <span className="w-20 text-right text-lg font-black tabular-nums">{p.score}</span>
          </li>
        );
      })}
    </ol>
  );
}
