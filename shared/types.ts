// Types et constantes partagés entre le client et le serveur.

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 12;
export const CODE_LENGTH = 5;
export const PSEUDO_MAX = 16;

// Lettres sans ambiguïté (pas de I, O, Q, L, 0, 1…)
export const CODE_ALPHABET = 'ABCDEFGHJKMNPRSTUVWXYZ';

export const AVATARS = [
  '🐶', '🐱', '🦊', '🐼', '🐨', '🐯', '🦁', '🐸', '🐵', '🐧',
  '🦄', '🐙', '🦖', '🐢', '🦉', '🐺', '🐷', '🐻', '🦈', '🐝',
  '👽', '🤖', '👻', '🎃', '🤡', '🐲', '🧙', '🧛', '🦸', '💀',
] as const;

/** Les jeux disponibles sur le site (un salon = un jeu). */
export const GAME_KINDS = [
  { id: 'quiz', label: 'Quiz', emoji: '🧠', description: 'Culture G, géographie, logique, LoL… et du blind test si tu veux.', maxPlayers: 12, ready: true },
  { id: 'blindtest', label: 'Blind test', emoji: '🎵', description: 'Que de la musique : trouve le titre ou l’artiste.', maxPlayers: 12, ready: true },
  { id: 'dessin', label: 'Dessin', emoji: '✏️', description: 'Un joueur dessine, les autres devinent le mot.', maxPlayers: 12, ready: true },
  { id: 'cartes', label: 'Boum !', emoji: '🃏', description: 'Jeu de cartes : vide ta main avant les autres.', maxPlayers: 8, ready: true },
] as const;
export type GameKind = (typeof GAME_KINDS)[number]['id'];
export const gameKindMeta = (kind: GameKind) => GAME_KINDS.find((k) => k.id === kind)!;

/** Styles d'avatars illustrés (DiceBear). Un avatar s'écrit « style:graine », ex. « adventurer:k3x9 ». */
export const AVATAR_STYLES = [
  { id: 'adventurer', label: 'Personnages' },
  { id: 'bigSmile', label: 'Sourires' },
  { id: 'funEmoji', label: 'Smileys' },
  { id: 'bottts', label: 'Robots' },
  { id: 'lorelei', label: 'Croquis' },
] as const;
export type AvatarStyle = (typeof AVATAR_STYLES)[number]['id'];

/** Avatar valide : « style:graine » (illustré) ou l'un des anciens emojis. */
export function isValidAvatar(v: unknown): v is string {
  if (typeof v !== 'string') return false;
  if ((AVATARS as readonly string[]).includes(v)) return true;
  const [style, seed] = v.split(':');
  return AVATAR_STYLES.some((s) => s.id === style) && /^[A-Za-z0-9]{1,24}$/.test(seed ?? '');
}

export const QUESTION_COUNTS = [10, 20, 30, 50, 100] as const;
export const TIMES_PER_QUESTION = [10, 15, 20, 30] as const;

export const DIFFICULTIES = [
  { id: 'facile', label: 'Facile' },
  { id: 'moyen', label: 'Moyen' },
  { id: 'difficile', label: 'Difficile' },
  { id: 'melange', label: 'Mélange' },
] as const;

export const CULTURE_THEMES = [
  { id: 'culture-generale', label: 'Culture générale', emoji: '🧠' },
  { id: 'geographie', label: 'Géographie', emoji: '🌍' },
  { id: 'histoire', label: 'Histoire', emoji: '🏛️' },
  { id: 'sciences', label: 'Sciences', emoji: '🔬' },
  { id: 'sport', label: 'Sport', emoji: '⚽' },
  { id: 'cinema-series', label: 'Cinéma / Séries', emoji: '🎬' },
  { id: 'jeux-video', label: 'Jeux vidéo', emoji: '🎮' },
  { id: 'musique', label: 'Musique', emoji: '🎵' },
  { id: 'belgique', label: 'Belgique', emoji: '🇧🇪' },
  { id: 'logique', label: 'Logique', emoji: '🧩' },
  { id: 'vrai-faux', label: 'Vrai ou faux', emoji: '⚖️' },
  { id: 'france', label: 'France', emoji: '🇫🇷' },
  { id: 'gastronomie', label: 'Gastronomie', emoji: '🍕' },
  { id: 'animaux', label: 'Animaux', emoji: '🐾' },
  { id: 'mangas', label: 'Mangas & animés', emoji: '🍥' },
] as const;

/**
 * Catégories du blind test : une famille musicale × une décennie (ou une catégorie bonus).
 * `label` est la décennie (ou le nom de la catégorie bonus).
 */
