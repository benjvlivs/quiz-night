/** Fond animé : trois grosses taches de couleur floues qui dérivent doucement. */
export function BackgroundBlobs() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden>
      <div className="absolute -left-32 -top-32 h-96 w-96 animate-blob rounded-full bg-fuchsia-500/20 blur-3xl" />
      <div className="absolute -right-24 top-1/3 h-80 w-80 animate-blob rounded-full bg-sky-400/15 blur-3xl [animation-delay:-6s]" />
      <div className="absolute -bottom-32 left-1/4 h-96 w-96 animate-blob rounded-full bg-amber-400/15 blur-3xl [animation-delay:-12s]" />
    </div>
  );
}

/** Logo « Jeux entre potes » : manette-bulle avec quatre pastilles (un par jeu). */
export function Logo({ size = 72 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 96 96" role="img" aria-label="Jeux entre potes">
      <defs>
        <linearGradient id="logo-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff5fa2" />
          <stop offset="1" stopColor="#ff9f43" />
        </linearGradient>
      </defs>
      <rect x="6" y="14" width="84" height="62" rx="26" fill="url(#logo-g)" />
      <path d="M30 74 L24 90 L44 76 Z" fill="#ff8a63" />
      <rect x="6" y="14" width="84" height="62" rx="26" fill="none" stroke="white" strokeOpacity="0.35" strokeWidth="3" />
      <circle cx="33" cy="45" r="9" fill="#fff" />
      <rect x="29.5" y="36" width="7" height="18" rx="3.5" fill="#ff5fa2" />
      <rect x="24" y="41.5" width="18" height="7" rx="3.5" fill="#ff5fa2" />
      <circle cx="60" cy="38" r="6" fill="#fde047" />
      <circle cx="72" cy="46" r="6" fill="#38bdf8" />
      <circle cx="60" cy="54" r="6" fill="#4ade80" />
      <circle cx="48" cy="46" r="6" fill="#a78bfa" />
    </svg>
  );
}

/** Dégradés et infos d'affichage propres à chaque jeu. */
export const GAME_STYLE: Record<string, { gradient: string; players: string }> = {
  quiz: { gradient: 'from-violet-500 to-indigo-600', players: '2 à 12 joueurs' },
  blindtest: { gradient: 'from-pink-500 to-rose-600', players: '2 à 12 joueurs' },
  dessin: { gradient: 'from-emerald-400 to-teal-600', players: '2 à 12 joueurs' },
  cartes: { gradient: 'from-amber-400 to-orange-600', players: '2 à 8 joueurs' },
};
