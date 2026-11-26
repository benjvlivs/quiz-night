import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { compact } from './answer';
import { download, registerMedia, releaseMedia } from './media';
import type { Level, QuestionFactory } from './questions';

interface Country {
  iso2: string;
  nom: string;
  alias: string[];
  drapeau: Level;
  capitale?: string[];
  niveauCapitale?: Level;
}

const THEME = { themeLabel: 'Géographie', themeEmoji: '🌍' };

/** Drapeaux déjà téléchargés (petits fichiers, réutilisés d'une partie à l'autre). */
const flagCache = new Map<string, Buffer>();
async function flag(iso2: string): Promise<Buffer> {
  let buf = flagCache.get(iso2);
  if (!buf) {
    buf = await download(`https://flagcdn.com/w640/${iso2}.png`);
    flagCache.set(iso2, buf);
  }
  return buf;
}

/**
 * Questions générées à partir de data/geo/countries.json :
 * drapeau → pays, pays → capitale, capitale → pays.
 */
export function geoQuestionFactories(dataDir: string): QuestionFactory[] {
  const file = path.join(dataDir, 'geo', 'countries.json');
  if (!existsSync(file)) return [];
  const countries = JSON.parse(readFileSync(file, 'utf8')) as Country[];

  // Réponses exactes des autres questions, refusées même avec la tolérance aux fautes.
  const countryNames = new Set(countries.flatMap((c) => [c.nom, ...c.alias]).map(compact));
  const capitalNames = new Set(countries.flatMap((c) => c.capitale ?? []).map(compact));

  const factories: QuestionFactory[] = [];
  for (const c of countries) {
    const countryAnswers = [c.nom, ...c.alias];

    factories.push({
      difficulty: c.drapeau,
      make: (id) => {
        let media: string | undefined;
        const q = {
          id,
          answers: countryAnswers,
          rejects: countryNames,
          reveal: { text: c.nom },
          public: {
            category: 'culture' as const,
            ...THEME,
            difficulty: c.drapeau,
            prompt: 'À quel pays appartient ce drapeau ?',
            imageStyle: 'flag' as const,
            image: undefined as string | undefined,
          },
          async prepare() {
            media = registerMedia(await flag(c.iso2), 'image/png');
            q.public.image = media;
          },
          dispose: () => releaseMedia(media),
        };
        return q;
      },
    });

    if (!c.capitale?.length) continue;
    const level = c.niveauCapitale ?? c.drapeau;
    // Capitale homonyme du pays (Luxembourg, Monaco, Djibouti…) : question sans intérêt.
    if (c.capitale.some((cap) => compact(cap) === compact(c.nom))) continue;

    factories.push({
      difficulty: level,
      make: (id) => ({
        id,
        answers: c.capitale!,
        rejects: capitalNames,
        reveal: { text: c.capitale![0], detail: c.capitale!.length > 2 ? 'Plusieurs capitales acceptées' : undefined },
        public: { category: 'culture', ...THEME, difficulty: level, prompt: `${c.nom} : quelle est sa capitale ?` },
      }),
    });
    // Sens inverse (capitale → pays) seulement pour les capitales assez connues.
    if (level === 'difficile') continue;
    factories.push({
      difficulty: level,
      make: (id) => ({
        id,
        answers: countryAnswers,
        rejects: countryNames,
        reveal: { text: c.nom },
        public: {
          category: 'culture',
          ...THEME,
          difficulty: level,
          prompt: `${c.capitale![0]} est la capitale de quel pays ?`,
        },
      }),
    });
  }
  return factories;
}
