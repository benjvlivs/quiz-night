import { createServer } from 'node:http';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import { MIN_PLAYERS, type ClientToServerEvents, type ServerToClientEvents } from '@shared/types';
import { CardEngine } from './cards/CardEngine';
import { DrawEngine } from './draw/DrawEngine';
import { GameEngine } from './game/GameEngine';
import { serveMedia } from './game/media';
import { buildQuestionList, loadQuestionBank, type Question } from './game/questions';
import { RoomError, RoomManager, type Room } from './rooms/RoomManager';

loadQuestionBank();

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
app.get('/media/:token', serveMedia);

const httpServer = createServer(app);
const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: { origin: CLIENT_ORIGINS },
});

/** Salons dont la partie est en cours de préparation (évite un double lancement). */
const starting = new Set<string>();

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
  socket.on('room:create', (data, ack) =>
    safe(ack, () => {
      // Un socket ne peut être que dans un salon à la fois.
      rooms.leave(socket.id);
      const room = rooms.create(data?.profile, data?.kind ?? 'quiz', socket.id);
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
      // Reconnexion en pleine partie : on renvoie l'état courant du jeu.
      if (room.game instanceof DrawEngine || room.game instanceof CardEngine) room.game.sync(rooms.findBySocket(socket.id)!.player.id);
      else socket.emit('game:state', room.game instanceof GameEngine ? room.game.view() : null);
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

  socket.on('game:start', async (ack) => {
    if (typeof ack !== 'function') return;
    let room: Room;
    try {
      room = rooms.requireHost(socket.id);
      const connected = [...room.players.values()].filter((p) => p.socketId).length;
      if (connected < MIN_PLAYERS) throw new RoomError(`Il faut au moins ${MIN_PLAYERS} joueurs connectés.`);
      if (room.phase !== 'lobby') throw new RoomError('La partie est déjà lancée.');
      if (room.kind === 'dessin') {
        startDrawGame(room);
        return ack({ ok: true });
      }
      if (room.kind === 'cartes') {
        startCardGame(room);
        return ack({ ok: true });
      }
      const { cultureThemes, blindtestGenres, lolModes } = room.settings;
      if (room.kind === 'blindtest' && blindtestGenres.length === 0) throw new RoomError('Coche au moins un genre musical.');
      if (cultureThemes.length + blindtestGenres.length + lolModes.length === 0) {
        throw new RoomError('Coche au moins un thème, un genre musical ou un mini-jeu LoL.');
      }
      if (room.kind !== 'quiz' && room.kind !== 'blindtest') throw new RoomError('Ce jeu n’est pas encore disponible.');
      if (room.phase !== 'lobby' || starting.has(room.code)) throw new RoomError('La partie est déjà lancée.');
    } catch (err) {
      return ack({ ok: false, error: err instanceof RoomError ? err.message : 'Erreur serveur.' });
    }

    // Récupérer les morceaux Deezer peut prendre une ou deux secondes.
    starting.add(room.code);
    let questions: Question[];
    try {
      questions = await buildQuestionList(room.settings);
    } catch (err) {
      console.error(err);
      questions = [];
    } finally {
      starting.delete(room.code);
    }
    if (questions.length === 0) {
      return ack({ ok: false, error: 'Aucune question disponible (Deezer ou les données LoL sont peut-être injoignables). Réessaie.' });
    }
    if (rooms.get(room.code) !== room || room.phase !== 'lobby') return ack({ ok: false, error: 'Salon fermé.' });

    room.game?.stop();
    const engine = new GameEngine(room, questions, (view) => {
      io.to(room.code).emit('game:state', view);
      io.to(room.code).emit('room:state', rooms.toState(room));
    });
    room.game = engine;
    room.phase = 'playing';
    // Préparation de la 1re question (extrait, image) avant de lancer la partie.
    if (!(await engine.start())) {
      engine.stop();
      room.game = undefined;
      room.phase = 'lobby';
      io.to(room.code).emit('room:state', rooms.toState(room));
      return ack({ ok: false, error: 'Impossible de préparer les questions (Deezer ou les images sont injoignables). Réessaie.' });
    }
    ack({ ok: true });
  });

  socket.on('game:answer', (text, ack) => {
    if (typeof ack !== 'function') return;
    const found = rooms.findBySocket(socket.id);
    const game = found?.room.game;
    if (!found || !(game instanceof GameEngine)) return ack({ ok: false, error: 'Pas de partie en cours.' });
    ack(game.answer(found.player.id, text));
  });

  socket.on('game:pass', () => {
    const found = rooms.findBySocket(socket.id);
    if (found?.room.game instanceof GameEngine) found.room.game.pass(found.player.id);
  });

  socket.on('game:stop', () =>
    safe(undefined, () => {
      const room = rooms.requireHost(socket.id);
      if (room.game && room.phase === 'playing') room.game.finish();
    }),
  );

  // --- Dessin ---
  const drawGame = () => {
    const found = rooms.findBySocket(socket.id);
    return found?.room.game instanceof DrawEngine ? { game: found.room.game, playerId: found.player.id } : null;
  };
  socket.on('room:drawSettings', (s, ack) =>
    safe(ack, () => {
      rooms.updateDrawSettings(socket.id, s);
      ack({ ok: true });
    }),
  );
  socket.on('draw:choose', (i) => {
    const d = drawGame();
    d?.game.choose(d.playerId, i);
  });
  socket.on('draw:op', (op) => {
    const d = drawGame();
    d?.game.draw(d.playerId, op);
  });
  socket.on('draw:undo', () => {
    const d = drawGame();
    d?.game.undo(d.playerId);
  });
  socket.on('draw:guess', (text) => {
    const d = drawGame();
    d?.game.guess(d.playerId, text);
  });

  // --- Cartes ---
  const cardGame = () => {
    const found = rooms.findBySocket(socket.id);
    return found?.room.game instanceof CardEngine ? { game: found.room.game, playerId: found.player.id } : null;
  };
  socket.on('room:cardSettings', (s, ack) =>
    safe(ack, () => {
      rooms.updateCardSettings(socket.id, s);
      ack({ ok: true });
    }),
  );
  socket.on('cards:play', (cardId, choice) => {
    const c = cardGame();
    c?.game.play(c.playerId, String(cardId), choice ?? {});
  });
  socket.on('cards:draw', () => {
    const c = cardGame();
    c?.game.draw(c.playerId);
  });
  socket.on('cards:keep', () => {
    const c = cardGame();
    c?.game.keep(c.playerId);
  });
  socket.on('cards:boum', () => {
    const c = cardGame();
    c?.game.boum(c.playerId);
  });
  socket.on('cards:catch', (target) => {
    const c = cardGame();
    c?.game.catch(c.playerId, String(target));
  });

  socket.on('game:replay', () =>
    safe(undefined, () => {
      const room = rooms.requireHost(socket.id);
      if (room.phase === 'lobby') return;
      rooms.backToLobby(room);
      io.to(room.code).emit('game:state', null);
    }),
  );

  socket.on('time:sync', (ack) => typeof ack === 'function' && ack(Date.now()));

  socket.on('disconnect', () => rooms.disconnect(socket.id));
});

function startDrawGame(room: Room) {
  room.game?.stop();
  const engine = new DrawEngine(
    room,
    room.drawSettings,
    (event, ...args) => {
      io.to(room.code).emit(event, ...args);
      if (event === 'draw:state') io.to(room.code).emit('room:state', rooms.toState(room));
    },
    (playerId) =>
      (event, ...args) => {
        const sid = room.players.get(playerId)?.socketId;
        if (sid) io.to(sid).emit(event, ...args);
      },
  );
  room.game = engine;
  room.phase = 'playing';
  io.to(room.code).emit('room:state', rooms.toState(room));
  engine.start();
}

function startCardGame(room: Room) {
  room.game?.stop();
  const engine = new CardEngine(
    room,
    room.cardSettings,
    (playerId, view) => {
      const sid = room.players.get(playerId)?.socketId;
      if (sid) io.to(sid).emit('cards:state', view);
    },
    () => io.to(room.code).emit('room:state', rooms.toState(room)),
  );
  room.game = engine;
  room.phase = 'playing';
  io.to(room.code).emit('room:state', rooms.toState(room));
  engine.start();
}

httpServer.listen(PORT, () => {
  console.log(`🎯 Serveur quiz prêt sur http://localhost:${PORT}`);
});
