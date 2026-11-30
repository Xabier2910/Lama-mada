import type { Card } from '../cards';
import { Shoe } from '../cards';
import { evaluateBest, type HandEval } from '../pokerEval';

export type Street = 'preflop' | 'flop' | 'turn' | 'river' | 'showdown' | 'done';

export interface Seat {
  id: string;
  name: string;
  stack: number;
  hole: Card[];
  /** Apostado en la calle actual. */
  bet: number;
  /** Apostado en toda la mano. */
  total: number;
  folded: boolean;
  allIn: boolean;
  /** Eliminado (sin fichas al empezar la mano). */
  out: boolean;
  acted: boolean;
  human: boolean;
}

export type Action = { type: 'fold' } | { type: 'check' } | { type: 'call' } | { type: 'raise'; to: number } | { type: 'allin' };

export interface Legal {
  canCheck: boolean;
  callAmount: number;
  canRaise: boolean;
  minRaiseTo: number;
  maxRaiseTo: number;
}

export interface PotAward {
  seat: number;
  amount: number;
  hand?: HandEval;
}

export function newSeat(id: string, name: string, stack: number, human = false): Seat {
  return { id, name, stack, hole: [], bet: 0, total: 0, folded: false, allIn: false, out: stack <= 0, acted: false, human };
}

/**
 * Una mano de Texas Hold'em No Limit con ciegas, botes laterales y showdown.
 */
export class HoldemHand {
  board: Card[] = [];
  street: Street = 'preflop';
  toAct = -1;
  currentBet = 0;
  minRaise: number;
  sbIdx = -1;
  bbIdx = -1;
  awards: PotAward[] = [];
  log: { seat: number; action: string; amount: number }[] = [];

  constructor(
    public seats: Seat[],
    public dealer: number,
    public sb: number,
    public bb: number,
    private deck: Shoe,
  ) {
    this.minRaise = bb;
  }

  private next(i: number, pred: (s: Seat) => boolean): number {
    const n = this.seats.length;
    for (let k = 1; k <= n; k++) {
      const j = (i + k) % n;
      if (pred(this.seats[j])) return j;
    }
    return -1;
  }

  get inHand(): number[] {
    return this.seats.map((s, i) => (!s.out && !s.folded ? i : -1)).filter((i) => i >= 0);
  }

  get pot(): number {
    return this.seats.reduce((a, s) => a + s.total, 0);
  }

  private post(i: number, amount: number): void {
    const s = this.seats[i];
    const a = Math.min(amount, s.stack);
    s.stack -= a;
    s.bet += a;
    s.total += a;
    if (s.stack === 0) s.allIn = true;
  }

  start(): void {
    for (const s of this.seats) {
      s.hole = [];
      s.bet = 0;
      s.total = 0;
      s.folded = false;
      s.allIn = false;
      s.acted = false;
      s.out = s.stack <= 0;
    }
    const alive = (s: Seat) => !s.out;
    if (this.seats.filter(alive).length < 2) throw new Error('Faltan jugadores');
    if (!alive(this.seats[this.dealer])) this.dealer = this.next(this.dealer, alive);
    const headsUp = this.seats.filter(alive).length === 2;
    this.sbIdx = headsUp ? this.dealer : this.next(this.dealer, alive);
    this.bbIdx = this.next(this.sbIdx, alive);
    for (let r = 0; r < 2; r++) {
      let i = this.sbIdx;
      do {
        this.seats[i].hole.push(this.deck.draw());
        i = this.next(i, alive);
      } while (i !== this.sbIdx);
    }
    this.post(this.sbIdx, this.sb);
    this.post(this.bbIdx, this.bb);
    this.currentBet = this.bb;
    this.minRaise = this.bb;
    this.street = 'preflop';
    this.toAct = this.bbIdx;
    this.checkRoundEnd();
  }

  legal(i = this.toAct): Legal {
    const s = this.seats[i];
    const callAmount = Math.min(s.stack, this.currentBet - s.bet);
    const maxRaiseTo = s.bet + s.stack;
    const minRaiseTo = Math.min(maxRaiseTo, this.currentBet + this.minRaise);
    const others = this.inHand.filter((j) => j !== i && !this.seats[j].allIn);
    return {
      canCheck: callAmount === 0,
      callAmount,
      canRaise: maxRaiseTo > this.currentBet && others.length > 0,
      minRaiseTo,
      maxRaiseTo,
    };
  }

