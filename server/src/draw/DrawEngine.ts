import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  DRAW_CHOOSE_MS,
  DRAW_TURN_END_MS,
  pointsFor,
  type ChatMessage,
  type DrawOp,
  type DrawPhase,
  type DrawSettings,
  type DrawView,
  type FoundEntry,
  type ServerToClientEvents,
} from '@shared/types';
import { compact, isCorrect, levenshtein } from '../game/answer';
import { DATA_DIR } from '../game/questions';
import type { Room } from '../rooms/RoomManager';

type Level = 'facile' | 'moyen' | 'difficile';
let WORDS: Record<Level, string[]> | null = null;
function words(): Record<Level, string[]> {
  WORDS ??= JSON.parse(readFileSync(path.join(DATA_DIR, 'dessin', 'mots.json'), 'utf8'));
  return WORDS!;
}

/** Points du dessinateur pour chaque joueur qui trouve. */
const DRAWER_POINTS_PER_FINDER = 150;
const MAX_CHAT_HISTORY = 80;
const MAX_OPS = 5_000;

type Emit = <E extends keyof ServerToClientEvents>(event: E, ...args: Parameters<ServerToClientEvents[E]>) => void;

/**
 * Jeu de dessin : chacun dessine à son tour (une fois par manche), les autres devinent le mot.
 * Le serveur garde le mot secret, valide les propositions et diffuse le dessin à tous.
 */
export class DrawEngine {
  private phase: DrawPhase = 'choosing';
  private round = 1;
  private order: string[] = [];
  private turnIndex = -1; // index dans `order`
  private turn = 0;
  private drawerId = '';
  private choices: string[] = [];
  private word = '';
  private revealed = new Set<number>(); // positions de lettres dévoilées
  private phaseStartedAt = 0;
  private phaseEndsAt = 0;
  private found: FoundEntry[] = [];
  private turnPoints = new Map<string, number>();
  private ops: DrawOp[] = [];
  private chat: ChatMessage[] = [];
  private chatId = 0;
  private usedWords = new Set<string>();
  private timer?: NodeJS.Timeout;
  private hintTimers: NodeJS.Timeout[] = [];
  private stopped = false;

  constructor(
    private room: Room,
    private settings: DrawSettings,
    /** Envoie un événement à tout le salon. */
    private emitAll: Emit,
    /** Envoie un événement à un seul joueur (s'il est connecté). */
    private emitTo: (playerId: string) => Emit,
  ) {}

  start() {
    for (const p of this.room.players.values()) p.score = 0;
    this.order = [...this.room.players.values()].sort((a, b) => a.joinedAt - b.joinedAt).map((p) => p.id);
    this.nextTurn();
  }

  stop() {
    this.stopped = true;
    this.clearTimers();
  }

  finish() {
    this.endGame();
  }

  // --- Vue envoyée aux joueurs ------------------------------------------------

  view(): DrawView {
    return {
      phase: this.phase,
      round: this.round,
      totalRounds: this.settings.rounds,
      turn: this.turn,
      totalTurns: this.settings.rounds * this.order.length,
      drawerId: this.drawerId,
      hint: this.hint(),
      phaseStartedAt: this.phaseStartedAt,
      phaseEndsAt: this.phaseEndsAt,
      found: this.found,
      turnPoints: [...this.turnPoints].map(([playerId, points]) => ({ playerId, points })),
      word: this.phase === 'turnEnd' || this.phase === 'ended' ? this.word || null : null,
    };
  }

