import {
  AVATARS,
  BLINDTEST_GENRES,
  CODE_ALPHABET,
  CODE_LENGTH,
  CULTURE_THEMES,
  DEFAULT_SETTINGS,
  DIFFICULTIES,
  LOL_MODES,
  DEFAULT_BLINDTEST_SETTINGS,
  CARD_HAND_SIZES,
  CARD_ROUNDS,
  DEFAULT_CARD_SETTINGS,
  DEFAULT_DRAW_SETTINGS,
  type CardSettings,
  DRAW_ROUNDS,
  DRAW_TIMES,
  DRAW_WORD_CHOICES,
  type DrawSettings,
  GAME_KINDS,
  gameKindMeta,
  type GameKind,
  PSEUDO_MAX,
  QUESTION_COUNTS,
  TIMES_PER_QUESTION,
  type GameSettings,
  type Profile,
  type RoomPhase,
  type RoomState,
} from '@shared/types';

/** Délai avant de retirer un joueur déconnecté du lobby (ms). */
const LOBBY_GRACE_MS = 60_000;
/** Délai avant de supprimer un salon où plus personne n'est connecté (ms). */
const EMPTY_ROOM_TTL_MS = 5 * 60_000;

export interface Player {
  id: string;
  pseudo: string;
  avatar: string;
  score: number;
  socketId: string | null;
  joinedAt: number;
  removeTimer?: NodeJS.Timeout;
}

export interface Room {
  code: string;
  kind: GameKind;
  phase: RoomPhase;
  hostId: string;
  players: Map<string, Player>;
  settings: GameSettings;
  drawSettings: DrawSettings;
  cardSettings: CardSettings;
  deleteTimer?: NodeJS.Timeout;
  game?: { stop(): void; onPlayersChanged(): void; finish(): void };
}

export class RoomError extends Error {}

export class RoomManager {
  private rooms = new Map<string, Room>();

  constructor(private onChange: (room: Room) => void) {}

  get(code: string): Room | undefined {
    return this.rooms.get(code.toUpperCase());
  }

  create(profile: Profile, kind: GameKind, socketId: string): Room {
    if (!GAME_KINDS.some((k) => k.id === kind && k.ready)) throw new RoomError('Ce jeu n’est pas encore disponible.');
    const p = sanitizeProfile(profile);
    const room: Room = {
      code: this.generateCode(),
      phase: 'lobby',
      hostId: p.playerId,
      players: new Map(),
      kind,
      settings: kind === 'blindtest' ? { ...DEFAULT_BLINDTEST_SETTINGS } : { ...DEFAULT_SETTINGS },
      drawSettings: { ...DEFAULT_DRAW_SETTINGS },
      cardSettings: { ...DEFAULT_CARD_SETTINGS },
    };
    this.rooms.set(room.code, room);
    this.addPlayer(room, p, socketId);
    return room;
  }

  /**
   * Ajoute un joueur ou le reconnecte s'il est déjà connu (même playerId).
   * Renvoie l'ancien socketId si la session était ouverte ailleurs.
   */
  join(code: string, profile: Profile, socketId: string): { room: Room; previousSocketId: string | null } {
    const room = this.get(code);
    if (!room) throw new RoomError("Ce salon n'existe pas (ou plus).");
    const p = sanitizeProfile(profile);

    const existing = room.players.get(p.playerId);
    if (existing) {
      const previousSocketId = existing.socketId !== socketId ? existing.socketId : null;
      existing.socketId = socketId;
      const clash = [...room.players.values()].some(
        (pl) => pl.id !== existing.id && pl.pseudo.toLowerCase() === p.pseudo.toLowerCase(),
      );
      if (!clash) existing.pseudo = p.pseudo;
      existing.avatar = p.avatar;
      clearTimeout(existing.removeTimer);
      clearTimeout(room.deleteTimer);
      room.game?.onPlayersChanged();
      this.onChange(room);
      return { room, previousSocketId };
    }

    const max = gameKindMeta(room.kind).maxPlayers;
    if (room.players.size >= max) throw new RoomError(`Salon complet (${max} joueurs max).`);
    const taken = [...room.players.values()].some((pl) => pl.pseudo.toLowerCase() === p.pseudo.toLowerCase());
    if (taken) throw new RoomError('Ce pseudo est déjà pris dans ce salon.');

    this.addPlayer(room, p, socketId);
    return { room, previousSocketId: null };
  }

