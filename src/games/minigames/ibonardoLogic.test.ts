import { describe, it, expect } from 'vitest';
import { lendOutcome, duelDraw, DoubleOrNothing, MAX_DOUBLES, LEND_DOUBLE_CHANCE } from './ibonardoLogic';
import { Shoe, cards } from '../cards';
import { createRng } from '../../core/rng';

describe('Ibonardo', () => {
  it('préstamos: casi siempre los pierde, rara vez devuelve el doble', () => {
    const r = createRng(11);
    let doubles = 0;
    for (let i = 0; i < 10000; i++) {
      const o = lendOutcome(100, r);
      if (o.kind === 'double') {
        doubles++;
        expect(o.returned).toBe(200);
      } else expect(o.debtAdded).toBe(100);
    }
    expect(Math.abs(doubles / 10000 - LEND_DOUBLE_CHANCE)).toBeLessThan(0.02);
  });

  it('el duelo de cartas repite los empates', () => {
    const shoe = new Shoe(1, createRng(1), cards('7S 7H KD 2C'));
    const d = duelDraw(shoe);
    expect(d.ties).toBe(1);
    expect(d.win).toBe(true);
  });

  it('doble o nada: dobla, se planta y se pica', () => {
    const g = new DoubleOrNothing(100);
    g.play(true);
    expect(g.pot).toBe(200);
    g.play(true);
    expect(g.pot).toBe(400);
    const r = g.cashOut();
    expect(r).toEqual({ returned: 400, pique: true });
    const g2 = new DoubleOrNothing(100);
    g2.play(true);
    expect(g2.cashOut().pique).toBe(false);
  });

  it('doble o nada: perder deja el bote a cero y hay un máximo de dobles', () => {
    const g = new DoubleOrNothing(50);
    g.play(true);
    g.play(false);
    expect(g.pot).toBe(0);
    expect(g.over).toBe(true);
    const h = new DoubleOrNothing(1);
    h.play(true);
    for (let i = 0; i < MAX_DOUBLES; i++) h.play(true);
    expect(h.canDouble).toBe(false);
    expect(h.pot).toBe(2 * 2 ** MAX_DOUBLES);
  });
});
