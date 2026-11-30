import { describe, it, expect } from 'vitest';
import { evaluate, evaluateLine, simulateRtp, STRIPS, CURSED_STRIPS, PAYTABLE, LINES, spinGrid, type Grid, type Sym } from './logic';
import { createRng } from '../../core/rng';

/** Construye una rejilla a partir de 3 filas de 5 símbolos. */
function g(top: string, mid: string, bot: string): Grid {
  return [0, 1, 2, 3, 4].map((i) => [top[i], mid[i], bot[i]] as Sym[]);
}

describe('tragaperras', () => {
  it('paga 3, 4 y 5 iguales desde la izquierda', () => {
    expect(evaluateLine(['7', '7', '7', 'C', 'L'])).toEqual({ sym: '7', count: 3, mult: PAYTABLE['7'][0] });
    expect(evaluateLine(['B', 'B', 'B', 'B', 'L'])?.count).toBe(4);
    expect(evaluateLine(['C', 'L', 'C', 'C', 'C'])).toBeNull();
    expect(evaluateLine(['L', 'L', 'C', 'C', 'C'])).toBeNull();
  });

  it('el comodín sustituye y elige el mejor premio', () => {
    expect(evaluateLine(['W', '7', '7', 'C', 'C'])).toEqual({ sym: '7', count: 3, mult: PAYTABLE['7'][0] });
    expect(evaluateLine(['C', 'W', 'W', 'W', 'C'])?.count).toBe(5);
    // 3 comodines puros pagan más que 4 cerezas
    expect(evaluateLine(['W', 'W', 'W', 'C', 'L'])?.sym).toBe('W');
    // el comodín no sustituye a la moneda de bonus
    expect(evaluateLine(['$', 'W', 'W', 'C', 'L'])).toBeNull();
  });

  it('evalúa las 10 líneas de la rejilla', () => {
    const r = evaluate(g('CLBRD', '77777', 'LBRDC'), 2);
    const mid = r.lineWins.find((w) => w.line === 0)!;
    expect(mid.sym).toBe('7');
    expect(mid.amount).toBe(PAYTABLE['7'][2] * 2);
  });

  it('3 monedas dan giros gratis y premio de dispersión', () => {
    const r = evaluate(g('$CLBR', 'CL$BR', 'LBRD$'), 1);
    expect(r.scatterCount).toBe(3);
    expect(r.freeSpins).toBe(10);
    expect(r.scatterWin).toBe(4 * LINES);
  });

  it('5 comodines en línea = bote progresivo', () => {
    const r = evaluate(g('CLBRD', 'WWWWW', 'LBRDC'), 1);
    expect(r.jackpot).toBe(true);
  });

  it('la Viuda nunca paga', () => {
    const rng = createRng(9);
    for (let i = 0; i < 5000; i++) {
      const res = evaluate(spinGrid(CURSED_STRIPS, rng).grid, 1);
      expect(res.total).toBe(0);
      expect(res.jackpot).toBe(false);
    }
  });

  it('el retorno teórico está cerca del 95 %', () => {
    const rtp = simulateRtp(150000, STRIPS, createRng(42));
    expect(rtp).toBeGreaterThan(0.88);
    expect(rtp).toBeLessThan(1.0);
  });
});
