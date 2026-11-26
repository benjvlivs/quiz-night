// Petits sons générés avec la Web Audio API : aucun fichier à charger.

type SoundName = 'tick' | 'go' | 'correct' | 'wrong' | 'found' | 'reveal' | 'end';

const LS_KEY = 'quiz:sound';
let settings = { volume: 0.6, muted: false };
try {
  settings = { ...settings, ...JSON.parse(localStorage.getItem(LS_KEY) ?? '{}') };
} catch {
  /* valeurs par défaut */
}

const listeners = new Set<() => void>();
export const getSoundSettings = () => settings;
export function setSoundSettings(patch: Partial<typeof settings>) {
  settings = { ...settings, ...patch };
  localStorage.setItem(LS_KEY, JSON.stringify(settings));
  listeners.forEach((l) => l());
}
export function onSoundSettings(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}
/** Volume effectif (0 si muet), aussi utilisé pour les extraits du blind test. */
export const effectiveVolume = () => (settings.muted ? 0 : settings.volume);

let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}
// Les navigateurs exigent une interaction avant de jouer du son : on « déverrouille » au premier clic.
window.addEventListener('pointerdown', () => audio(), { once: true });
window.addEventListener('keydown', () => audio(), { once: true });

function tone(freq: number, start: number, duration: number, type: OscillatorType = 'sine', gain = 0.3) {
  const ac = audio();
  const vol = effectiveVolume();
  if (!ac || vol === 0) return;
  const t = ac.currentTime + start;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain * vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(g).connect(ac.destination);
  osc.start(t);
  osc.stop(t + duration + 0.05);
}

export function play(name: SoundName) {
  switch (name) {
    case 'tick':
      return tone(880, 0, 0.08, 'square', 0.12);
    case 'go':
      return tone(1320, 0, 0.25, 'triangle', 0.3);
    case 'correct':
      tone(660, 0, 0.12, 'triangle');
      tone(880, 0.1, 0.12, 'triangle');
      return tone(1320, 0.2, 0.3, 'triangle');
    case 'wrong':
      return tone(160, 0, 0.25, 'sawtooth', 0.15);
    case 'found':
      return tone(1046, 0, 0.1, 'sine', 0.12);
    case 'reveal':
      tone(523, 0, 0.15, 'sine', 0.2);
      return tone(392, 0.12, 0.3, 'sine', 0.2);
    case 'end':
      [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.15, 0.4, 'triangle', 0.25));
      return;
  }
}