  /** Mot masqué : lettres cachées sauf celles dévoilées en indice ; espaces, tirets et apostrophes visibles. */
  private hint(): string {
    if (!this.word || this.phase === 'choosing') return '';
    return [...this.word]
      .map((ch, i) => (/[\s'’-]/.test(ch) ? (ch === ' ' ? '  ' : ch) : this.revealed.has(i) ? ch : '_'))
      .join(' ');
  }

  /** Remet un joueur (re)connecté à niveau : état, dessin, discussion, et son mot s'il dessine. */
  sync(playerId: string) {
    const to = this.emitTo(playerId);
    to('draw:state', this.view());
    to('draw:ops', this.ops);
    to('draw:chatHistory', this.chat.filter((m) => this.canSee(playerId, m)));
    if (playerId === this.drawerId) {
      if (this.phase === 'choosing') to('draw:words', this.choices);
      if (this.phase === 'drawing') to('draw:word', this.word);
    }
  }

  // --- Actions des joueurs ----------------------------------------------------

  choose(playerId: string, index: number) {
    if (this.phase !== 'choosing' || playerId !== this.drawerId) return;
    const w = this.choices[Math.max(0, Math.min(this.choices.length - 1, Math.floor(Number(index) || 0)))];
    this.startDrawing(w);
  }

  draw(playerId: string, op: DrawOp) {
    if (this.phase !== 'drawing' || playerId !== this.drawerId || !op || this.ops.length > MAX_OPS) return;
    const clean = sanitizeOp(op);
    if (!clean) return;
    if (clean.kind === 'clear') this.ops = [];
    // Un trait arrive par morceaux (même id) : on les accumule.
    const last = this.ops[this.ops.length - 1];
    if (clean.kind === 'stroke' && last?.kind === 'stroke' && last.id === clean.id) last.points.push(...clean.points);
    else this.ops.push(clean);
    // Diffusé aux autres (le dessinateur a déjà dessiné localement).
    for (const p of this.room.players.values()) if (p.id !== playerId) this.emitTo(p.id)('draw:op', clean);
  }

  undo(playerId: string) {
    if (this.phase !== 'drawing' || playerId !== this.drawerId || this.ops.length === 0) return;
    this.ops.pop();
    this.emitAll('draw:ops', this.ops);
  }

  guess(playerId: string, raw: string) {
    const player = this.room.players.get(playerId);
    const text = String(raw ?? '').trim().slice(0, 80);
    if (!player || !text) return;

    const guessing = this.phase === 'drawing' && playerId !== this.drawerId && !this.found.some((f) => f.playerId === playerId);
    if (guessing && isCorrect(text, [this.word])) {
      const rank = this.found.length + 1;
      const timeMs = Math.max(0, Date.now() - this.phaseStartedAt);
      const points = pointsFor(rank, timeMs, this.settings.drawTime * 1000);
      this.found.push({ playerId, rank, points, timeMs });
      player.score += points;
      this.turnPoints.set(playerId, points);
      const drawer = this.room.players.get(this.drawerId);
      if (drawer) {
        drawer.score += DRAWER_POINTS_PER_FINDER;
        this.turnPoints.set(this.drawerId, (this.turnPoints.get(this.drawerId) ?? 0) + DRAWER_POINTS_PER_FINDER);
      }
      this.say({ kind: 'found', playerId, text: `${player.pseudo} a trouvé le mot ! (+${points})` });
      if (this.everyoneFound()) this.endTurn();
      else this.emitAll('draw:state', this.view());
      return;
    }

    // Proposition très proche : prévenu en privé.
    if (guessing && this.isClose(text)) {
      this.emitTo(playerId)('draw:chat', { id: ++this.chatId, kind: 'close', text: `« ${text} » : tu y es presque !` });
    }
    this.say({ kind: 'guess', playerId, text });
  }

  onPlayersChanged() {
    if (this.stopped) return;
    // Nouveaux joueurs : ils dessineront aux manches suivantes.
    for (const p of this.room.players.values()) if (!this.order.includes(p.id)) this.order.push(p.id);
    const drawer = this.room.players.get(this.drawerId);
    if ((this.phase === 'choosing' || this.phase === 'drawing') && (!drawer || !drawer.socketId)) {
      this.say({ kind: 'system', text: 'Le dessinateur est parti : on passe au suivant.' });
      this.endTurn();
      return;
    }
    if (this.phase === 'drawing' && this.found.length > 0 && this.everyoneFound()) this.endTurn();
  }

  // --- Déroulé ----------------------------------------------------------------

  private nextTurn() {
    if (this.stopped) return;
    this.clearTimers();
    // Joueur suivant encore présent et connecté ; nouvelle manche quand on a fait le tour.
    for (;;) {
      this.turnIndex++;
      if (this.turnIndex >= this.order.length) {
        this.turnIndex = 0;
        this.round++;
        if (this.round > this.settings.rounds) return this.endGame();
      }
      const p = this.room.players.get(this.order[this.turnIndex]);
      if (p?.socketId) break;
      if (![...this.room.players.values()].some((x) => x.socketId)) return this.endGame();
    }
    this.turn++;
    this.drawerId = this.order[this.turnIndex];
    this.word = '';
    this.revealed.clear();
    this.found = [];
    this.turnPoints.clear();
    this.ops = [];
    this.emitAll('draw:ops', []);
    this.choices = this.pickWords();
    this.setPhase('choosing', DRAW_CHOOSE_MS);
    this.emitTo(this.drawerId)('draw:words', this.choices);
    this.emitTo(this.drawerId)('draw:word', null);
    const drawer = this.room.players.get(this.drawerId)!;
    this.say({ kind: 'system', text: `${drawer.pseudo} choisit un mot…` });
    // Pas de choix à temps : on prend le premier mot.
    this.timer = setTimeout(() => this.startDrawing(this.choices[0]), DRAW_CHOOSE_MS);
  }

  private startDrawing(word: string) {
    if (this.stopped || this.phase !== 'choosing') return;
    this.clearTimers();
    this.word = word;
    this.usedWords.add(word);
    const duration = this.settings.drawTime * 1000;
    this.setPhase('drawing', duration);
    this.emitTo(this.drawerId)('draw:word', word);
    this.say({ kind: 'system', text: `À vous de deviner ! (${this.letterCount()} lettres)` });
    this.scheduleHints(duration);
    this.timer = setTimeout(() => this.endTurn(), duration);
  }

  private endTurn() {
    if (this.stopped || this.phase === 'turnEnd' || this.phase === 'ended') return;
    this.clearTimers();
    if (!this.word) this.word = this.choices[0] ?? '';
    this.setPhase('turnEnd', DRAW_TURN_END_MS);
    this.say({ kind: 'system', text: `Le mot était : ${this.word}` });
    this.timer = setTimeout(() => this.nextTurn(), DRAW_TURN_END_MS);
  }

  private endGame() {
    this.clearTimers();
    this.phase = 'ended';
    this.room.phase = 'ended';
    this.emitAll('draw:state', this.view());
  }

  private setPhase(phase: DrawPhase, durationMs: number) {
    this.phase = phase;
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = this.phaseStartedAt + durationMs;
    this.emitAll('draw:state', this.view());
  }

  /** Dévoile environ une lettre sur trois au fil du temps (jamais la totalité). */
  private scheduleHints(duration: number) {
    const letters = [...this.word].map((ch, i) => (/[\s'’-]/.test(ch) ? -1 : i)).filter((i) => i >= 0);
    const count = Math.min(Math.floor(letters.length / 3), letters.length - 1);
    const shuffled = letters.sort(() => Math.random() - 0.5).slice(0, count);
    shuffled.forEach((pos, k) => {
      // Entre 40 % et 85 % du temps.
      const at = duration * (0.4 + (0.45 * (k + 1)) / (count + 1));
      this.hintTimers.push(
        setTimeout(() => {
          this.revealed.add(pos);
          this.emitAll('draw:state', this.view());
        }, at),
      );
    });
  }

  private pickWords(): string[] {
    const lists = words();
    const level = this.settings.difficulty;
    const pool =
      level === 'melange' ? [...lists.facile, ...lists.moyen, ...lists.difficile] : lists[level as Level] ?? lists.facile;
    const fresh = pool.filter((w) => !this.usedWords.has(w));
    const source = fresh.length >= this.settings.wordChoices ? fresh : pool;
    return [...source].sort(() => Math.random() - 0.5).slice(0, this.settings.wordChoices);
  }

  private letterCount() {
    return [...this.word].filter((ch) => !/[\s'’-]/.test(ch)).length;
  }

  private isClose(text: string): boolean {
    const a = compact(text);
    const b = compact(this.word);
    return b.length >= 4 && levenshtein(a, b) <= 2;
  }

  private everyoneFound(): boolean {
    const guessers = [...this.room.players.values()].filter((p) => p.socketId && p.id !== this.drawerId);
    return guessers.length > 0 && guessers.every((p) => this.found.some((f) => f.playerId === p.id));
  }

  /**
   * Message du fil de discussion. Les messages des joueurs qui ont déjà trouvé (et du dessinateur)
   * ne sont visibles que par ceux qui connaissent le mot, pour ne pas le dévoiler.
   */
  private say(msg: Omit<ChatMessage, 'id'>) {
    const full = { ...msg, id: ++this.chatId };
    this.chat.push(full);
    if (this.chat.length > MAX_CHAT_HISTORY) this.chat.shift();
    for (const p of this.room.players.values()) if (this.canSee(p.id, full)) this.emitTo(p.id)('draw:chat', full);
  }

  private knowsWord(playerId: string) {
    return this.phase === 'drawing' && (playerId === this.drawerId || this.found.some((f) => f.playerId === playerId));
  }

  private canSee(viewerId: string, msg: ChatMessage) {
    if (msg.kind !== 'guess' || !msg.playerId) return true;
    return !this.knowsWord(msg.playerId) || this.knowsWord(viewerId);
  }

  private clearTimers() {
    clearTimeout(this.timer);
    this.hintTimers.forEach(clearTimeout);
    this.hintTimers = [];
  }
}

/** Valide une opération de dessin envoyée par le client (taille, couleur, coordonnées). */
function sanitizeOp(op: DrawOp): DrawOp | null {
  const id = String(op.id ?? '').slice(0, 40);
  const color = /^#[0-9a-f]{6}$/i.test(String((op as { color?: string }).color)) ? (op as { color: string }).color : '#000000';
  if (op.kind === 'clear') return { kind: 'clear', id };
  if (op.kind === 'fill') {
    const x = Math.round(Number(op.x)), y = Math.round(Number(op.y));
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return { kind: 'fill', id, color, x, y };
  }
  if (op.kind === 'stroke' && Array.isArray(op.points)) {
    const points = op.points.slice(0, 400).map((n) => Math.round(Number(n) || 0));
    const size = Math.max(1, Math.min(60, Number(op.size) || 4));
    return { kind: 'stroke', id, color, size, points };
  }
  return null;
}
