import { describe, it, expect } from 'vitest';
import npcsJson from '../story/npcs.json';
import dialogs from '../story/dialogs.json';
import { SCHEDULES, onShift, currentSpot, roomOpen } from './schedule';
import { createNewSave } from '../core/state';
import { parseHM } from '../core/time';
import { ROOM_IDS } from '../config';
import type { NpcDef } from './Npc';

const NPCS = (npcsJson as { npcs: NpcDef[] }).npcs;
const def = (id: string) => NPCS.find((n) => n.id === id)!;

describe('horarios de los NPCs (schedules.json)', () => {
  it('todos los NPCs tienen rutina y todas las rutinas son de NPCs que existen', () => {
    for (const n of NPCS) expect(SCHEDULES.npcs[n.id], n.id).toBeDefined();
    for (const id of Object.keys(SCHEDULES.npcs)) expect(NPCS.some((n) => n.id === id), id).toBe(true);
    for (const shifts of Object.values(SCHEDULES.npcs))
      for (const s of shifts) {
        expect(s.from).toMatch(/^\d\d:\d\d$/);
        expect(s.to).toMatch(/^\d\d:\d\d$/);
        if (s.room) expect(ROOM_IDS).toContain(s.room);
      }
  });

  it('cada NPC tiene diálogo', () => {
    for (const n of NPCS) expect((dialogs as { npcs: Record<string, unknown> }).npcs[n.id], n.id).toBeDefined();
  });

  it('el reservado de Beto solo de 22:00 a 4:00', () => {
    expect(onShift('beto', 'bar', parseHM('21:59'))).toBe(false);
    expect(onShift('beto', 'bar', parseHM('22:00'))).toBe(true);
    expect(onShift('beto', 'bar', parseHM('03:59'))).toBe(true);
    expect(onShift('beto_guard', 'bar', parseHM('12:00'))).toBe(false);
  });

  it('Gilliguayo va de mesa en mesa y se va a las 19:00', () => {
    const d = createNewSave(0, 'story');
    d.time.minute = parseHM('13:00');
    expect(currentSpot(def('gilliguayo'), d)?.room).toBe('bar');
    d.time.minute = parseHM('18:59');
    expect(currentSpot(def('gilliguayo'), d)?.room).toBe('tables');
    d.time.minute = parseHM('19:00');
    expect(currentSpot(def('gilliguayo'), d)).toBeNull();
    d.time.minute = parseHM('11:00');
    expect(currentSpot(def('gilliguayo'), d)).toBeNull();
  });

  it('Yamu: tragaperras por la tarde y bar por la noche', () => {
    const d = createNewSave(0, 'free');
    d.time.minute = parseHM('12:00');
    expect(currentSpot(def('yamu'), d)?.room).toBe('slots');
    d.time.minute = parseHM('23:00');
    expect(currentSpot(def('yamu'), d)?.room).toBe('bar');
  });

  it('por la noche hay más clientes', () => {
    const d = createNewSave(0, 'free');
    const count = (hm: string) => {
      d.time.minute = parseHM(hm);
      return NPCS.filter((n) => n.id.startsWith('patron') && currentSpot(n, d)).length;
    };
    expect(count('23:00')).toBeGreaterThan(count('10:00'));
  });

  it('el portero y la caja están desde las 7:00 (tutorial inicial)', () => {
    const d = createNewSave(0, 'story');
    expect(currentSpot(def('doorman'), d)?.room).toBe('entrance');
    expect(currentSpot(def('cashier'), d)?.room).toBe('entrance');
  });

  it('el sótano abre de noche', () => {
    expect(roomOpen('basement', parseHM('12:00'))).toBe(false);
    expect(roomOpen('basement', parseHM('23:00'))).toBe(true);
    expect(roomOpen('bar', parseHM('08:00'))).toBe(true);
  });
});