export const BLINDTEST_GENRES = [
  { id: 'rap-fr-90', family: 'rap-fr', familyLabel: 'Rap FR', emoji: '🎤', label: '90s' },
  { id: 'rap-fr-2000', family: 'rap-fr', familyLabel: 'Rap FR', emoji: '🎤', label: '2000s' },
  { id: 'rap-fr-2010', family: 'rap-fr', familyLabel: 'Rap FR', emoji: '🎤', label: '2010s' },
  { id: 'rap-fr-2020', family: 'rap-fr', familyLabel: 'Rap FR', emoji: '🎤', label: '2020s' },
  { id: 'rap-us-90', family: 'rap-us', familyLabel: 'Rap US', emoji: '🇺🇸', label: '90s' },
  { id: 'rap-us-2000', family: 'rap-us', familyLabel: 'Rap US', emoji: '🇺🇸', label: '2000s' },
  { id: 'rap-us-2010', family: 'rap-us', familyLabel: 'Rap US', emoji: '🇺🇸', label: '2010s' },
  { id: 'rap-us-2020', family: 'rap-us', familyLabel: 'Rap US', emoji: '🇺🇸', label: '2020s' },
  { id: 'pop-80', family: 'pop', familyLabel: 'Pop', emoji: '✨', label: '80s' },
  { id: 'pop-90', family: 'pop', familyLabel: 'Pop', emoji: '✨', label: '90s' },
  { id: 'pop-2000', family: 'pop', familyLabel: 'Pop', emoji: '✨', label: '2000s' },
  { id: 'pop-2010', family: 'pop', familyLabel: 'Pop', emoji: '✨', label: '2010s' },
  { id: 'pop-2020', family: 'pop', familyLabel: 'Pop', emoji: '✨', label: '2020s' },
  { id: 'rock-70', family: 'rock', familyLabel: 'Rock', emoji: '🎸', label: '60-70s' },
  { id: 'rock-80', family: 'rock', familyLabel: 'Rock', emoji: '🎸', label: '80s' },
  { id: 'rock-90', family: 'rock', familyLabel: 'Rock', emoji: '🎸', label: '90s' },
  { id: 'rock-2000', family: 'rock', familyLabel: 'Rock', emoji: '🎸', label: '2000s' },
  { id: 'variete-fr-70', family: 'variete-fr', familyLabel: 'Variété française', emoji: '🥖', label: '60-70s' },
  { id: 'variete-fr-80', family: 'variete-fr', familyLabel: 'Variété française', emoji: '🥖', label: '80s' },
  { id: 'variete-fr-90', family: 'variete-fr', familyLabel: 'Variété française', emoji: '🥖', label: '90s' },
  { id: 'variete-fr-2000', family: 'variete-fr', familyLabel: 'Variété française', emoji: '🥖', label: '2000s' },
  { id: 'variete-fr-2010', family: 'variete-fr', familyLabel: 'Variété française', emoji: '🥖', label: '2010s+' },
  { id: 'dance-90', family: 'dance', familyLabel: 'Dance / Électro', emoji: '🎧', label: '90s' },
  { id: 'dance-2000', family: 'dance', familyLabel: 'Dance / Électro', emoji: '🎧', label: '2000s' },
  { id: 'dance-2010', family: 'dance', familyLabel: 'Dance / Électro', emoji: '🎧', label: '2010s' },
  { id: 'rnb-90', family: 'rnb', familyLabel: 'R&B', emoji: '💜', label: '90s' },
  { id: 'rnb-2000', family: 'rnb', familyLabel: 'R&B', emoji: '💜', label: '2000s' },
  { id: 'rnb-2010', family: 'rnb', familyLabel: 'R&B', emoji: '💜', label: '2010s' },
  { id: 'disney', family: 'bonus', familyLabel: 'Bonus', emoji: '🏰', label: 'Disney' },
  { id: 'films', family: 'bonus', familyLabel: 'Bonus', emoji: '🎬', label: 'Musiques de films' },
  { id: 'latino', family: 'bonus', familyLabel: 'Bonus', emoji: '💃', label: 'Latino' },
  { id: 'kpop', family: 'bonus', familyLabel: 'Bonus', emoji: '🫰', label: 'K-pop' },
] as const;

/** Nom complet d'une catégorie, ex. « Rap FR 2000s ». */
export function blindtestGenreName(id: string): string {
  const g = BLINDTEST_GENRES.find((x) => x.id === id);
  if (!g) return id;
  return g.family === 'bonus' ? g.label : `${g.familyLabel} ${g.label}`;
}

