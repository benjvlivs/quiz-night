import type { GameView, RoomState } from '@shared/types';
import { useEffect, useRef } from 'react';
import { play } from '../../lib/sounds';
import { socket } from '../../lib/socket';
import { AnswerInput } from './AnswerInput';
import { BlindTestPlayer } from './BlindTestPlayer';
import { Avatar } from '../Avatar';
import { SoundControls } from '../SoundControls';
import { Podium } from './Podium';
import { QuestionImage } from './QuestionImage';
import { mediaUrl } from '../../lib/media';
import { Ranking } from './Ranking';
import { Scoreboard } from './Scoreboard';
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

  const passed = game.passed.includes(me);
  usePreloadNext(game);
  const playing = game.phase === 'question' || game.phase === 'reveal';

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col px-4 pb-10 pt-4 sm:pt-8">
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

      {playing && game.question && (
        <div className="grid flex-1 items-start gap-5 lg:grid-cols-[1fr_300px]">
          <section className="flex flex-col gap-5">
            {/* Toujours au même endroit pour que l'extrait continue entre question et révélation. */}
            {game.question.category === 'blindtest' && (
              <BlindTestPlayer key={game.index} audio={game.question.audio} phase={game.phase} phaseStartedAt={game.phaseStartedAt} />
            )}

            <div key={`q${game.index}`} className="flex animate-fade-up items-center gap-4">
              {game.phase === 'question' ? (
                <Timer startedAt={game.phaseStartedAt} endsAt={game.phaseEndsAt} />
              ) : (
                <FrozenTimer remainingMs={game.stoppedRemainingMs ?? 0} />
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
              <AnswerInput mine={mine} passed={passed} questionKey={questionKey} mode={game.question.answerMode} />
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
                    ? `✅ Tu as trouvé en ${(mine.timeMs / 1000).toFixed(1).replace('.', ',')} s : +${mine.points} pts (${mine.rank === 1 ? '1er' : `${mine.rank}e`})`
                    : passed
                      ? game.question.answerMode === 'vraifaux'
                        ? 'Raté pour cette fois ❌'
                        : 'Tu as passé cette question ⏭'
                      : 'Pas trouvé cette fois 😅'}
                </p>
              </div>
            )}

            {game.phase === 'reveal' && <PlayerAnswers players={state.players} game={game} me={me} />}
          </section>

          <Scoreboard players={state.players} game={game} me={me} />
        </div>
      )}

      {game.phase === 'ended' && (
        <section className="card mx-auto w-full max-w-3xl animate-fade-up">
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

/** À la révélation : ce que chaque joueur a tapé (bonne réponse, ou dernière tentative ratée). */
function PlayerAnswers({ players, game, me }: { players: RoomState['players']; game: GameView; me: string }) {
  return (
    <div className="animate-fade-up rounded-2xl border border-white/10 bg-white/5 p-3">
      <p className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-slate-500">Réponses des joueurs</p>
      <ul className="grid gap-1.5 sm:grid-cols-2">
        {players.map((p) => {
          const typed = game.playerAnswers?.find((a) => a.playerId === p.id);
          const passed = game.passed.includes(p.id);
          return (
            <li key={p.id} className="flex min-w-0 items-center gap-2 rounded-lg px-2 py-1">
              <Avatar emoji={p.avatar} size="sm" dim={!p.connected} />
              <span className={`shrink-0 text-sm font-semibold ${p.id === me ? 'text-violet-300' : ''}`}>{p.pseudo}</span>
              <span
                className={`min-w-0 truncate text-sm ${
                  typed ? (typed.correct ? 'font-semibold text-emerald-300' : 'text-rose-300 line-through') : 'italic text-slate-500'
                }`}
                title={typed?.text}
              >
                {typed ? `${typed.correct ? '✅' : '❌'} ${typed.text}` : passed ? '⏭ a passé' : '— pas de réponse'}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Timer arrêté à la révélation : le temps qu'il restait quand tout le monde a répondu. */
function FrozenTimer({ remainingMs }: { remainingMs: number }) {
  return (
    <div className="grid h-24 w-24 shrink-0 place-items-center rounded-full border-[9px] border-slate-600/60 sm:h-28 sm:w-28">
      <span className="text-3xl font-black tabular-nums text-slate-300 sm:text-4xl">{Math.ceil(remainingMs / 1000)}</span>
    </div>
  );
}

/** Précharge l'image (et l'extrait) de la question suivante pendant la révélation. */
function usePreloadNext(game: GameView) {
  const image = game.next?.image;
  const audio = game.next?.audio;
  useEffect(() => {
    if (image) new Image().src = mediaUrl(image);
  }, [image]);
  useEffect(() => {
    if (audio) fetch(mediaUrl(audio)).catch(() => {});
  }, [audio]);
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
