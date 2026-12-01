import { describe, it, expect } from 'vitest';
import { ROOMS, SOLID_CHARS } from './rooms';

describe('salas', () => {
  for (const room of Object.values(ROOMS)) {
    it(`${room.id}: mapa rectangular y puertas coherentes`, () => {
      const w = room.map[0].length;
      room.map.forEach((row, i) => expect(row.length, `fila ${i}`).toBe(w));
      for (const d of room.doors) {
        const ch = room.map[d.y][d.x];
        expect('DEv').toContain(ch);
        const target = ROOMS[d.to];
        expect(target.doors.find((x) => x.id === d.toDoor), `${d.to}.${d.toDoor}`).toBeTruthy();
      }
      for (const o of room.objects) {
        expect(o.x + o.w).toBeLessThanOrEqual(w);
        expect(o.y + o.h).toBeLessThanOrEqual(room.map.length);
      }
      expect(SOLID_CHARS.has(room.map[room.spawn.y][room.spawn.x])).toBe(false);
    });
  }
});

describe('todos los juegos en todas las salas', () => {
  const GAMES = ['slots', 'roulette', 'blackjack', 'holdem', 'videopoker', 'craps', 'baccarat'];
  const gamesIn = (id: keyof typeof ROOMS) => {
    const r = ROOMS[id];
    const set = new Set<string>();
    for (const row of r.map) {
      if (row.includes('S')) set.add('slots');
      if (row.includes('V')) set.add('videopoker');
    }
    for (const o of r.objects) if (o.interact?.type === 'game') set.add(o.interact.game);
    return set;
  };
  for (const id of ['slots', 'tables', 'bar', 'basement', 'vip'] as const)
    it(`${id}: tiene todos los juegos`, () => {
      const g = gamesIn(id);
      for (const game of GAMES) expect(g.has(game), `${id} sin ${game}`).toBe(true);
    });
  it('la recepción es la recepción: solo la tragaperras del tutorial, sin mesas', () => {
    expect(gamesIn('entrance')).toEqual(new Set(['slots']));
    expect(ROOMS.entrance.objects.filter((o) => o.interact?.type === 'game').map((o) => o.id)).toEqual(['tutslot']);
  });
  it('la Viuda sigue solo en el sótano', () => {
    for (const r of Object.values(ROOMS))
      expect(r.objects.some((o) => o.interact?.type === 'game' && o.interact.game === 'cursed')).toBe(r.id === 'basement');
  });
  it('los objetos no se pisan entre ellos ni con muros', () => {
    for (const r of Object.values(ROOMS)) {
      const used = new Set<string>();
      for (const o of r.objects)
        for (let j = 0; j < o.h; j++)
          for (let i = 0; i < o.w; i++) {
            const k = `${o.x + i},${o.y + j}`;
            if (o.tex) expect(used.has(k), `${r.id} ${o.id} ${k}`).toBe(false);
            used.add(k);
            if (o.y + j < r.map.length - 1) expect(r.map[o.y + j][o.x + i], `${r.id} ${o.id}`).not.toBe('#');
          }
    }
  });
});
