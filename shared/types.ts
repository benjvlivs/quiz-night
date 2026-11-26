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
] as const;

export const BLINDTEST_GENRES = [
  { id: 'rap-fr', label: 'Rap FR', emoji: '🎤' },
  { id: 'rap-us', label: 'Rap US', emoji: '🇺🇸' },
  { id: 'pop', label: 'Pop', emoji: '✨' },
  { id: 'rock', label: 'Rock', emoji: '🎸' },
  { id: 'annees-80', label: 'Années 80', emoji: '📼' },
  { id: 'annees-90', label: 'Années 90', emoji: '💿' },
  { id: 'annees-2000', label: 'Années 2000', emoji: '📱' },
  { id: 'electro', label: 'Électro', emoji: '🎧' },
  { id: 'variete-fr', label: 'Variété française', emoji: '🥖' },
] as const;

export const LOL_MODES = [
  { id: 'lol-splash', label: 'Splash art zoomé', emoji: '🔍' },
  { id: 'lol-sort', label: 'Sort → champion', emoji: '✨' },
  { id: 'lol-titre', label: 'Titre → champion', emoji: '📜' },
  { id: 'lol-objet', label: 'Objets', emoji: '🛡️' },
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
  phase: RoomPhase;
  hostId: string;
  players: PublicPlayer[];
  settings: GameSettings;
}

export type Ack<T = object> = (res: ({ ok: true } & T) | { ok: false; error: string }) => void;

export interface ClientToServerEvents {
  'room:create': (profile: Profile, ack: Ack<{ code: string }>) => void;
  'room:join': (data: { code: string; profile: Profile }, ack: Ack) => void;
  'room:leave': () => void;
  'room:settings': (settings: GameSettings, ack: Ack) => void;
  'room:kick': (playerId: string) => void;
  'game:start': (ack: Ack) => void;
  'game:answer': (text: string, ack: (res: AnswerResult) => void) => void;
  'game:stop': () => void;
  'game:replay': () => void;
  'time:sync': (ack: (serverNow: number) => void) => void;
}

export interface ServerToClientEvents {
  'room:state': (state: RoomState) => void;
  'room:kicked': (reason: string) => void;
  'game:state': (view: GameView | null) => void;
}

// --- Partie -------------------------------------------------------------------

export const COUNTDOWN_MS = 3_000;
export const REVEAL_MS = 5_000;
export const LEADERBOARD_MS = 7_000;
export const LEADERBOARD_EVERY = 10;

/** Points selon l'ordre d'arrivée : 1000, 900, 800… jusqu'à 300 minimum. */
export function pointsForRank(rank: number): number {
  return Math.max(300, 1000 - 100 * (rank - 1));
}

export type GamePhase = 'countdown' | 'question' | 'reveal' | 'leaderboard' | 'ended';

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
  /** Image zoomée qui se dézoome pendant la question : point de départ du zoom, en % de l'image. */
  zoom?: { x: number; y: number };
  /** Style d'affichage de l'image. */
  imageStyle?: 'flag' | 'icon' | 'splash';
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
  /** Uniquement pendant la révélation. */
  answer: RevealedAnswer | null;
}

export type AnswerResult = { ok: true; correct: boolean; points?: number; rank?: number } | { ok: false; error: string };
