import { describe, it, expect } from 'vitest';
import { createNewSave } from '../core/state';
import { canAdvance, advanceChapter, chapterProgress, checkBankruptcy, tournamentResult, CHAPTERS, RULES } from './progression';
import { checkCond } from './dialogEngine';
import dialogs from './dialogs.json';

function story() {
  return createNewSave(0, 'story');
}

describe('progresión de capítulos', () => {
  it('capítulo 1: fichas + hablar con Don Pollo + 1 recorte', () => {
    const d = story();
    expect(canAdvance(d)).toBe(false);
    d.chips = 2500;
    d.flags.talked_oldman = true;
    expect(canAdvance(d)).toBe(false);
    d.collectibles.push('c02'); // foto: no cuenta como recorte
    expect(canAdvance(d)).toBe(false);
    d.collectibles.push('c01');
    expect(canAdvance(d)).toBe(true);
    const ch = advanceChapter(d);
    expect(ch?.id).toBe(1);
    expect(d.chapter).toBe(2);
    expect(d.pendingCutscene).toBe('ch1_end');
    expect(d.chapterStartChips).toBe(2500);
  });

  it('los retos de juego cuentan desde el inicio del capítulo (todo está disponible desde el capítulo 1)', () => {
    const d = story();
    d.chapter = 2;
    d.chips = 10000;
    d.counters.bj_wins = 20; // jugadas en el capítulo 1
    d.counters.roulette_straight = 3;
    d.chapterCounterSnapshot = { bj_wins: 20, roulette_straight: 3 };
    expect(canAdvance(d)).toBe(false);
    d.counters.bj_wins = 25;
    d.counters.roulette_straight = 4;
    expect(canAdvance(d)).toBe(true);
  });

  it('las fichas solo cuentan en el momento de pasar', () => {
    const d = story();
    Object.assign(d, { chapter: 2, chips: 10000 });
    d.counters.bj_wins = 5;
    d.counters.roulette_straight = 1;
    advanceChapter(d);
    expect(d.chapter).toBe(3);
    d.chips = 50; // después ya no importa
    expect(d.chapter).toBe(3);
  });

  it('progreso con barras: valores limitados al objetivo', () => {
    const d = story();
    d.chips = 9999;
    const p = chapterProgress(d);
    expect(p[0]).toMatchObject({ current: 2500, target: 2500, done: true });
    expect(p[1].done).toBe(false);
  });

  it('el capítulo 5 no avanza solo y el modo libre no tiene capítulos', () => {
    const d = story();
    d.chapter = 5;
    d.flags.vip_paid = true;
    expect(canAdvance(d)).toBe(false);
    const f = createNewSave(0, 'free');
    f.chips = 1e6;
    expect(canAdvance(f)).toBe(false);
  });

  it('todos los requisitos de los capítulos son alcanzables', () => {
    expect(CHAPTERS.length).toBe(5);
    expect(CHAPTERS[3].requirements.find((r) => r.type === 'collectibles')).toMatchObject({ target: 6 });
  });
});

describe('bancarrota', () => {
  it('préstamo de 500 una vez por capítulo y luego reinicio', () => {
    const d = story();
    d.chapter = 2;
    d.chapterStartChips = 2600;
    d.chapterCounterSnapshot = { bj_wins: 1 };
    d.counters.bj_wins = 4;
    d.chips = 50;
    expect(checkBankruptcy(d)).toBe('loan');
    expect(d.chips).toBe(550);
    d.chips = 99;
    expect(checkBankruptcy(d)).toBe('restart');
    expect(d.chips).toBe(2600);
    expect(d.counters.bj_wins).toBe(1);
    expect(d.loanUsedThisChapter).toBe(false);
    d.chips = 100;
    expect(checkBankruptcy(d)).toBe('none');
  });

  it('el préstamo se renueva al cambiar de capítulo', () => {
    const d = story();
    d.chips = 10;
    checkBankruptcy(d);
    expect(d.loanUsedThisChapter).toBe(true);
    Object.assign(d, { chips: 2500 });
    d.flags.talked_oldman = true;
    d.collectibles.push('c01');
    advanceChapter(d);
    expect(d.loanUsedThisChapter).toBe(false);
  });

  it('no aplica en modo libre', () => {
    const f = createNewSave(0, 'free');
    f.chips = 0;
    expect(checkBankruptcy(f)).toBe('none');
  });
});

describe('finales', () => {
  it('final bueno con los 10 coleccionables', () => {
    const d = story();
    d.chapter = 5;
    d.collectibles = Array.from({ length: 10 }, (_, i) => `c${String(i + 1).padStart(2, '0')}`);
    expect(tournamentResult(d, 1, true)).toBeNull();
    expect(d.flags.tournament_stage1).toBe(true);
    expect(tournamentResult(d, 2, true)).toBe('good');
    expect(d.chapter).toBe(6);
  });

  it('final normal sin todos los coleccionables', () => {
    const d = story();
    d.chapter = 5;
    d.collectibles = ['c01', 'c02'];
    expect(tournamentResult(d, 2, true)).toBe('normal');
  });

  it('final malo: vuelta al capítulo 4 con 30.000 fichas', () => {
    const d = story();
    d.chapter = 5;
    d.flags.vip_paid = true;
    expect(tournamentResult(d, 2, false)).toBe('bad');
    expect(d.chapter).toBe(4);
    expect(d.chips).toBe(RULES.badEndingChips);
    expect(d.flags.vip_paid).toBe(false);
  });

  it('los diálogos de finales existen', () => {
    for (const id of ['ending_good', 'ending_normal', 'ending_bad', 'ch1_end', 'ch2_end', 'ch3_end', 'ch4_end'])
      expect((dialogs as any).dialogs[id]).toBeTruthy();
    expect(checkCond(undefined, story())).toBe(true);
  });
});

describe('pantalla de objetivos', () => {
  it('los textos de los requisitos caben en una línea (33 caracteres)', () => {
    for (const ch of CHAPTERS) for (const r of ch.requirements) expect(r.label.length, r.label).toBeLessThanOrEqual(33);
  });
});
