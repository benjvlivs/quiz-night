// Vérifie la banque de questions : format, doublons, et que chaque réponse est bien acceptée.
// Lancer : npm run check -w server
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { compact, isCorrect } from '../src/game/answer';
import { acceptedAnswers, cleanTitle } from '../src/game/blindtest';
import { geoQuestionFactories } from '../src/game/geo';
import { DATA_DIR } from '../src/game/questions';

let errors = 0;
const fail = (msg: string) => {
  errors++;
  console.error('❌', msg);
};

// --- Tests de la validation des réponses -----------------------------------
const cases: [string, string[], boolean][] = [
  ['leonard de vinci', ['Léonard de Vinci'], true],
  ['LEONARD DE VINSI', ['Léonard de Vinci'], true],
  ['de vinci', ['Léonard de Vinci', 'De Vinci'], true],
  ['etats unis', ['États-Unis'], true],
  ['la loire', ['Loire'], true],
  ['loire', ['La Loire'], true],
  ['Iran', ['Irak'], false],
  ['Mali', ['Bali'], false],
  ['1788', ['1789'], false],
  ['1789', ['1789'], true],
  ['en 1789', ['1789'], true],
  ['3,14', ['3,14'], true],
  ['3.14', ['3,14'], true],
  ['300 000', ['300000'], true],
  ['Louis XVI', ['Louis XIV', 'Louis 14'], false],
  ['louis xiv', ['Louis XIV'], true],
  ['Louis 14', ['Louis XIV'], true],
  ['Léopold II', ['Léopold Ier', 'Léopold'], false],
  ['Leopold 1er', ['Léopold Ier'], true],
  ['Henri 8', ['Henri VIII'], true],
  ['Apollo 12', ['Apollo 11'], false],
  ['six', ['6', 'six'], true],
  ['', ['Paris'], false],
  ['   ', ['Paris'], false],
  ['Paris', ['Paris'], true],
  ['parsi', ['Paris'], true],
  ['Autriche', ['Australie'], false],
  ['Suede', ['Suisse'], false],
  ['Tchaikovsky', ['Tchaïkovski'], true],
  ['manneken pis', ['Manneken-Pis'], true],
  ['ac dc', ['AC/DC'], true],
  ['h2o', ['H2O'], true],
  ['h20', ['H2O'], false],
  ['i', ['I'], true],
  ['j', ['I'], false],
  ['ve', ['Ve'], true],
  ['2e', ['2', 'Deuxième'], true],
  ['deuxieme', ['2', 'Deuxième'], true],
];
for (const [input, accepted, expected] of cases) {
  if (isCorrect(input, accepted) !== expected) fail(`« ${input} » vs ${JSON.stringify(accepted)} → attendu ${expected}`);
}

// --- Réponses du blind test ---------------------------------------------------
const T = (title: string, artist: string, c: string[] = []) => acceptedAnswers({ id: 1, title, artist, rank: 0 }, c);
const btCases: [string[], string, boolean][] = [
  [T('Comme toi', 'Jean-Jacques Goldman'), 'goldman', true],
  [T('Comme toi', 'Jean-Jacques Goldman'), 'comme toi', true],
  [T('Get Lucky (feat. Pharrell Williams)', 'Daft Punk'), 'get lucky', true],
  [T('Get Lucky', 'Daft Punk'), 'punk', false],
  [T('Uptown Funk', 'Mark Ronson', ['Mark Ronson', 'Bruno Mars']), 'bruno mars', true],
  [T('Uptown Funk', 'Mark Ronson', ['Mark Ronson', 'Bruno Mars']), 'mars', false],
  [T('Bohemian Rhapsody - Remastered 2011', 'Queen'), 'bohemian rapsody', true],
  [T('Dommage', 'Bigflo & Oli'), 'bigflo', true],
  [T('Uranus', 'PNL'), 'pnl', true],
];
for (const [accepted, input, expected] of btCases) {
  if (isCorrect(input, accepted) !== expected) fail(`Blind test : « ${input} » vs ${JSON.stringify(accepted)} → attendu ${expected}`);
}
if (cleanTitle('Je danse le Mia (Remix)') !== 'Je danse le Mia') fail('cleanTitle ne retire pas les parenthèses');

// --- Contrôle des fichiers ---------------------------------------------------
const dir = path.join(DATA_DIR, 'culture');
const seen = new Map<string, string>();
const summary: Record<string, Record<string, number>> = {};

