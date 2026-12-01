import { describe, it, expect } from 'vitest';
import { ROOMS, SOLID_CHARS } from './rooms';
import npcsJson from '../story/npcs.json';
import collectibles from '../story/collectibles.json';
import { findPath } from './path';

type Spot = { room: string; x: number; y: number; points?: [number, number][] };

describe('colocación de máquinas y mesas', () => {
  for (const room of Object.values(ROOMS)) {
    const solid = room.map.map((row) => [...row].map((ch) => SOLID_CHARS.has(ch)));
    for (const o of room.objects) for (let j = 0; j < o.h; j++) for (let i = 0; i < o.w; i++) if (solid[o.y + j]) solid[o.y + j][o.x + i] = true;
    it(`${room.id}: NPCs, coleccionables y puertas siguen accesibles`, () => {
      for (const n of (npcsJson as { npcs: { id: string; spots: Spot[] }[] }).npcs)
        for (const s of n.spots.filter((x) => x.room === room.id)) {
          expect(solid[Math.floor(s.y)]?.[Math.floor(s.x)], `${n.id} en ${s.x},${s.y}`).toBe(false);
          for (const [px, py] of s.points ?? []) expect(solid[py][px], `${n.id} punto ${px},${py}`).toBe(false);
        }
      for (const c of collectibles.items as { id: string; at?: { room: string; x: number; y: number; high?: boolean } }[])
        if (c.at && c.at.room === room.id && !c.at.high) expect(solid[c.at.y][c.at.x], c.id).toBe(false);
      // desde la entrada de cada puerta se llega a todas las demás
      const inside = room.doors.map((d) => ({ x: d.x, y: d.y <= 1 ? d.y + 1 : d.y - 1 }));
      for (const a of inside) for (const b of inside) if (a !== b) expect(findPath(solid, a, b), `${room.id} ${a.x},${a.y}->${b.x},${b.y}`).not.toBeNull();
      const sp = room.spawn;
      for (const b of inside) expect(findPath(solid, sp, b)).not.toBeNull();
    });
  }
});
