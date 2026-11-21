import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@shared/types';

export const SERVER_URL = import.meta.env.VITE_SERVER_URL ?? `http://${location.hostname}:3001`;

export const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(SERVER_URL, {
  transports: ['websocket', 'polling'],
});
