import type { FoundEntry } from '@shared/types';
import { useEffect, useRef, useState } from 'react';
import { play } from '../../lib/sounds';
import { socket } from '../../lib/socket';

/** Champ de réponse : essais illimités, rouge si faux, vert et verrouillé si juste. */
interface Props {
  mine: FoundEntry | undefined;
  passed: boolean;
  questionKey: string;
  /** « vraifaux » : deux boutons, un seul essai. */
  mode?: 'text' | 'vraifaux';
}

export function AnswerInput({ mine, passed, questionKey, mode = 'text' }: Props) {
  const [text, setText] = useState('');
  const [wrong, setWrong] = useState<string | null>(null);
  const [shaking, setShaking] = useState(false);
  const [pending, setPending] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  // Nouvelle question : on vide le champ et on met le focus dessus.
  useEffect(() => {
    setText('');
    setWrong(null);
    input.current?.focus();
  }, [questionKey]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const guess = text.trim();
    if (!guess || pending || mine) return;
    setPending(true);
    input.current?.focus();
    socket.emit('game:answer', guess, (res) => {
      setPending(false);
      input.current?.focus();
      if (!res.ok) return setWrong(`!${res.error}`);
      if (res.correct) {
        play('correct');
        return;
      }
      play('wrong');
      setWrong(guess);
      // Relance l'animation sans recréer le champ (qui perdrait le focus).
      setShaking(false);
      requestAnimationFrame(() => setShaking(true));
      setText('');
      input.current?.focus();
    });
  };

  if (mode === 'vraifaux' && !mine && !passed) {
    const choose = (choice: 'Vrai' | 'Faux') => {
      if (pending) return;
      setPending(true);
      socket.emit('game:answer', choice, (res) => {
        setPending(false);
        if (res.ok) play(res.correct ? 'correct' : 'wrong');
      });
    };
    return (
      <div className="grid grid-cols-2 gap-3">
        <button className="btn bg-emerald-600 py-6 text-2xl text-white hover:bg-emerald-500" disabled={pending} onClick={() => choose('Vrai')}>
          ✅ Vrai
        </button>
        <button className="btn bg-rose-600 py-6 text-2xl text-white hover:bg-rose-500" disabled={pending} onClick={() => choose('Faux')}>
          ❌ Faux
        </button>
      </div>
    );
  }

  if (passed && mode === 'vraifaux') {
    return (
      <div className="animate-shake rounded-2xl border-2 border-rose-500/70 bg-rose-500/15 px-5 py-4 text-center text-xl font-bold text-rose-300">
        ❌ Raté ! On attend les autres…
      </div>
    );
  }

  if (passed) {
    return (
      <div className="rounded-2xl border border-white/10 bg-white/5 px-5 py-4 text-center text-lg font-semibold text-slate-400">
        ⏭ Tu as passé : on attend les autres…
      </div>
    );
  }

  if (mine) {
    return (
      <div className="animate-pop rounded-2xl border-2 border-emerald-400 bg-emerald-500/20 px-5 py-4 text-center text-xl font-bold text-emerald-300">
        ✅ Trouvé ! +{mine.points} pts
        <span className="ml-2 text-base font-medium text-emerald-200/80">
          ({mine.rank === 1 ? '1er' : `${mine.rank}e`})
        </span>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <div className={`flex gap-2 ${shaking ? 'animate-shake' : ''}`} onAnimationEnd={() => setShaking(false)}>
        <input
          ref={input}
          className={`input text-xl ${wrong && !text ? 'border-rose-500 ring-2 ring-rose-500/30' : ''}`}
          placeholder="Ta réponse…"
          value={text}
          maxLength={100}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="send"
          onChange={(e) => setText(e.target.value)}
        />
        <button
          className="btn-primary px-6"
          disabled={!text.trim() || pending}
          // Garde le focus dans le champ quand on clique sur OK.
          onMouseDown={(e) => e.preventDefault()}
        >
          OK
        </button>
        <button
          type="button"
          className="btn-secondary px-4"
          title="Passer cette question (elle s'arrête quand tout le monde a trouvé ou passé)"
          onClick={() => socket.emit('game:pass')}
          aria-label="Passer"
        >
          <span className="hidden sm:inline">Passer</span>
          <span className="sm:hidden">⏭</span>
        </button>
      </div>
      <p className="h-5 text-sm text-rose-400">
        {wrong?.startsWith('!') ? wrong.slice(1) : wrong ? `❌ « ${wrong} » : raté, réessaie !` : ''}
      </p>
    </form>
  );
}
