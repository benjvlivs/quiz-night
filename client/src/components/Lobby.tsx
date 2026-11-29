import { gameKindMeta, MIN_PLAYERS, type GameSettings, type RoomState } from '@shared/types';
import { useState } from 'react';
import { socket } from '../lib/socket';
import { Avatar } from './Avatar';
import { GAME_STYLE } from './Decor';
import { SettingsPanel } from './SettingsPanel';
import { SoundControls } from './SoundControls';
import { DrawSettingsPanel } from './draw/DrawSettingsPanel';
import { CardSettingsPanel } from './cards/CardSettingsPanel';

interface Props {
  state: RoomState;
  me: string;
  onLeave: () => void;
}

export function Lobby({ state, me, onLeave }: Props) {
  const isHost = state.hostId === me;
  const meta = gameKindMeta(state.kind);
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);
  const link = `${location.origin}/salon/${state.code}`;
  const connectedCount = state.players.filter((p) => p.connected).length;
  const { cultureThemes, blindtestGenres, lolModes = [] } = state.settings;
  const hasContent = state.kind === 'dessin' || state.kind === 'cartes' || cultureThemes.length + blindtestGenres.length + lolModes.length > 0;
  const canStart = connectedCount >= MIN_PLAYERS && hasContent;

  const copy = async (what: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(what === 'code' ? state.code : link);
      setCopied(what);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      /* presse-papiers indisponible (http hors localhost) */
    }
  };

  const changeSettings = (s: GameSettings) => {
    socket.emit('room:settings', s, (res) => !res.ok && setError(res.error));
  };

  const start = () => {
    setError('');
    setStarting(true);
    socket.emit('game:start', (res) => {
      setStarting(false);
      if (!res.ok) setError(res.error);
    });
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 sm:py-10">
      <header className={`relative mb-6 overflow-hidden rounded-3xl bg-gradient-to-br p-5 shadow-xl sm:p-6 ${GAME_STYLE[state.kind].gradient}`}>
        <span className="pointer-events-none absolute -right-6 -top-8 select-none text-[9rem] leading-none opacity-20">{meta.emoji}</span>
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-display text-lg font-semibold text-white/90">
              {meta.emoji} {meta.label}
            </p>
            <p className="mt-1 text-xs font-bold uppercase tracking-wider text-white/70">Code du salon</p>
            <button onClick={() => copy('code')} className="mt-1 flex gap-1.5" title="Copier le code">
              {state.code.split('').map((ch, i) => (
                <span
                  key={i}
                  className="grid h-12 w-10 place-items-center rounded-xl bg-white font-display text-3xl font-bold text-slate-900 shadow-[0_4px_0_0_rgba(0,0,0,0.25)] sm:h-14 sm:w-12 sm:text-4xl"
                >
                  {ch}
                </span>
              ))}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button className="btn bg-white/90 text-slate-900 hover:bg-white" onClick={() => copy('link')}>
              {copied === 'link' ? '✅ Lien copié' : copied === 'code' ? '✅ Code copié' : '🔗 Copier le lien'}
            </button>
            <button className="btn bg-black/25 text-white hover:bg-black/35" onClick={onLeave}>
              Quitter
            </button>
            <SoundControls />
          </div>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
        <section className="card">
          <h2 className="mb-4 flex items-baseline justify-between text-xl font-semibold">
            Joueurs
            <span className="text-sm font-semibold text-slate-400">
              {state.players.length}/{meta.maxPlayers}
            </span>
          </h2>
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-3">
            {state.players.map((p) => (
              <li
                key={p.id}
                className={`relative flex animate-pop flex-col items-center gap-1.5 rounded-2xl p-3 text-center ${
                  p.id === me ? 'bg-amber-300/15 ring-2 ring-amber-300/60' : 'bg-white/5'
                }`}
              >
                {p.isHost && (
                  <span className="absolute -top-2 left-1/2 -translate-x-1/2 text-xl drop-shadow" title="Maître du salon">
                    👑
                  </span>
                )}
                <Avatar emoji={p.avatar} size="lg" dim={!p.connected} />
                <span className={`w-full truncate text-sm font-bold ${p.connected ? '' : 'text-slate-500'}`}>{p.pseudo}</span>
                <span className="text-[11px] font-semibold text-slate-400">
                  {!p.connected ? '⏳ déconnecté' : p.id === me ? 'toi' : p.isHost ? 'maître du salon' : 'prêt'}
                </span>
                {isHost && p.id !== me && (
                  <button
                    className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full text-xs text-slate-500 hover:bg-rose-500/30 hover:text-white"
                    title="Retirer ce joueur"
                    onClick={() => socket.emit('room:kick', p.id)}
                  >
                    ✕
                  </button>
                )}
              </li>
            ))}
            {Array.from({ length: Math.max(0, Math.min(meta.maxPlayers, Math.max(3, state.players.length + 1)) - state.players.length) }, (_, i) => (
              <li
                key={`vide-${i}`}
                className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-white/10 p-3 text-center text-slate-500"
              >
                <span className="grid h-20 w-20 place-items-center rounded-3xl bg-white/5 text-3xl">＋</span>
                <span className="text-xs font-semibold">en attente…</span>
              </li>
            ))}
          </ul>
          {state.players.length < MIN_PLAYERS && (
            <p className="mt-4 rounded-2xl bg-white/5 p-3 text-center text-sm text-slate-300">
              Envoie le code ou le lien à tes potes sur Discord pour qu’ils te rejoignent 🎧
            </p>
          )}
        </section>

        <section className="card">
          <h2 className="mb-4 text-xl font-semibold">
            Configuration{' '}
            {!isHost && <span className="text-sm font-normal text-slate-400">(choisie par le maître du salon)</span>}
          </h2>
          {state.kind === 'cartes' ? (
            <CardSettingsPanel
              settings={state.cardSettings}
              editable={isHost}
              onChange={(s) => socket.emit('room:cardSettings', s, (res) => !res.ok && setError(res.error))}
            />
          ) : state.kind === 'dessin' ? (
            <DrawSettingsPanel
              settings={state.drawSettings}
              editable={isHost}
              onChange={(s) => socket.emit('room:drawSettings', s, (res) => !res.ok && setError(res.error))}
            />
          ) : (
            <SettingsPanel
              settings={state.settings}
              editable={isHost}
              onChange={changeSettings}
              musicOnly={state.kind === 'blindtest'}
            />
          )}
        </section>
      </div>

      <footer className="sticky bottom-0 mt-6 bg-gradient-to-t from-[#140f2e] via-[#140f2e]/95 to-transparent pb-4 pt-6 text-center">
        {error && <p className="mb-3 text-rose-400">{error}</p>}
        {isHost ? (
          <>
            <button className="btn-primary w-full max-w-sm py-4 text-xl" disabled={!canStart || starting} onClick={start}>
              {starting ? '⏳ Préparation…' : '🚀 Lancer la partie'}
            </button>
            {!canStart && (
              <p className="mt-2 text-sm text-slate-500">
                {connectedCount < MIN_PLAYERS
                  ? `En attente d’au moins ${MIN_PLAYERS} joueurs…`
                  : 'Coche au moins un thème, un genre musical ou un mini-jeu LoL.'}
              </p>
            )}
          </>
        ) : (
          <p className="text-slate-400">En attente du lancement par le maître du salon…</p>
        )}
      </footer>
    </main>
  );
}
