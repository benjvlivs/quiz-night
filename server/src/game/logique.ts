import type { Level, QuestionFactory } from './questions';

const THEME = { themeLabel: 'Logique', themeEmoji: '🧩' };
const rand = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));

/** Une suite générée : les 5 premiers termes affichés, le 6e à trouver. */
type Generator = { difficulty: Level; make: () => number[] };

const GENERATORS: Generator[] = [
  // Facile : on ajoute toujours le même nombre.
  { difficulty: 'facile', make: () => { const a = rand(1, 30), r = rand(2, 12); return [0, 1, 2, 3, 4, 5].map((i) => a + i * r); } },
  // Facile : on retire toujours le même nombre.
  { difficulty: 'facile', make: () => { const r = rand(3, 9), a = r * 5 + rand(5, 60); return [0, 1, 2, 3, 4, 5].map((i) => a - i * r); } },
  // Moyen : on multiplie toujours par le même nombre.
  { difficulty: 'moyen', make: () => { const a = rand(1, 5), r = rand(2, 3); return [0, 1, 2, 3, 4, 5].map((i) => a * r ** i); } },
  // Moyen : l'écart augmente de 1 à chaque fois.
  { difficulty: 'moyen', make: () => { const s = [rand(1, 10)]; let d = rand(1, 4); while (s.length < 6) s.push(s.at(-1)! + d++); return s; } },
  // Difficile : deux opérations en alternance (+a, −b).
  { difficulty: 'difficile', make: () => { const a = rand(4, 9), b = rand(1, a - 2), s = [rand(5, 20)]; while (s.length < 6) s.push(s.at(-1)! + (s.length % 2 ? a : -b)); return s; } },
  // Difficile : ×2 puis +k.
  { difficulty: 'difficile', make: () => { const k = rand(1, 4), s = [rand(1, 4)]; while (s.length < 6) s.push(s.at(-1)! * 2 + k); return s; } },
];

/** Suites générées au hasard à chaque partie, en plus des questions écrites du thème Logique. */
export function logicQuestionFactories(): QuestionFactory[] {
  // Plusieurs fabriques par générateur : chaque question tirée a ses propres nombres.
  return GENERATORS.flatMap((g) =>
    Array.from({ length: 8 }, () => ({
      difficulty: g.difficulty,
      make: (id: string) => {
        const s = g.make();
        const answer = String(s[5]);
        return {
          id,
          answers: [answer],
          reveal: { text: answer, detail: s.join(', ') },
          public: { category: 'culture' as const, ...THEME, difficulty: g.difficulty, prompt: `Complète la suite : ${s.slice(0, 5).join(', ')}, … ?` },
        };
      },
    })),
  );
}
