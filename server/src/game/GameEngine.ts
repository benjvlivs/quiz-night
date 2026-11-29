import {
  QUESTION_LEAD_MS,
  REVEAL_MS,
  pointsFor,
  type AnswerResult,
  type FoundEntry,
  type GamePhase,
  type GameView,
} from '@shared/types';
import type { Room } from '../rooms/RoomManager';
import { isCorrect } from './answer';
import type { Question } from './questions';

/** Accélère la pause de révélation — uniquement pour les tests. */
const SPEED = Math.max(1, Number(process.env.GAME_SPEED) || 1);

/** Nombre max d'essais par joueur et par question (anti-spam). */
const MAX_ATTEMPTS = 40;
/** Attente max de la préparation d'une question (extrait audio, image). */
const PREPARE_TIMEOUT_MS = 10_000;

/**
 * Déroulé d'une partie, entièrement piloté par le serveur :
 * question → révélation → question suivante… → fin.
 * La question suivante est préparée (extrait, image) pendant qu'on joue la courante.
 */
export class GameEngine {
  private phase: GamePhase = 'question';
  private index = 0; // 0-based
  private phaseStartedAt = 0;
  private phaseEndsAt = 0;
  private stoppedRemainingMs?: number;
  private timer?: NodeJS.Timeout;
  private found: FoundEntry[] = [];
  private passed = new Set<string>();
  private attempts = new Map<string, number>();
  /** Dernière saisie de chaque joueur (bonne réponse ou dernière tentative ratée). */
  private typed = new Map<string, { text: string; correct: boolean }>();
  private prepared = new Map<Question, Promise<boolean>>();
  private ready = new Set<Question>();
  private stopped = false;
  /** Incrémenté à chaque changement de phase : invalide les suites asynchrones périmées. */
  private step = 0;

  constructor(
    private room: Room,
    private questions: Question[],
    private broadcast: (view: GameView) => void,
  ) {}

  get current(): Question | undefined {
    return this.questions[this.index];
  }

  private get durationMs() {
    return this.room.settings.timePerQuestion * 1000;
  }

  /** Prépare la première question jouable puis la lance. Faux si aucune n'est jouable. */
  async start(): Promise<boolean> {
    for (const p of this.room.players.values()) p.score = 0;
    this.index = 0;
    if (!(await this.ensurePlayable(0))) return false;
    this.enterQuestion();
    return true;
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
    const next = this.questions[this.index + 1];
    const showNext = this.phase === 'reveal' && next && this.ready.has(next);
    return {
      phase: this.phase,
      index: this.index + 1,
      total: this.questions.length,
      question: q && (this.phase === 'question' || this.phase === 'reveal') ? q.public : null,
      phaseStartedAt: this.phaseStartedAt,
      phaseEndsAt: this.phaseEndsAt,
      found: this.found,
      passed: [...this.passed],
      answer: this.phase === 'reveal' && q ? q.reveal : null,
      stoppedRemainingMs: this.phase === 'reveal' ? this.stoppedRemainingMs : undefined,
      // Les saisies ne sont dévoilées qu'à la révélation (sinon on pourrait copier).
      playerAnswers:
        this.phase === 'reveal' ? [...this.typed].map(([playerId, t]) => ({ playerId, text: t.text, correct: t.correct })) : undefined,
      next: showNext ? { audio: next.public.audio, image: next.public.image } : undefined,
    };
  }

  answer(playerId: string, text: string): AnswerResult {
    const q = this.current;
    if (!q || this.phase !== 'question' || Date.now() > this.phaseEndsAt) return { ok: false, error: 'Trop tard !' };
    if (!this.room.players.has(playerId)) return { ok: false, error: 'Joueur inconnu.' };
    if (this.found.some((f) => f.playerId === playerId)) return { ok: false, error: 'Tu as déjà trouvé.' };
    if (this.passed.has(playerId)) return { ok: false, error: 'Tu as passé cette question.' };

    const n = (this.attempts.get(playerId) ?? 0) + 1;
    this.attempts.set(playerId, n);
    if (n > MAX_ATTEMPTS) return { ok: false, error: "Trop d'essais." };

    const input = String(text ?? '').slice(0, 100);
    const shown = input.trim().slice(0, 40);
    if (!isCorrect(input, q.answers, q.rejects)) {
      this.typed.set(playerId, { text: shown, correct: false });
      // Vrai ou faux : un seul essai (sinon il suffirait d'essayer les deux).
      if (q.public.answerMode === 'vraifaux') {
        this.passed.add(playerId);
        if (this.everyoneDone()) this.reveal();
        else this.emit();
      }
      return { ok: true, correct: false };
    }
    this.typed.set(playerId, { text: shown, correct: true });

    const rank = this.found.length + 1;
    const timeMs = Math.max(0, Date.now() - this.phaseStartedAt);
    const points = pointsFor(rank, timeMs, this.durationMs);
    this.found.push({ playerId, rank, points, timeMs });
    this.room.players.get(playerId)!.score += points;

    if (this.everyoneDone()) this.reveal();
    else this.emit();
    return { ok: true, correct: true, points, rank };
  }

