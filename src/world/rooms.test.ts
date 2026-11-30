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
