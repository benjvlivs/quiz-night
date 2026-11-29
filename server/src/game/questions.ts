import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import {
  CULTURE_THEMES,
  type BlindtestGenre,
  type CultureTheme,
  type Difficulty,
  type GameSettings,
  type LolMode,
  type PublicQuestion,
  type RevealedAnswer,
} from '@shared/types';
import { createBlindtestQuestion, genreTracks, loadBlindtestGenres } from './blindtest';
import { geoQuestionFactories } from './geo';
import { logicQuestionFactories } from './logique';
import { download, registerMedia, releaseMedia } from './media';
import { loadLol, lolQuestionFactories } from './lol';

export type Level = Exclude<Difficulty, 'melange'>;
const LEVELS: Level[] = ['facile', 'moyen', 'difficile'];

/** Question complète, côté serveur uniquement (contient les réponses). */
export interface Question {
  id: string;
  public: PublicQuestion;
  /** Réponses acceptées. */
  answers: string[];
  /** Réponses proches mais fausses, refusées malgré la tolérance aux fautes (formes compactes). */
  rejects?: ReadonlySet<string>;
  /** Ce qui est affiché à la révélation. */
  reveal: RevealedAnswer;
  /** Préparation juste avant la question (ex. récupérer l'extrait audio). */
  prepare?: () => Promise<void>;
  /** Libère les ressources (ex. l'extrait audio en mémoire). */
  dispose?: () => void;
}

/**
 * Fabrique de question : chaque partie reçoit ses propres objets Question (une question préparée
 * porte une image ou un extrait en mémoire, qu'il ne faut pas partager entre deux salons).
 */
export interface QuestionFactory {
  difficulty: Level;
  make: (id: string) => Question;
}

interface RawQuestion {
  q: string;
  a: string[];
  d: Level;
  /** Image facultative (ex. Wikimedia Commons), servie par notre serveur. */
  img?: string;
  /** Explication facultative affichée à la révélation (ex. pour le vrai ou faux). */
  e?: string;
}

/** Images des questions déjà téléchargées (réutilisées d'une partie à l'autre, ~50 Ko chacune). */
const imageCache = new Map<string, Buffer>();
async function cachedImage(url: string): Promise<Buffer> {
  let buf = imageCache.get(url);
  if (!buf) {
    buf = await download(url, 1000);
    imageCache.set(url, buf);
  }
  return buf;
}

/** Dossier server/data, que le serveur soit lancé depuis la racine ou depuis /server. */
export const DATA_DIR = [path.resolve(process.cwd(), 'data'), path.resolve(process.cwd(), 'server/data')].find((d) =>
  existsSync(d),
)!;

const bank = new Map<CultureTheme, QuestionFactory[]>();

