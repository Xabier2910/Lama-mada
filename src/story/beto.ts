import type { SaveData } from '../core/state';
import cfg from '../data/beto.json';
import { minutesUntilEndOf } from '../core/time';

/**
 * Beto, el prestamista del reservado del bar. Lógica pura sobre la partida:
 * préstamos con interés compuesto por día de juego (del reloj del juego), fecha límite, y la "visita"
 * de Scooby, su guardaespaldas, si no pagas (embargo de un objeto o una sala cerrada).
 */
export const BETO = cfg;

const C = {
  debt: 'beto_debt',
  due: 'beto_due_day',
  last: 'beto_last_day',
  visit: 'beto_visit_day',
  borrowed: 'beto_total_borrowed',
};

/** Día de juego actual (el del reloj: cada día va de 7:00 a 4:00). */
export function gameDay(d: SaveData): number {
  return d.time.day;
}

/** Minutos de juego que quedan hasta que acabe el día límite (a las 4:00). 0 si ya ha vencido. */
export function minutesLeft(d: SaveData): number {
  if (!debt(d)) return 0;
  return minutesUntilEndOf(d.time, d.counters[C.due] ?? 0);
}

export function debt(d: SaveData): number {
  return d.counters[C.debt] ?? 0;
}

export function dueDay(d: SaveData): number {
  return d.counters[C.due] ?? 0;
}

/** Interés diario: Beto se ablanda con los amigos de su hijo Daniel. */
export function dailyInterest(d: SaveData): number {
  const family = !!d.flags.father_revealed && (d.friendship.daniel ?? 0) >= cfg.familyFriendship;
  return cfg.dailyInterest * (family ? cfg.familyInterestMult : 1);
}

/** Aplica los intereses de los días que hayan pasado desde la última vez. */
export function accrue(d: SaveData): void {
  const today = gameDay(d);
  const last = d.counters[C.last] ?? today;
  const owed = debt(d);
  if (owed > 0 && today > last) d.counters[C.debt] = Math.ceil(owed * Math.pow(1 + dailyInterest(d), today - last));
  d.counters[C.last] = today;
}

export function canBorrow(d: SaveData, amount: number): boolean {
  accrue(d);
  return debt(d) + amount <= cfg.maxDebt;
}

/** Pides un préstamo: recibes las fichas y la deuda sube. El plazo cuenta desde el primer préstamo. */
export function borrow(d: SaveData, amount: number): boolean {
  if (!canBorrow(d, amount)) return false;
  if (debt(d) === 0) d.counters[C.due] = gameDay(d) + cfg.termDays;
  d.counters[C.debt] = debt(d) + amount;
  d.counters[C.borrowed] = (d.counters[C.borrowed] ?? 0) + amount;
  d.chips += amount;
  return true;
}

/** Deuda que se le añade al jugador sin darle fichas (p. ej. perder a las cartas con Beto). */
export function addDebt(d: SaveData, amount: number): void {
  accrue(d);
  if (debt(d) === 0) d.counters[C.due] = gameDay(d) + cfg.termDays;
  d.counters[C.debt] = debt(d) + amount;
}

export interface PayResult {
  paid: number;
  cleared: boolean;
  returned: string[];
  unblocked: string[];
}

/** Pagas lo que puedas (hasta `amount`). Al saldarlo todo, Beto devuelve lo embargado y abre las salas. */
export function pay(d: SaveData, amount = Infinity): PayResult {
  accrue(d);
  const paid = Math.max(0, Math.min(amount, debt(d), d.chips));
  d.chips -= paid;
  d.counters[C.debt] = debt(d) - paid;
  const res: PayResult = { paid, cleared: false, returned: [], unblocked: [] };
  if (debt(d) === 0) {
    res.cleared = true;
    d.counters[C.due] = 0;
    for (const f of Object.keys(d.flags)) {
      if (f.startsWith('beto_seized:') && d.flags[f]) {
        const item = f.slice('beto_seized:'.length);
        d.flags[item] = true;
        delete d.flags[f];
        res.returned.push(item);
      }
      if (f.startsWith('beto_block:') && d.flags[f]) {
        delete d.flags[f];
        res.unblocked.push(f.slice('beto_block:'.length));
      }
    }
  }
  return res;
}

export function overdue(d: SaveData): boolean {
  return debt(d) > 0 && gameDay(d) > dueDay(d);
}

/** ¿Toca visita de Beto y Scooby? (como mucho una por día de juego) */
export function visitDue(d: SaveData): boolean {
  accrue(d);
  return overdue(d) && (d.counters[C.visit] ?? 0) < gameDay(d);
}

export type Visit = { kind: 'seize'; item: string } | { kind: 'block'; room: string } | { kind: 'warn' };

/** La visita: se lleva un objeto o, si no llevas nada, cierra una sala (que no sea `currentRoom`). */
export function doVisit(d: SaveData, currentRoom: string, unlockedRooms: string[]): Visit {
  d.counters[C.visit] = gameDay(d);
  const item = cfg.seizableItems.find((f) => d.flags[f]);
  if (item) {
    d.flags[item] = false;
    d.flags[`beto_seized:${item}`] = true;
    return { kind: 'seize', item };
  }
  const room = cfg.blockableRooms.find((r) => r !== currentRoom && unlockedRooms.includes(r) && !d.flags[`beto_block:${r}`]);
  if (room) {
    d.flags[`beto_block:${room}`] = true;
    return { kind: 'block', room };
  }
  return { kind: 'warn' };
}

export function roomBlocked(d: SaveData, room: string): boolean {
  return !!d.flags[`beto_block:${room}`];
}