export const LOL_MODES = [
  { id: 'lol-splash', label: 'Splash art flou', emoji: '🔍' },
  { id: 'lol-sort', label: 'Sort → champion', emoji: '✨' },
] as const;

export type Avatar = (typeof AVATARS)[number];
export type QuestionCount = (typeof QUESTION_COUNTS)[number];
export type TimePerQuestion = (typeof TIMES_PER_QUESTION)[number];
export type Difficulty = (typeof DIFFICULTIES)[number]['id'];
export type CultureTheme = (typeof CULTURE_THEMES)[number]['id'];
export type BlindtestGenre = (typeof BLINDTEST_GENRES)[number]['id'];
export type LolMode = (typeof LOL_MODES)[number]['id'];

export interface Profile {
  playerId: string;
  pseudo: string;
  avatar: string;
}

export interface GameSettings {
  questionCount: QuestionCount;
  difficulty: Difficulty;
  timePerQuestion: TimePerQuestion;
  cultureThemes: CultureTheme[];
  blindtestGenres: BlindtestGenre[];
  lolModes: LolMode[];
}

export const DEFAULT_SETTINGS: GameSettings = {
  questionCount: 20,
  difficulty: 'melange',
  timePerQuestion: 15,
  cultureThemes: ['culture-generale', 'geographie'],
  blindtestGenres: [],
  lolModes: [],
};

/** Réglages par défaut d'un salon « Blind test ». */
export const DEFAULT_BLINDTEST_SETTINGS: GameSettings = {
  questionCount: 20,
  difficulty: 'melange',
  timePerQuestion: 20,
  cultureThemes: [],
  blindtestGenres: ['pop-2000', 'pop-2010', 'variete-fr-2000', 'rap-fr-2010'],
  lolModes: [],
};

export interface PublicPlayer {
  id: string;
  pseudo: string;
  avatar: string;
  score: number;
  connected: boolean;
  isHost: boolean;
}

export type RoomPhase = 'lobby' | 'playing' | 'ended';

export interface RoomState {
  code: string;
  kind: GameKind;
  phase: RoomPhase;
  hostId: string;
  players: PublicPlayer[];
  settings: GameSettings;
  drawSettings: DrawSettings;
  cardSettings: CardSettings;
}

export type Ack<T = object> = (res: ({ ok: true } & T) | { ok: false; error: string }) => void;

export interface ClientToServerEvents {
  'room:create': (data: { profile: Profile; kind: GameKind }, ack: Ack<{ code: string }>) => void;
  'room:join': (data: { code: string; profile: Profile }, ack: Ack) => void;
  'room:leave': () => void;
  'room:settings': (settings: GameSettings, ack: Ack) => void;
  'room:kick': (playerId: string) => void;
  'game:start': (ack: Ack) => void;
  'game:answer': (text: string, ack: (res: AnswerResult) => void) => void;
  'game:pass': () => void;
  'game:stop': () => void;
  'game:replay': () => void;
  'time:sync': (ack: (serverNow: number) => void) => void;
  'room:drawSettings': (settings: DrawSettings, ack: Ack) => void;
  'draw:choose': (index: number) => void;
  'draw:op': (op: DrawOp) => void;
  'draw:undo': () => void;
  'draw:guess': (text: string) => void;
  'room:cardSettings': (settings: CardSettings, ack: Ack) => void;
  'cards:play': (cardId: string, choice: { color?: CardColor; target?: string }) => void;
  'cards:draw': () => void;
  /** Garder la carte piochée et finir son tour. */
  'cards:keep': () => void;
  'cards:boum': () => void;
  'cards:catch': (playerId: string) => void;
}

export interface ServerToClientEvents {
  'room:state': (state: RoomState) => void;
  'room:kicked': (reason: string) => void;
  'game:state': (view: GameView | null) => void;
  'draw:state': (view: DrawView) => void;
  /** Un morceau de dessin (trait en cours, remplissage, effacement). */
  'draw:op': (op: DrawOp) => void;
  /** Tout le dessin (reconnexion, annulation). */
  'draw:ops': (ops: DrawOp[]) => void;
  'draw:chat': (msg: ChatMessage) => void;
  'draw:chatHistory': (msgs: ChatMessage[]) => void;
  /** Au dessinateur seulement : les mots proposés, puis le mot choisi. */
  'draw:words': (words: string[]) => void;
  'draw:word': (word: string | null) => void;
  'cards:state': (view: CardView) => void;
}

// --- Partie -------------------------------------------------------------------