for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  const theme = file.replace('.json', '');
  const list = JSON.parse(readFileSync(path.join(dir, file), 'utf8'));
  summary[theme] = { facile: 0, moyen: 0, difficile: 0 };
  list.forEach((q: { q: string; a: string[]; d: string; img?: string }, i: number) => {
    const where = `${theme}#${i}`;
    if (!q.q || typeof q.q !== 'string') fail(`${where} : énoncé manquant`);
    if (!Array.isArray(q.a) || q.a.length === 0) fail(`${where} : aucune réponse`);
    if (!['facile', 'moyen', 'difficile'].includes(q.d)) fail(`${where} : difficulté invalide « ${q.d} »`);
    else summary[theme][q.d]++;
    for (const a of q.a ?? []) {
      if (!compact(a)) fail(`${where} : réponse vide après normalisation « ${a} »`);
      if (!isCorrect(a, [q.a[0]]) && !isCorrect(q.a[0], [a])) {
        /* variantes différentes de la réponse principale : normal */
      }
    }
    if (!isCorrect(q.a?.[0] ?? '', q.a ?? [])) fail(`${where} : la réponse principale n'est pas acceptée`);
    if (/(…|\.\.\.)\s*(non|plutôt)\b/i.test(q.q)) fail(`${where} : énoncé brouillon « ${q.q} »`);
    if ('img' in q && !/^https:\/\/upload\.wikimedia\.org\/.+\.(jpe?g|png)$/i.test(String((q as { img?: string }).img))) {
      fail(`${where} : image invalide`);
    }
    // Plusieurs questions illustrées partagent le même énoncé (« Qui a peint ce tableau ? ») : l'image les distingue.
    const key = `${q.q.toLowerCase().trim()}|${q.img ?? ''}`;
    if (seen.has(key)) fail(`${where} : doublon de ${seen.get(key)}`);
    seen.set(key, where);
  });
}

// --- Pays (drapeaux et capitales) --------------------------------------------
const countries = JSON.parse(readFileSync(path.join(DATA_DIR, 'geo', 'countries.json'), 'utf8')) as {
  iso2: string; nom: string; alias: string[]; drapeau: string; capitale?: string[];
}[];
const byCompact = new Map<string, string>();
for (const c of countries) {
  if (!/^[a-z]{2}$/.test(c.iso2)) fail(`Pays ${c.nom} : code ISO invalide`);
  if (!['facile', 'moyen', 'difficile'].includes(c.drapeau)) fail(`Pays ${c.nom} : niveau invalide`);
  for (const n of [c.nom, ...c.alias]) {
    const k = compact(n);
    if (byCompact.has(k) && byCompact.get(k) !== c.iso2) fail(`Nom « ${n} » partagé par ${c.iso2} et ${byCompact.get(k)}`);
    byCompact.set(k, c.iso2);
  }
}
const geo = geoQuestionFactories(DATA_DIR).map((f, i) => f.make(`geo-${i}`));
const flagOf = (nom: string) => geo.find((q) => q.public.imageStyle === 'flag' && q.answers[0] === nom)!;
const geoCases: [string, string, boolean][] = [
  ['Gambie', 'Zambie', false],
  ['Gambie', 'gambi', true],
  ['Niger', 'Nigeria', false],
  ['Iran', 'Irak', false],
  ['Slovaquie', 'Slovénie', false],
  ['Pays-Bas', 'Hollande', true],
  ['République démocratique du Congo', 'RDC', true],
  ['République démocratique du Congo', 'Congo', false],
  ['Royaume-Uni', 'angleterre', true],
  ['Corée du Sud', 'Corée du Nord', false],
];
for (const [nom, input, expected] of geoCases) {
  const q = flagOf(nom);
  if (!q) fail(`Drapeau introuvable : ${nom}`);
  else if (isCorrect(input, q.answers, q.rejects) !== expected) fail(`Drapeau ${nom} : « ${input} » → attendu ${expected}`);
}
console.log(`${countries.length} pays, ${geo.length} questions de géographie générées.`);

console.table(summary);
console.log(`${seen.size} questions écrites, ${cases.length + btCases.length + geoCases.length} tests de réponses.`);
if (errors) {
  console.error(`\n${errors} erreur(s).`);
  process.exit(1);
}
console.log('✅ Tout est bon.');