  act(a: Action): void {
    if (this.street === 'done' || this.street === 'showdown') throw new Error('La mano ha terminado');
    const i = this.toAct;
    const s = this.seats[i];
    const L = this.legal(i);
    switch (a.type) {
      case 'fold':
        s.folded = true;
        this.log.push({ seat: i, action: 'fold', amount: 0 });
        break;
      case 'check':
        if (!L.canCheck) throw new Error('No puedes pasar');
        this.log.push({ seat: i, action: 'check', amount: 0 });
        break;
      case 'call':
        this.post(i, L.callAmount);
        this.log.push({ seat: i, action: L.callAmount ? 'call' : 'check', amount: L.callAmount });
        break;
      case 'allin':
      case 'raise': {
        const to = a.type === 'allin' ? L.maxRaiseTo : Math.max(L.minRaiseTo, Math.min(a.to, L.maxRaiseTo));
        if (to <= this.currentBet) {
          // all-in sin llegar a subir: es una igualada parcial
          this.post(i, to - s.bet);
          this.log.push({ seat: i, action: 'call', amount: to });
          break;
        }
        const raiseBy = to - this.currentBet;
        if (raiseBy >= this.minRaise) {
          this.minRaise = raiseBy;
          // una subida completa reabre la acción
          this.seats.forEach((o, j) => j !== i && (o.acted = false));
        }
        this.post(i, to - s.bet);
        this.currentBet = to;
        this.log.push({ seat: i, action: s.allIn ? 'allin' : 'raise', amount: to });
        break;
      }
    }
    s.acted = true;
    this.checkRoundEnd();
  }

  private checkRoundEnd(): void {
    const live = this.inHand;
    if (live.length === 1) {
      this.finishUncontested(live[0]);
      return;
    }
    const canAct = live.filter((j) => !this.seats[j].allIn);
    const pending = canAct.filter((j) => !this.seats[j].acted || this.seats[j].bet < this.currentBet);
    if (pending.length === 0 || (canAct.length <= 1 && canAct.every((j) => this.seats[j].bet >= this.currentBet) && live.length > 1 && this.street !== 'preflop') || (canAct.length === 0)) {
      this.nextStreet();
      return;
    }
    // siguiente en actuar
    let j = this.toAct;
    for (let k = 0; k < this.seats.length; k++) {
      j = (j + 1) % this.seats.length;
      if (pending.includes(j)) break;
    }
    this.toAct = j;
  }

  private nextStreet(): void {
    for (const s of this.seats) {
      s.bet = 0;
      s.acted = false;
    }
    this.currentBet = 0;
    this.minRaise = this.bb;
    const order: Street[] = ['preflop', 'flop', 'turn', 'river', 'showdown'];
    this.street = order[order.indexOf(this.street) + 1];
    if (this.street === 'flop') this.board.push(this.deck.draw(), this.deck.draw(), this.deck.draw());
    else if (this.street === 'turn' || this.street === 'river') this.board.push(this.deck.draw());
    if (this.street === 'showdown') {
      this.showdown();
      return;
    }
    const canAct = this.inHand.filter((j) => !this.seats[j].allIn);
    if (canAct.length <= 1) {
      // todos all-in: se reparten las cartas que faltan
      this.nextStreet();
      return;
    }
    // postflop empieza el primero vivo tras el repartidor
    this.toAct = this.dealer;
    this.checkRoundEnd();
  }

  private finishUncontested(i: number): void {
    const amount = this.pot;
    this.seats[i].stack += amount;
    this.awards = [{ seat: i, amount }];
    this.street = 'done';
    this.toAct = -1;
  }

  /** Reparte el bote principal y los laterales según la mejor mano de cada nivel. */
  private showdown(): void {
    this.street = 'showdown';
    const evals = new Map<number, HandEval>();
    for (const i of this.inHand) evals.set(i, evaluateBest([...this.seats[i].hole, ...this.board]));
    this.awards = distributePots(
      this.seats.map((s) => s.total),
      this.seats.map((s) => s.folded || s.out),
      (i) => evals.get(i)?.score ?? -1,
      this.dealer,
    ).map((a) => ({ ...a, hand: evals.get(a.seat) }));
    for (const a of this.awards) this.seats[a.seat].stack += a.amount;
    this.street = 'done';
    this.toAct = -1;
  }
}

/**
 * Reparte botes con niveles de all-in. `totals[i]` = fichas aportadas por cada asiento.
 * El resto indivisible va al primer ganador a la izquierda del repartidor.
 */
export function distributePots(totals: number[], folded: boolean[], score: (i: number) => number, dealer: number): PotAward[] {
  const n = totals.length;
  const levels = [...new Set(totals.filter((t) => t > 0))].sort((a, b) => a - b);
  const won = new Map<number, number>();
  let prev = 0;
  for (const L of levels) {
    let portion = 0;
    for (const t of totals) portion += Math.max(0, Math.min(t, L) - prev);
    const eligible = totals.map((t, i) => (t >= L && !folded[i] ? i : -1)).filter((i) => i >= 0);
    prev = L;
    if (!eligible.length) {
      // fichas que nadie igualó: vuelven a quien las puso
      const owners = totals.map((t, i) => (t >= L ? i : -1)).filter((i) => i >= 0);
      won.set(owners[0], (won.get(owners[0]) ?? 0) + portion);
      continue;
    }
    const best = Math.max(...eligible.map(score));
    const winners = eligible.filter((i) => score(i) === best);
    // orden desde la izquierda del repartidor
    winners.sort((a, b) => ((a - dealer - 1 + n) % n) - ((b - dealer - 1 + n) % n));
    const share = Math.floor(portion / winners.length);
    let rest = portion - share * winners.length;
    for (const w of winners) {
      won.set(w, (won.get(w) ?? 0) + share + (rest > 0 ? 1 : 0));
      if (rest > 0) rest--;
    }
  }
  return [...won.entries()].map(([seat, amount]) => ({ seat, amount }));
}
