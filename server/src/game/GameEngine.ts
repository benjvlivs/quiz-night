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
/** Attente max de la préparation d'une question (extrait audio) à la fin du compte à rebours. */
const PREPARE_TIMEOUT_MS = 10_000;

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
  private prepared = new Map<Question, Promise<boolean>>();
  private stopped = false;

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
    this.startCountdown();
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    for (const q of this.questions) q.dispose?.();
  }

  /** Arrêt anticipé par le maître du salon : on passe directement au classement final. */
  finish() {
    this.enter('ended', 0);
  }

  view(): GameView {
    const q = this.current;
    let question: GameView['question'] = null;
    if (q && (this.phase === 'countdown' || this.phase === 'question' || this.phase === 'reveal')) {
      // Pendant le compte à rebours : le thème, l'extrait et l'image à précharger (pour que tout le
      // monde les ait au top départ), mais pas encore l'énoncé.
      question = this.phase === 'countdown' ? { ...q.public, prompt: '' } : q.public;
    }
    return {
      phase: this.phase,
      index: this.index + 1,
      total: this.questions.length,
      question,
      phaseStartedAt: this.phaseStartedAt,
      phaseEndsAt: this.phaseEndsAt,
      found: this.found,
      answer: this.phase === 'reveal' && q ? q.reveal : null,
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
    if (!isCorrect(input, this.current.answers, this.current.rejects)) return { ok: true, correct: false };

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

  /** Lance (une seule fois) la préparation d'une question ; résout à true si elle est jouable. */
  private prepare(q: Question | undefined): Promise<boolean> {
    if (!q) return Promise.resolve(false);
    let p = this.prepared.get(q);
    if (!p) {
      p = q.prepare
        ? q.prepare().then(
            () => true,
            (err) => {
              console.warn('⚠️ Question impossible à préparer, on la saute :', (err as Error).message);
              return false;
            },
          )
        : Promise.resolve(true);
      this.prepared.set(q, p);
    }
    return p;
  }

  private startCountdown() {
    this.enter('countdown', COUNTDOWN_MS / SPEED, false);
    const q = this.current;
    // Dès que l'extrait est prêt, on renvoie l'état pour que les joueurs le préchargent.
    void this.prepare(q).then((ok) => {
      if (ok && !this.stopped && this.current === q && this.phase === 'countdown') this.emit();
    });
    this.timer = setTimeout(() => void this.afterCountdown(q), COUNTDOWN_MS / SPEED);
  }

  private async afterCountdown(q: Question) {
    const timeout = new Promise<boolean>((r) => setTimeout(() => r(false), PREPARE_TIMEOUT_MS));
    const ok = await Promise.race([this.prepare(q), timeout]);
    if (this.stopped || this.current !== q || this.phase !== 'countdown') return;

    if (!ok) {
      // Question injouable (ex. Deezer indisponible) : on la retire et on enchaîne.
      q.dispose?.();
      this.questions.splice(this.index, 1);
      if (this.index >= this.questions.length) return this.enter('ended', 0);
      return this.startCountdown();
    }
    this.enter('question', this.room.settings.timePerQuestion * 1000);
    // Préparation anticipée de la question suivante pendant qu'on joue celle-ci.
    void this.prepare(this.questions[this.index + 1]);
  }

  private enter(phase: GamePhase, durationMs: number, schedule = true) {
    if (this.stopped) return;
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
      for (const q of this.questions) q.dispose?.();
      this.emit();
      return;
    }
    this.emit();
    if (schedule) this.timer = setTimeout(() => this.next(), durationMs);
  }

  private next() {
    const isLast = this.index >= this.questions.length - 1;
    switch (this.phase) {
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
    // L'extrait de la question terminée n'est plus utile.
    this.current?.dispose?.();
    this.index++;
    this.startCountdown();
  }

  private emit() {
    this.broadcast(this.view());
  }
}
