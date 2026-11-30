import { describe, it, expect } from 'vitest';
import {
  parseHM, hhmm, clockLabel, inWindow, phaseAt, advance, crossed, newClock, nextDay, summarizeDay,
  passOutPenalty, minutesUntilEndOf, formatSpan, msPerMinute, minutesPerRound, DAY_START, DAY_END, DAY_LENGTH, WARN_AT, TIME,
} from './time';

describe('reloj del juego', () => {
  it('el día va de 7:00 a 4:00 (21 horas, unos 21 minutos reales)', () => {
    expect(DAY_START).toBe(7 * 60);
    expect(DAY_END).toBe(28 * 60);
    expect(DAY_LENGTH).toBe(21 * 60);
    expect((DAY_LENGTH * msPerMinute('normal')) / 60000).toBe(21);
    expect(msPerMinute('slow')).toBeGreaterThan(msPerMinute('normal'));
    expect(msPerMinute('fast')).toBeLessThan(msPerMinute('normal'));
  });

  it('las horas de madrugada son del mismo día', () => {
    expect(parseHM('02:30')).toBe(26 * 60 + 30);
    expect(parseHM('21:45')).toBe(21 * 60 + 45);
    expect(hhmm(26 * 60 + 30)).toBe('02:30');
    expect(clockLabel({ day: 3, minute: parseHM('21:45') })).toBe('MIÉ · DÍA 3 · 21:45');
    expect(clockLabel({ day: 1, minute: DAY_START })).toBe('LUN · DÍA 1 · 07:00');
  });

  it('franjas horarias (también las que cruzan la medianoche)', () => {
    expect(inWindow(parseHM('23:00'), '22:00', '04:00')).toBe(true);
    expect(inWindow(parseHM('03:59'), '22:00', '04:00')).toBe(true);
    expect(inWindow(parseHM('21:59'), '22:00', '04:00')).toBe(false);
    expect(inWindow(parseHM('19:00'), '15:00', '19:00')).toBe(false);
    expect(phaseAt(parseHM('10:00'))).toBe('day');
    expect(phaseAt(parseHM('19:30'))).toBe('dusk');
    expect(phaseAt(parseHM('23:00'))).toBe('night');
    expect(phaseAt(parseHM('03:00'))).toBe('late');
  });

  it('avanza minuto a minuto, avisa a las 3:30 y se para a las 4:00', () => {
    const c = newClock({ chips: 1000, rounds: 0, quests: 0 });
    c.minute = parseHM('18:58');
    const s1 = advance(c, 5);
    expect(crossed(s1, '19:00')).toBe(true);
    expect(s1.hourChanged).toBe(true);
    expect(hhmm(c.minute)).toBe('19:03');
    c.minute = WARN_AT - 1;
    expect(advance(c, 1).warned).toBe(true);
    const s2 = advance(c, 120);
    expect(s2.ended).toBe(true);
    expect(c.minute).toBe(DAY_END);
    expect(advance(c, 10).passed).toEqual([]);
  });

  it('cada ronda en las mesas hace avanzar el reloj', () => {
    expect(minutesPerRound('blackjack')).toBe(TIME.perRound.blackjack);
    expect(minutesPerRound('roulette')).toBeGreaterThan(0);
    expect(minutesPerRound('inventado')).toBe(TIME.defaultPerRound);
  });

  it('resumen del día, penalización al desmayarse y día siguiente', () => {
    const c = newClock({ chips: 1000, rounds: 4, quests: 1 }, 2);
    const sum = summarizeDay(c, { chips: 1500, rounds: 10, quests: 2 }, true, 75);
    expect(sum).toMatchObject({ day: 2, net: 500, rounds: 6, quests: 1, fever: null, penalty: 75, passedOut: true });
    expect(passOutPenalty(1000)).toBe(50);
    expect(passOutPenalty(0)).toBe(0);
    nextDay(c, { chips: 1425, rounds: 10, quests: 2 });
    expect(c).toMatchObject({ day: 3, minute: DAY_START, startChips: 1425, startRounds: 10 });
  });

  it('plazos en días de juego (para Beto)', () => {
    expect(minutesUntilEndOf({ day: 1, minute: DAY_START }, 1)).toBe(DAY_LENGTH);
    expect(minutesUntilEndOf({ day: 1, minute: DAY_START }, 3)).toBe(3 * DAY_LENGTH);
    expect(minutesUntilEndOf({ day: 5, minute: DAY_START }, 3)).toBe(0);
    expect(formatSpan(DAY_LENGTH + 125)).toBe('1 día y 2 h');
    expect(formatSpan(200)).toBe('3 h y 20 min');
    expect(formatSpan(45)).toBe('45 min');
  });
});
