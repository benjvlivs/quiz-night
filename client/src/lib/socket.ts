import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@shared/types';

/** Serveur de production (Render), utilisé si VITE_SERVER_URL est absente ou invalide. */
const PROD_SERVER_URL = 'https://quiz-night-dx1c.onrender.com';

/** Adresse du serveur, nettoyée des erreurs de saisie courantes (espaces, « / » final, https:// oublié). */
function resolveServerUrl(): string {
  let url = String(import.meta.env.VITE_SERVER_URL ?? '').trim().replace(/\/+$/, '').replace(/\/health$/, '');
  // Une vraie adresse contient un point (domaine) ou « localhost ».
  if (!url.includes('.') && !url.includes('localhost')) url = '';
  if (!url) return import.meta.env.PROD ? PROD_SERVER_URL : `http://${location.hostname}:3001`;
  if (!/^https?:\/\//.test(url)) url = `https://${url}`;
  return url;
}

export const SERVER_URL = resolveServerUrl();

export const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(SERVER_URL, {
  transports: ['websocket', 'polling'],
});
