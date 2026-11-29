import { createAvatar } from '@dicebear/core';
import type { AvatarStyle } from '@shared/types';
import { useSyncExternalStore } from 'react';

// Avatars illustrés DiceBear, générés dans le navigateur (aucun appel réseau).
// Chaque style est chargé seulement quand on en a besoin, pour alléger le site.
const LOADERS: Record<AvatarStyle, () => Promise<unknown>> = {
  adventurer: () => import('@dicebear/adventurer'),
  bigSmile: () => import('@dicebear/big-smile'),
  funEmoji: () => import('@dicebear/fun-emoji'),
  bottts: () => import('@dicebear/bottts'),
  lorelei: () => import('@dicebear/lorelei'),
};

/** Fonds pastel doux, choisis à partir de la graine. */
const BACKGROUNDS = ['ffd5dc', 'ffdfbf', 'fff1b8', 'd1f4d9', 'c0e8ff', 'd9d4ff', 'f6d1ff', 'b6f0e8'];

const styles = new Map<string, unknown>();
const loading = new Set<string>();
const cache = new Map<string, string>();
let version = 0;
const listeners = new Set<() => void>();

function load(style: AvatarStyle) {
  if (styles.has(style) || loading.has(style) || !LOADERS[style]) return;
  loading.add(style);
  LOADERS[style]().then((mod) => {
    styles.set(style, mod);
    version++;
    listeners.forEach((l) => l());
  });
}

/** Image (data URI SVG) d'un avatar « style:graine », ou null tant que son style se charge. */
export function avatarUri(value: string): string | null {
  const [style, seed] = value.split(':');
  if (!(style in LOADERS) || !seed) return null;
  const mod = styles.get(style);
  if (!mod) {
    load(style as AvatarStyle);
    return null;
  }
  let uri = cache.get(value);
  if (!uri) {
    uri = createAvatar(mod as never, { seed, backgroundColor: BACKGROUNDS, backgroundType: ['solid'] } as never).toDataUri();
    cache.set(value, uri);
  }
  return uri;
}

/** Re-rend le composant quand un nouveau style d'avatar a fini de charger. */
export function useAvatarStyles() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => version,
  );
}

// Le style par défaut est chargé tout de suite.
load('adventurer');

export const randomSeed = () => Math.random().toString(36).slice(2, 8);
export const randomAvatar = (style: AvatarStyle = 'adventurer') => `${style}:${randomSeed()}`;
