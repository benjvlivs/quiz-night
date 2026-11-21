import { AVATARS, PSEUDO_MAX, type Profile } from '@shared/types';
import { Avatar } from './Avatar';

export function ProfileEditor({ profile, onChange }: { profile: Profile; onChange: (p: Profile) => void }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <Avatar emoji={profile.avatar} size="lg" />
        <div className="flex-1">
          <label className="mb-1 block text-sm font-medium text-slate-400" htmlFor="pseudo">
            Ton pseudo
          </label>
          <input
            id="pseudo"
            className="input"
            value={profile.pseudo}
            maxLength={PSEUDO_MAX}
            placeholder="Ex. : Mbappé du 93"
            autoComplete="off"
            onChange={(e) => onChange({ ...profile, pseudo: e.target.value })}
          />
        </div>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium text-slate-400">Ton avatar</p>
        <div className="grid grid-cols-6 gap-2 sm:grid-cols-10">
          {AVATARS.map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => onChange({ ...profile, avatar: a })}
              className={`aspect-square rounded-xl text-2xl transition hover:scale-110 ${
                a === profile.avatar ? 'bg-violet-500/40 ring-2 ring-violet-400' : 'bg-white/5'
              }`}
              aria-label={`Avatar ${a}`}
            >
              {a}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
