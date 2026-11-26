import {
  COUNTDOWN_MS,
  LEADERBOARD_EVERY,
  LEADERBOARD_MS,
  REVEAL_MS,
  pointsForRank,
  type AnswerResult,
  type FoundEntry,
  type GamePhase,
  type GameView,
} from '@shared/types';
import type { Room } from '../rooms/RoomManager';
import { isCorrect } from './answer';
import type { Question } from './questions';

/** Accélère les pauses (compte à rebours, révélation, classement) — uniquement pour les tests. */
const SPEED = Math.max(1, Number(process.env.GAME_SPEED) || 1);

/** Nombre max d'essais par joueur et par question (anti-spam). */
const MAX_ATTEMPTS = 40;

/**
 * Déroulé d'une partie, entièrement piloté par le serveur :
 * countdown → question → reveal → (leaderboard toutes les 10) → … → ended
 */
export class GameEngine {
  private phase: GamePhase = 'countdown';
  private index = 0; // 0-based
  private phaseStartedAt = 0;
  private phaseEndsAt = 0;
  private timer?: NodeJS.Timeout;
  private found: FoundEntry[] = [];
  private attempts = new Map<string, number>();

  constructor(
    private room: Room,
    private questions: Question[],
    private broadcast: (view: GameView) => void,
  ) {}

  get current(): Question {
    return this.questions[this.index];
  }

  start() {
    for (const p of this.room.players.values()) p.score = 0;
    this.index = 0;
    this.enter('countdown', COUNTDOWN_MS / SPEED);
  }

  stop() {
    clearTimeout(this.timer);
  }

  /** Arrêt anticipé par le maître du salon : on passe directement au classement final. */
  finish() {
    this.enter('ended', 0);
  }

  view(): GameView {
    const inReveal = this.phase === 'reveal';
    return {
      phase: this.phase,
      index: this.index + 1,
      total: this.questions.length,
      question:
        this.phase === 'ended' || this.phase === 'leaderboard'
          ? null
          : this.phase === 'countdown'
            ? { ...this.current.public, prompt: '', image: undefined } // l'énoncé n'arrive qu'au top départ
            : this.current.public,
      phaseStartedAt: this.phaseStartedAt,
      phaseEndsAt: this.phaseEndsAt,
      found: this.found,
      answer: inReveal ? this.current.answers[0] : null,
    };
  }

  answer(playerId: string, text: string): AnswerResult {
    if (this.phase !== 'question' || Date.now() > this.phaseEndsAt) {
      return { ok: false, error: 'Trop tard !' };
    }
    if (!this.room.players.has(playerId)) return { ok: false, error: 'Joueur inconnu.' };
    if (this.found.some((f) => f.playerId === playerId)) return { ok: false, error: 'Tu as déjà trouvé.' };

    const n = (this.attempts.get(playerId) ?? 0) + 1;
    this.attempts.set(playerId, n);
    if (n > MAX_ATTEMPTS) return { ok: false, error: "Trop d'essais." };

    const input = String(text ?? '').slice(0, 100);
    if (!isCorrect(input, this.current.answers)) return { ok: true, correct: false };

    const rank = this.found.length + 1;
    const points = pointsForRank(rank);
    this.found.push({ playerId, rank, points });
    this.room.players.get(playerId)!.score += points;

    if (this.everyoneFound()) this.enter('reveal', REVEAL_MS / SPEED);
    else this.emit();
    return { ok: true, correct: true, points, rank };
  }

  /** À appeler quand un joueur se (dé)connecte : la question peut se terminer plus tôt. */
  onPlayersChanged() {
    if (this.phase === 'question' && this.found.length > 0 && this.everyoneFound()) {
      this.enter('reveal', REVEAL_MS / SPEED);
    }
  }

  // --- interne ---------------------------------------------------------------

  private everyoneFound(): boolean {
    const connected = [...this.room.players.values()].filter((p) => p.socketId);
    return connected.length > 0 && connected.every((p) => this.found.some((f) => f.playerId === p.id));
  }

  private enter(phase: GamePhase, durationMs: number) {
    clearTimeout(this.timer);
    this.phase = phase;
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = this.phaseStartedAt + durationMs;

    if (phase === 'countdown') {
      this.found = [];
      this.attempts.clear();
    }
    if (phase === 'ended') {
      this.room.phase = 'ended';
      this.emit();
      return;
    }
    this.emit();
    this.timer = setTimeout(() => this.next(), durationMs);
  }

  private next() {
    const isLast = this.index >= this.questions.length - 1;
    switch (this.phase) {
      case 'countdown':
        return this.enter('question', this.room.settings.timePerQuestion * 1000);
      case 'question':
        return this.enter('reveal', REVEAL_MS / SPEED);
      case 'reveal':
        if (isLast) return this.enter('ended', 0);
        if ((this.index + 1) % LEADERBOARD_EVERY === 0) return this.enter('leaderboard', LEADERBOARD_MS / SPEED);
        return this.nextQuestion();
      case 'leaderboard':
        return this.nextQuestion();
    }
  }

  private nextQuestion() {
    this.index++;
    this.enter('countdown', COUNTDOWN_MS / SPEED);
  }

  private emit() {
    this.broadcast(this.view());
  }
}
