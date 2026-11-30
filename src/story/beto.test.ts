import { describe, it, expect } from 'vitest';
import { createNewSave } from '../core/state';
import { DAY_LENGTH } from '../core/time';
import { BETO, accrue, borrow, pay, debt, gameDay, overdue, visitDue, doVisit, roomBlocked, addDebt, minutesLeft } from './beto';


describe('Beto, el prestamista', () => {
  it('presta fichas y fija la fecha límite', () => {
    const d = createNewSave(0, 'free');
    const before = d.chips;
    expect(borrow(d, 2000)).toBe(true);
    expect(d.chips).toBe(before + 2000);
    expect(debt(d)).toBe(2000);
    expect(d.counters.beto_due_day).toBe(gameDay(d) + BETO.termDays);
    expect(minutesLeft(d)).toBe((BETO.termDays + 1) * DAY_LENGTH);
  });

  it('los intereses suben cada día de juego', () => {
    const d = createNewSave(0, 'free');
    borrow(d, 1000);
    d.time.day += 1;
    accrue(d);
    expect(debt(d)).toBe(Math.ceil(1000 * (1 + BETO.dailyInterest)));
    d.time.day += 2;
    accrue(d);
    expect(debt(d)).toBe(Math.ceil(Math.ceil(1000 * (1 + BETO.dailyInterest)) * Math.pow(1 + BETO.dailyInterest, 2)));
  });

  it('Beto se ablanda con los amigos de su hijo (intereses a la mitad)', () => {
    const d = createNewSave(0, 'free');
    borrow(d, 1000);
    d.flags.father_revealed = true;
    d.friendship.daniel = BETO.familyFriendship;
    d.time.day += 1;
    accrue(d);
    expect(debt(d)).toBe(Math.ceil(1000 * (1 + BETO.dailyInterest * BETO.familyInterestMult)));
  });

  it('no presta por encima del máximo', () => {
    const d = createNewSave(0, 'free');
    expect(borrow(d, BETO.maxDebt + 1)).toBe(false);
  });

  it('si no pagas, Scooby embarga un objeto y luego cierra una sala', () => {
    const d = createNewSave(0, 'story');
    d.flags.has_console = true;
    borrow(d, 500);
    d.time.day += BETO.termDays + 1;
    expect(overdue(d)).toBe(true);
    expect(visitDue(d)).toBe(true);
    expect(doVisit(d, 'bar', ['slots', 'tables', 'bar'])).toEqual({ kind: 'seize', item: 'has_console' });
    expect(d.flags.has_console).toBe(false);
    expect(visitDue(d)).toBe(false); // una visita por día
    d.time.day += 1;
    expect(doVisit(d, 'bar', ['slots', 'tables', 'bar'])).toEqual({ kind: 'block', room: 'slots' });
    expect(roomBlocked(d, 'slots')).toBe(true);
    // pagar lo devuelve todo
    d.chips = 1e6;
    const r = pay(d);
    expect(r.cleared).toBe(true);
    expect(r.returned).toContain('has_console');
    expect(r.unblocked).toContain('slots');
    expect(d.flags.has_console).toBe(true);
    expect(roomBlocked(d, 'slots')).toBe(false);
  });

  it('pagos parciales y deuda por perder a las cartas', () => {
    const d = createNewSave(0, 'free');
    addDebt(d, 1000);
    d.chips = 400;
    const r = pay(d);
    expect(r.paid).toBe(400);
    expect(r.cleared).toBe(false);
    expect(debt(d)).toBe(600);
  });
});
