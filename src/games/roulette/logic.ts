import { RED_NUMBERS, WHEEL_ORDER } from '../rouletteNumbers';
import type { Rng } from '../../core/rng';
import { rng as globalRng } from '../../core/rng';

export { RED_NUMBERS, WHEEL_ORDER };

export type BetKind =
  | 'straight'
  | 'split'
  | 'street'
  | 'corner'
  | 'dozen'
  | 'column'
  | 'red'
  | 'black'
  | 'even'
  | 'odd'
  | 'low'
  | 'high';

export interface RBet {
  kind: BetKind;
  numbers: number[];
  amount: number;
}

/** Pago "x a 1" de cada tipo de apuesta (ruleta europea). */
export const PAYOUT: Record<BetKind, number> = {
  straight: 35,
  split: 17,
  street: 11,
  corner: 8,
  dozen: 2,
  column: 2,
  red: 1,
  black: 1,
  even: 1,
  odd: 1,
  low: 1,
  high: 1,
};

export const KIND_NAME: Record<BetKind, string> = {
  straight: 'Pleno',
  split: 'Caballo',
  street: 'Calle',
  corner: 'Cuadro',
  dozen: 'Docena',
  column: 'Columna',
  red: 'Rojo',
  black: 'Negro',
  even: 'Par',
  odd: 'Impar',
  low: 'Falta (1-18)',
  high: 'Pasa (19-36)',
};

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

export function isRed(n: number): boolean {
  return RED_NUMBERS.has(n);
}

/** Números que cubre una apuesta. Lanza error si no es válida. */
export function betNumbers(kind: BetKind, arg = 0, arg2 = 0): number[] {
  switch (kind) {
    case 'straight':
      if (arg < 0 || arg > 36) throw new Error('Número fuera de rango');
      return [arg];
    case 'split': {
      const [a, b] = [Math.min(arg, arg2), Math.max(arg, arg2)];
      const ok =
        (a === 0 && b >= 1 && b <= 3) ||
        (a >= 1 && b <= 36 && (b - a === 3 || (b - a === 1 && Math.ceil(a / 3) === Math.ceil(b / 3))));
      if (!ok) throw new Error('Caballo no válido');
      return [a, b];
    }
    case 'street': {
      // arg = número de calle 1..12
      if (arg < 1 || arg > 12) throw new Error('Calle no válida');
      return [arg * 3 - 2, arg * 3 - 1, arg * 3];
    }
    case 'corner': {
      // arg = número inferior izquierdo del cuadro (no puede estar en la fila de arriba)
      if (arg < 1 || arg > 32 || arg % 3 === 0) throw new Error('Cuadro no válido');
      return [arg, arg + 1, arg + 3, arg + 4];
    }
    case 'dozen':
      if (arg < 1 || arg > 3) throw new Error('Docena no válida');
      return range(arg * 12 - 11, arg * 12);
    case 'column':
      if (arg < 1 || arg > 3) throw new Error('Columna no válida');
      return range(1, 36).filter((n) => (n - arg) % 3 === 0);
    case 'red':
      return range(1, 36).filter(isRed);
    case 'black':
      return range(1, 36).filter((n) => !isRed(n));
    case 'even':
      return range(1, 36).filter((n) => n % 2 === 0);
    case 'odd':
      return range(1, 36).filter((n) => n % 2 === 1);
    case 'low':
      return range(1, 18);
    case 'high':
      return range(19, 36);
  }
}

export function makeBet(kind: BetKind, amount: number, arg = 0, arg2 = 0): RBet {
  return { kind, numbers: betNumbers(kind, arg, arg2), amount };
}

/** Fichas devueltas por una apuesta (apuesta + ganancia, o 0). */
export function betReturn(bet: RBet, result: number): number {
  return bet.numbers.includes(result) ? bet.amount * (PAYOUT[bet.kind] + 1) : 0;
}

export function settle(bets: RBet[], result: number): number {
  return bets.reduce((a, b) => a + betReturn(b, result), 0);
}

export function spinWheel(r: Rng = globalRng): number {
  return r.int(0, 36);
}

/** Clave única de una apuesta (para apilar fichas en el mismo sitio). */
export function betKey(b: Pick<RBet, 'kind' | 'numbers'>): string {
  return `${b.kind}:${[...b.numbers].sort((x, y) => x - y).join(',')}`;
}
