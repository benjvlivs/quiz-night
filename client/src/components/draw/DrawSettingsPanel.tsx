import { DIFFICULTIES, DRAW_ROUNDS, DRAW_TIMES, DRAW_WORD_CHOICES, type DrawSettings } from '@shared/types';

export function Row<T extends string | number>(props: {
  title: string;
  options: readonly T[];
  value: T;
  editable: boolean;
  onPick: (v: T) => void;
  render?: (v: T) => string;
}) {
  const { title, options, value, editable, onPick, render = (v) => String(v) } = props;
  return (
    <div>
      <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">{title}</h3>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o}
            type="button"
            disabled={!editable}
            onClick={() => onPick(o)}
            className={`min-w-14 rounded-xl px-3 py-2 font-display font-semibold transition disabled:cursor-default ${
              o === value ? 'bg-amber-300 text-slate-900 shadow-lg shadow-amber-300/25' : 'bg-white/5 text-slate-300'
            } ${editable && o !== value ? 'hover:bg-white/10 hover:text-slate-200' : ''}`}
          >
            {render(o)}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Réglages du jeu de dessin (modifiables par le maître du salon). */
export function DrawSettingsPanel(props: { settings: DrawSettings; editable: boolean; onChange: (s: DrawSettings) => void }) {
  const { settings, editable, onChange } = props;
  const set = (patch: Partial<DrawSettings>) => onChange({ ...settings, ...patch });
  return (
    <div className="space-y-5">
      <Row title="Nombre de manches" options={DRAW_ROUNDS} value={settings.rounds} editable={editable} onPick={(v) => set({ rounds: v })} />
      <Row
        title="Temps pour dessiner"
        options={DRAW_TIMES}
        value={settings.drawTime}
        editable={editable}
        onPick={(v) => set({ drawTime: v })}
        render={(v) => `${v} s`}
      />
      <Row
        title="Mots proposés au dessinateur"
        options={DRAW_WORD_CHOICES}
        value={settings.wordChoices}
        editable={editable}
        onPick={(v) => set({ wordChoices: v })}
        render={(v) => `${v} mots`}
      />
      <Row
        title="Difficulté des mots"
        options={DIFFICULTIES.map((d) => d.id)}
        value={settings.difficulty}
        editable={editable}
        onPick={(v) => set({ difficulty: v })}
        render={(v) => DIFFICULTIES.find((d) => d.id === v)!.label}
      />
      <p className="text-sm text-slate-400">
        Chacun dessine une fois par manche. Les autres tapent leurs propositions : plus on trouve vite, plus on marque, et le
        dessinateur gagne des points pour chaque joueur qui trouve.
      </p>
    </div>
  );
}
