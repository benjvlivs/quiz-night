import { socket } from './socket';

// Décalage entre l'horloge du serveur et celle du navigateur, pour que les timers
// s'affichent pareil chez tout le monde (même si l'horloge d'un PC est fausse).
let offset = 0;

export const serverNow = () => Date.now() + offset;

function sample(): Promise<{ offset: number; rtt: number }> {
  return new Promise((resolve) => {
    const t0 = Date.now();
    socket.emit('time:sync', (server) => {
      const t1 = Date.now();
      resolve({ offset: server - (t0 + t1) / 2, rtt: t1 - t0 });
    });
  });
}

/** Plusieurs mesures ; on garde celle qui a eu l'aller-retour le plus court (la plus fiable). */
async function sync() {
  const samples = [];
  for (let i = 0; i < 5; i++) samples.push(await sample());
  offset = samples.sort((a, b) => a.rtt - b.rtt)[0].offset;
}

socket.on('connect', () => void sync());
if (socket.connected) void sync();
