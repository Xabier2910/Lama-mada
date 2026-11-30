import { describe, it, expect } from 'vitest';
import { makeBet, betNumbers, settle, betReturn, WHEEL_ORDER, RED_NUMBERS } from './logic';

describe('ruleta europea', () => {
  it('la rueda tiene 37 números distintos y 18 rojos', () => {
    expect(new Set(WHEEL_ORDER).size).toBe(37);
    expect(RED_NUMBERS.size).toBe(18);
  });

  it('pagos de cada apuesta', () => {
    expect(betReturn(makeBet('straight', 10, 17), 17)).toBe(360);
    expect(betReturn(makeBet('split', 10, 17, 20), 20)).toBe(180);
    expect(betReturn(makeBet('street', 10, 6), 17)).toBe(120);
    expect(betReturn(makeBet('corner', 10, 17), 21)).toBe(90);
    expect(betReturn(makeBet('dozen', 10, 2), 13)).toBe(30);
    expect(betReturn(makeBet('column', 10, 2), 17)).toBe(30);
    expect(betReturn(makeBet('red', 10), 1)).toBe(20);
    expect(betReturn(makeBet('black', 10), 1)).toBe(0);
    expect(betReturn(makeBet('even', 10), 2)).toBe(20);
    expect(betReturn(makeBet('odd', 10), 2)).toBe(0);
    expect(betReturn(makeBet('low', 10), 18)).toBe(20);
    expect(betReturn(makeBet('high', 10), 19)).toBe(20);
  });

  it('el 0 hace perder todas las de fuera', () => {
    const outside = (['red', 'black', 'even', 'odd', 'low', 'high'] as const).map((k) => makeBet(k, 10));
    const dz = [1, 2, 3].map((d) => makeBet('dozen', 10, d));
    const col = [1, 2, 3].map((c) => makeBet('column', 10, c));
    expect(settle([...outside, ...dz, ...col], 0)).toBe(0);
    expect(settle([makeBet('straight', 10, 0)], 0)).toBe(360);
  });

  it('valida caballos, calles y cuadros', () => {
    expect(betNumbers('split', 1, 2)).toEqual([1, 2]);
    expect(betNumbers('split', 2, 5)).toEqual([2, 5]);
    expect(betNumbers('split', 0, 3)).toEqual([0, 3]);
    expect(() => betNumbers('split', 3, 4)).toThrow();
    expect(() => betNumbers('split', 1, 5)).toThrow();
    expect(betNumbers('street', 12)).toEqual([34, 35, 36]);
    expect(betNumbers('corner', 32)).toEqual([32, 33, 35, 36]);
    expect(() => betNumbers('corner', 33)).toThrow();
    expect(betNumbers('column', 1)).toContain(34);
    expect(betNumbers('column', 3)).toContain(36);
  });

  it('cobertura: la suma de 37 plenos de 1 devuelve 36', () => {
    const bets = Array.from({ length: 37 }, (_, n) => makeBet('straight', 1, n));
    for (let r = 0; r <= 36; r++) expect(settle(bets, r)).toBe(36);
  });
});