  /** Le joueur abandonne la question (elle s'arrête quand tout le monde a trouvé ou passé). */
  pass(playerId: string) {
    if (this.phase !== 'question' || !this.room.players.has(playerId)) return;
    if (this.found.some((f) => f.playerId === playerId) || this.passed.has(playerId)) return;
    this.passed.add(playerId);
    if (this.everyoneDone()) this.reveal();
    else this.emit();
  }

  /** À appeler quand un joueur se (dé)connecte : la question peut se terminer plus tôt. */
  onPlayersChanged() {
    if (this.phase === 'question' && this.found.length + this.passed.size > 0 && this.everyoneDone()) this.reveal();
  }

  // --- interne ---------------------------------------------------------------

  /** Tout joueur connecté a trouvé ou passé. */
  private everyoneDone(): boolean {
    const connected = [...this.room.players.values()].filter((p) => p.socketId);
    return (
      connected.length > 0 &&
      connected.every((p) => this.passed.has(p.id) || this.found.some((f) => f.playerId === p.id))
    );
  }

  /** Lance (une seule fois) la préparation d'une question ; résout à true si elle est jouable. */
  private prepare(q: Question | undefined): Promise<boolean> {
    if (!q) return Promise.resolve(false);
    let p = this.prepared.get(q);
    if (!p) {
      p = (q.prepare ? q.prepare() : Promise.resolve()).then(
        () => {
          this.ready.add(q);
          // Média prêt pendant la révélation : on renvoie l'état pour que les joueurs le préchargent.
          if (!this.stopped && this.questions[this.index + 1] === q && this.phase !== 'question') this.emit();
          return true;
        },
        (err) => {
          console.warn('⚠️ Question impossible à préparer, on la saute :', (err as Error).message);
          return false;
        },
      );
      this.prepared.set(q, p);
    }
    return p;
  }

  /**
   * Attend que la question à la position `at` soit prête ; retire celles qui ne le seront jamais.
   * Vrai si une question jouable se trouve à cette position.
   */
  private async ensurePlayable(at: number): Promise<boolean> {
    while (this.questions[at]) {
      const q = this.questions[at];
      const timeout = new Promise<boolean>((r) => setTimeout(() => r(false), PREPARE_TIMEOUT_MS));
      if (await Promise.race([this.prepare(q), timeout])) return !this.stopped;
      if (this.stopped) return false;
      q.dispose?.();
      this.questions.splice(at, 1);
    }
    return false;
  }

  private enterQuestion() {
    this.found = [];
    this.passed.clear();
    this.attempts.clear();
    this.typed.clear();
    this.stoppedRemainingMs = undefined;
    this.enter('question', this.durationMs, QUESTION_LEAD_MS);
    // Préparation anticipée de la question suivante pendant qu'on joue celle-ci.
    void this.prepare(this.questions[this.index + 1]);
  }

  private reveal() {
    // Timer figé : temps qu'il restait quand la question s'est arrêtée.
    this.stoppedRemainingMs = Math.min(this.durationMs, Math.max(0, this.phaseEndsAt - Date.now()));
    this.enter('reveal', REVEAL_MS / SPEED);
  }

  /** `leadMs` : la phase démarre un peu plus tard que maintenant (top départ synchronisé). */
  private enter(phase: GamePhase, durationMs: number, leadMs = 0) {
    if (this.stopped) return;
    this.step++;
    clearTimeout(this.timer);
    this.phase = phase;
    this.phaseStartedAt = Date.now() + leadMs;
    this.phaseEndsAt = this.phaseStartedAt + durationMs;

    if (phase === 'ended') {
      this.room.phase = 'ended';
      for (const q of this.questions) q.dispose?.();
      this.emit();
      return;
    }
    this.emit();
    this.timer = setTimeout(() => this.next(), leadMs + durationMs);
  }

  private next() {
    const isLast = this.index >= this.questions.length - 1;
    switch (this.phase) {
      case 'question':
        return this.reveal();
      case 'reveal':
        if (isLast) return this.enter('ended', 0);
        return void this.nextQuestion();
    }
  }

  private async nextQuestion() {
    const step = this.step;
    // On reste sur la révélation tant que la question suivante n'est pas prête.
    const ok = await this.ensurePlayable(this.index + 1);
    if (this.stopped || step !== this.step) return;
    if (!ok) return this.enter('ended', 0);
    // L'extrait/l'image de la question terminée n'est plus utile.
    this.current?.dispose?.();
    this.index++;
    this.enterQuestion();
  }

  private emit() {
    this.broadcast(this.view());
  }
}
