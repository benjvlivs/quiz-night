import type { GameView, PublicPlayer } from '@shared/types';
import { Avatar } from '../Avatar';

const ROW = 52; // hauteur d'une ligne en px (pour l'animation de reclassement)

/**
 * Scores de tous les joueurs, triés et mis à jour en direct : on voit qui a trouvé (et combien
 * il a gagné), qui a passé, et les joueurs changer de place quand le classement bouge.
 */
export function Scoreboard({ players, game, me }: { players: PublicPlayer[]; game: GameView; me: string }) {
  const sorted = [...players].sort((a, b) => b.score - a.score || a.pseudo.localeCompare(b.pseudo));
  // Ordre stable du DOM (par id) : seule la position verticale change → transition fluide.
  const byId = [...players].sort((a, b) => a.id.localeCompare(b.id));
  const row = ROW;

  return (
    <aside className="card p-3 lg:sticky lg:top-6">
      <h2 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-slate-500">Scores</h2>
      <div className="relative" style={{ height: sorted.length * row }}>
        {byId.map((p) => {
          const pos = sorted.findIndex((x) => x.id === p.id);
          const f = game.found.find((x) => x.playerId === p.id);
          const passed = game.passed.includes(p.id);
          const thinking = game.phase === 'question' && !f && !passed;
          return (
            <div
              key={p.id}
              className={`absolute inset-x-0 flex items-center gap-2 rounded-xl px-2 transition-[top] duration-500 ease-out ${
                p.id === me ? 'bg-violet-500/20 ring-1 ring-violet-400/40' : ''
              }`}
              style={{ top: pos * row, height: row - 6 }}
            >
              <span className="w-5 text-center text-sm font-bold text-slate-500">{pos + 1}</span>
              <div className="relative">
                <Avatar emoji={p.avatar} size="sm" dim={!p.connected} />
                {f && (
                  <span className="absolute -right-1.5 -top-1.5 grid h-5 w-5 animate-pop place-items-center rounded-full bg-emerald-500 text-[10px] font-black text-white ring-2 ring-slate-900">
                    {f.rank}
                  </span>
                )}
              </div>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{p.pseudo}</span>
              <span className="w-12 text-right text-xs font-bold">
                {f ? (
                  <span className="text-emerald-400">+{f.points}</span>
                ) : passed ? (
                  <span className="text-slate-500" title="A passé">
                    ⏭
                  </span>
                ) : thinking ? (
                  <span className="animate-pulse text-slate-500">…</span>
                ) : null}
              </span>
              <span className="w-14 text-right font-black tabular-nums">{p.score}</span>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
