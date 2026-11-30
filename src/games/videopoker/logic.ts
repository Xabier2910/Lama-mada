import type { Card } from '../cards';
import { Shoe } from '../cards';
import { evaluate5 } from '../pokerEval';

export type VPHand = 'royal' | 'straightFlush' | 'quads' | 'fullHouse' | 'flush' | 'straight' | 'trips' | 'twoPair' | 'jacks';

/** Tabla Jacks or Better 9/6 (pago por moneda). La escalera real con 5 monedas paga 800 por moneda. */
export const VP_PAYTABLE: Record<VPHand, number> = {
  royal: 250,
  straightFlush: 50,
  quads: 25,
  fullHouse: 9,
  flush: 6,
  straight: 4,
  trips: 3,
  twoPair: 2,
  jacks: 1,
};
export const ROYAL_MAX_COINS = 800;

export const VP_NAMES: Record<VPHand, string> = {
  royal: 'Escalera real',
  straightFlush: 'Escalera de color',
  quads: 'Póker',
  fullHouse: 'Full',
  flush: 'Color',
  straight: 'Escalera',
  trips: 'Trío',
  twoPair: 'Doble pareja',
  jacks: 'Jotas o mejor',
};
export const VP_ORDER: VPHand[] = ['royal', 'straightFlush', 'quads', 'fullHouse', 'flush', 'straight', 'trips', 'twoPair', 'jacks'];

export function classifyVP(hand: Card[]): VPHand | null {
  const e = evaluate5(hand);
  switch (e.cat) {
    case 9:
      return 'royal';
    case 8:
      return 'straightFlush';
    case 7:
      return 'quads';
    case 6:
      return 'fullHouse';
    case 5:
      return 'flush';
    case 4:
      return 'straight';
    case 3:
      return 'trips';
    case 2:
      return 'twoPair';
    case 1:
      return e.kickers[0] >= 11 ? 'jacks' : null;
    default:
      return null;
  }
}

/** Multiplicador por moneda según monedas apostadas. */
export function vpPayPerCoin(h: VPHand, coins: number): number {
  return h === 'royal' && coins === 5 ? ROYAL_MAX_COINS : VP_PAYTABLE[h];
}

/** Ronda de video póker: repartir, guardar y cambiar. */
export class VPRound {
  hand: Card[] = [];
  held = [false, false, false, false, false];
  phase: 'deal' | 'draw' | 'done' = 'deal';
  result: VPHand | null = null;

  constructor(
    private deck: Shoe,
    public coins: number,
    public coinValue: number,
  ) {}

  get bet(): number {
    return this.coins * this.coinValue;
  }

  deal(): void {
    this.hand = Array.from({ length: 5 }, () => this.deck.draw());
    this.phase = 'draw';
  }

  toggle(i: number): void {
    if (this.phase !== 'draw') return;
    this.held[i] = !this.held[i];
  }

  draw(): void {
    if (this.phase !== 'draw') throw new Error('No se puede cambiar');
    this.hand = this.hand.map((c, i) => (this.held[i] ? c : this.deck.draw()));
    this.result = classifyVP(this.hand);
    this.phase = 'done';
  }

  /** Fichas devueltas (0 si no hay premio). */
  get payout(): number {
    return this.result ? vpPayPerCoin(this.result, this.coins) * this.coins * this.coinValue : 0;
  }
}
