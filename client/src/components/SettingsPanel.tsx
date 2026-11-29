import {
  BLINDTEST_GENRES,
  CULTURE_THEMES,
  DIFFICULTIES,
  LOL_MODES,
  QUESTION_COUNTS,
  TIMES_PER_QUESTION,
  type GameSettings,
} from '@shared/types';

interface Props {
  /** Salon « blindtest » : seuls le nombre de morceaux, le temps et les genres sont proposés. */
  musicOnly?: boolean;
  settings: GameSettings;
  editable: boolean;
  onChange: (s: GameSettings) => void;
}

function toggle<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

function Segmented<T extends string | number>({
  options,
  value,
  editable,
  onPick,
  render = (v) => String(v),
}: {
  options: readonly T[];
  value: T;
  editable: boolean;
  onPick: (v: T) => void;
  render?: (v: T) => string;
}) {
  return (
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
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">{title}</h3>
      {children}
    </div>
  );
}

export function SettingsPanel({ settings, editable, onChange, musicOnly = false }: Props) {
  const set = (patch: Partial<GameSettings>) => onChange({ ...settings, ...patch });
  const allThemes = settings.cultureThemes.length === CULTURE_THEMES.length;
  const allGenres = settings.blindtestGenres.length === BLINDTEST_GENRES.length;
  const lolModes = settings.lolModes ?? [];

  return (
    <div className="space-y-5">
      <Section title={musicOnly ? 'Nombre de morceaux' : 'Nombre de questions'}>
        <Segmented
          options={QUESTION_COUNTS}
          value={settings.questionCount}
          editable={editable}
          onPick={(v) => set({ questionCount: v })}
        />
      </Section>

      <Section title={musicOnly ? 'Temps par morceau' : 'Temps par question'}>
        <Segmented
          options={TIMES_PER_QUESTION}
          value={settings.timePerQuestion}
          editable={editable}
          onPick={(v) => set({ timePerQuestion: v })}
          render={(v) => `${v} s`}
        />
      </Section>

      {!musicOnly && (
      <Section title="Difficulté (culture G)">
        <Segmented
          options={DIFFICULTIES.map((d) => d.id)}
          value={settings.difficulty}
          editable={editable}
          onPick={(v) => set({ difficulty: v })}
          render={(v) => DIFFICULTIES.find((d) => d.id === v)!.label}
        />
      </Section>

      )}

      {!musicOnly && (
      <Section title="🧠 Culture G">
        <div className="flex flex-wrap gap-2">
          {CULTURE_THEMES.map((t) => {
            const on = settings.cultureThemes.includes(t.id);
            return (
              <button
                key={t.id}
                type="button"
                disabled={!editable}
                className={`${on ? 'chip-on' : 'chip-off'} disabled:cursor-default`}
                onClick={() => set({ cultureThemes: toggle(settings.cultureThemes, t.id) })}
              >
                {t.emoji} {t.label}
              </button>
            );
          })}
          {editable && (
            <button
              type="button"
              className="chip border-transparent text-violet-300 hover:underline"
              onClick={() => set({ cultureThemes: allThemes ? [] : CULTURE_THEMES.map((t) => t.id) })}
            >
              {allThemes ? 'Tout décocher' : 'Tout cocher'}
            </button>
          )}
        </div>
      </Section>

      )}

      <Section title={musicOnly ? '🎵 Genres' : '🎵 Blind test'}>
        <div className="flex flex-wrap gap-2">
          {BLINDTEST_GENRES.map((g) => {
            const on = settings.blindtestGenres.includes(g.id);
            return (
              <button
                key={g.id}
                type="button"
                disabled={!editable}
                className={`${on ? 'chip-on' : 'chip-off'} disabled:cursor-default`}
                onClick={() => set({ blindtestGenres: toggle(settings.blindtestGenres, g.id) })}
              >
                {g.emoji} {g.label}
              </button>
            );
          })}
          {editable && (
            <button
              type="button"
              className="chip border-transparent text-violet-300 hover:underline"
              onClick={() => set({ blindtestGenres: allGenres ? [] : BLINDTEST_GENRES.map((g) => g.id) })}
            >
              {allGenres ? 'Tout décocher' : 'Tout cocher'}
            </button>
          )}
        </div>
      </Section>

      {!musicOnly && (
      <Section title="⚔️ League of Legends">
        <div className="flex flex-wrap gap-2">
          {LOL_MODES.map((m) => {
            const on = lolModes.includes(m.id);
            return (
              <button
                key={m.id}
                type="button"
                disabled={!editable}
                className={`${on ? 'chip-on' : 'chip-off'} disabled:cursor-default`}
                onClick={() => set({ lolModes: toggle(lolModes, m.id) })}
              >
                {m.emoji} {m.label}
              </button>
            );
          })}
        </div>
      </Section>
      )}
    </div>
  );
}
