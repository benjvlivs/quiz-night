import { CODE_ALPHABET, CODE_LENGTH, GAME_KINDS, gameKindMeta, type GameKind, type Profile } from '@shared/types';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GAME_STYLE, Logo } from '../components/Decor';
import { ProfileEditor } from '../components/ProfileEditor';
import { useConnected } from '../hooks/useConnected';
import { loadProfile, saveProfile, setConfirmed } from '../lib/profile';
import { socket } from '../lib/socket';

export function Home() {
  const navigate = useNavigate();
  const connected = useConnected();
  const [profile, setProfile] = useState<Profile>(loadProfile);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState<GameKind>(() => {
    const saved = localStorage.getItem('quiz:kind') as GameKind | null;
    return GAME_KINDS.some((k) => k.id === saved && k.ready) ? saved! : 'quiz';
  });
  const pickKind = (k: GameKind) => {
    setKind(k);
    localStorage.setItem('quiz:kind', k);
  };
  const meta = gameKindMeta(kind);

  const pseudoOk = profile.pseudo.trim().length > 0;

  const update = (p: Profile) => {
    setProfile(p);
    saveProfile(p);
  };

  const create = () => {
    setBusy(true);
    setError('');
    socket.emit('room:create', { profile: { ...profile, pseudo: profile.pseudo.trim() }, kind }, (res) => {
      setBusy(false);
      if (!res.ok) return setError(res.error);
      setConfirmed(true);
      navigate(`/salon/${res.code}`);
    });
  };

  const join = (e: React.FormEvent) => {
    e.preventDefault();
    setConfirmed(true);
    navigate(`/salon/${code}`);
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-5 px-4 py-8 sm:py-12">
      <header className="flex flex-col items-center text-center">
        <div className="relative">
          <div className="animate-float">
            <Logo size={84} />
          </div>
          <span className="absolute -left-10 top-2 animate-float text-2xl [animation-delay:-1s]">🎵</span>
          <span className="absolute -right-10 top-0 animate-float text-2xl [animation-delay:-3s]">✏️</span>
          <span className="absolute -right-6 bottom-0 animate-float text-xl [animation-delay:-2s]">🃏</span>
        </div>
        <h1 className="mt-3 text-5xl font-bold sm:text-6xl">
          <span className="bg-gradient-to-r from-[#ff7ab6] via-[#ffb36b] to-[#fde047] bg-clip-text text-transparent">Jeux</span>{' '}
          <span className="text-white">entre potes</span>
        </h1>
        <p className="mt-2 text-lg text-slate-300">Quiz, blind test, dessin et cartes — en direct, avec ta bande 🎉</p>
      </header>

      <Step n={1} title="Ton profil">
        <ProfileEditor profile={profile} onChange={update} />
      </Step>

      <Step n={2} title="Choisis un jeu">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" role="tablist">
          {GAME_KINDS.map((k) => {
            const on = kind === k.id;
            return (
              <button
                key={k.id}
                role="tab"
                aria-selected={on}
                disabled={!k.ready}
                onClick={() => pickKind(k.id)}
                className={`group relative flex flex-col items-center gap-1 overflow-hidden rounded-3xl bg-gradient-to-br p-4 text-center text-white transition duration-150 disabled:cursor-not-allowed disabled:opacity-40 ${
                  GAME_STYLE[k.id].gradient
                } ${on ? 'scale-[1.03] ring-4 ring-amber-300 shadow-xl' : 'opacity-75 saturate-[0.7] hover:opacity-100 hover:saturate-100'}`}
                style={{ boxShadow: on ? '0 5px 0 0 rgb(0 0 0 / 0.3)' : undefined }}
              >
                <span className="text-4xl drop-shadow transition group-hover:scale-110">{k.emoji}</span>
                <span className="font-display text-lg font-semibold">{k.label}</span>
                <span className="text-[11px] font-semibold text-white/80">{GAME_STYLE[k.id].players}</span>
                {on && <span className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-amber-300 text-xs text-slate-900">✓</span>}
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-center text-slate-300">{meta.description}</p>
      </Step>

      <Step n={3} title="C’est parti !">
        <div className="grid gap-3 sm:grid-cols-[1.2fr_1fr]">
          <button className="btn-primary py-4 text-lg" disabled={!pseudoOk || !connected || busy} onClick={create}>
            ✨ Créer un salon {meta.emoji}
          </button>
          <form onSubmit={join} className="flex gap-2">
            <input
              className="input min-w-0 text-center font-display font-semibold uppercase tracking-[0.3em]"
              placeholder="CODE"
              aria-label="Code du salon"
              value={code}
              maxLength={CODE_LENGTH}
              onChange={(e) =>
                setCode(
                  e.target.value
                    .toUpperCase()
                    .split('')
                    .filter((c) => CODE_ALPHABET.includes(c))
                    .join(''),
                )
              }
            />
            <button className="btn-secondary" disabled={!pseudoOk || code.length !== CODE_LENGTH}>
              Go
            </button>
          </form>
        </div>
        {!pseudoOk && <p className="mt-2 text-sm text-amber-200/80">Choisis d’abord un pseudo 👆</p>}
        {error && <p className="mt-2 text-sm text-rose-300">{error}</p>}
      </Step>

      <footer className="mt-2 text-center text-xs text-slate-500">
        Avatars : DiceBear — « Adventurer » et « Lorelei » de Lisa Wischofsky, « Big Smile » d’Ashley Seo, « Fun Emoji » de Davis
        Uche (CC BY 4.0 / CC0), « Bottts » de Pablo Stanley.
      </footer>
    </main>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="card animate-fade-up">
      <h2 className="mb-4 flex items-center gap-2 text-xl font-semibold">
        <span className="grid h-8 w-8 place-items-center rounded-full bg-amber-300 font-display text-base font-bold text-slate-900">{n}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}
