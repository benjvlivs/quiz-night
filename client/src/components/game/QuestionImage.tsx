import type { GamePhase, PublicQuestion } from '@shared/types';
import { useRemaining } from '../../hooks/useRemaining';
import { mediaUrl } from '../../lib/media';

const BLUR_START = 28; // px : méconnaissable au début
const BLUR_END = 3; // px : encore un peu flou à la dernière seconde

interface Props {
  question: PublicQuestion;
  phase: GamePhase;
  phaseStartedAt: number;
  phaseEndsAt: number;
}

/** Image de la question : drapeau, photo, icône de sort, ou splash art qui se défloute pendant la question. */
export function QuestionImage({ question, phase, phaseStartedAt, phaseEndsAt }: Props) {
  if (!question.image) return null;
  const src = mediaUrl(question.image);

  if (question.imageStyle === 'splash') {
    return <BlurredImage src={src} phase={phase} startedAt={phaseStartedAt} endsAt={phaseEndsAt} />;
  }
  if (question.imageStyle === 'icon') {
    return (
      <img
        src={src}
        alt=""
        className="mx-auto h-28 w-28 animate-pop rounded-2xl shadow-xl ring-2 ring-violet-400/40 sm:h-32 sm:w-32"
      />
    );
  }
  if (question.imageStyle === 'photo') {
    return (
      <img
        src={src}
        alt=""
        className="mx-auto max-h-64 max-w-full animate-pop rounded-xl shadow-xl ring-1 ring-white/15 sm:max-h-80"
      />
    );
  }
  return (
    <img
      src={src}
      alt=""
      className="mx-auto max-h-44 max-w-full animate-pop rounded-lg shadow-xl ring-1 ring-white/20 sm:max-h-56"
    />
  );
}

function BlurredImage(props: { src: string; phase: GamePhase; startedAt: number; endsAt: number }) {
  const { src, phase, startedAt, endsAt } = props;
  const remaining = useRemaining(endsAt);
  let blur = 0;
  if (phase === 'question') {
    const progress = 1 - remaining / Math.max(1, endsAt - startedAt);
    blur = BLUR_START - (BLUR_START - BLUR_END) * Math.min(1, Math.max(0, progress));
  }
  return (
    <div className="relative mx-auto aspect-[16/9] w-full max-w-xl overflow-hidden rounded-2xl shadow-xl ring-1 ring-white/15">
      <img
        src={src}
        alt=""
        draggable={false}
        className="h-full w-full select-none object-cover"
        style={{
          filter: `blur(${blur.toFixed(1)}px)`,
          // Léger agrandissement pendant le flou pour masquer les bords transparents.
          transform: blur > 0 ? 'scale(1.12)' : 'scale(1)',
          transition: phase === 'reveal' ? 'filter 0.6s ease-out, transform 0.6s ease-out' : 'filter 0.12s linear',
        }}
      />
    </div>
  );
}
