import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { BLINDTEST_GENRES, type BlindtestGenre } from '@shared/types';
import { downloadPreview, freshTrack, playlistTracks, type Track } from '../services/deezer';
import { registerMedia, releaseMedia } from './media';
import type { Question } from './questions';

const genresFile = (dataDir: string) => path.join(dataDir, 'blindtest', 'genres.json');

let playlistsByGenre: Partial<Record<BlindtestGenre, number[]>> = {};

export function loadBlindtestGenres(dataDir: string) {
  const file = genresFile(dataDir);
  if (!existsSync(file)) return;
  const raw = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
  playlistsByGenre = Object.fromEntries(
    BLINDTEST_GENRES.map((g) => [g.id, Array.isArray(raw[g.id]) ? (raw[g.id] as number[]) : []]),
  );
}

/** Seuil de popularité Deezer : en dessous, le morceau est jugé trop peu connu pour un blind test. */
const MIN_RANK = 600_000;
/** Si un genre a peu de morceaux au-dessus du seuil, on garde quand même ses plus populaires. */
const MIN_TRACKS_PER_GENRE = 60;

/** Ne garde que les morceaux connus : popularité ≥ seuil, ou à défaut les plus populaires du genre. */
export function famousOnly(tracks: Track[]): Track[] {
  const sorted = [...tracks].sort((a, b) => b.rank - a.rank);
  const famous = sorted.filter((t) => t.rank >= MIN_RANK);
  return famous.length >= MIN_TRACKS_PER_GENRE ? famous : sorted.slice(0, MIN_TRACKS_PER_GENRE);
}

/** Morceaux connus d'un genre (playlists en échec ignorées). */
export async function genreTracks(genre: BlindtestGenre): Promise<Track[]> {
  const ids = playlistsByGenre[genre] ?? [];
  const results = await Promise.allSettled(ids.map((id) => playlistTracks(id)));
  const seen = new Set<number>();
  const tracks: Track[] = [];
  results.forEach((r, i) => {
    if (r.status === 'rejected') {
      console.warn(`⚠️ Playlist Deezer ${ids[i]} (${genre}) indisponible :`, r.reason?.message ?? r.reason);
      return;
    }
    for (const t of r.value) {
      if (!seen.has(t.id)) {
        seen.add(t.id);
        tracks.push(t);
      }
    }
  });
  return famousOnly(tracks);
}

// --- Réponses acceptées ------------------------------------------------------

/** « Titre (Remastered 2011) - Radio Edit feat. X » → « Titre » */
export function cleanTitle(title: string): string {
  const cleaned = title
    .replace(/\s*[([].*?[)\]]/g, '')
    .replace(/\s+-\s+.*$/, '')
    .replace(/\s+(feat\.?|ft\.?|featuring)\s+.*$/i, '')
    .trim();
  return cleaned || title.trim();
}

/** Variantes d'un nom d'artiste : « Bigflo & Oli » → aussi « Bigflo », « Oli » si assez longs. */
function artistVariants(name: string): string[] {
  const out = [name];
  const parts = name.split(/\s*(?:&|,|\bx\b|\bet\b|\band\b|\bfeat\.?)\s*/i).map((p) => p.trim());
  if (parts.length > 1) out.push(...parts.filter((p) => p.length >= 3));
  if (/^the\s+/i.test(name)) out.push(name.replace(/^the\s+/i, ''));
  // Nom de famille seul (« Goldman », « Sheeran ») s'il est assez distinctif.
  const words = name.trim().split(/\s+/);
  const last = words[words.length - 1];
  if (words.length >= 2 && words.length <= 3 && last.length >= 5 && !GENERIC_WORDS.has(last.toLowerCase())) {
    out.push(last);
  }
  return out;
}

const GENERIC_WORDS = new Set([
  'band', 'group', 'groupe', 'brothers', 'sisters', 'boys', 'girls', 'crew', 'gang', 'family', 'orchestra',
  'orchestre', 'project', 'experience', 'singers', 'quartet', 'collective', 'monkeys',
]);

export function acceptedAnswers(track: Track, contributors: string[]): string[] {
  const title = cleanTitle(track.title);
  const names = [track.artist, ...contributors].flatMap(artistVariants);
  return [...new Set([title, track.title, ...names].filter(Boolean))];
}

// --- Questions ---------------------------------------------------------------

/**
 * Question de blind test. L'extrait n'est récupéré qu'au moment de `prepare()`, juste avant
 * la question : si le morceau n'est plus disponible, on essaie les morceaux de réserve.
 */
export function createBlindtestQuestion(genre: BlindtestGenre, track: Track, spares: Track[], index: number): Question {
  const meta = BLINDTEST_GENRES.find((g) => g.id === genre)!;
  let mediaPath: string | undefined;

  const q: Question = {
    id: `bt-${track.id}-${index}`,
    answers: [cleanTitle(track.title), track.artist],
    reveal: { text: cleanTitle(track.title), detail: track.artist, image: track.cover },
    public: {
      category: 'blindtest',
      themeLabel: `Blind test · ${meta.label}`,
      themeEmoji: '🎵',
      prompt: 'Trouve le titre ou l’artiste !',
    },
    async prepare() {
      const candidates = [track, ...spares.splice(0, 3)];
      let lastError: unknown;
      for (const t of candidates) {
        try {
          const fresh = await freshTrack(t.id);
          const buf = await downloadPreview(fresh.preview);
          mediaPath = registerMedia(buf, 'audio/mpeg');
          q.public.audio = mediaPath;
          q.answers = acceptedAnswers(t, fresh.contributors);
          const feats = [...new Set(fresh.contributors)].filter((c) => c !== t.artist);
          q.reveal = {
            text: cleanTitle(t.title),
            detail: feats.length ? `${t.artist} (feat. ${feats.join(', ')})` : t.artist,
            image: fresh.cover ?? t.cover,
          };
          return;
        } catch (err) {
          lastError = err;
          console.warn(`⚠️ Morceau ${t.id} indisponible, on passe au suivant :`, (err as Error).message);
        }
      }
      throw lastError ?? new Error('Aucun extrait disponible');
    },
    dispose() {
      releaseMedia(mediaPath);
    },
  };
  return q;
}
