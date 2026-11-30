import { describe, it, expect, beforeEach } from 'vitest';
import { store } from '../core/store';
import { createNewSave } from '../core/state';
import { poolIds, pickFrom, witnessGilliLeave, yamuTic, heardYamu, gilliLeaveLine } from './regulars';
import achievements from './achievements.json';

describe('Gilliguayo y Yamu', () => {
  beforeEach(() => store.setData(createNewSave(0, 'story')));

  it('muchas variantes de frases en dialogs.json', () => {
    expect(poolIds('gilli_leave').length).toBeGreaterThanOrEqual(10);
    expect(poolIds('gilli_why').length).toBeGreaterThanOrEqual(6);
    expect(poolIds('yamu_cal').length).toBeGreaterThanOrEqual(25);
    expect(poolIds('yamu_police').length).toBeGreaterThanOrEqual(4);
  });

  it('no repite la misma frase dos veces seguidas', () => {
    let prev = '';
    for (let i = 0; i < 50; i++) {
      const id = pickFrom('yamu_cal', store.d, () => 0.5);
      expect(id).not.toBe(prev);
      prev = id;
    }
  });

  it('la frase de despedida de Gilliguayo cambia con el día', () => {
    const a = gilliLeaveLine();
    expect(gilliLeaveLine()).toEqual(a); // mismo día, misma frase
    store.d.time.day = 2;
    expect(gilliLeaveLine()).not.toEqual(a);
  });

  it('racha de días viendo irse a Gilliguayo ("Puntual como un reloj")', () => {
    for (let day = 1; day <= 7; day++) {
      store.d.time.day = day;
      witnessGilliLeave();
      witnessGilliLeave(); // dos veces el mismo día no cuenta doble
    }
    expect(store.counter('gilli_seen')).toBe(7);
    expect(store.counter('gilli_streak_max')).toBe(7);
    store.d.time.day = 9; // se salta un día: la racha vuelve a 1
    witnessGilliLeave();
    expect(store.counter('gilli_streak')).toBe(1);
    expect(store.counter('gilli_streak_max')).toBe(7);
  });

  it('calorías distintas y la policía en casa', () => {
    let r = 0;
    const rand = () => (r = (r + 0.37) % 1);
    for (let i = 0; i < 200; i++) heardYamu(yamuTic(rand, 0));
    expect(store.counter('yamu_cal_distinct')).toBe(poolIds('yamu_cal').length);
    const before = store.counter('yamu_cal_distinct');
    heardYamu({ kind: 'cal', id: 'yamu_cal_1', text: '' });
    expect(store.counter('yamu_cal_distinct')).toBe(before);
    for (let i = 0; i < 3; i++) heardYamu(yamuTic(() => 0, 1));
    expect(store.counter('yamu_police')).toBe(3);
  });

  it('logros nuevos', () => {
    const ids = achievements.achievements.map((a) => a.id);
    for (const id of ['gilli_seven', 'gilli_clock', 'yamu_counter', 'yamu_home']) expect(ids).toContain(id);
  });
});
