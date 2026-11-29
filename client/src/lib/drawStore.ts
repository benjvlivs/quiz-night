import type { ChatMessage, DrawOp, DrawView } from '@shared/types';
import { socket } from './socket';

// État du jeu de dessin, alimenté par le serveur dès le chargement (même avant l'affichage du jeu).

interface DrawStore {
  view: DrawView | null;
  ops: DrawOp[];
  chat: ChatMessage[];
  /** Dessinateur : mots proposés, puis mot choisi. */
  words: string[];
  word: string | null;
}

let store: DrawStore = { view: null, ops: [], chat: [], words: [], word: null };
const listeners = new Set<() => void>();
/** Écouteurs du canevas : un morceau de dessin (incrémental) ou tout le dessin (à redessiner). */
const opListeners = new Set<(op: DrawOp | null) => void>();

const set = (patch: Partial<DrawStore>) => {
  store = { ...store, ...patch };
  listeners.forEach((l) => l());
};

export const getDrawStore = () => store;
export function subscribeDraw(l: () => void) {
  listeners.add(l);
  return () => void listeners.delete(l);
}
export function onDrawOp(l: (op: DrawOp | null) => void) {
  opListeners.add(l);
  return () => void opListeners.delete(l);
}

/** Ajoute une opération (les morceaux d'un même trait sont fusionnés). */
export function pushOp(op: DrawOp) {
  const ops = op.kind === 'clear' ? [] : store.ops;
  const last = ops[ops.length - 1];
  if (op.kind === 'stroke' && last?.kind === 'stroke' && last.id === op.id) last.points.push(...op.points);
  else ops.push(op.kind === 'stroke' ? { ...op, points: [...op.points] } : op);
  store = { ...store, ops };
  opListeners.forEach((l) => l(op));
}

socket.on('draw:state', (view) => set({ view }));
socket.on('draw:op', (op) => pushOp(op));
socket.on('draw:ops', (ops) => {
  store = { ...store, ops: ops.map((o) => (o.kind === 'stroke' ? { ...o, points: [...o.points] } : o)) };
  opListeners.forEach((l) => l(null));
});
socket.on('draw:chat', (msg) => set({ chat: [...store.chat, msg].slice(-100) }));
socket.on('draw:chatHistory', (chat) => set({ chat }));
socket.on('draw:words', (words) => set({ words }));
socket.on('draw:word', (word) => set({ word }));
