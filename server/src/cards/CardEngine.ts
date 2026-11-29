import {
  CARD_COLORS,
  CARD_ROUND_END_MS,
  CARD_TURN_MS,
  canPlay,
  cardPoints,
  type Card,
  type CardColor,
  type CardSettings,
  type CardValue,
  type CardView,
} from '@shared/types';
import type { Room } from '../rooms/RoomManager';

const COLORS = CARD_COLORS.map((c) => c.id);
const colorLabel = (c: CardColor) => CARD_COLORS.find((x) => x.id === c)!.label;

/** Paquet de 110 cartes : par famille un 0, deux de chaque 1-9, deux +2/Saute/Demi-tour ; 4 Jokers, 4 +4, 2 Échanges. */
function newDeck(): Card[] {
  const deck: Card[] = [];
  let n = 0;
  const add = (color: CardColor | null, value: CardValue) => deck.push({ id: `c${n++}`, color, value });
  for (const color of COLORS) {
    add(color, '0');
    for (const v of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '+2', 'saute', 'sens'] as CardValue[]) {
      add(color, v);
      add(color, v);
    }
  }
  for (let i = 0; i < 4; i++) {
    add(null, 'joker');
    add(null, '+4');
  }
  add(null, 'echange');
  add(null, 'echange');
  return shuffle(deck);
}

function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function cardName(c: Card): string {
  const names: Partial<Record<CardValue, string>> = {
    '+2': '+2', saute: 'Saute', sens: 'Demi-tour', joker: 'Joker', '+4': 'Joker +4', echange: 'Échange',
  };
  const name = names[c.value] ?? c.value;
  return c.color ? `${name} ${colorLabel(c.color)}` : name;
}

/**
 * « Boum ! » : jeu de défausse. On pose une carte de la même couleur ou de la même valeur ;
 * le premier qui vide sa main remporte la manche et marque les points des cartes des autres.
 */
export class CardEngine {
  private phase: CardView['phase'] = 'playing';
  private round = 0;
  private seats: string[] = []; // ordre autour de la table
  private hands = new Map<string, Card[]>();
  private declared = new Set<string>();
  private exposed = new Set<string>();
  private drawPile: Card[] = [];
  private discard: Card[] = [];
  private currentColor: CardColor = 'feu';
  private current = 0; // index dans seats
  private direction: 1 | -1 = 1;
  private drawn: Card | null = null;
  private turnStartedAt = 0;
  private turnEndsAt = 0;
  private log = '';
  private roundWinnerId: string | null = null;
  private roundPoints = 0;
  private timer?: NodeJS.Timeout;
  private stopped = false;

  constructor(
    private room: Room,
    private settings: CardSettings,
    /** Envoie la vue (personnelle) d'un joueur. */
    private sendView: (playerId: string, view: CardView) => void,
    private onRoomChange: () => void,
  ) {}

