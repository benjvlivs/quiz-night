import { CARD_COLORS, canPlay, type Card, type CardColor, type RoomState } from '@shared/types';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useRemaining } from '../../hooks/useRemaining';
import { getCardView, subscribeCards } from '../../lib/cardStore';
import { play } from '../../lib/sounds';
import { socket } from '../../lib/socket';
import { Avatar } from '../Avatar';
import { Podium } from '../game/Podium';
import { Ranking } from '../game/Ranking';
import { SoundControls } from '../SoundControls';
import { CardBack, PlayingCard } from './PlayingCard';

export function CardGame({ state, me, onLeave }: { state: RoomState; me: string; onLeave: () => void }) {
  const view = useSyncExternalStore(subscribeCards, getCardView);
  const [pending, setPending] = useState<Card | null>(null); // joker en attente de couleur (et de cible)
  const isHost = state.hostId === me;
  useCardSounds(me);

  if (!view) return <div className="grid min-h-screen place-items-center text-slate-400">Distribution des cartes…</div>;

  const player = (id: string) => state.players.find((p) => p.id === id);
  const myTurn = view.phase === 'playing' && view.currentPlayerId === me;
  const mySeat = view.seats.find((s) => s.playerId === me);
  const others = orderedOthers(view.seats.map((s) => s.playerId), me).map((id) => view.seats.find((s) => s.playerId === id)!);
  const currentColor = CARD_COLORS.find((c) => c.id === view.currentColor)!;

  const playable = (c: Card) => myTurn && (!view.drawn || view.drawn.id === c.id) && canPlay(c, view.topCard, view.currentColor);
  const choose = (c: Card) => {
    if (!playable(c)) return;
    if (c.color === null) return setPending(c);
    socket.emit('cards:play', c.id, {});
  };

  if (view.phase === 'ended') {
    return (
      <main className="mx-auto max-w-3xl px-4 py-8">
        <section className="card animate-fade-up">
          <h1 className="mb-1 text-center text-3xl font-black">🏆 Classement final</h1>
          <p className="text-center text-slate-400">{view.log}</p>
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

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col px-3 pb-6 pt-4">
      <header className="mb-3 flex items-center justify-between gap-3 text-sm text-slate-400">
        <span className="font-mono">
          🃏 Salon <span className="font-bold text-fuchsia-400">{state.code}</span>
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

      {/* Adversaires */}
      <section className="flex flex-wrap justify-center gap-2">
        {others.map((s) => {
          const p = player(s.playerId);
          const turn = view.currentPlayerId === s.playerId && view.phase === 'playing';
          return (
            <div
              key={s.playerId}
              className={`flex min-w-28 flex-col items-center gap-1 rounded-2xl border px-3 py-2 transition ${
                turn ? 'border-amber-300 bg-amber-400/15 shadow-lg shadow-amber-400/20' : 'border-white/10 bg-white/5'
              }`}
            >
              <div className="flex items-center gap-2">
                <Avatar emoji={p?.avatar ?? '❔'} size="sm" dim={!p?.connected} />
                <div className="text-left">
                  <p className="max-w-24 truncate text-sm font-semibold">{p?.pseudo}</p>
                  <p className="text-xs text-slate-400">
                    {s.count} carte{s.count > 1 ? 's' : ''} · {p?.score ?? 0} pts
                  </p>
                </div>
              </div>
              <div className="flex -space-x-7">
                {Array.from({ length: Math.min(s.count, 10) }, (_, i) => (
                  <CardBack key={i} size="sm" />
                ))}
              </div>
              {s.declared && s.count <= 1 && <span className="text-xs font-bold text-fuchsia-300">💥 Boum !</span>}
              {s.exposed && (
                <button className="btn animate-pop bg-rose-600 px-3 py-1 text-sm text-white" onClick={() => socket.emit('cards:catch', s.playerId)}>
                  🫵 Attraper ! (+2)
                </button>
              )}
            </div>
          );
        })}
      </section>

      {/* Table */}
      <section className="my-4 flex flex-1 flex-col items-center justify-center gap-3">
        <div className="flex items-center gap-6 sm:gap-10">
          <div className="flex flex-col items-center gap-1">
            <CardBack size="lg" highlight={myTurn && !view.drawn} onClick={myTurn && !view.drawn ? () => socket.emit('cards:draw') : undefined} />
            <span className="text-xs text-slate-500">Pioche ({view.drawPile})</span>
          </div>
          <div className="flex flex-col items-center gap-1">
            <div key={view.topCard.id} className="animate-pop">
              <PlayingCard card={view.topCard} size="lg" />
            </div>
            <span className="flex items-center gap-1 text-xs font-semibold" style={{ color: currentColor.hex }}>
              <span className="inline-block h-3 w-3 rounded-full" style={{ background: currentColor.hex }} />
              {currentColor.emoji} {currentColor.label} · {view.direction === 1 ? '↻' : '↺'}
            </span>
          </div>
        </div>
        {view.phase === 'playing' && <TurnBar startedAt={view.turnStartedAt} endsAt={view.turnEndsAt} />}
        <p className="min-h-6 max-w-xl text-center text-sm text-slate-300">{view.log}</p>
        <p className={`text-lg font-bold ${myTurn ? 'text-amber-300' : 'text-slate-500'}`}>
          {view.phase === 'roundEnd'
            ? ''
            : myTurn
              ? view.drawn
                ? 'Tu peux poser la carte piochée ou la garder'
                : 'À toi de jouer !'
              : `Au tour de ${player(view.currentPlayerId)?.pseudo ?? '…'}`}
        </p>
      </section>

      {/* Ma main */}
      <section className={`rounded-3xl border p-3 transition ${myTurn ? 'border-amber-300/60 bg-amber-400/5' : 'border-white/10 bg-white/5'}`}>
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-sm text-slate-400">
            Ta main : {view.hand.length} carte{view.hand.length > 1 ? 's' : ''}
          </span>
          <div className="flex gap-2">
            {myTurn && view.drawn && (
              <button className="btn-secondary px-4 py-2" onClick={() => socket.emit('cards:keep')}>
                Garder et passer
              </button>
            )}
            {view.hand.length <= 2 && !mySeat?.declared && view.phase === 'playing' && (
              <button className="btn animate-pulse bg-gradient-to-r from-rose-500 to-orange-500 px-5 py-2 text-lg text-white" onClick={() => socket.emit('cards:boum')}>
                💥 Boum !
              </button>
            )}
            {mySeat?.declared && view.hand.length <= 2 && <span className="self-center text-sm font-bold text-fuchsia-300">💥 Boum crié !</span>}
          </div>
        </div>
        <div className="flex flex-wrap justify-center gap-1.5 pt-3 sm:gap-2">
          {sortHand(view.hand).map((c) => (
            <PlayingCard key={c.id} card={c} playable={playable(c)} dim={myTurn && !playable(c)} onClick={playable(c) ? () => choose(c) : undefined} />
          ))}
        </div>
      </section>

      {pending && (
        <WildPicker
          card={pending}
          targets={others.map((s) => ({ id: s.playerId, pseudo: player(s.playerId)?.pseudo ?? '?', count: s.count }))}
          onCancel={() => setPending(null)}
          onPick={(color, target) => {
            socket.emit('cards:play', pending.id, { color, target });
            setPending(null);
          }}
        />
      )}

      {view.phase === 'roundEnd' && (
        <div className="fixed inset-0 z-30 grid place-items-center bg-slate-950/80 p-4 backdrop-blur-sm">
          <div className="card w-full max-w-lg animate-pop text-center">
            <p className="text-4xl">🎉</p>
            <h2 className="mt-1 text-2xl font-black">
              {player(view.roundWinnerId ?? '')?.pseudo} remporte la manche {view.round} !
            </h2>
            <p className="mt-1 text-lg font-semibold text-emerald-300">+{view.roundPoints} points</p>
            <div className="mt-4 space-y-2 text-left">
              {view.revealedHands
                .filter((h) => h.cards.length > 0)
                .map((h) => (
                  <div key={h.playerId} className="flex items-center gap-2">
                    <span className="w-20 truncate text-sm text-slate-400">{player(h.playerId)?.pseudo}</span>
                    <div className="flex flex-wrap gap-1">
                      {h.cards.map((c) => (
                        <PlayingCard key={c.id} card={c} size="sm" />
                      ))}
                    </div>
                  </div>
                ))}
            </div>
            <p className="mt-4 text-sm text-slate-500">Manche suivante dans quelques secondes…</p>
          </div>
        </div>
      )}
    </main>
  );
}

/** Choix de la couleur après un joker (et du joueur avec qui échanger sa main pour l'Échange). */
function WildPicker(props: {
  card: Card;
  targets: { id: string; pseudo: string; count: number }[];
  onCancel: () => void;
  onPick: (color: CardColor, target?: string) => void;
}) {
  const { card, targets, onCancel, onPick } = props;
  const [target, setTarget] = useState<string | undefined>(card.value === 'echange' ? undefined : '');
  const needTarget = card.value === 'echange';
  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-slate-950/80 p-4 backdrop-blur-sm" onClick={onCancel}>
      <div className="card w-full max-w-md animate-pop" onClick={(e) => e.stopPropagation()}>
        {needTarget && (
          <>
            <h2 className="mb-3 text-center text-lg font-bold">🔀 Échanger ta main avec…</h2>
            <div className="mb-4 grid grid-cols-2 gap-2">
              {targets.map((t) => (
                <button
                  key={t.id}
                  className={`rounded-xl border px-3 py-2 text-left ${target === t.id ? 'border-violet-400 bg-violet-500/30' : 'border-white/10 bg-white/5'}`}
                  onClick={() => setTarget(t.id)}
                >
                  <span className="font-semibold">{t.pseudo}</span>
                  <span className="block text-xs text-slate-400">{t.count} cartes</span>
                </button>
              ))}
            </div>
          </>
        )}
        <h2 className="mb-3 text-center text-lg font-bold">Choisis la couleur</h2>
        <div className="grid grid-cols-2 gap-2">
          {CARD_COLORS.map((c) => (
            <button
              key={c.id}
              disabled={needTarget && !target}
              className="btn py-4 text-lg text-white disabled:opacity-30"
              style={{ background: c.hex }}
              onClick={() => onPick(c.id, target || undefined)}
            >
              {c.emoji} {c.label}
            </button>
          ))}
        </div>
        <button className="mt-3 w-full text-sm text-slate-400 hover:text-white" onClick={onCancel}>
          Annuler
        </button>
      </div>
    </div>
  );
}

