import { randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';

// Extraits audio et images servis par notre serveur sous une adresse anonyme (/media/<jeton>) :
// l'adresse ne trahit pas la réponse (ex. flagcdn.com/w640/be.png ou Ahri_0.jpg),
// et l'URL Deezer (qui expire) n'est jamais exposée.

const TTL_MS = 15 * 60_000;
const store = new Map<string, { buf: Buffer; type: string; expires: number }>();

/** Enregistre un fichier et renvoie son chemin public (/media/<jeton>). */
export function registerMedia(buf: Buffer, type: string): string {
  const token = randomBytes(12).toString('hex');
  store.set(token, { buf, type, expires: Date.now() + TTL_MS });
  return `/media/${token}`;
}

export function releaseMedia(path: string | undefined) {
  if (path) store.delete(path.split('/').pop()!);
}

/** Télécharge un fichier distant (image, extrait…) avec un délai max. */
export async function download(url: string, minBytes = 100): Promise<Buffer> {
  // Wikimedia exige un User-Agent qui identifie l'application.
  const res = await fetch(url, { signal: AbortSignal.timeout(8_000), headers: { 'User-Agent': 'QuizEntrePotes/1.0 (quiz multijoueur)' } });
  if (!res.ok) throw new Error(`${res.status} sur ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < minBytes) throw new Error(`Fichier vide : ${url}`);
  return buf;
}

setInterval(() => {
  const now = Date.now();
  for (const [k, v] of store) if (v.expires < now) store.delete(k);
}, 60_000).unref();

/** GET /media/:token — gère les requêtes partielles (Range), indispensables pour l'audio sur Safari/iOS. */
export function serveMedia(req: Request, res: Response) {
  const entry = store.get(String(req.params.token));
  if (!entry) {
    res.status(404).end();
    return;
  }
  const { buf } = entry;
  res.setHeader('Content-Type', entry.type);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'private, max-age=900');

  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  if (!range) {
    res.setHeader('Content-Length', buf.length);
    res.end(buf);
    return;
  }
  let start = range[1] ? Number(range[1]) : buf.length - Number(range[2]);
  let end = range[1] && range[2] ? Number(range[2]) : buf.length - 1;
  start = Math.max(0, start);
  end = Math.min(end, buf.length - 1);
  if (start > end) {
    res.status(416).setHeader('Content-Range', `bytes */${buf.length}`).end();
    return;
  }
  res.status(206);
  res.setHeader('Content-Range', `bytes ${start}-${end}/${buf.length}`);
  res.setHeader('Content-Length', end - start + 1);
  res.end(buf.subarray(start, end + 1));
}
