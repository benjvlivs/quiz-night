import { createServer } from 'node:http';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import { MIN_PLAYERS, type ClientToServerEvents, type ServerToClientEvents } from '@shared/types';
import { RoomError, RoomManager, type Room } from './rooms/RoomManager';

const PORT = Number(process.env.PORT) || 3001;
// Origines autorisées : le client local, n'importe quel site *.vercel.app,
// et d'éventuelles origines en plus via CLIENT_ORIGIN (séparées par des virgules).
const CLIENT_ORIGINS: (string | RegExp)[] = [
  /^http:\/\/localhost:\d+$/,
  /^http:\/\/(192\.168|10)\.\d+\.\d+\.\d+:\d+$/,
  /^https:\/\/[a-z0-9-]+\.vercel\.app$/,
  ...(process.env.CLIENT_ORIGIN ?? '').split(',').map((o) => o.trim()).filter(Boolean),
];

const app = express();
app.use(cors({ origin: CLIENT_ORIGINS }));
app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

const httpServer = createServer(app);
const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: { origin: CLIENT_ORIGINS },
});

const rooms = new RoomManager((room: Room) => {
  io.to(room.code).emit('room:state', rooms.toState(room));
});

/** Exécute un handler et renvoie l'erreur lisible au client via l'ack. */
function safe(ack: ((res: { ok: false; error: string }) => void) | undefined, fn: () => void) {
  try {
    fn();
  } catch (err) {
    const error = err instanceof RoomError ? err.message : 'Erreur serveur.';
    if (!(err instanceof RoomError)) console.error(err);
    if (typeof ack === 'function') ack({ ok: false, error });
  }
}

io.on('connection', (socket) => {
  socket.on('room:create', (profile, ack) =>
    safe(ack, () => {
      // Un socket ne peut être que dans un salon à la fois.
      rooms.leave(socket.id);
      const room = rooms.create(profile, socket.id);
      socket.join(room.code);
      ack({ ok: true, code: room.code });
      socket.emit('room:state', rooms.toState(room));
    }),
  );

  socket.on('room:join', ({ code, profile }, ack) =>
    safe(ack, () => {
      const current = rooms.findBySocket(socket.id);
      if (current && current.room.code !== String(code).toUpperCase()) rooms.leave(socket.id);

      const { room, previousSocketId } = rooms.join(String(code ?? ''), profile, socket.id);
      // Même joueur ouvert dans un autre onglet : l'ancien onglet est déconnecté du salon.
      if (previousSocketId) {
        const old = io.sockets.sockets.get(previousSocketId);
        old?.emit('room:kicked', 'Tu as rejoint ce salon depuis un autre onglet.');
        old?.leave(room.code);
      }
      socket.join(room.code);
      ack({ ok: true });
      socket.emit('room:state', rooms.toState(room));
    }),
  );

  socket.on('room:leave', () => {
    const found = rooms.findBySocket(socket.id);
    if (!found) return;
    socket.leave(found.room.code);
    rooms.leave(socket.id);
  });

  socket.on('room:settings', (settings, ack) =>
    safe(ack, () => {
      rooms.updateSettings(socket.id, settings);
      ack({ ok: true });
    }),
  );

  socket.on('room:kick', (playerId) => {
    const room = rooms.findBySocket(socket.id)?.room;
    const target = rooms.kick(socket.id, String(playerId));
    if (!room || !target?.socketId) return;
    const s = io.sockets.sockets.get(target.socketId);
    s?.emit('room:kicked', 'Le maître du salon t’a retiré de la partie.');
    s?.leave(room.code);
  });

  socket.on('game:start', (ack) =>
    safe(ack, () => {
      const room = rooms.requireHost(socket.id);
      const connected = [...room.players.values()].filter((p) => p.socketId).length;
      if (connected < MIN_PLAYERS) throw new RoomError(`Il faut au moins ${MIN_PLAYERS} joueurs connectés.`);
      const { cultureThemes, blindtestGenres } = room.settings;
      if (cultureThemes.length + blindtestGenres.length === 0) {
        throw new RoomError('Coche au moins un thème ou un genre musical.');
      }
      // Le moteur de partie arrive à l'étape 2.
      throw new RoomError('Le moteur de partie arrive à l’étape 2 🙂');
    }),
  );

  socket.on('disconnect', () => rooms.disconnect(socket.id));
});

httpServer.listen(PORT, () => {
  console.log(`🎯 Serveur quiz prêt sur http://localhost:${PORT}`);
});
