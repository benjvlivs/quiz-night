import { createAvatar } from '@dicebear/core';
import { adventurer, bigSmile, bottts, funEmoji, lorelei } from '@dicebear/collection';
import type { AvatarStyle } from '@shared/types';

// Avatars illustrés DiceBear, générés dans le navigateur (aucun appel réseau).
const STYLES = { adventurer, bigSmile, funEmoji, bottts, lorelei } as const;

/** Fonds pastel doux, choisis à partir de la graine. */
const BACKGROUNDS = ['ffd5dc', 'ffdfbf', 'fff1b8', 'd1f4d9', 'c0e8ff', 'd9d4ff', 'f6d1ff', 'b6f0e8'];

const cache = new Map<string, string>();

/** Image (data URI SVG) d'un avatar « style:graine ». */
export function avatarUri(value: string): string | null {
  const [style, seed] = value.split(':');
  const s = STYLES[style as AvatarStyle];
  if (!s || !seed) return null;
  let uri = cache.get(value);
  if (!uri) {
    uri = createAvatar(s as never, { seed, backgroundColor: BACKGROUNDS, backgroundType: ['solid'] } as never).toDataUri();
    cache.set(value, uri);
  }
  return uri;
}

export const randomSeed = () => Math.random().toString(36).slice(2, 8);
export const randomAvatar = (style: AvatarStyle = 'adventurer') => `${style}:${randomSeed()}`;
