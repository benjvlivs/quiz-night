// Accès à l'API publique Deezer (sans clé). Tous les appels passent par le serveur.

const API = 'https://api.deezer.com';
const PLAYLIST_TTL_MS = 6 * 60 * 60_000;
const TIMEOUT_MS = 8_000;

export interface Track {
  id: number;
  title: string;
  artist: string;
  cover?: string;
  /** Popularité Deezer (plus c'est haut, plus le morceau est écouté). */
  rank: number;
}

interface DeezerTrack {
  id: number;
  title: string;
  title_short?: string;
  readable?: boolean;
  preview?: string;
  rank?: number;
  artist?: { name: string };
  album?: { cover_medium?: string };
  contributors?: { name: string }[];
  error?: unknown;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getJson<T>(path: string, attempt = 0): Promise<T> {
  const res = await fetch(`${API}${path}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`Deezer ${res.status} sur ${path}`);
  const json = (await res.json()) as T & { error?: { message?: string; code?: number } };
  if (json && typeof json === 'object' && 'error' in json && json.error) {
    // Limite d'appels Deezer (50 requêtes / 5 s) : on patiente puis on réessaie.
    if (json.error.code === 4 && attempt < 3) {
      await sleep(2_000 * (attempt + 1));
      return getJson<T>(path, attempt + 1);
    }
    throw new Error(`Deezer : ${json.error.message ?? 'erreur'} sur ${path}`);
  }
  return json;
}

const playlistCache = new Map<number, { at: number; tracks: Track[] }>();

/** Morceaux lisibles (avec extrait) d'une playlist, mis en cache quelques heures. */
export async function playlistTracks(playlistId: number): Promise<Track[]> {
  const cached = playlistCache.get(playlistId);
  if (cached && Date.now() - cached.at < PLAYLIST_TTL_MS) return cached.tracks;

  const json = await getJson<{ data: DeezerTrack[] }>(`/playlist/${playlistId}/tracks?limit=300`);
  const tracks = (json.data ?? [])
    .filter((t) => t.readable !== false && t.preview && t.artist?.name)
    .map((t) => ({
      id: t.id,
      title: t.title_short || t.title,
      artist: t.artist!.name,
      cover: t.album?.cover_medium,
      rank: t.rank ?? 0,
    }));
  playlistCache.set(playlistId, { at: Date.now(), tracks });
  return tracks;
}

/** Infos fraîches d'un morceau : l'URL d'extrait expire, on la redemande juste avant la question. */
export async function freshTrack(id: number): Promise<{ preview: string; contributors: string[]; cover?: string }> {
  const t = await getJson<DeezerTrack>(`/track/${id}`);
  if (!t.preview || t.readable === false) throw new Error(`Pas d'extrait pour le morceau ${id}`);
  return {
    preview: t.preview,
    contributors: (t.contributors ?? []).map((c) => c.name),
    cover: t.album?.cover_medium,
  };
}

/** Télécharge l'extrait MP3 (≈ 500 Ko) pour le servir nous-mêmes aux joueurs. */
export async function downloadPreview(url: string): Promise<Buffer> {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`Extrait indisponible (${res.status})`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 10_000) throw new Error('Extrait vide');
  return buf;
}
