import { CARD_HAND_SIZES, CARD_ROUNDS, type CardSettings } from '@shared/types';
import { Row } from '../draw/DrawSettingsPanel';

/** Réglages et règles de « Boum ! ». */
export function CardSettingsPanel(props: { settings: CardSettings; editable: boolean; onChange: (s: CardSettings) => void }) {
  const { settings, editable, onChange } = props;
  const set = (patch: Partial<CardSettings>) => onChange({ ...settings, ...patch });
  return (
    <div className="space-y-5">
      <Row title="Nombre de manches" options={CARD_ROUNDS} value={settings.rounds} editable={editable} onPick={(v) => set({ rounds: v })} />
      <Row
        title="Cartes en main au départ"
        options={CARD_HAND_SIZES}
        value={settings.handSize}
        editable={editable}
        onPick={(v) => set({ handSize: v })}
        render={(v) => `${v} cartes`}
      />
      <div className="space-y-1.5 rounded-xl bg-white/5 p-3 text-sm text-slate-300">
        <p className="font-semibold text-slate-100">📖 Règles de Boum !</p>
        <p>• Pose une carte de la <b>même couleur</b> 🔥💧🌿⚡ ou de la <b>même valeur</b> que celle du dessus. Sinon, pioche.</p>
        <p>• <b>+2</b> : le suivant pioche 2 cartes et passe. <b>⛔ Saute</b> : le suivant passe. <b>🔄 Demi-tour</b> : on change de sens.</p>
        <p>• <b>🌈 Joker</b> : choisis la couleur. <b>🌈 +4</b> : choisis la couleur, le suivant pioche 4 et passe.</p>
        <p>• <b>🔀 Échange</b> : choisis la couleur et échange ta main avec le joueur de ton choix !</p>
        <p>• Quand il te reste 2 cartes, clique sur <b>💥 Boum !</b>. Si tu tombes à une carte sans l’avoir fait, les autres peuvent t’attraper : +2 cartes.</p>
        <p>• Le premier sans cartes gagne la manche et marque les points des cartes des autres (chiffre = sa valeur, spéciale = 20, joker = 50).</p>
      </div>
    </div>
  );
}
