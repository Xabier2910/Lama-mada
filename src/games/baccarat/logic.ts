import type { Card } from '../cards';
import { Shoe } from '../cards';

/** Valor de baccarat: As 1, 2-9 su número, 10 y figuras 0. */
export function bacValue(c: Card): number {
  if (c.rank === 14) return 1;
  if (c.rank >= 10) return 0;
  return c.rank;
}

export function bacTotal(cs: Card[]): number {
  return cs.reduce((a, c) => a + bacValue(c), 0) % 10;
}

/** ¿Roba la banca su tercera carta? (p3 = tercera carta del jugador o null si se plantó) */
export function bankerDraws(bankerTotal: number, p3: Card | null): boolean {
  if (p3 === null) return bankerTotal <= 5;
  const v = bacValue(p3);
  switch (bankerTotal) {
    case 0:
    case 1:
    case 2:
      return true;
    case 3:
      return v !== 8;
    case 4:
      return v >= 2 && v <= 7;
    case 5:
      return v >= 4 && v <= 7;
    case 6:
      return v === 6 || v === 7;
    default:
      return false;
  }
}

export type BacSide = 'player' | 'banker' | 'tie';

export interface BacResult {
  player: Card[];
  banker: Card[];
  playerTotal: number;
  bankerTotal: number;
  winner: BacSide;
  natural: boolean;
}

/** Reparte una mano completa de punto banco con las reglas de tercera carta. */
export function playBaccarat(shoe: Shoe): BacResult {
  const player = [shoe.draw()];
  const banker = [shoe.draw()];
  player.push(shoe.draw());
  banker.push(shoe.draw());
  let pt = bacTotal(player);
  let bt = bacTotal(banker);
  const natural = pt >= 8 || bt >= 8;
  if (!natural) {
    let p3: Card | null = null;
    if (pt <= 5) {
      p3 = shoe.draw();
      player.push(p3);
      pt = bacTotal(player);
    }
    if (bankerDraws(bt, p3)) {
      banker.push(shoe.draw());
      bt = bacTotal(banker);
    }
  }
  const winner: BacSide = pt > bt ? 'player' : bt > pt ? 'banker' : 'tie';
  return { player, banker, playerTotal: pt, bankerTotal: bt, winner, natural };
}

/** Fichas devueltas por una apuesta. Banca paga 0,95:1; empate 8:1; Jugador/Banca empatan con empate. */
export function bacReturn(side: BacSide, amount: number, winner: BacSide): number {
  if (winner === 'tie') return side === 'tie' ? amount * 9 : amount;
  if (side !== winner) return 0;
  return side === 'player' ? amount * 2 : amount + Math.floor(amount * 0.95);
}
