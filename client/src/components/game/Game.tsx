import type { GameView, PublicPlayer, RoomState } from '@shared/types';
import { useEffect, useMemo, useRef } from 'react';
import { useRemaining } from '../../hooks/useRemaining';
import { play } from '../../lib/sounds';
import { socket } from '../../lib/socket';
import { Avatar } from '../Avatar';
import { AnswerInput } from './AnswerInput';
import { BlindTestPlayer } from './BlindTestPlayer';
import { SoundControls } from '../SoundControls';
import { Podium } from './Podium';
import { QuestionImage } from './QuestionImage';
import { mediaUrl } from '../../lib/media';
import { Ranking } from './Ranking';
import { Timer } from './Timer';

const DIFFICULTY_LABEL = { facile: 'Facile', moyen: 'Moyen', difficile: 'Difficile' } as const;

interface Props {
  state: RoomState;
  game: GameView;
  me: string;
  onLeave: () => void;
}

export function Game({ state, game, me, onLeave }: Props) {
  const isHost = state.hostId === me;
  const mine = game.found.find((f) => f.playerId === me);
  const questionKey = `${game.index}`;
  useGameSounds(game, me);
  const gains = useLeaderboardGains(game, state.players);

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col px-4 pb-10 pt-4 sm:pt-8">
      <header className="mb-4 flex items-center justify-between gap-3 text-sm text-slate-400">
        <span className="font-mono">
          Salon <span className="font-bold text-fuchsia-400">{state.code}</span>
        </span>
        {game.phase !== 'ended' && (
          <span className="rounded-full bg-white/5 px-3 py-1 font-semibold text-slate-200">
            Question {game.index}/{game.total}
          </span>
        )}
        <div className="flex items-center gap-1">
          {isHost && game.phase !== 'ended' && (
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

      {/* Toujours au même endroit pour que l'extrait continue entre compte à rebours, question et révélation. */}
      {game.question?.category === 'blindtest' && (
        <div className="mb-4">
          <BlindTestPlayer
            key={game.index}
            audio={game.question.audio}
            phase={game.phase}
            phaseStartedAt={game.phaseStartedAt}
          />
        </div>
      )}

      {game.phase === 'countdown' && <Countdown game={game} />}

      {(game.phase === 'question' || game.phase === 'reveal') && game.question && (
        <section className="flex flex-1 flex-col gap-5">
          <div className="flex items-center gap-4">
            {game.phase === 'question' ? (
              <Timer startedAt={game.phaseStartedAt} endsAt={game.phaseEndsAt} />
            ) : (
              <div className="grid h-24 w-24 shrink-0 place-items-center rounded-full bg-white/5 text-4xl sm:h-28 sm:w-28">
                {mine ? '🎉' : '⏰'}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-semibold text-violet-300">
                {game.question.themeEmoji} {game.question.themeLabel}
                {game.question.difficulty && (
                  <span className="ml-2 text-slate-500">· {DIFFICULTY_LABEL[game.question.difficulty]}</span>
                )}
              </p>
              <h1 className="mt-1 text-2xl font-bold leading-snug sm:text-3xl">{game.question.prompt}</h1>
            </div>
          </div>

          <QuestionImage
            question={game.question}
            phase={game.phase}
            phaseStartedAt={game.phaseStartedAt}
            phaseEndsAt={game.phaseEndsAt}
          />

          {game.phase === 'question' ? (
            <AnswerInput mine={mine} questionKey={questionKey} />
          ) : (
            <div className="animate-pop rounded-2xl border border-emerald-400/50 bg-emerald-500/10 p-5 text-center">
              <p className="text-sm uppercase tracking-wider text-emerald-300/80">La réponse était</p>
              <div className="mt-2 flex items-center justify-center gap-4">
                {game.answer?.image && (
                  <img src={mediaUrl(game.answer.image)} alt="" className="h-20 w-20 rounded-lg shadow-lg sm:h-24 sm:w-24" />
                )}
                <div className={game.answer?.image ? 'text-left' : ''}>
                  <p className="text-3xl font-black text-emerald-300 sm:text-4xl">{game.answer?.text}</p>
                  {game.answer?.detail && <p className="mt-1 text-lg font-semibold text-emerald-100/90">{game.answer.detail}</p>}
                </div>
              </div>
              <p className={`mt-3 font-semibold ${mine ? 'text-emerald-200' : 'text-slate-400'}`}>
                {mine
                  ? `✅ Tu as trouvé : +${mine.points} pts (${mine.rank === 1 ? '1er' : `${mine.rank}e`})`
                  : 'Pas trouvé cette fois 😅'}
              </p>
            </div>
          )}

          <PlayersStatus players={state.players} game={game} me={me} />
        </section>
      )}

      {game.phase === 'leaderboard' && (
        <section className="card animate-fade-up">
          <h1 className="mb-4 text-center text-2xl font-black">
            📊 Classement après {game.index} questions
          </h1>
          <Ranking players={state.players} me={me} gains={gains} />
        </section>
      )}

      {game.phase === 'ended' && (
        <section className="card animate-fade-up">
          <h1 className="mb-1 text-center text-3xl font-black">🏆 Classement final</h1>
          <p className="text-center text-slate-400">
            {game.total} question{game.total > 1 ? 's' : ''}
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
              <p className="self-center text-center text-sm text-slate-400 sm:flex-[2]">
                Le maître du salon peut relancer une partie…
              </p>
            )}
          </div>
        </section>
      )}
    </main>
  );
}

/** Écran « Question 4 » avec un 3, 2, 1 avant chaque question. */
function Countdown({ game }: { game: GameView }) {
  const remaining = useRemaining(game.phaseEndsAt);
  // Préchargement de l'image pour qu'elle s'affiche chez tout le monde dès le top départ.
  const image = game.question?.image;
  useEffect(() => {
    if (image) new Image().src = mediaUrl(image);
  }, [image]);
  const n = Math.max(1, Math.ceil(remaining / 1000));
  const last = useRef(0);
  useEffect(() => {
    if (n !== last.current && remaining > 0) {
      last.current = n;
      play('tick');
    }
  }, [n, remaining]);

  return (
    <section className="flex flex-1 flex-col items-center justify-center gap-4 py-16 text-center">
      <p className="text-lg font-semibold text-slate-400">
        Question {game.index} / {game.total}
      </p>
      {game.question && (
        <p className="rounded-full bg-violet-500/20 px-4 py-1.5 font-semibold text-violet-200">
          {game.question.themeEmoji} {game.question.themeLabel}
        </p>
      )}
      <p key={n} className="animate-pop text-8xl font-black text-fuchsia-400">
        {n}
      </p>
    </section>
  );
}

/** Qui a déjà trouvé (sans voir sa réponse) : avatars avec ✅ et ordre d'arrivée. */
function PlayersStatus({ players, game, me }: { players: PublicPlayer[]; game: GameView; me: string }) {
  return (
    <div className="mt-auto flex flex-wrap justify-center gap-3 pt-4">
      {players.map((p) => {
        const f = game.found.find((x) => x.playerId === p.id);
        return (
          <div key={p.id} className="flex w-16 flex-col items-center gap-1 text-center">
            <div className="relative">
              <Avatar emoji={p.avatar} size="sm" dim={!p.connected} />
              {f && (
                <span className="absolute -right-2 -top-2 grid h-6 w-6 animate-pop place-items-center rounded-full bg-emerald-500 text-xs font-black text-white ring-2 ring-[#0b0b1a]">
                  {f.rank}
                </span>
              )}
            </div>
            <span className={`w-full truncate text-xs ${p.id === me ? 'font-bold text-violet-300' : 'text-slate-400'}`}>
              {p.pseudo}
            </span>
            {game.phase === 'reveal' && (
              <span className={`text-xs font-bold ${f ? 'text-emerald-400' : 'text-slate-600'}`}>
                {f ? `+${f.points}` : '0'}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Sons liés aux changements de phase et aux joueurs qui trouvent. */
function useGameSounds(game: GameView, me: string) {
  const prev = useRef<{ phase: string; index: number; found: number } | null>(null);
  useEffect(() => {
    const p = prev.current;
    const samePhase = p && p.phase === game.phase && p.index === game.index;
    if (!samePhase) {
      if (game.phase === 'question') play('go');
      if (game.phase === 'reveal' && !game.found.some((f) => f.playerId === me)) play('reveal');
      if (game.phase === 'ended' && p) play('end');
    } else if (game.found.length > p.found) {
      const newest = game.found[game.found.length - 1];
      if (newest.playerId !== me) play('found');
    }
    prev.current = { phase: game.phase, index: game.index, found: game.found.length };
  }, [game, me]);
}

/** Points gagnés depuis le classement intermédiaire précédent. */
function useLeaderboardGains(game: GameView, players: PublicPlayer[]) {
  const base = useRef<Record<string, number>>({});
  const gains = useMemo(() => {
    if (game.phase !== 'leaderboard') return {};
    return Object.fromEntries(players.map((p) => [p.id, p.score - (base.current[p.id] ?? 0)]));
    // On ne recalcule qu'à l'entrée dans la phase de classement.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.phase, game.index]);

  useEffect(() => {
    if (game.phase === 'leaderboard') {
      base.current = Object.fromEntries(players.map((p) => [p.id, p.score]));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.phase, game.index]);

  return gains;
}
