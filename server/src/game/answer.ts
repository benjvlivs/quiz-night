// Validation des réponses tapées : accents, majuscules, ponctuation et articles ignorés,
// petites fautes de frappe tolérées (distance de Levenshtein), chiffres exigés exacts.

const LEADING_ARTICLES = /^(le|la|les|l|un|une|des|du|de|d|the|a|an)\s+/;

/** Minuscules, sans accents ni ponctuation, espaces simples. */
export function normalize(text: string): string {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/ß/g, 'ss')
    .replace(/&/g, ' et ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

const ROMAN = /^(x{0,3})(ix|iv|v?i{0,3})$/;
const ROMAN_VALUES: Record<string, number> = { i: 1, v: 5, x: 10 };

/** « XIV » → 14, « Ier » / « 1er » → 1 : les numéros de rois, papes, etc. deviennent des chiffres exacts. */
function romanToDigits(n: string): string {
  return n
    .split(' ')
    .map((w) => {
      if (w === 'ier' || w === 'er' || w === '1er' || w === 'premier') return '1';
      if (!w || !ROMAN.test(w)) return w;
      let total = 0;
      for (let i = 0; i < w.length; i++) {
        const v = ROMAN_VALUES[w[i]];
        const next = ROMAN_VALUES[w[i + 1]] ?? 0;
        total += v < next ? -v : v;
      }
      return String(total);
    })
    .join(' ');
}

/** Forme comparée : normalisée, chiffres romains convertis, sans article de tête, sans espaces. */
export function compact(text: string): string {
  let n = romanToDigits(normalize(text));
  const stripped = n.replace(LEADING_ARTICLES, '');
  if (stripped) n = stripped;
  return n.replace(/ /g, '');
}

/**
 * Distance de Levenshtein, où l'inversion de deux lettres voisines (« parsi » / « paris »)
 * ne compte que pour une faute (variante de Damerau).
 */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

/**
 * Fautes tolérées selon la longueur de la réponse attendue.
 * Les mots courts doivent être exacts (sinon « Irak » validerait « Iran »).
 */
export function tolerance(length: number): number {
  if (length <= 4) return 0;
  if (length <= 7) return 1;
  if (length <= 12) return 2;
  return 3;
}

function matchesOne(input: string, expected: string): boolean {
  const exp = compact(expected);
  if (!exp) return false;

  // Réponse numérique (date, nombre…) : les chiffres tapés doivent être exactement les bons.
  // « 3,14 », « 3.14 » et « 300 000 » sont acceptés : on recolle les chiffres.
  if (/^\d+$/.test(exp)) {
    const digits = (romanToDigits(normalize(input)).match(/\d+/g) ?? []).join('');
    return digits !== '' && digits.replace(/^0+(?=\d)/, '') === exp.replace(/^0+(?=\d)/, '');
  }

  const inp = compact(input);
  if (!inp) return false;
  if (inp === exp) return true;
  // Une réponse mélangeant lettres et chiffres (ex. « Apollo 11 ») : chiffres exacts obligatoires.
  const digits = (s: string) => (s.match(/\d+/g) ?? []).join(',');
  if (digits(inp) !== digits(exp)) return false;
  return levenshtein(inp, exp) <= tolerance(exp.length);
}

/**
 * Vrai si la saisie correspond à l'une des réponses acceptées.
 * `rejected` : réponses proches mais fausses (ex. les autres pays pour un drapeau, pour que
 * « Zambie » ne passe pas pour « Gambie » grâce à la tolérance aux fautes).
 */
export function isCorrect(input: string, accepted: readonly string[], rejected?: ReadonlySet<string>): boolean {
  if (rejected?.size) {
    const c = compact(input);
    // Réponse exacte d'une autre question : refusée, sauf si c'est aussi une réponse acceptée.
    if (rejected.has(c) && !accepted.some((a) => compact(a) === c)) return false;
  }
  return accepted.some((a) => matchesOne(input, a));
}