/** Petit délai entre l'affichage de la question et le top départ, pour que l'extrait démarre pile en même temps chez tous. */
export const QUESTION_LEAD_MS = 800;
export const REVEAL_MS = 5_000;

/**
 * Points d'une bonne réponse, selon la rapidité ET l'ordre d'arrivée :
 * - rapidité : de 600 (réponse instantanée) à 0 (dernière seconde) ;
 * - ordre : bonus de 300 pour le 1er, 200 pour le 2e, 100 pour le 3e ;
 * - socle de 100 points pour toute bonne réponse.
 * Exemples (question de 20 s) : 1er en 3 s → 910 ; 2e en 5 s → 750 ; 4e en 18 s → 160.
 */
export const RANK_BONUS = [300, 200, 100];
export function pointsFor(rank: number, elapsedMs: number, durationMs: number): number {
  const speed = Math.max(0, Math.min(1, 1 - elapsedMs / Math.max(1, durationMs)));
  const raw = 100 + 600 * speed + (RANK_BONUS[rank - 1] ?? 0);
  return Math.round(raw / 10) * 10;
}

export type GamePhase = 'question' | 'reveal' | 'ended';

/** Question telle qu'envoyée aux joueurs : jamais la réponse dedans. */
export interface PublicQuestion {
  category: 'culture' | 'blindtest' | 'lol';
  themeLabel: string;
  themeEmoji: string;
  difficulty?: Exclude<Difficulty, 'melange'>;
  prompt: string;
  image?: string;
  /** Blind test : chemin de l'extrait sur notre serveur (/media/…), à préfixer par l'URL du serveur. */
  audio?: string;
  /** « vraifaux » : un seul essai, deux boutons Vrai / Faux. */
  answerMode?: 'text' | 'vraifaux';
  /** Style d'affichage de l'image (« splash » : floue au départ, elle se défloute pendant la question). */
  imageStyle?: 'flag' | 'icon' | 'splash' | 'photo';
}

/** Bonne réponse affichée à la révélation. */
export interface RevealedAnswer {
  text: string;
  /** Ex. l'artiste pour le blind test. */
  detail?: string;
  /** Ex. la pochette de l'album. */
  image?: string;
}

export interface FoundEntry {
  playerId: string;
  rank: number;
  points: number;
  /** Temps de réponse en ms depuis le top départ. */
  timeMs: number;
}

/** Ce qu'un joueur a tapé (affiché à tous à la révélation seulement). */
export interface PlayerAnswer {
  playerId: string;
  /** Bonne réponse tapée, ou dernière tentative ratée. */
  text: string;
  correct: boolean;
}

export interface GameView {
  phase: GamePhase;
  /** Index de la question courante, à partir de 1. */
  index: number;
  total: number;
  question: PublicQuestion | null;
  /** Horodatages en heure serveur (ms). */
  phaseStartedAt: number;
  phaseEndsAt: number;
  /** Joueurs ayant trouvé la question courante, dans l'ordre. */
  found: FoundEntry[];
  /** Joueurs qui ont passé la question courante. */
  passed: string[];
  /** Uniquement pendant la révélation. */
  answer: RevealedAnswer | null;
  /** Révélation : ce que chaque joueur a tapé. */
  playerAnswers?: PlayerAnswer[];
  /** Révélation : temps restant au moment où la question s'est arrêtée (timer figé). */
  stoppedRemainingMs?: number;
  /** Médias de la question suivante, à précharger pendant la révélation. */
  next?: { audio?: string; image?: string };
}

export type AnswerResult = { ok: true; correct: boolean; points?: number; rank?: number } | { ok: false; error: string };

// --- Dessin ---------------------------------------------------------------------

export const DRAW_ROUNDS = [1, 2, 3, 5] as const;
export const DRAW_TIMES = [60, 80, 120] as const;
export const DRAW_WORD_CHOICES = [3, 5] as const;
/** Résolution interne du canevas (identique chez tous pour que le pot de peinture donne le même résultat). */
export const CANVAS_W = 800;
export const CANVAS_H = 600;
export const DRAW_CHOOSE_MS = 15_000;
export const DRAW_TURN_END_MS = 6_000;

export interface DrawSettings {
  rounds: (typeof DRAW_ROUNDS)[number];
  drawTime: (typeof DRAW_TIMES)[number];
  wordChoices: (typeof DRAW_WORD_CHOICES)[number];
  difficulty: Difficulty;
}

export const DEFAULT_DRAW_SETTINGS: DrawSettings = { rounds: 2, drawTime: 80, wordChoices: 3, difficulty: 'melange' };

