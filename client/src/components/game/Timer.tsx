import { useEffect, useRef } from 'react';
import { useRemaining } from '../../hooks/useRemaining';
import { play } from '../../lib/sounds';

/** Gros timer circulaire : vert → orange → rouge, tic-tac sur les 5 dernières secondes. */
export function Timer({ startedAt, endsAt, tick = true }: { startedAt: number; endsAt: number; tick?: boolean }) {
  const remaining = useRemaining(endsAt);
  const total = Math.max(1, endsAt - startedAt);
  const ratio = Math.min(1, remaining / total);
  // Avant le top départ (petit délai de synchronisation), le timer reste plein.
  const seconds = Math.min(Math.ceil(total / 1000), Math.ceil(remaining / 1000));

  const lastTick = useRef<number | null>(null);
  useEffect(() => {
    if (!tick || seconds > 5 || seconds <= 0 || lastTick.current === seconds) return;
    lastTick.current = seconds;
    play('tick');
  }, [seconds, tick]);

  const color = ratio > 0.5 ? '#34d399' : ratio > 0.25 ? '#fbbf24' : '#f43f5e';
  const R = 44;
  const C = 2 * Math.PI * R;

  return (
    <div className={`relative h-24 w-24 shrink-0 sm:h-28 sm:w-28 ${seconds <= 3 && seconds > 0 ? 'animate-pulse' : ''}`}>
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        <circle cx="50" cy="50" r={R} fill="none" stroke="rgb(255 255 255 / 0.08)" strokeWidth="9" />
        <circle
          cx="50"
          cy="50"
          r={R}
          fill="none"
          stroke={color}
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - ratio)}
          style={{ transition: 'stroke-dashoffset 0.1s linear, stroke 0.3s' }}
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-4xl font-black tabular-nums sm:text-5xl" style={{ color }}>
        {seconds}
      </span>
    </div>
  );
}
