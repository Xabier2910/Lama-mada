import type { Rng } from '../../core/rng';
import type { Card } from '../cards';
import { Shoe } from '../cards';

/** Probabilidad de que Ibonardo devuelva el doble de lo prestado (casi nunca). */
export const LEND_DOUBLE_CHANCE = 0.12;

export type LendOutcome = { kind: 'double'; returned: number } | { kind: 'lost'; debtAdded: number };

/** Le prestas fichas: rara vez te devuelve el doble; casi siempre las pierde y te debe más. */
export function lendOutcome(amount: number, r: Rng): LendOutcome {
  if (r.chance(LEND_DOUBLE_CHANCE)) return { kind: 'double', returned: amount * 2 };
  return { kind: 'lost', debtAdded: amount };
}

/** Una mano de "doble o nada": cada uno saca una carta; si empatan, se repite. */
export function duelDraw(shoe: Shoe): { mine: Card; his: Card; win: boolean; ties: number } {
  let ties = 0;
  for (;;) {
    if (shoe.remaining < 2) shoe.shuffle();
    const mine = shoe.draw();
    const his = shoe.draw();
    if (mine.rank !== his.rank) return { mine, his, win: mine.rank > his.rank, ties };
    ties++;
  }
}

export const MAX_DOUBLES = 6;
/** Si te plantas con al menos esto (x apuesta), Ibonardo se pica y pide revancha. */
export const PIQUE_MULT = 4;

/** Estado de una partida de doble o nada. */
export class DoubleOrNothing {
  pot = 0;
  doubles = 0;
  over = false;

  constructor(public stake: number) {}

  /** Resultado de la primera mano o de un "doble o nada". */
  play(win: boolean): void {
    if (this.over) throw new Error('La partida ha terminado');
    if (!win) {
      this.pot = 0;
      this.over = true;
      return;
    }
    this.pot = this.pot === 0 ? this.stake * 2 : this.pot * 2;
    if (this.pot > this.stake * 2) this.doubles++;
    if (this.doubles >= MAX_DOUBLES) this.over = true;
  }

  get canDouble(): boolean {
    return !this.over && this.pot > 0 && this.doubles < MAX_DOUBLES;
  }

  /** Te plantas: devuelve lo que te llevas y si Ibonardo se pica. */
  cashOut(): { returned: number; pique: boolean } {
    this.over = true;
    return { returned: this.pot, pique: this.pot >= this.stake * PIQUE_MULT };
  }
}
