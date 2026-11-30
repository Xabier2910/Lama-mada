import { describe, it, expect } from 'vitest';
import { HoldemHand, newSeat, distributePots } from './engine';
import { decide } from './bots';
import { Shoe, cards } from '../cards';
import { createRng } from '../../core/rng';

/** Reparto: 2 rondas empezando por la ciega pequeña, luego flop/turn/river. */
function hand(n: number, preset: string, stacks = [1000, 1000, 1000, 1000], dealer = 0) {
  const seats = Array.from({ length: n }, (_, i) => newSeat(`p${i}`, `P${i}`, stacks[i], i === 0));
  const h = new HoldemHand(seats, dealer, 10, 20, new Shoe(1, createRng(1), cards(preset)));
  h.start();
  return h;
}

describe('Texas Hold\'em', () => {
  it('ciegas y orden de acción (3 jugadores)', () => {
    // repartidor 0, ciega pequeña 1, grande 2 -> actúa 0
    const h = hand(3, 'AS KS QS AH KH QH 2C 3C 4C 5C 6C');
    expect(h.seats[1].bet).toBe(10);
    expect(h.seats[2].bet).toBe(20);
    expect(h.toAct).toBe(0);
  });

  it('mano a mano: el repartidor es la ciega pequeña y habla primero preflop', () => {
    const h = hand(2, 'AS KS AH KH 2C 3C 4C 5C 6C');
    expect(h.sbIdx).toBe(0);
    expect(h.toAct).toBe(0);
    h.act({ type: 'call' });
    expect(h.street).toBe('preflop');
    expect(h.toAct).toBe(1); // la ciega grande puede subir
    h.act({ type: 'check' });
    expect(h.street).toBe('flop');
    expect(h.toAct).toBe(1);
  });

  it('si todos se retiran, el último se lleva el bote', () => {
    const h = hand(3, 'AS KS QS AH KH QH 2C 3C 4C 5C 6C');
    h.act({ type: 'fold' });
    h.act({ type: 'fold' });
    expect(h.street).toBe('done');
    expect(h.awards).toEqual([{ seat: 2, amount: 30 }]);
    expect(h.seats[2].stack).toBe(1010);
  });

  it('showdown: gana la mejor mano', () => {
    // asientos 0,1: 0 recibe AS AH, 1 recibe 7C 2D (repartidor 0 = ciega pequeña en mano a mano)
    const h = hand(2, 'AS 7C AH 2D KD 9S 4H JC 3S');
    h.act({ type: 'call' });
    h.act({ type: 'check' });
    for (const st of ['flop', 'turn', 'river']) {
      expect(h.street).toBe(st);
      h.act({ type: 'check' });
      h.act({ type: 'check' });
    }
    expect(h.street).toBe('done');
    expect(h.awards[0].seat).toBe(0);
    expect(h.awards[0].amount).toBe(40);
  });

  it('all-in reparte el resto del tablero', () => {
    const h = hand(2, 'AS 7C AH 2D KD 9S 4H JC 3S', [500, 1000]);
    h.act({ type: 'allin' });
    h.act({ type: 'call' });
    expect(h.board.length).toBe(5);
    expect(h.street).toBe('done');
    expect(h.seats[0].stack).toBe(1000);
    expect(h.seats[1].stack).toBe(500);
  });

  it('botes laterales', () => {
    // A puso 100 (all-in), B y C pusieron 300. A tiene la mejor mano, B la segunda.
    const scores = [3, 2, 1];
    const aw = distributePots([100, 300, 300], [false, false, false], (i) => scores[i], 0);
    expect(aw.find((a) => a.seat === 0)?.amount).toBe(300);
    expect(aw.find((a) => a.seat === 1)?.amount).toBe(400);
    expect(aw.find((a) => a.seat === 2)).toBeUndefined();
  });

  it('bote dividido y fichas impares', () => {
    const aw = distributePots([50, 50, 51], [false, false, true], (i) => (i < 2 ? 5 : 0), 0);
    const total = aw.reduce((a, x) => a + x.amount, 0);
    expect(total).toBe(151);
    expect(Math.abs(aw[0].amount - aw[1].amount)).toBeLessThanOrEqual(1);
  });

  it('los bots siempre eligen acciones legales', () => {
    const rng = createRng(5);
    for (let k = 0; k < 15; k++) {
      const seats = ['calm', 'aggressive', 'math', 'velvet', 'allin'].map((p) => newSeat(p, p, 2000));
      const h = new HoldemHand(seats, k % 4, 25, 50, new Shoe(1, rng));
      h.start();
      let guard = 0;
      while (h.street !== 'done' && guard++ < 100) {
        const p = h.seats[h.toAct].id as 'calm';
        h.act(decide(h, h.toAct, p, rng));
      }
      expect(h.street).toBe('done');
      expect(h.seats.reduce((a, s) => a + s.stack, 0)).toBe(10000);
    }
  });
});

describe('bot de Ibonardo', () => {
  it('va all-in con cualquier cosa', () => {
    const rng = createRng(2);
    const seats = [newSeat('me', 'Yo', 1000, true), newSeat('ibonardo', 'Ibonardo', 1000)];
    const h = new HoldemHand(seats, 1, 10, 20, new Shoe(1, rng));
    h.start();
    // en mano a mano el repartidor (Ibonardo) habla primero
    expect(h.toAct).toBe(1);
    expect(decide(h, 1, 'allin', rng)).toEqual({ type: 'allin' });
  });
});