function TurnBar({ startedAt, endsAt }: { startedAt: number; endsAt: number }) {
  const remaining = useRemaining(endsAt);
  const ratio = Math.max(0, Math.min(1, remaining / Math.max(1, endsAt - startedAt)));
  return (
    <div className="h-1.5 w-56 overflow-hidden rounded-full bg-white/10">
      <div
        className={`h-full rounded-full transition-[width] duration-100 ${ratio > 0.3 ? 'bg-emerald-400' : 'bg-rose-500'}`}
        style={{ width: `${ratio * 100}%` }}
      />
    </div>
  );
}

/** Adversaires dans l'ordre du jeu, en commençant par celui qui joue après moi. */
function orderedOthers(seats: string[], me: string) {
  const i = seats.indexOf(me);
  return i < 0 ? seats : [...seats.slice(i + 1), ...seats.slice(0, i)];
}

const COLOR_ORDER = ['feu', 'eau', 'plante', 'eclair'];
const VALUE_ORDER = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '+2', 'saute', 'sens', 'joker', '+4', 'echange'];
function sortHand(hand: Card[]) {
  return [...hand].sort(
    (a, b) =>
      (a.color ? COLOR_ORDER.indexOf(a.color) : 9) - (b.color ? COLOR_ORDER.indexOf(b.color) : 9) ||
      VALUE_ORDER.indexOf(a.value) - VALUE_ORDER.indexOf(b.value),
  );
}

/** Sons : mon tour, carte posée, fin de manche. */
function useCardSounds(me: string) {
  const view = useSyncExternalStore(subscribeCards, getCardView);
  const prev = useRef<{ top: string; current: string; phase: string } | null>(null);
  useEffect(() => {
    if (!view) return;
    const p = prev.current;
    if (p) {
      if (view.topCard.id !== p.top) play('found');
      if (view.phase === 'playing' && view.currentPlayerId === me && p.current !== me) play('go');
      if (view.phase !== p.phase && view.phase !== 'playing') play(view.phase === 'ended' ? 'end' : 'reveal');
    }
    prev.current = { top: view.topCard.id, current: view.currentPlayerId, phase: view.phase };
  }, [view, me]);
}
