import type { Rng } from '../../core/rng';
import { rng as globalRng } from '../../core/rng';

/**
 * Tragaperras de 5 rodillos x 3 filas con 10 líneas de pago.
 * Símbolos: C cereza, L limón, B campana, R BAR, D diamante, 7 siete, W comodín (estrella de neón), $ moneda de bonus.
 */
export type Sym = 'C' | 'L' | 'B' | 'R' | 'D' | '7' | 'W' | '$';
export const SYMBOLS: Sym[] = ['C', 'L', 'B', 'R', 'D', '7', 'W', '$'];
export const REELS = 5;
export const ROWS = 3;

/** Filas (0 arriba, 1 centro, 2 abajo) por rodillo para cada línea. */
export const PAYLINES: number[][] = [
  [1, 1, 1, 1, 1],
  [0, 0, 0, 0, 0],
  [2, 2, 2, 2, 2],
  [0, 1, 2, 1, 0],
  [2, 1, 0, 1, 2],
  [0, 0, 1, 2, 2],
  [2, 2, 1, 0, 0],
  [1, 0, 0, 0, 1],
  [1, 2, 2, 2, 1],
  [0, 1, 1, 1, 0],
];
export const LINES = PAYLINES.length;

/** Multiplicador de la apuesta por línea para 3, 4 y 5 símbolos. */
export const PAYTABLE: Record<Exclude<Sym, '$'>, [number, number, number]> = {
  C: [6, 14, 45],
  L: [5, 12, 40],
  B: [10, 25, 80],
  R: [15, 50, 150],
  D: [25, 80, 300],
  '7': [40, 150, 600],
  W: [60, 250, 1000],
};
/** Monedas de bonus en cualquier sitio: multiplicador de la apuesta TOTAL. */
export const SCATTER_PAY: Record<number, number> = { 3: 4, 4: 20, 5: 100 };
export const FREE_SPINS = 10;
export const JACKPOT_CONTRIBUTION = 0.02;

function strip(counts: Partial<Record<Sym, number>>): Sym[] {
  const out: Sym[] = [];
  // intercalado para que los símbolos no salgan agrupados
  const pool = Object.entries(counts).flatMap(([s, n]) => Array<Sym>(n as number).fill(s as Sym));
  const step = 7;
  const used = new Array(pool.length).fill(false);
  let i = 0;
  for (let k = 0; k < pool.length; k++) {
    while (used[i % pool.length]) i++;
    used[i % pool.length] = true;
    out.push(pool[i % pool.length]);
    i += step;
  }
  return out;
}

const BASE = { C: 7, L: 7, B: 5, R: 4, D: 3, '7': 2, W: 1, $: 1 };
/** Tiras de los rodillos (ajustadas para devolver ~95 %). */
export const STRIPS: Sym[][] = [
  strip({ ...BASE }),
  strip({ ...BASE, W: 2 }),
  strip({ ...BASE, C: 6, W: 1 }),
  strip({ ...BASE, L: 8, '7': 2 }),
  strip({ ...BASE, C: 8, L: 8 }),
];

/** La Viuda: el tercer rodillo no comparte ningún símbolo con los dos primeros. Nunca paga. */
export const CURSED_STRIPS: Sym[][] = [
  strip({ C: 8, L: 8, B: 6 }),
  strip({ C: 8, L: 8, B: 6 }),
  strip({ R: 8, D: 7, '7': 7 }),
  strip({ C: 6, L: 6, B: 5, R: 4, D: 3, '7': 2 }),
  strip({ C: 6, L: 6, B: 5, R: 4, D: 3, '7': 2 }),
];

export type Grid = Sym[][]; // grid[rodillo][fila]

export function spinGrid(strips: Sym[][] = STRIPS, r: Rng = globalRng): { grid: Grid; stops: number[] } {
  const stops = strips.map((s) => r.int(0, s.length - 1));
  const grid = strips.map((s, i) => [0, 1, 2].map((row) => s[(stops[i] + row) % s.length]));
  return { grid, stops };
}

export interface LineWin {
  line: number;
  sym: Sym;
  count: number;
  amount: number;
  jackpot?: boolean;
}

export interface SpinResult {
  lineWins: LineWin[];
  scatterCount: number;
  scatterWin: number;
  freeSpins: number;
  jackpot: boolean;
  total: number;
}

/** Mejor premio de una línea leyendo de izquierda a derecha (el comodín sustituye a todo menos a $). */
export function evaluateLine(syms: Sym[]): { sym: Sym; count: number; mult: number } | null {
  if (syms[0] === '$') return null;
  // racha de comodines puros
  let wildRun = 0;
  while (wildRun < syms.length && syms[wildRun] === 'W') wildRun++;
  const target = syms.find((s) => s !== 'W');
  let best: { sym: Sym; count: number; mult: number } | null = null;
  if (wildRun >= 3) best = { sym: 'W', count: wildRun, mult: PAYTABLE.W[wildRun - 3] };
  if (target && target !== '$') {
    let n = 0;
    while (n < syms.length && (syms[n] === target || syms[n] === 'W')) n++;
    if (n >= 3) {
      const mult = PAYTABLE[target as Exclude<Sym, '$'>][n - 3];
      if (!best || mult > best.mult) best = { sym: target, count: n, mult };
    }
  }
  return best;
}

export function evaluate(grid: Grid, lineBet: number): SpinResult {
  const lineWins: LineWin[] = [];
  let jackpot = false;
  PAYLINES.forEach((rows, li) => {
    const syms = rows.map((row, reel) => grid[reel][row]);
    const w = evaluateLine(syms);
    if (!w) return;
    const isJackpot = w.sym === 'W' && w.count === 5;
    if (isJackpot) jackpot = true;
    lineWins.push({ line: li, sym: w.sym, count: w.count, amount: w.mult * lineBet, jackpot: isJackpot });
  });
  const scatterCount = grid.flat().filter((s) => s === '$').length;
  const totalBet = lineBet * LINES;
  const scatterWin = (SCATTER_PAY[Math.min(5, scatterCount)] ?? 0) * totalBet;
  const freeSpins = scatterCount >= 3 ? FREE_SPINS : 0;
  const total = lineWins.reduce((a, w) => a + (w.jackpot ? 0 : w.amount), 0) + scatterWin;
  return { lineWins, scatterCount, scatterWin, freeSpins, jackpot, total };
}

/** Simulación de RTP (para tests y ajuste de tiras). Ignora giros gratis encadenados. */
export function simulateRtp(spins: number, strips: Sym[][], r: Rng): number {
  let bet = 0;
  let won = 0;
  let free = 0;
  for (let i = 0; i < spins || free > 0; i++) {
    if (free > 0) free--;
    else bet += LINES;
    const res = evaluate(spinGrid(strips, r).grid, 1);
    won += res.total;
    if (res.jackpot) won += 50_000 / 100; // valor medio del bote a apuesta 1 (orientativo)
    free += res.freeSpins;
  }
  return won / bet;
}