  /** Le socket s'est déconnecté (rafraîchissement, réseau, onglet fermé…). */
  disconnect(socketId: string) {
    const found = this.findBySocket(socketId);
    if (!found) return;
    const { room, player } = found;
    player.socketId = null;

    // En lobby : on retire le joueur s'il ne revient pas. En partie : on garde son score.
    if (room.phase === 'lobby') {
      player.removeTimer = setTimeout(() => this.removePlayer(room, player.id), LOBBY_GRACE_MS);
    }
    this.scheduleDeleteIfEmpty(room);
    room.game?.onPlayersChanged();
    this.onChange(room);
  }

  /** Départ volontaire (bouton « Quitter »). */
  leave(socketId: string) {
    const found = this.findBySocket(socketId);
    if (found) this.removePlayer(found.room, found.player.id);
  }

  kick(socketId: string, targetId: string): Player | undefined {
    const found = this.findBySocket(socketId);
    if (!found || found.room.hostId !== found.player.id || targetId === found.player.id) return;
    const target = found.room.players.get(targetId);
    if (!target) return;
    this.removePlayer(found.room, targetId);
    return target;
  }

  updateSettings(socketId: string, settings: GameSettings) {
    const room = this.requireHost(socketId);
    if (room.phase !== 'lobby') throw new RoomError('La partie a déjà commencé.');
    room.settings = sanitizeSettings(settings);
    // Salon « Blind test » : uniquement de la musique.
    if (room.kind === 'blindtest') room.settings = { ...room.settings, cultureThemes: [], lolModes: [] };
    this.onChange(room);
  }

  /** Fin de partie → retour au lobby avec les mêmes joueurs, scores remis à zéro. */
  backToLobby(room: Room) {
    room.game?.stop();
    room.game = undefined;
    room.phase = 'lobby';
    for (const p of room.players.values()) {
      p.score = 0;
      if (!p.socketId) p.removeTimer = setTimeout(() => this.removePlayer(room, p.id), LOBBY_GRACE_MS);
    }
    this.onChange(room);
  }

  updateDrawSettings(socketId: string, s: DrawSettings) {
    const room = this.requireHost(socketId);
    if (room.phase !== 'lobby') throw new RoomError('La partie a déjà commencé.');
    room.drawSettings = {
      rounds: pick(s?.rounds, DRAW_ROUNDS, DEFAULT_DRAW_SETTINGS.rounds),
      drawTime: pick(s?.drawTime, DRAW_TIMES, DEFAULT_DRAW_SETTINGS.drawTime),
      wordChoices: pick(s?.wordChoices, DRAW_WORD_CHOICES, DEFAULT_DRAW_SETTINGS.wordChoices),
      difficulty: pick(s?.difficulty, DIFFICULTIES.map((d) => d.id), DEFAULT_DRAW_SETTINGS.difficulty),
    };
    this.onChange(room);
  }

  updateCardSettings(socketId: string, s: CardSettings) {
    const room = this.requireHost(socketId);
    if (room.phase !== 'lobby') throw new RoomError('La partie a déjà commencé.');
    room.cardSettings = {
      rounds: pick(s?.rounds, CARD_ROUNDS, DEFAULT_CARD_SETTINGS.rounds),
      handSize: pick(s?.handSize, CARD_HAND_SIZES, DEFAULT_CARD_SETTINGS.handSize),
    };
    this.onChange(room);
  }

  requireHost(socketId: string): Room {
    const found = this.findBySocket(socketId);
    if (!found) throw new RoomError("Tu n'es dans aucun salon.");
    if (found.room.hostId !== found.player.id) throw new RoomError("Seul le maître du salon peut faire ça.");
    return found.room;
  }

  findBySocket(socketId: string): { room: Room; player: Player } | undefined {
    for (const room of this.rooms.values()) {
      for (const player of room.players.values()) {
        if (player.socketId === socketId) return { room, player };
      }
    }
  }

