import { randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';

// Extraits audio servis par notre serveur sous une adresse anonyme (/media/audio/<jeton>) :
// l'adresse ne trahit pas le morceau, et l'URL Deezer (qui expire) n'est jamais exposée.

const TTL_MS = 15 * 60_000;
const store = new Map<string, { buf: Buffer; expires: number }>();

export function registerAudio(buf: Buffer): string {
  const token = randomBytes(12).toString('hex');
  store.set(token, { buf, expires: Date.now() + TTL_MS });
  return token;
}

export function releaseAudio(token: string | undefined) {
  if (token) store.delete(token);
}

setInterval(() => {
  const now = Date.now();
  for (const [k, v] of store) if (v.expires < now) store.delete(k);
}, 60_000).unref();

/** GET /media/audio/:token — gère les requêtes partielles (Range), indispensables pour Safari/iOS. */
export function serveAudio(req: Request, res: Response) {
  const entry = store.get(String(req.params.token));
  if (!entry) {
    res.status(404).end();
    return;
  }
  const { buf } = entry;
  res.setHeader('Content-Type', 'audio/mpeg');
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
