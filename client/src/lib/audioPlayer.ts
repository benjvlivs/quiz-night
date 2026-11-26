// Un seul lecteur audio pour toute la partie.
// Les navigateurs mobiles (Safari iOS notamment) n'autorisent la lecture sans clic que sur un
// lecteur déjà « déverrouillé » par un geste de l'utilisateur : on le déverrouille au premier
// clic/touche (ex. « Rejoindre »), puis on change simplement de morceau à chaque question.
import { effectiveVolume, onSoundSettings } from './sounds';

const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';

export const player = new Audio();
player.preload = 'auto';
player.volume = effectiveVolume();
onSoundSettings(() => (player.volume = effectiveVolume()));

let unlocked = false;
function unlock() {
  if (unlocked) return;
  // Ne pas interrompre un extrait déjà chargé.
  if (player.src && player.src !== SILENCE) {
    unlocked = true;
    return;
  }
  player.src = SILENCE;
  player.play().then(
    () => {
      unlocked = true;
      player.pause();
    },
    () => {
      /* on réessaiera au prochain geste */
    },
  );
}
for (const evt of ['pointerdown', 'keydown', 'touchend'] as const) {
  window.addEventListener(evt, unlock, { capture: true });
}
