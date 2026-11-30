import type { Card } from '../cards';
import { Shoe } from '../cards';

/** Valor de una mano de blackjack (los ases valen 11 si no te pasas). */
export function handValue(cs: Card[]): { total: number; soft: boolean } {
  let total = 0;
  let aces = 0;
  for (const c of cs) {
    if (c.rank === 14) {
      aces++;
      total += 11;
    } else total += Math.min(10, c.rank);
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return { total, soft: aces > 0 };
}

export function cardValue(c: Card): number {
  return c.rank === 14 ? 11 : Math.min(10, c.rank);
}

export function isBlackjack(cs: Card[]): boolean {
  return cs.length === 2 && handValue(cs).total === 21;
}

export type HandResult = 'blackjack' | 'win' | 'push' | 'lose' | 'bust';

export interface BJHand {
  cards: Card[];
  bet: number;
  doubled: boolean;
  done: boolean;
  fromSplit: boolean;
  splitAces: boolean;
  result?: HandResult;
  /** Fichas devueltas por esta mano (apuesta + ganancia). */
  payout?: number;
}

export type Phase = 'insurance' | 'player' | 'dealer' | 'done';

export const MAX_HANDS = 4;

/**
 * Una ronda de blackjack: zapato de 6 barajas, el crupier se planta en 17 (también 17 blando),
 * blackjack paga 3:2, seguro 2:1, doblar con dos cartas, dividir hasta 4 manos (ases: una carta cada uno).
 * Las apuestas adicionales (doblar, dividir, seguro) las descuenta la escena; aquí solo se contabilizan.
 */
export class BlackjackRound {
  hands: BJHand[];
  dealer: Card[] = [];
  active = 0;
  phase: Phase = 'player';
  insuranceBet = 0;
  insuranceOffered = false;
  dealerRevealed = false;

  constructor(
    private shoe: Shoe,
    public baseBet: number,
  ) {
    this.hands = [{ cards: [], bet: baseBet, doubled: false, done: false, fromSplit: false, splitAces: false }];
  }

  deal(): void {
    const h = this.hands[0];
    h.cards.push(this.shoe.draw());
    this.dealer.push(this.shoe.draw());
    h.cards.push(this.shoe.draw());
    this.dealer.push(this.shoe.draw());
    if (this.dealer[0].rank === 14) {
      this.insuranceOffered = true;
      this.phase = 'insurance';
      return;
    }
    this.afterPeekPoint();
  }

  get upcard(): Card {
    return this.dealer[0];
  }

  get insuranceCost(): number {
    return Math.floor(this.baseBet / 2);
  }

  /** Responder al seguro (solo si el crupier enseña un as). */
  insurance(take: boolean): void {
    if (this.phase !== 'insurance') throw new Error('No se ofrece seguro');
    this.insuranceBet = take ? this.insuranceCost : 0;
    this.afterPeekPoint();
  }

  /** El crupier mira su carta oculta si enseña un as o un 10. */
  private afterPeekPoint(): void {
    const upVal = cardValue(this.dealer[0]);
    if (upVal >= 10 && isBlackjack(this.dealer)) {
      this.finish();
      return;
    }
    if (isBlackjack(this.hands[0].cards)) {
      this.finish();
      return;
    }
    this.phase = 'player';
  }

  get hand(): BJHand {
    return this.hands[this.active];
  }

  canHit(): boolean {
    return this.phase === 'player' && !this.hand.done && !this.hand.splitAces && handValue(this.hand.cards).total < 21;
  }

  canDouble(): boolean {
    return this.phase === 'player' && this.hand.cards.length === 2 && !this.hand.done && !this.hand.splitAces;
  }

  canSplit(): boolean {
    const h = this.hand;
    return (
      this.phase === 'player' &&
      h.cards.length === 2 &&
      !h.done &&
      this.hands.length < MAX_HANDS &&
      cardValue(h.cards[0]) === cardValue(h.cards[1]) &&
      !(h.splitAces && h.cards[0].rank === 14)
    );
  }

  hit(): Card {
    if (!this.canHit()) throw new Error('No puedes pedir');
    const c = this.shoe.draw();
    this.hand.cards.push(c);
    if (handValue(this.hand.cards).total >= 21) this.endHand();
    return c;
  }

  stand(): void {
    if (this.phase !== 'player') throw new Error('No es tu turno');
    this.endHand();
  }

  /** Dobla: la apuesta de la mano se duplica, una sola carta más. Devuelve la apuesta extra. */
  double(): number {
    if (!this.canDouble()) throw new Error('No puedes doblar');
    const extra = this.hand.bet;
    this.hand.bet *= 2;
    this.hand.doubled = true;
    this.hand.cards.push(this.shoe.draw());
    this.endHand();
    return extra;
  }

  /** Divide la pareja en dos manos. Devuelve la apuesta extra. */
  split(): number {
    if (!this.canSplit()) throw new Error('No puedes dividir');
    const h = this.hand;
    const aces = h.cards[0].rank === 14;
    const second = h.cards.pop()!;
    const nh: BJHand = { cards: [second], bet: h.bet, doubled: false, done: false, fromSplit: true, splitAces: aces };
    h.fromSplit = true;
    h.splitAces = aces;
    this.hands.splice(this.active + 1, 0, nh);
    h.cards.push(this.shoe.draw());
    nh.cards.push(this.shoe.draw());
    if (aces) {
      h.done = true;
      nh.done = true;
      this.advance();
    } else if (handValue(h.cards).total === 21) this.endHand();
    return nh.bet;
  }

  private endHand(): void {
    this.hand.done = true;
    this.advance();
  }

  private advance(): void {
    while (this.active < this.hands.length && this.hands[this.active].done) this.active++;
    if (this.active >= this.hands.length) {
      this.active = this.hands.length - 1;
      this.playDealer();
    } else if (handValue(this.hand.cards).total === 21 && this.hand.cards.length >= 2 && this.hand.fromSplit) {
      // 21 tras dividir: plantarse automáticamente
      this.endHand();
    }
  }

  /** El crupier roba mientras tenga menos de 17 (se planta en cualquier 17). */
  private playDealer(): void {
    this.phase = 'dealer';
    const allBust = this.hands.every((h) => handValue(h.cards).total > 21);
    if (!allBust) while (handValue(this.dealer).total < 17) this.dealer.push(this.shoe.draw());
    this.finish();
  }

  private finish(): void {
    this.phase = 'done';
    this.dealerRevealed = true;
    const dv = handValue(this.dealer).total;
    const dealerBJ = isBlackjack(this.dealer);
    for (const h of this.hands) {
      const pv = handValue(h.cards).total;
      const playerBJ = isBlackjack(h.cards) && !h.fromSplit;
      let r: HandResult;
      if (playerBJ && !dealerBJ) r = 'blackjack';
      else if (dealerBJ) r = playerBJ ? 'push' : 'lose';
      else if (pv > 21) r = 'bust';
      else if (dv > 21 || pv > dv) r = 'win';
      else if (pv === dv) r = 'push';
      else r = 'lose';
      h.result = r;
      h.payout = r === 'blackjack' ? h.bet + Math.floor(h.bet * 1.5) : r === 'win' ? h.bet * 2 : r === 'push' ? h.bet : 0;
    }
  }

  /** Fichas que devuelve el seguro (apuesta + 2:1 si el crupier tiene blackjack). */
  get insurancePayout(): number {
    return this.insuranceBet && isBlackjack(this.dealer) ? this.insuranceBet * 3 : 0;
  }

  /** Total apostado en la ronda (incluye doblar, dividir y seguro). */
  get totalWagered(): number {
    return this.hands.reduce((a, h) => a + h.bet, 0) + this.insuranceBet;
  }

  get totalReturned(): number {
    return this.hands.reduce((a, h) => a + (h.payout ?? 0), 0) + this.insurancePayout;
  }
}
