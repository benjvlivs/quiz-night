import { gameKindMeta, MIN_PLAYERS, type GameSettings, type RoomState } from '@shared/types';
import { useState } from 'react';
import { socket } from '../lib/socket';
import { Avatar } from './Avatar';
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
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-slate-400">
            {gameKindMeta(state.kind).emoji} {gameKindMeta(state.kind).label} · Code du salon
          </p>
          <button
            onClick={() => copy('code')}
            className="font-mono text-5xl font-black tracking-[0.2em] text-fuchsia-400 transition hover:text-fuchsia-300"
            title="Copier le code"
          >
            {state.code}
          </button>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn-secondary" onClick={() => copy('link')}>
            {copied === 'link' ? '✅ Lien copié' : copied === 'code' ? '✅ Code copié' : '🔗 Copier le lien'}
          </button>
          <button className="btn-secondary" onClick={onLeave}>
            Quitter
          </button>
          <SoundControls />
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <section className="card">
          <h2 className="mb-4 flex items-baseline justify-between text-lg font-bold">
            Joueurs
            <span className="text-sm font-medium text-slate-400">
              {state.players.length}/{gameKindMeta(state.kind).maxPlayers}
            </span>
          </h2>
          <ul className="space-y-2">
            {state.players.map((p) => (
              <li
                key={p.id}
                className={`flex animate-pop items-center gap-3 rounded-xl p-2 ${
                  p.id === me ? 'bg-violet-500/15 ring-1 ring-violet-400/40' : 'bg-white/5'
                }`}
              >
                <Avatar emoji={p.avatar} size="sm" dim={!p.connected} />
                <span className={`flex-1 truncate font-semibold ${p.connected ? '' : 'text-slate-500'}`}>
                  {p.pseudo}
                  {p.id === me && <span className="ml-1 text-xs font-normal text-slate-400">(toi)</span>}
                </span>
                {!p.connected && <span className="text-xs text-amber-400">déconnecté…</span>}
                {p.isHost && <span title="Maître du salon">👑</span>}
                {isHost && p.id !== me && (
                  <button
                    className="rounded-lg px-2 text-slate-500 hover:bg-rose-500/20 hover:text-rose-300"
                    title="Retirer ce joueur"
                    onClick={() => socket.emit('room:kick', p.id)}
                  >
                    ✕
                  </button>
                )}
              </li>
            ))}
          </ul>
          {state.players.length < MIN_PLAYERS && (
            <p className="mt-4 text-sm text-slate-400">
              Envoie le code ou le lien à tes potes sur Discord pour qu’ils te rejoignent 🎧
            </p>
          )}
        </section>

        <section className="card">
          <h2 className="mb-4 text-lg font-bold">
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

      <footer className="sticky bottom-0 mt-6 bg-gradient-to-t from-[#0b0b1a] via-[#0b0b1a] to-transparent pb-4 pt-6 text-center">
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
