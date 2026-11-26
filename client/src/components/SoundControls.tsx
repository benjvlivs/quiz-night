import { useEffect, useState } from 'react';
import { getSoundSettings, onSoundSettings, play, setSoundSettings } from '../lib/sounds';

/** Bouton son (muet + volume), placé dans l'en-tête du lobby et de la partie. */
export function SoundControls() {
  const [s, setS] = useState(getSoundSettings);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const off = onSoundSettings(() => setS(getSoundSettings()));
    return () => void off();
  }, []);

  const icon = s.muted || s.volume === 0 ? '🔇' : s.volume < 0.5 ? '🔉' : '🔊';

  return (
    <div className="relative">
      <button
        className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/5 text-lg hover:bg-white/10"
        onClick={() => setOpen((o) => !o)}
        aria-label="Réglages du son"
        title="Son"
      >
        {icon}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-40 mt-2 flex animate-pop items-center gap-3 rounded-full border border-white/10 bg-slate-900/95 px-4 py-2 shadow-xl backdrop-blur">
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={s.muted ? 0 : s.volume}
            onChange={(e) => setSoundSettings({ volume: Number(e.target.value), muted: false })}
            onPointerUp={() => play('found')}
            className="w-28 accent-violet-400"
            aria-label="Volume"
          />
          <button
            className="whitespace-nowrap text-sm text-slate-300 hover:text-white"
            onClick={() => setSoundSettings({ muted: !s.muted })}
          >
            {s.muted ? 'Activer' : 'Muet'}
          </button>
        </div>
      )}
    </div>
  );
}
