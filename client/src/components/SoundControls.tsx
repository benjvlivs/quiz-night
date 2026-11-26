import { useEffect, useState } from 'react';
import { getSoundSettings, onSoundSettings, play, setSoundSettings } from '../lib/sounds';

/** Bouton mute + réglage du volume, en bas à droite de l'écran. */
export function SoundControls() {
  const [s, setS] = useState(getSoundSettings);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const off = onSoundSettings(() => setS(getSoundSettings()));
    return () => void off();
  }, []);

  const icon = s.muted || s.volume === 0 ? '🔇' : s.volume < 0.5 ? '🔉' : '🔊';

  return (
    <div className="fixed bottom-4 right-4 z-40 flex items-center gap-2">
      {open && (
        <div className="flex animate-pop items-center gap-3 rounded-full border border-white/10 bg-slate-900/90 px-4 py-2 shadow-xl backdrop-blur">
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
            className="text-sm text-slate-300 hover:text-white"
            onClick={() => setSoundSettings({ muted: !s.muted })}
          >
            {s.muted ? 'Activer' : 'Muet'}
          </button>
        </div>
      )}
      <button
        className="grid h-12 w-12 place-items-center rounded-full border border-white/10 bg-slate-900/90 text-xl shadow-xl backdrop-blur hover:bg-slate-800"
        onClick={() => setOpen((o) => !o)}
        aria-label="Réglages du son"
        title="Son"
      >
        {icon}
      </button>
    </div>
  );
}
