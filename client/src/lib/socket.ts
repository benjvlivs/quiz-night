import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@shared/types';

/** Adresse du serveur, nettoyée des erreurs de saisie courantes (espaces, « / » final, https:// oublié). */
function resolveServerUrl(): string {
  let url = String(import.meta.env.VITE_SERVER_URL ?? '').trim().replace(/\/+$/, '').replace(/\/health$/, '');
  if (!url) return `http://${location.hostname}:3001`;
  if (!/^https?:\/\//.test(url)) url = `https://${url}`;
  return url;
}

export const SERVER_URL = resolveServerUrl();

export const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(SERVER_URL, {
  transports: ['websocket', 'polling'],
});