export function loadQuestionBank() {
  for (const theme of CULTURE_THEMES) {
    const file = path.join(DATA_DIR, 'culture', `${theme.id}.json`);
    if (!existsSync(file)) continue;
    const raw = JSON.parse(readFileSync(file, 'utf8')) as RawQuestion[];
    const list: QuestionFactory[] = raw
      .filter((r) => r.q && Array.isArray(r.a) && r.a.length > 0 && LEVELS.includes(r.d))
      .map((r) => ({
        difficulty: r.d,
        make: (id): Question => {
          const q: Question = {
            id,
            answers: r.a,
            reveal: { text: r.a[0], detail: r.e },
            public: {
              category: 'culture',
              themeLabel: theme.label,
              themeEmoji: theme.emoji,
              difficulty: r.d,
              prompt: r.q,
              answerMode: theme.id === 'vrai-faux' ? 'vraifaux' : 'text',
            },
          };
          if (r.img) {
            const url = r.img;
            let media: string | undefined;
            q.public.imageStyle = 'photo';
            q.prepare = async () => {
              const buf = await cachedImage(url);
              media = registerMedia(buf, url.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg');
              q.public.image = media;
            };
            q.dispose = () => releaseMedia(media);
          }
          return q;
        },
      }));
    // Géographie : en plus des questions écrites, drapeaux et capitales de tous les pays.
    if (theme.id === 'geographie') list.push(...geoQuestionFactories(DATA_DIR));
    // Logique : en plus des énigmes écrites, des suites générées au hasard.
    if (theme.id === 'logique') list.push(...logicQuestionFactories());
    bank.set(theme.id, list);
  }
  const total = [...bank.values()].reduce((n, l) => n + l.length, 0);
  console.log(`📚 ${total} questions de culture G chargées (${bank.size} thèmes)`);
  // Données LoL chargées en avance (sans bloquer le démarrage).
  loadLol().catch((err) => console.warn('⚠️ Données LoL indisponibles pour l’instant :', err.message));
  loadBlindtestGenres(DATA_DIR);
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Pioche d'un thème dans l'ordre de préférence : d'abord la difficulté demandée,
 * puis les difficultés voisines si le thème n'en a pas assez.
 */
function themePool(all: QuestionFactory[], difficulty: Difficulty): QuestionFactory[] {
  if (difficulty === 'melange') return shuffle(all);
  const order = [...LEVELS].sort(
    (a, b) => Math.abs(LEVELS.indexOf(a) - LEVELS.indexOf(difficulty)) - Math.abs(LEVELS.indexOf(b) - LEVELS.indexOf(difficulty)),
  );
  return order.flatMap((lvl) => shuffle(all.filter((q) => q.difficulty === lvl)));
}

/**
 * Ordonne les morceaux non encore joués en évitant d'entendre deux fois le même artiste :
 * d'abord un morceau par artiste nouveau, puis les autres si on en manque.
 */
function pickTracks<T extends { id: number; artist: string }>(tracks: T[], usedIds: Set<number>, usedArtists: Set<string>): T[] {
  const seen = new Set(usedArtists);
  const first: T[] = [];
  const rest: T[] = [];
  for (const t of shuffle(tracks.filter((t) => !usedIds.has(t.id)))) {
    const artist = t.artist.toLowerCase();
    if (seen.has(artist)) rest.push(t);
    else {
      seen.add(artist);
      first.push(t);
    }
  }
  return [...first, ...rest];
}

/**
 * Génère la liste de questions de la partie : parts égales entre tous les thèmes et genres cochés,
 * sans doublons, mélangée. Les extraits audio ne sont récupérés qu'au moment de chaque question.
 */
export async function buildQuestionList(settings: GameSettings): Promise<Question[]> {
  type Item = { key: string; take: (n: number) => Question[]; left: () => number };
  const items: Item[] = [];

  let n = 0;
  const fromFactories = (key: string, pool: QuestionFactory[]) =>
    items.push({ key, take: (k) => pool.splice(0, k).map((f) => f.make(`${key}-${n++}`)), left: () => pool.length });

  for (const t of settings.cultureThemes.filter((t) => bank.has(t))) {
    fromFactories(t, themePool(bank.get(t)!, settings.difficulty));
  }

  const lolModes: LolMode[] = settings.lolModes ?? [];
  if (lolModes.length) {
    try {
      const data = await loadLol();
      for (const mode of lolModes) fromFactories(mode, shuffle(lolQuestionFactories(mode, data)));
    } catch (err) {
      console.warn('⚠️ Mini-jeux LoL ignorés (Data Dragon injoignable) :', (err as Error).message);
    }
  }

  const genres: BlindtestGenre[] = settings.blindtestGenres;
  const trackLists = await Promise.all(genres.map((g) => genreTracks(g)));
  const usedIds = new Set<number>();
  const usedArtists = new Set<string>();
  let btIndex = 0;
  genres.forEach((genre, gi) => {
    const all = trackLists[gi];
    if (all.length === 0) return;
    items.push({
      key: genre,
      left: () => all.filter((t) => !usedIds.has(t.id)).length,
      take: (n) => {
        const ordered = pickTracks(all, usedIds, usedArtists);
        const chosen = ordered.slice(0, n);
        chosen.forEach((t) => {
          usedIds.add(t.id);
          usedArtists.add(t.artist.toLowerCase());
        });
        // Réserve : morceaux du même genre à utiliser si un extrait est indisponible.
        const spares = ordered.slice(n);
        return chosen.map((t) => createBlindtestQuestion(genre, t, shuffle(spares).slice(0, 5), btIndex++));
      },
    });
  });

  const picked: Question[] = [];
  let remaining: number = settings.questionCount;
  let active = shuffle(items);
  // Tours successifs : chaque élément encore fourni donne sa part ; si l'un est à sec, les autres complètent.
  while (remaining > 0 && active.length > 0) {
    const share = Math.max(1, Math.floor(remaining / active.length));
    for (const item of active) {
      if (remaining === 0) break;
      const taken = item.take(Math.min(share, remaining));
      picked.push(...taken);
      remaining -= taken.length;
    }
    active = active.filter((i) => i.left() > 0);
  }

  return shuffle(picked);
}
