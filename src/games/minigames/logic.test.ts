import { describe, it, expect } from 'vitest';
import { hiLoResult, withBonus, arcadePrize, Snake, coinFlip } from './logic';
import { createRng } from '../../core/rng';

describe('minijuegos', () => {
  it('mayor/menor: el empate gana Lukeng', () => {
    expect(hiLoResult(7, 9, 'mayor')).toBe(true);
    expect(hiLoResult(7, 9, 'menor')).toBe(false);
    expect(hiLoResult(7, 7, 'mayor')).toBe(false);
  });

  it('cara o cruz es aproximadamente 50/50', () => {
    const r = createRng(3);
    let caras = 0;
    for (let i = 0; i < 10000; i++) if (coinFlip(r) === 'cara') caras++;
    expect(Math.abs(caras - 5000)).toBeLessThan(250);
  });

  it('bonus de amistad solo sobre la ganancia', () => {
    expect(withBonus(100, 200, 1.1)).toBe(210);
    expect(withBonus(100, 0, 1.1)).toBe(0);
    expect(withBonus(100, 100, 1.1)).toBe(100);
  });

  it('serpiente: come, crece y muere contra la pared', () => {
    const s = new Snake(10, 5, createRng(1));
    s.food = { x: s.body[0].x + 1, y: s.body[0].y };
    expect(s.step()).toBe(true);
    expect(s.body.length).toBe(4);
    s.turn({ x: -1, y: 0 }); // media vuelta: ignorada
    expect(s.nextDir).toEqual({ x: 1, y: 0 });
    for (let i = 0; i < 10; i++) s.step();
    expect(s.alive).toBe(false);
    expect(arcadePrize(30)).toBe(550);
  });
});
