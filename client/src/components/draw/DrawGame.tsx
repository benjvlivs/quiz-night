import type { RoomState } from '@shared/types';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getDrawStore, subscribeDraw } from '../../lib/drawStore';
import { play } from '../../lib/sounds';
import { socket } from '../../lib/socket';
import { Avatar } from '../Avatar';
import { Podium } from '../game/Podium';
import { Ranking } from '../game/Ranking';
import { Timer } from '../game/Timer';
import { SoundControls } from '../SoundControls';
import { DrawCanvas } from './DrawCanvas';

export function DrawGame({ state, me, onLeave }: { state: RoomState; me: string; onLeave: () => void }) {
  const { view, chat, words, word } = useSyncExternalStore(subscribeDraw, getDrawStore);
  const isHost = state.hostId === me;
  useDrawSounds(me);

  if (!view) return <div className="grid min-h-screen place-items-center text-slate-400">Chargement de la partie…</div>;

  const drawer = state.players.find((p) => p.id === view.drawerId);
  const amDrawer = view.drawerId === me;
  const iFound = view.found.some((f) => f.playerId === me);

  if (view.phase === 'ended') {
    return (
      <main className="mx-auto max-w-3xl px-4 py-8">
        <section className="card animate-fade-up">
          <h1 className="mb-1 text-center text-3xl font-black">🏆 Classement final</h1>
          <p className="text-center text-slate-400">
            {view.totalRounds} manche{view.totalRounds > 1 ? 's' : ''} de dessin
          </p>
          <Podium players={state.players} me={me} />
          <div className="mt-6 border-t border-white/10 pt-5">
            <Ranking players={state.players} me={me} />
          </div>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <button className="btn-secondary sm:flex-1" onClick={onLeave}>
              Quitter le salon
            </button>
            {isHost ? (
              <button className="btn-primary text-lg sm:flex-[2]" onClick={() => socket.emit('game:replay')}>
                🔁 Rejouer
              </button>
            ) : (
              <p className="self-center text-center text-sm text-slate-400 sm:flex-[2]">Le maître du salon peut relancer une partie…</p>
            )}
          </div>
        </section>
      </main>
    );
  }

  const sorted = [...state.players].sort((a, b) => b.score - a.score);

  return (
    <main className="mx-auto flex min-h-screen max-w-7xl flex-col px-3 pb-6 pt-4">
      <header className="mb-3 flex items-center justify-between gap-3 text-sm text-slate-400">
        <span className="font-mono">
          ✏️ Salon <span className="font-bold text-fuchsia-400">{state.code}</span>
        </span>
        <span className="rounded-full bg-white/5 px-3 py-1 font-semibold text-slate-200">
          Manche {view.round}/{view.totalRounds}
        </span>
        <div className="flex items-center gap-1">
          {isHost && (
            <button
              className="rounded-lg px-2 py-1 hover:bg-rose-500/20 hover:text-rose-300"
              onClick={() => confirm('Arrêter la partie et afficher le classement ?') && socket.emit('game:stop')}
            >
              Arrêter
            </button>
          )}
          <SoundControls />
        </div>
      </header>

      <div className="grid flex-1 gap-3 lg:grid-cols-[220px_1fr_300px]">
        {/* Joueurs */}
        <aside className="card order-3 p-3 lg:order-1">
          <ul className="space-y-1.5">
            {sorted.map((p, i) => {
              const f = view.found.find((x) => x.playerId === p.id);
              const gain = view.turnPoints.find((x) => x.playerId === p.id)?.points;
              return (
                <li
                  key={p.id}
                  className={`flex items-center gap-2 rounded-xl px-2 py-1.5 ${p.id === me ? 'bg-violet-500/20 ring-1 ring-violet-400/40' : ''} ${
                    f ? 'bg-emerald-500/15' : ''
                  }`}
                >
                  <span className="w-4 text-xs font-bold text-slate-500">{i + 1}</span>
                  <Avatar emoji={p.avatar} size="sm" dim={!p.connected} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {p.pseudo} {p.id === view.drawerId && '✏️'}
                    </p>
                    <p className="text-xs tabular-nums text-slate-400">
                      {p.score} pts
                      {view.phase === 'turnEnd' && gain ? <span className="ml-1 text-emerald-400">+{gain}</span> : null}
                    </p>
                  </div>
                  {f && <span className="text-emerald-400">✅</span>}
                </li>
              );
            })}
          </ul>
        </aside>

        {/* Mot + canevas */}
        <section className="order-1 flex min-w-0 flex-col gap-3 lg:order-2">
          <div className="card flex items-center gap-4 p-3">
            {view.phase === 'drawing' ? (
              <div className="scale-75">
                <Timer startedAt={view.phaseStartedAt} endsAt={view.phaseEndsAt} />
              </div>
            ) : (
              <span className="grid h-16 w-16 place-items-center text-3xl">{view.phase === 'choosing' ? '🤔' : '🎨'}</span>
            )}
            <div className="min-w-0 flex-1 text-center">
              {view.phase === 'choosing' && (
                <p className="text-lg font-semibold text-slate-300">
                  {amDrawer ? 'Choisis le mot à dessiner 👇' : `${drawer?.pseudo ?? '…'} choisit un mot…`}
                </p>
              )}
              {view.phase === 'drawing' &&
                (amDrawer ? (
                  <p className="text-2xl font-black text-violet-200">
                    Tu dessines : <span className="text-fuchsia-300">{word}</span>
                  </p>
                ) : (
                  <>
                    <p className="font-mono text-2xl font-black tracking-wider text-slate-100 sm:text-3xl">{view.hint}</p>
                    <p className="text-xs text-slate-500">
                      {iFound ? '✅ Trouvé ! Tu peux discuter avec ceux qui ont trouvé.' : `${drawer?.pseudo} dessine`}
                    </p>
                  </>
                ))}
              {view.phase === 'turnEnd' && (
                <p className="text-xl font-semibold text-slate-300">
                  Le mot était <span className="text-2xl font-black text-emerald-300">{view.word}</span>
                </p>
              )}
            </div>
          </div>

          <div className="relative">
            <DrawCanvas canDraw={amDrawer && view.phase === 'drawing'} />
            {view.phase === 'choosing' && amDrawer && (
              <div className="absolute inset-0 grid place-items-center rounded-2xl bg-slate-950/80 p-4 backdrop-blur-sm">
                <div className="animate-pop text-center">
                  <p className="mb-4 text-lg font-bold">Choisis un mot</p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {words.map((w, i) => (
                      <button key={w} className="btn-primary text-lg" onClick={() => socket.emit('draw:choose', i)}>
                        {w}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
            {view.phase === 'turnEnd' && (
              <div className="absolute inset-x-0 bottom-0 animate-fade-up rounded-b-2xl bg-slate-950/85 p-4 text-center backdrop-blur-sm">
                <p className="text-lg">
                  Le mot était <span className="font-black text-emerald-300">{view.word}</span>
                </p>
                <p className="text-sm text-slate-400">
                  {view.found.length === 0
                    ? 'Personne n’a trouvé 😅'
                    : `${view.found.length} joueur${view.found.length > 1 ? 's ont' : ' a'} trouvé`}
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Propositions */}
        <Chat chat={chat} players={state.players} disabled={amDrawer && view.phase === 'drawing'} />
      </div>
    </main>
  );
}

function Chat({ chat, players, disabled }: { chat: ReturnType<typeof getDrawStore>['chat']; players: RoomState['players']; disabled: boolean }) {
  const [text, setText] = useState('');
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [chat]);

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || disabled) return;
    socket.emit('draw:guess', text);
    setText('');
    input.current?.focus();
  };

  return (
    <aside className="card order-2 flex h-80 flex-col p-3 lg:order-3 lg:h-auto lg:max-h-[calc(100vh-6rem)]">
      <div ref={list} className="flex-1 space-y-1 overflow-y-auto pr-1 text-sm">
        {chat.map((m) => {
          const p = players.find((x) => x.id === m.playerId);
          if (m.kind === 'system') return <p key={m.id} className="text-center text-xs italic text-slate-500">{m.text}</p>;
          if (m.kind === 'found') return <p key={m.id} className="rounded-lg bg-emerald-500/15 px-2 py-1 font-semibold text-emerald-300">✅ {m.text}</p>;
          if (m.kind === 'close') return <p key={m.id} className="rounded-lg bg-amber-500/15 px-2 py-1 font-semibold text-amber-300">🔥 {m.text}</p>;
          return (
            <p key={m.id} className="break-words">
              <span className="font-semibold text-violet-300">{p?.pseudo ?? '?'} :</span> {m.text}
            </p>
          );
        })}
      </div>
      <form onSubmit={send} className="mt-2 flex gap-2">
        <input
          ref={input}
          className="input py-2 text-base"
          placeholder={disabled ? 'Tu dessines…' : 'Ta proposition…'}
          value={text}
          disabled={disabled}
          maxLength={80}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="send"
          onChange={(e) => setText(e.target.value)}
        />
      </form>
    </aside>
  );
}

/** Sons : quelqu'un trouve, j'ai trouvé, fin de tour, mon tour de dessiner. */
function useDrawSounds(me: string) {
  const prev = useRef({ found: 0, phase: '', turn: 0 });
  const { view } = useSyncExternalStore(subscribeDraw, getDrawStore);
  useEffect(() => {
    if (!view) return;
    const p = prev.current;
    if (view.turn === p.turn && view.found.length > p.found) {
      const last = view.found[view.found.length - 1];
      play(last.playerId === me ? 'correct' : 'found');
    }
    if (view.phase !== p.phase || view.turn !== p.turn) {
      if (view.phase === 'turnEnd') play('reveal');
      if (view.phase === 'choosing' && view.drawerId === me) play('go');
      if (view.phase === 'ended' && p.phase) play('end');
    }
    prev.current = { found: view.found.length, phase: view.phase, turn: view.turn };
  }, [view, me]);
}
