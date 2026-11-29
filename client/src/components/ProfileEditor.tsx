import { AVATAR_STYLES, PSEUDO_MAX, type AvatarStyle, type Profile } from '@shared/types';
import { useMemo, useState } from 'react';
import { avatarUri, randomSeed, useAvatarStyles } from '../lib/avatars';
import { Avatar } from './Avatar';

const PER_PAGE = 12;

/** Pseudo + choix d'un avatar illustré (plusieurs styles, bouton pour en tirer d'autres). */
export function ProfileEditor({ profile, onChange }: { profile: Profile; onChange: (p: Profile) => void }) {
  const currentStyle = (AVATAR_STYLES.find((s) => profile.avatar.startsWith(`${s.id}:`))?.id ?? 'adventurer') as AvatarStyle;
  const [style, setStyle] = useState<AvatarStyle>(currentStyle);
  useAvatarStyles();
  const [round, setRound] = useState(0);
  // Une page de graines par style ; « D'autres ! » en tire une nouvelle.
  const seeds = useMemo(() => Array.from({ length: PER_PAGE }, () => randomSeed()), [style, round]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <div key={profile.avatar} className="animate-pop">
          <Avatar emoji={profile.avatar} size="xl" />
        </div>
        <div className="min-w-0 flex-1">
          <label className="mb-1.5 block text-sm font-bold text-slate-300" htmlFor="pseudo">
            Ton pseudo
          </label>
          <input
            id="pseudo"
            className="input text-xl font-semibold"
            value={profile.pseudo}
            maxLength={PSEUDO_MAX}
            placeholder="Ex. : Zizou"
            autoComplete="off"
            onChange={(e) => onChange({ ...profile, pseudo: e.target.value })}
          />
        </div>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-sm font-bold text-slate-300">Ton avatar</p>
          <button type="button" className="chip-off text-xs" onClick={() => setRound((r) => r + 1)}>
            🎲 D’autres !
          </button>
        </div>
        <div className="mb-3 flex gap-1 overflow-x-auto rounded-2xl bg-black/20 p-1">
          {AVATAR_STYLES.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStyle(s.id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-semibold transition ${
                style === s.id ? 'bg-white text-slate-900 shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              {avatarUri(`${s.id}:onglet`) ? (
                <img src={avatarUri(`${s.id}:onglet`)!} alt="" className="h-5 w-5 rounded-md" />
              ) : (
                <span className="h-5 w-5 rounded-md bg-white/20" />
              )}
              {s.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-6 gap-2">
          {seeds.map((seed) => {
            const value = `${style}:${seed}`;
            return (
              <button
                key={value}
                type="button"
                onClick={() => onChange({ ...profile, avatar: value })}
                className={`aspect-square overflow-hidden rounded-2xl transition hover:-translate-y-0.5 hover:scale-105 ${
                  value === profile.avatar ? 'ring-4 ring-amber-300' : 'ring-1 ring-white/10'
                }`}
                aria-label="Choisir cet avatar"
              >
                {avatarUri(value) ? (
                  <img src={avatarUri(value)!} alt="" className="h-full w-full" draggable={false} />
                ) : (
                  <span className="block h-full w-full animate-pulse bg-white/10" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
