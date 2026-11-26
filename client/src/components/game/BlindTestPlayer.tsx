import type { GamePhase } from '@shared/types';
import { useEffect, useState } from 'react';
import { player } from '../../lib/audioPlayer';
import { serverNow } from '../../lib/clock';
import { SERVER_URL } from '../../lib/socket';

interface Props {
  /** Chemin de l'extrait (/media/audio/…), connu dès le compte à rebours pour le préchargement. */
  audio: string | undefined;
  phase: GamePhase;
  /** Début de la phase « question » en heure serveur : l'extrait démarre à ce moment-là chez tout le monde. */
  phaseStartedAt: number;
}

/**
 * Lecteur d'extrait du blind test. Précharge pendant le 3-2-1, démarre au top départ
 * (synchronisé sur l'horloge du serveur) et continue pendant la révélation.
 */
export function BlindTestPlayer({ audio, phase, phaseStartedAt }: Props) {
  const [blocked, setBlocked] = useState(false);
  const [playing, setPlaying] = useState(false);
  const src = audio ? `${SERVER_URL}${audio}` : null;

  // Chargement (préchargement) de l'extrait dans le lecteur unique.
  useEffect(() => {
    if (!src) return;
    const onPlaying = () => setPlaying(true);
    const onStop = () => setPlaying(false);
    player.addEventListener('playing', onPlaying);
    player.addEventListener('pause', onStop);
    player.addEventListener('ended', onStop);
    if (player.src !== src) {
      player.src = src;
      player.load();
    }
    return () => {
      player.removeEventListener('playing', onPlaying);
      player.removeEventListener('pause', onStop);
      player.removeEventListener('ended', onStop);
      if (player.src === src) player.pause();
    };
  }, [src]);

  // Démarrage synchronisé au début de la question (ou à la bonne position si on arrive en cours de route).
  const questionStart = phase === 'question' ? phaseStartedAt : null;
  useEffect(() => {
    if (!src || questionStart === null) return;
    const start = () => {
      if (player.src !== src) return;
      seekTo(questionStart);
      player.play().then(
        () => setBlocked(false),
        (err) => {
          if (err?.name === 'NotAllowedError') setBlocked(true); // lecture automatique refusée
        },
      );
    };
    const t = setTimeout(start, Math.max(0, questionStart - serverNow()));
    return () => clearTimeout(t);
  }, [questionStart, src]);

  // Relance manuelle quand le navigateur a bloqué la lecture automatique (ex. après un F5).
  const unblock = () => {
    if (questionStart !== null) seekTo(questionStart);
    void player.play().then(() => setBlocked(false));
  };

  if (blocked && phase !== 'countdown') {
    return (
      <button className="btn-primary mx-auto flex animate-pop py-4 text-lg" onClick={unblock}>
        🔊 Activer le son de l’extrait
      </button>
    );
  }

  return (
    <div className="flex h-16 items-end justify-center gap-1.5" aria-label={playing ? 'Extrait en cours' : 'Extrait en attente'}>
      {Array.from({ length: 12 }, (_, i) => (
        <span
          key={i}
          className={`w-2.5 rounded-full bg-gradient-to-t from-violet-500 to-fuchsia-400 ${playing ? 'animate-equalizer' : ''}`}
          style={{ height: playing ? undefined : '20%', animationDelay: `${(i * 137) % 600}ms` }}
        />
      ))}
    </div>
  );
}

/** Place la lecture à l'instant écoulé depuis le début de la question (joueur arrivé en retard). */
function seekTo(questionStart: number) {
  const offset = (serverNow() - questionStart) / 1000;
  if (offset > 0.25 && Number.isFinite(player.duration) && offset < player.duration) player.currentTime = offset;
  else if (offset <= 0.25 && player.currentTime > 0.5) player.currentTime = 0;
}