/** Une opération de dessin. Les coordonnées sont en pixels du canevas interne (800 × 600). */
export type DrawOp =
  | { kind: 'stroke'; id: string; color: string; size: number; points: number[] }
  | { kind: 'fill'; id: string; color: string; x: number; y: number }
  | { kind: 'clear'; id: string };

export type DrawPhase = 'choosing' | 'drawing' | 'turnEnd' | 'ended';

export interface DrawView {
  phase: DrawPhase;
  round: number;
  totalRounds: number;
  /** Numéro du tour de dessin (toutes manches confondues) et nombre total. */
  turn: number;
  totalTurns: number;
  drawerId: string;
  /** Mot masqué, ex. « _ _ a _ _ » (les espaces et tirets sont visibles). */
  hint: string;
  phaseStartedAt: number;
  phaseEndsAt: number;
  /** Joueurs ayant trouvé pendant ce tour, dans l'ordre. */
  found: FoundEntry[];
  /** Points gagnés pendant ce tour (fin de tour), dessinateur compris. */
  turnPoints: { playerId: string; points: number }[];
  /** Le mot, dévoilé à tous en fin de tour. */
  word: string | null;
}

export interface ChatMessage {
  id: number;
  kind: 'guess' | 'found' | 'close' | 'system';
  playerId?: string;
  text: string;
}

// --- Jeu de cartes « Boum ! » -----------------------------------------------------

export const CARD_COLORS = [
  { id: 'feu', label: 'Feu', emoji: '🔥', hex: '#ef4444' },
  { id: 'eau', label: 'Eau', emoji: '💧', hex: '#3b82f6' },
  { id: 'plante', label: 'Plante', emoji: '🌿', hex: '#22c55e' },
  { id: 'eclair', label: 'Éclair', emoji: '⚡', hex: '#eab308' },
] as const;
export type CardColor = (typeof CARD_COLORS)[number]['id'];
/** Valeurs : chiffres, puis spéciales de couleur, puis jokers (sans couleur). */
export type CardValue = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '+2' | 'saute' | 'sens' | 'joker' | '+4' | 'echange';

export interface Card {
  id: string;
  /** null pour les jokers. */
  color: CardColor | null;
  value: CardValue;
}

export const CARD_ROUNDS = [1, 3, 5] as const;
export const CARD_HAND_SIZES = [5, 7] as const;
export const CARD_TURN_MS = 30_000;
export const CARD_ROUND_END_MS = 8_000;

export interface CardSettings {
  rounds: (typeof CARD_ROUNDS)[number];
  handSize: (typeof CARD_HAND_SIZES)[number];
}
export const DEFAULT_CARD_SETTINGS: CardSettings = { rounds: 3, handSize: 7 };

export interface CardSeat {
  playerId: string;
  count: number;
  /** A crié « Boum ! » (protégé quand il ne lui reste qu'une carte). */
  declared: boolean;
  /** N'a plus qu'une carte sans avoir crié « Boum ! » : les autres peuvent l'attraper. */
  exposed: boolean;
}

export interface CardView {
  phase: 'playing' | 'roundEnd' | 'ended';
  round: number;
  totalRounds: number;
  currentPlayerId: string;
  /** 1 = sens des aiguilles d'une montre, -1 = sens inverse. */
  direction: 1 | -1;
  topCard: Card;
  /** Couleur à jouer (celle de la carte du dessus, ou celle choisie après un joker). */
  currentColor: CardColor;
  drawPile: number;
  seats: CardSeat[];
  /** Mes cartes (chaque joueur ne reçoit que les siennes). */
  hand: Card[];
  /** Carte que je viens de piocher et que je peux jouer tout de suite. */
  drawn: Card | null;
  turnStartedAt: number;
  turnEndsAt: number;
  /** Dernière action, ex. « Bob pose un +2 : Chloé pioche 2 cartes ». */
  log: string;
  roundWinnerId: string | null;
  /** Fin de manche : points gagnés par le vainqueur et cartes restantes de chacun. */
  roundPoints: number;
  revealedHands: { playerId: string; cards: Card[] }[];
}

/** Points d'une carte restant en main en fin de manche (gagnés par le vainqueur). */
export function cardPoints(c: Card): number {
  if (c.value === 'joker' || c.value === '+4' || c.value === 'echange') return 50;
  if (c.value === '+2' || c.value === 'saute' || c.value === 'sens') return 20;
  return Number(c.value);
}

/** Une carte peut-elle être posée sur la carte du dessus (avec la couleur courante) ? */
export function canPlay(card: Card, top: Card, currentColor: CardColor): boolean {
  if (card.color === null) return true;
  return card.color === currentColor || card.value === top.value;
}
