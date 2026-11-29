import { isValidAvatar, type Profile } from '@shared/types';
import { randomAvatar } from './avatars';

// Pseudo + avatar : localStorage (préremplis à la prochaine visite)
//   + une copie en sessionStorage pour que chaque onglet garde son propre profil.
// playerId : sessionStorage → propre à chaque onglet, mais conservé quand on rafraîchit.
// Ça permet la reconnexion après un F5, et de tester à plusieurs dans le même navigateur.
const LS_KEY = 'quiz:profile';
const SS_PROFILE = 'quiz:profile';
const SS_ID = 'quiz:playerId';
const SS_CONFIRMED = 'quiz:confirmed';

export function loadProfile(): Profile {
  let playerId = sessionStorage.getItem(SS_ID);
  if (!playerId) {
    playerId = crypto.randomUUID();
    sessionStorage.setItem(SS_ID, playerId);
  }
  let saved: Partial<Profile> = {};
  try {
    saved = JSON.parse(sessionStorage.getItem(SS_PROFILE) ?? localStorage.getItem(LS_KEY) ?? '{}');
  } catch {
    /* profil corrompu : on repart de zéro */
  }
  return {
    playerId,
    pseudo: typeof saved.pseudo === 'string' ? saved.pseudo : '',
    avatar: isValidAvatar(saved.avatar) ? saved.avatar : randomAvatar(),
  };
}

export function saveProfile(p: Profile) {
  const json = JSON.stringify({ pseudo: p.pseudo, avatar: p.avatar });
  localStorage.setItem(LS_KEY, json);
  sessionStorage.setItem(SS_PROFILE, json);
}

/** Le joueur a validé son profil dans cet onglet → reconnexion auto au rafraîchissement. */
export const isConfirmed = () => sessionStorage.getItem(SS_CONFIRMED) === '1';
export const setConfirmed = (v: boolean) =>
  v ? sessionStorage.setItem(SS_CONFIRMED, '1') : sessionStorage.removeItem(SS_CONFIRMED);
