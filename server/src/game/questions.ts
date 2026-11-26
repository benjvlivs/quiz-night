import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { CULTURE_THEMES, type CultureTheme, type Difficulty, type GameSettings, type PublicQuestion } from '@shared/types';

type Level = Exclude<Difficulty, 'melange'>;
const LEVELS: Level[] = ['facile', 'moyen', 'difficile'];

/** Question complète, côté serveur uniquement (contient les réponses). */
export interface Question {
  id: string;
  public: PublicQuestion;
  /** Réponse affichée à la révélation, puis variantes acceptées. */
  answers: string[];
}

interface RawQuestion {
  q: string;
  a: string[];
  d: Level;
}

/** Dossier server/data, que le serveur soit lancé depuis la racine ou depuis /server. */
export const DATA_DIR = [path.resolve(process.cwd(), 'data'), path.resolve(process.cwd(), 'server/data')].find((d) =>
  existsSync(d),
)!;

const bank = new Map<CultureTheme, Question[]>();

export function loadQuestionBank() {
  for (const theme of CULTURE_THEMES) {
    const file = path.join(DATA_DIR, 'culture', `${theme.id}.json`);
    if (!existsSync(file)) continue;
    const raw = JSON.parse(readFileSync(file, 'utf8')) as RawQuestion[];
    const list = raw
      .filter((r) => r.q && Array.isArray(r.a) && r.a.length > 0 && LEVELS.includes(r.d))
      .map((r, i) => ({
        id: `${theme.id}-${i}`,
        answers: r.a,
        public: {
          category: 'culture' as const,
          themeLabel: theme.label,
          themeEmoji: theme.emoji,
          difficulty: r.d,
          prompt: r.q,
        },
      }));
    bank.set(theme.id, list);
  }
  const total = [...bank.values()].reduce((n, l) => n + l.length, 0);
  console.log(`📚 ${total} questions de culture G chargées (${bank.size} thèmes)`);
}

export function availableThemes(): CultureTheme[] {
  return [...bank.keys()];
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
function themePool(theme: CultureTheme, difficulty: Difficulty): Question[] {
  const all = bank.get(theme) ?? [];
  if (difficulty === 'melange') return shuffle(all);
  const order = [...LEVELS].sort(
    (a, b) => Math.abs(LEVELS.indexOf(a) - LEVELS.indexOf(difficulty)) - Math.abs(LEVELS.indexOf(b) - LEVELS.indexOf(difficulty)),
  );
  return order.flatMap((lvl) => shuffle(all.filter((q) => q.public.difficulty === lvl)));
}

/** Génère la liste de questions de la partie : parts égales par thème coché, sans doublons, mélangée. */
export function buildQuestionList(settings: GameSettings): Question[] {
  const themes = settings.cultureThemes.filter((t) => bank.has(t));
  if (themes.length === 0) return [];

  const pools = new Map(themes.map((t) => [t, themePool(t, settings.difficulty)]));
  const picked: Question[] = [];
  let remaining: number = settings.questionCount;
  let active = shuffle(themes);

  // Tours successifs : chaque thème encore fourni donne sa part ; si un thème est à sec,
  // les autres complètent.
  while (remaining > 0 && active.length > 0) {
    const share = Math.max(1, Math.floor(remaining / active.length));
    for (const t of active) {
      if (remaining === 0) break;
      const pool = pools.get(t)!;
      const taken = pool.splice(0, Math.min(share, remaining));
      picked.push(...taken);
      remaining -= taken.length;
    }
    active = active.filter((t) => pools.get(t)!.length > 0);
  }

  return shuffle(picked);
}
