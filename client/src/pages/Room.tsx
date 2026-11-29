import type { GameView, Profile, RoomState } from '@shared/types';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CardGame } from '../components/cards/CardGame';
import { DrawGame } from '../components/draw/DrawGame';
import { Game } from '../components/game/Game';
import { Lobby } from '../components/Lobby';
import { ProfileEditor } from '../components/ProfileEditor';
import { isConfirmed, loadProfile, saveProfile, setConfirmed } from '../lib/profile';
import { socket } from '../lib/socket';

export function Room() {
  const code = (useParams().code ?? '').toUpperCase();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<Profile>(loadProfile);
  const [state, setState] = useState<RoomState | null>(null);
  const [game, setGame] = useState<GameView | null>(null);
  const [wantJoin, setWantJoin] = useState(() => isConfirmed() && loadProfile().pseudo.trim() !== '');
  const [error, setError] = useState('');

  const join = useCallback(() => {
    const p = loadProfile();
    socket.emit('room:join', { code, profile: p }, (res) => {
      if (res.ok) return setError('');
      // Pseudo pris, salon plein ou introuvable : on réaffiche le formulaire avec le message.
      setError(res.error);
      setState(null);
      setWantJoin(false);
      setConfirmed(false);
    });
  }, [code]);

  // Rejoint le salon, et le re-rejoint automatiquement après chaque reconnexion du socket.
  useEffect(() => {
    if (!wantJoin) return;
    if (socket.connected) join();
    socket.on('connect', join);
    return () => {
      socket.off('connect', join);
    };
  }, [wantJoin, join]);

  useEffect(() => {
    const onState = (s: RoomState) => setState(s);
    const onKicked = (reason: string) => {
      setConfirmed(false);
      setWantJoin(false);
      setState(null);
      setError(reason);
    };
    socket.on('room:state', onState);
    socket.on('room:kicked', onKicked);
    socket.on('game:state', setGame);
    return () => {
      socket.off('room:state', onState);
      socket.off('room:kicked', onKicked);
      socket.off('game:state', setGame);
    };
  }, []);

  const leave = () => {
    socket.emit('room:leave');
    setConfirmed(false);
    navigate('/');
  };

  if (!wantJoin) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-6 px-4 py-10">
        <h1 className="text-center text-3xl font-black">
          Rejoindre le salon <span className="font-mono text-fuchsia-400">{code}</span>
        </h1>
        <form
          className="card space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            const p = { ...profile, pseudo: profile.pseudo.trim() };
            saveProfile(p);
            setConfirmed(true);
            setError('');
            setWantJoin(true);
          }}
        >
          <ProfileEditor
            profile={profile}
            onChange={(p) => {
              setProfile(p);
              saveProfile(p);
            }}
          />
          {error && <p className="rounded-lg bg-rose-500/15 px-3 py-2 text-sm text-rose-300">{error}</p>}
          <div className="flex gap-3">
            <Link to="/" className="btn-secondary">
              Accueil
            </Link>
            <button className="btn-primary flex-1" disabled={!profile.pseudo.trim()}>
              Rejoindre
            </button>
          </div>
        </form>
      </main>
    );
  }

  if (!state) {
    return <div className="grid min-h-screen place-items-center text-slate-400">Connexion au salon…</div>;
  }

  return (
    <>
      {state.phase !== 'lobby' && state.kind === 'cartes' ? (
        <CardGame state={state} me={profile.playerId} onLeave={leave} />
      ) : state.phase !== 'lobby' && state.kind === 'dessin' ? (
        <DrawGame state={state} me={profile.playerId} onLeave={leave} />
      ) : state.phase !== 'lobby' && game ? (
        <Game state={state} game={game} me={profile.playerId} onLeave={leave} />
      ) : (
        <Lobby state={state} me={profile.playerId} onLeave={leave} />
      )}
    </>
  );
}
