import { useEffect, useState } from 'react';
import { serverNow } from '../lib/clock';

/** Temps restant (ms) jusqu'à `endsAt` (heure serveur), rafraîchi ~10 fois par seconde. */
export function useRemaining(endsAt: number) {
  const [remaining, setRemaining] = useState(() => Math.max(0, endsAt - serverNow()));
  useEffect(() => {
    const update = () => setRemaining(Math.max(0, endsAt - serverNow()));
    update();
    const id = setInterval(update, 100);
    return () => clearInterval(id);
  }, [endsAt]);
  return remaining;
}
