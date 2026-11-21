import { CODE_ALPHABET, CODE_LENGTH, type Profile } from '@shared/types';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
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

  const pseudoOk = profile.pseudo.trim().length > 0;

  const update = (p: Profile) => {
    setProfile(p);
    saveProfile(p);
  };

  const create = () => {
    setBusy(true);
    setError('');
    socket.emit('room:create', { ...profile, pseudo: profile.pseudo.trim() }, (res) => {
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
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-6 px-4 py-10">
      <header className="text-center">
        <h1 className="bg-gradient-to-r from-violet-400 via-fuchsia-400 to-cyan-300 bg-clip-text text-5xl font-black tracking-tight text-transparent">
          Quiz entre potes
        </h1>
        <p className="mt-2 text-slate-400">Culture G, blind test et géo, en direct avec tes potes.</p>
      </header>

      <section className="card animate-fade-up">
        <ProfileEditor profile={profile} onChange={update} />
      </section>

      <section className="card grid gap-4 animate-fade-up sm:grid-cols-2">
        <button className="btn-primary text-lg" disabled={!pseudoOk || !connected || busy} onClick={create}>
          ✨ Créer un salon
        </button>
        <form onSubmit={join} className="flex gap-2">
          <input
            className="input min-w-0 text-center font-mono tracking-[0.3em] uppercase"
            placeholder="CODE"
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
        {!pseudoOk && <p className="text-sm text-slate-500 sm:col-span-2">Choisis d’abord un pseudo 👆</p>}
        {error && <p className="text-sm text-rose-400 sm:col-span-2">{error}</p>}
      </section>
    </main>
  );
}
