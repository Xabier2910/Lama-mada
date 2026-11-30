import { describe, it, expect } from 'vitest';
import { findPath, nearestFreeAround } from './path';
import movement from '../data/movement.json';

const grid = (rows: string[]) => rows.map((r) => [...r].map((c) => c === '#'));

describe('búsqueda de camino (tocar para andar)', () => {
  it('rodea los obstáculos', () => {
    const g = grid(['.....', '.###.', '.....']);
    const p = findPath(g, { x: 0, y: 0 }, { x: 4, y: 2 })!;
    expect(p.length).toBe(6);
    expect(p[p.length - 1]).toEqual({ x: 4, y: 2 });
    for (const t of p) expect(g[t.y][t.x]).toBe(false);
  });

  it('no llega a sitios sólidos o encerrados', () => {
    expect(findPath(grid(['.#.', '###', '...']), { x: 0, y: 0 }, { x: 2, y: 2 })).toBeNull();
    expect(findPath(grid(['..#']), { x: 0, y: 0 }, { x: 2, y: 0 })).toBeNull();
  });

  it('casilla libre más cercana junto a un objeto', () => {
    const g = grid(['.....', '..##.', '.....']);
    // a la izquierda o debajo del objeto: los dos están a 2 pasos
    expect([JSON.stringify({ x: 1, y: 1 }), JSON.stringify({ x: 2, y: 2 })]).toContain(JSON.stringify(nearestFreeAround(g, { x: 2, y: 1, w: 2, h: 1 }, { x: 0, y: 2 })));
  });

  it('la velocidad de andar es un 40 % menor que la antigua (82) y correr es algo más rápido que andar', () => {
    expect(movement.player.walk).toBeGreaterThanOrEqual(82 * 0.55);
    expect(movement.player.walk).toBeLessThanOrEqual(82 * 0.65);
    expect(movement.player.run).toBeGreaterThan(movement.player.walk);
    expect(movement.player.run).toBeLessThan(82);
    for (const v of Object.values(movement.npc)) expect(v).toBeLessThan(movement.player.walk);
  });
});
