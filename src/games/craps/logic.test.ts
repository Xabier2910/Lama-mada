import { describe, it, expect } from 'vitest';
import { CrapsTable, duelWinner } from './logic';

describe('dados', () => {
  it('salida: 7 y 11 ganan Pass, 2-3-12 pierden; Don\'t Pass empata con 12', () => {
    let t = new CrapsTable();
    t.place('pass', 10);
    expect(t.roll(5, 2).returned).toBe(20);
    t = new CrapsTable();
    t.place('pass', 10);
    expect(t.roll(1, 1).returned).toBe(0);
    t = new CrapsTable();
    t.place('dontPass', 10);
    expect(t.roll(6, 6).events[0].result).toBe('push');
    t = new CrapsTable();
    t.place('dontPass', 10);
    expect(t.roll(1, 2).returned).toBe(20);
  });

  it('punto: repetirlo gana Pass, el 7 lo hace perder', () => {
    const t = new CrapsTable();
    t.place('pass', 10);
    t.place('dontPass', 5);
    const r1 = t.roll(3, 3);
    expect(r1.pointAfter).toBe(6);
    expect(r1.events.length).toBe(0);
    expect(t.canBet('pass')).toBe(false);
    expect(t.roll(2, 2).events.length).toBe(0);
    const r = t.roll(4, 2);
    expect(r.returned).toBe(20);
    expect(t.point).toBeNull();
    const t2 = new CrapsTable();
    t2.place('pass', 10);
    t2.place('dontPass', 10);
    t2.roll(4, 4);
    const r2 = t2.roll(4, 3);
    expect(r2.events.find((e) => e.bet === 'pass')?.result).toBe('lose');
    expect(r2.events.find((e) => e.bet === 'dontPass')?.returned).toBe(20);
  });

  it('Field paga doble con 2 y triple con 12', () => {
    const t = new CrapsTable();
    t.place('field', 10);
    expect(t.roll(1, 1).returned).toBe(30);
    t.place('field', 10);
    expect(t.roll(6, 6).returned).toBe(40);
    t.place('field', 10);
    expect(t.roll(4, 5).returned).toBe(20);
    t.place('field', 10);
    expect(t.roll(3, 4).returned).toBe(0);
  });

  it('Come establece su propio punto', () => {
    const t = new CrapsTable();
    expect(t.canBet('come')).toBe(false);
    t.roll(2, 2); // punto 4
    t.place('come', 10);
    t.roll(5, 4); // come va al 9
    expect(t.comePoints).toEqual([{ num: 9, amount: 10 }]);
    const r = t.roll(6, 3);
    expect(r.events.find((e) => e.bet === 'comePoint')?.returned).toBe(20);
  });

  it('duelo de Oier', () => {
    expect(duelWinner([7, 8, 9, 10, 11], [2, 3, 4, 5, 6])).toBe('player');
    expect(duelWinner([7, 7, 7, 7, 7], [7, 7, 7, 7, 7])).toBe('tie');
  });
});