  start() {
    for (const p of this.room.players.values()) p.score = 0;
    this.seats = [...this.room.players.values()].sort((a, b) => a.joinedAt - b.joinedAt).map((p) => p.id);
    this.startRound();
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.timer);
  }

  finish() {
    this.endGame();
  }

  sync(playerId: string) {
    this.sendView(playerId, this.view(playerId));
  }

  onPlayersChanged() {
    if (this.stopped || this.phase !== 'playing') return;
    // Joueur parti définitivement : ses cartes retournent dans la pioche.
    for (const id of [...this.seats]) {
      if (!this.room.players.has(id)) this.removeSeat(id);
    }
    const active = this.seats.filter((id) => this.room.players.get(id)?.socketId);
    if (active.length < 2) {
      this.log = 'Plus assez de joueurs connectés : fin de la partie.';
      return this.endGame();
    }
    // Le joueur dont c'est le tour s'est déconnecté : on joue pour lui sans attendre.
    if (!this.room.players.get(this.seats[this.current])?.socketId) this.autoPlay();
    else this.broadcast();
  }

  // --- Actions des joueurs ----------------------------------------------------

  play(playerId: string, cardId: string, choice: { color?: CardColor; target?: string } = {}) {
    if (this.phase !== 'playing' || this.seats[this.current] !== playerId) return;
    const hand = this.hands.get(playerId)!;
    const card = hand.find((c) => c.id === cardId);
    if (!card || !canPlay(card, this.top, this.currentColor)) return;
    // Après une pioche, seule la carte piochée peut être jouée.
    if (this.drawn && this.drawn.id !== card.id) return;
    if (card.color === null && !COLORS.includes(choice.color as CardColor)) return;
    if (card.value === 'echange' && (!choice.target || choice.target === playerId || !this.hands.has(choice.target))) return;

    // On ne peut plus attraper un joueur une fois que le suivant a joué.
    this.exposed.clear();
    hand.splice(hand.indexOf(card), 1);
    this.discard.push(card);
    this.drawn = null;
    this.currentColor = card.color ?? (choice.color as CardColor);
    const me = this.name(playerId);
    let skipNext = false;
    let log = `${me} pose ${cardName(card)}`;

    if (card.value === '+2' || card.value === '+4') {
      const victim = this.seats[this.nextIndex(1)];
      const n = card.value === '+2' ? 2 : 4;
      this.give(victim, n);
      skipNext = true;
      log += ` : ${this.name(victim)} pioche ${n} cartes et passe son tour`;
    } else if (card.value === 'saute') {
      skipNext = true;
      log += ` : ${this.name(this.seats[this.nextIndex(1)])} passe son tour`;
    } else if (card.value === 'sens') {
      this.direction = this.direction === 1 ? -1 : 1;
      // À deux joueurs, le Demi-tour fait rejouer (comme un Saute).
      if (this.seats.length === 2) skipNext = true;
      log += ' : on change de sens';
    } else if (card.value === 'echange') {
      const target = choice.target!;
      const theirs = this.hands.get(target)!;
      this.hands.set(target, hand);
      this.hands.set(playerId, theirs);
      for (const id of [playerId, target]) this.refreshBoum(id);
      log += ` et échange sa main avec ${this.name(target)}`;
    }
    if (card.color === null) log += ` (couleur : ${colorLabel(this.currentColor)})`;
    this.log = log;

    this.refreshBoum(playerId);
    if (this.hands.get(playerId)!.length === 0) return this.endRound(playerId);
    this.advance(skipNext ? 2 : 1);
  }

  /** Pioche une carte ; si elle est jouable, le joueur peut la poser tout de suite ou la garder. */
  draw(playerId: string) {
    if (this.phase !== 'playing' || this.seats[this.current] !== playerId || this.drawn) return;
    this.exposed.clear();
    const [card] = this.give(playerId, 1);
    if (card && canPlay(card, this.top, this.currentColor)) {
      this.drawn = card;
      this.log = `${this.name(playerId)} pioche une carte…`;
      this.broadcast();
    } else {
      this.log = `${this.name(playerId)} pioche et passe`;
      this.advance(1);
    }
  }

  keep(playerId: string) {
    if (this.phase !== 'playing' || this.seats[this.current] !== playerId || !this.drawn) return;
    this.drawn = null;
    this.log = `${this.name(playerId)} garde sa carte et passe`;
    this.advance(1);
  }

  boum(playerId: string) {
    const hand = this.hands.get(playerId);
    if (this.phase !== 'playing' || !hand || hand.length > 2) return;
    this.declared.add(playerId);
    this.exposed.delete(playerId);
    this.log = `💥 ${this.name(playerId)} crie « Boum ! »`;
    this.broadcast();
  }

  /** Attrape un joueur qui n'a plus qu'une carte sans avoir crié « Boum ! » : il pioche 2 cartes. */
  catch(playerId: string, targetId: string) {
    if (this.phase !== 'playing' || playerId === targetId || !this.exposed.has(targetId)) return;
    this.exposed.delete(targetId);
    this.give(targetId, 2);
    this.log = `🫵 ${this.name(playerId)} attrape ${this.name(targetId)}, qui n'a pas crié « Boum ! » : +2 cartes`;
    this.broadcast();
  }

  // --- Vue ----------------------------------------------------------------------

  view(playerId: string): CardView {
    const showHands = this.phase !== 'playing';
    return {
      phase: this.phase,
      round: this.round,
      totalRounds: this.settings.rounds,
      currentPlayerId: this.seats[this.current] ?? '',
      direction: this.direction,
      topCard: this.top,
      currentColor: this.currentColor,
      drawPile: this.drawPile.length,
      seats: this.seats.map((id) => ({
        playerId: id,
        count: this.hands.get(id)?.length ?? 0,
        declared: this.declared.has(id),
        exposed: this.exposed.has(id),
      })),
      hand: this.hands.get(playerId) ?? [],
      drawn: this.seats[this.current] === playerId ? this.drawn : null,
      turnStartedAt: this.turnStartedAt,
      turnEndsAt: this.turnEndsAt,
      log: this.log,
      roundWinnerId: this.roundWinnerId,
      roundPoints: this.roundPoints,
      revealedHands: showHands ? this.seats.map((id) => ({ playerId: id, cards: this.hands.get(id) ?? [] })) : [],
    };
  }

  // --- Déroulé ----------------------------------------------------------------

  private get top(): Card {
    return this.discard[this.discard.length - 1];
  }

  private startRound() {
    if (this.stopped) return;
    this.round++;
    this.phase = 'playing';
    this.drawPile = newDeck();
    this.discard = [];
    this.hands = new Map(this.seats.map((id) => [id, [] as Card[]]));
    this.declared.clear();
    this.exposed.clear();
    this.drawn = null;
    this.direction = 1;
    this.roundWinnerId = null;
    this.roundPoints = 0;
    for (let i = 0; i < this.settings.handSize; i++) for (const id of this.seats) this.give(id, 1);
    // Première carte retournée : un chiffre (pas de spéciale au départ).
    let first = this.drawPile.findIndex((c) => /^\d$/.test(c.value));
    if (first < 0) first = 0;
    const [start] = this.drawPile.splice(first, 1);
    this.discard.push(start);
    this.currentColor = start.color ?? 'feu';
    // Chaque manche commence par le joueur suivant.
    this.current = (this.round - 1) % this.seats.length;
    this.skipDisconnected();
    this.log = `Manche ${this.round} : ${this.name(this.seats[this.current])} commence`;
    this.startTurn();
  }

  private startTurn() {
    clearTimeout(this.timer);
    this.drawn = null;
    this.turnStartedAt = Date.now();
    this.turnEndsAt = this.turnStartedAt + CARD_TURN_MS;
    this.broadcast();
    const id = this.seats[this.current];
    this.timer = setTimeout(() => this.autoPlay(), this.room.players.get(id)?.socketId ? CARD_TURN_MS : 1500);
  }

  /** Temps écoulé (ou joueur absent) : on pioche pour lui et on passe. */
  private autoPlay() {
    if (this.stopped || this.phase !== 'playing') return;
    const id = this.seats[this.current];
    this.exposed.clear();
    if (this.drawn) {
      this.drawn = null;
      this.log = `⏰ ${this.name(id)} n'a pas joué à temps`;
      return this.advance(1);
    }
    this.give(id, 1);
    this.log = `⏰ ${this.name(id)} n'a pas joué à temps : il pioche une carte`;
    this.advance(1);
  }

  private advance(steps: number) {
    this.current = this.nextIndex(steps);
    this.skipDisconnected();
    this.startTurn();
  }

  private nextIndex(steps: number) {
    const n = this.seats.length;
    return (((this.current + this.direction * steps) % n) + n) % n;
  }

  private skipDisconnected() {
    for (let i = 0; i < this.seats.length; i++) {
      if (this.room.players.get(this.seats[this.current])?.socketId) return;
      this.current = this.nextIndex(1);
    }
  }

  /** Distribue n cartes (en remélangeant la défausse si la pioche est vide). */
  private give(playerId: string, n: number): Card[] {
    const hand = this.hands.get(playerId);
    if (!hand) return [];
    const given: Card[] = [];
    for (let i = 0; i < n; i++) {
      if (this.drawPile.length === 0) {
        const top = this.discard.pop();
        this.drawPile = shuffle(this.discard);
        this.discard = top ? [top] : [];
      }
      const c = this.drawPile.pop();
      if (!c) break;
      hand.push(c);
      given.push(c);
    }
    this.refreshBoum(playerId);
    return given;
  }

  /** Met à jour « Boum ! » : protégé tant qu'il reste ≤ 1 carte après l'avoir crié, exposé sinon. */
  private refreshBoum(playerId: string) {
    const count = this.hands.get(playerId)?.length ?? 0;
    if (count > 2) this.declared.delete(playerId);
    if (count === 1 && !this.declared.has(playerId)) this.exposed.add(playerId);
    else this.exposed.delete(playerId);
  }

  private endRound(winnerId: string) {
    clearTimeout(this.timer);
    let points = 0;
    for (const [id, hand] of this.hands) if (id !== winnerId) points += hand.reduce((s, c) => s + cardPoints(c), 0);
    const winner = this.room.players.get(winnerId);
    if (winner) winner.score += points;
    this.roundWinnerId = winnerId;
    this.roundPoints = points;
    this.log = `🎉 ${this.name(winnerId)} n'a plus de cartes et remporte la manche (+${points} pts) !`;
    if (this.round >= this.settings.rounds) return this.endGame();
    this.phase = 'roundEnd';
    this.turnStartedAt = Date.now();
    this.turnEndsAt = this.turnStartedAt + CARD_ROUND_END_MS;
    this.broadcast();
    this.timer = setTimeout(() => this.startRound(), CARD_ROUND_END_MS);
  }

  private endGame() {
    clearTimeout(this.timer);
    this.phase = 'ended';
    this.room.phase = 'ended';
    this.broadcast();
  }

  private removeSeat(id: string) {
    const idx = this.seats.indexOf(id);
    if (idx < 0) return;
    this.drawPile.unshift(...(this.hands.get(id) ?? []));
    this.hands.delete(id);
    this.seats.splice(idx, 1);
    if (idx < this.current) this.current--;
    if (this.current >= this.seats.length) this.current = 0;
  }

  private name(id: string) {
    return this.room.players.get(id)?.pseudo ?? '?';
  }

  private broadcast() {
    if (this.stopped) return;
    for (const id of this.room.players.keys()) this.sendView(id, this.view(id));
    this.onRoomChange();
  }
}
