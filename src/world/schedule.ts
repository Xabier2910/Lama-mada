import schedules from '../data/schedules.json';
import { inWindow } from '../core/time';
import { checkCond, type Cond } from '../story/dialogEngine';
import type { SaveData } from '../core/state';
import type { NpcDef, NpcSpot } from './Npc';

/** Horarios de los NPCs y de las salas (src/data/schedules.json). */
export interface Shift {
  from: string;
  to: string;
  room?: string;
}

export const SCHEDULES = schedules as unknown as {
  npcs: Record<string, Shift[]>;
  rooms: Record<string, { from: string; to: string; msg: string }>;
};

/** ¿Está el NPC trabajando a esa hora en esa sala? (sin horario = siempre) */
export function onShift(id: string, room: string, minute: number): boolean {
  const shifts = SCHEDULES.npcs[id];
  if (!shifts) return true;
  return shifts.some((s) => (!s.room || s.room === room) && inWindow(minute, s.from, s.to));
}

/** Sitio donde está ahora el NPC: el primero cuyo `when` se cumple y que encaja con su horario. */
export function currentSpot(def: NpcDef, d: SaveData): NpcSpot | null {
  for (const spot of def.spots) {
    if (!checkCond(spot.when as Cond | undefined, d)) continue;
    if (onShift(def.id, spot.room, d.time.minute)) return spot;
  }
  return null;
}

export function roomOpen(room: string, minute: number): boolean {
  const h = SCHEDULES.rooms[room];
  return !h || inWindow(minute, h.from, h.to);
}

export function roomHoursMsg(room: string): string {
  return SCHEDULES.rooms[room]?.msg ?? 'Está cerrado a estas horas.';
}
