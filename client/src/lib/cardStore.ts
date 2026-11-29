import type { CardView } from '@shared/types';
import { socket } from './socket';

// Vue du jeu de cartes (chaque joueur reçoit la sienne, avec ses propres cartes).
let view: CardView | null = null;
const listeners = new Set<() => void>();
export const getCardView = () => view;
export function subscribeCards(l: () => void) {
  listeners.add(l);
  return () => void listeners.delete(l);
}
socket.on('cards:state', (v) => {
  view = v;
  listeners.forEach((l) => l());
});