  toState(room: Room): RoomState {
    return {
      code: room.code,
      kind: room.kind,
      drawSettings: room.drawSettings,
      cardSettings: room.cardSettings,
      phase: room.phase,
      hostId: room.hostId,
      settings: room.settings,
      players: [...room.players.values()]
        .sort((a, b) => a.joinedAt - b.joinedAt)
        .map((p) => ({
          id: p.id,
          pseudo: p.pseudo,
          avatar: p.avatar,
          score: p.score,
          connected: p.socketId !== null,
          isHost: p.id === room.hostId,
        })),
    };
  }

  // --- interne -------------------------------------------------------------

  private addPlayer(room: Room, p: Profile, socketId: string) {
    room.players.set(p.playerId, {
      id: p.playerId,
      pseudo: p.pseudo,
      avatar: p.avatar,
      score: 0,
      socketId,
      joinedAt: Date.now(),
    });
    clearTimeout(room.deleteTimer);
    this.onChange(room);
  }

  private removePlayer(room: Room, playerId: string) {
    const player = room.players.get(playerId);
    if (!player) return;
    clearTimeout(player.removeTimer);
    room.players.delete(playerId);

    if (room.players.size === 0) {
      this.deleteRoom(room);
      return;
    }
    if (room.hostId === playerId) this.transferHost(room);
    this.scheduleDeleteIfEmpty(room);
    room.game?.onPlayersChanged();
    this.onChange(room);
  }

  /** Nouveau maître : le joueur connecté arrivé le plus tôt. */
  private transferHost(room: Room) {
    const candidates = [...room.players.values()].sort((a, b) => a.joinedAt - b.joinedAt);
    const next = candidates.find((p) => p.socketId) ?? candidates[0];
    if (next) room.hostId = next.id;
  }

  private scheduleDeleteIfEmpty(room: Room) {
    const anyoneConnected = [...room.players.values()].some((p) => p.socketId);
    clearTimeout(room.deleteTimer);
    if (!anyoneConnected) {
      room.deleteTimer = setTimeout(() => this.deleteRoom(room), EMPTY_ROOM_TTL_MS);
    }
  }

  private deleteRoom(room: Room) {
    room.game?.stop();
    clearTimeout(room.deleteTimer);
    for (const p of room.players.values()) clearTimeout(p.removeTimer);
    this.rooms.delete(room.code);
  }

  private generateCode(): string {
    for (;;) {
      let code = '';
      for (let i = 0; i < CODE_LENGTH; i++) {
        code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
  }
}

// --- validation des entrées (on ne fait jamais confiance au client) ----------

function sanitizeProfile(profile: Profile): Profile {
  const pseudo = String(profile?.pseudo ?? '').trim().slice(0, PSEUDO_MAX);
  const playerId = String(profile?.playerId ?? '').slice(0, 64);
  if (!pseudo) throw new RoomError('Choisis un pseudo.');
  if (!playerId) throw new RoomError('Profil invalide, recharge la page.');
  const avatar = (AVATARS as readonly string[]).includes(profile.avatar) ? profile.avatar : AVATARS[0];
  return { playerId, pseudo, avatar };
}

function pick<T>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

export function sanitizeSettings(s: GameSettings): GameSettings {
  const themeIds = CULTURE_THEMES.map((t) => t.id);
  const genreIds = BLINDTEST_GENRES.map((g) => g.id);
  const lolIds = LOL_MODES.map((m) => m.id);
  return {
    questionCount: pick(s?.questionCount, QUESTION_COUNTS, DEFAULT_SETTINGS.questionCount),
    timePerQuestion: pick(s?.timePerQuestion, TIMES_PER_QUESTION, DEFAULT_SETTINGS.timePerQuestion),
    difficulty: pick(s?.difficulty, DIFFICULTIES.map((d) => d.id), DEFAULT_SETTINGS.difficulty),
    cultureThemes: [...new Set(Array.isArray(s?.cultureThemes) ? s.cultureThemes : [])].filter((t) =>
      themeIds.includes(t),
    ),
    blindtestGenres: [...new Set(Array.isArray(s?.blindtestGenres) ? s.blindtestGenres : [])].filter((g) =>
      genreIds.includes(g),
    ),
    lolModes: [...new Set(Array.isArray(s?.lolModes) ? s.lolModes : [])].filter((m) => lolIds.includes(m)),
  };
}
