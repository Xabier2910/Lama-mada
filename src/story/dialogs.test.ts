import { describe, it, expect } from 'vitest';
import dialogs from './dialogs.json';
import { validateDialogFile, pickDialog, hasNews, checkCond, seenFlag, type DialogFile } from './dialogEngine';
import { createNewSave } from '../core/state';

const file = dialogs as unknown as DialogFile;

describe('dialogs.json', () => {
  it('no tiene referencias rotas', () => {
    expect(validateDialogFile(file)).toEqual([]);
  });

  it('el guardaespaldas de Beto se llama Scooby', () => {
    expect(file.speakers.scooby?.name).toBe('Scooby');
    expect(file.speakers.guard).toBeUndefined();
    const text = JSON.stringify(file.dialogs);
    expect(text).not.toMatch(/el guardaespaldas/i);
    expect(text).toContain('Scooby, acompaña al amigo a la salida');
  });

  it('elige diálogos según condiciones', () => {
    const d = createNewSave(0, 'story');
    expect(pickDialog(file, 'oldman', d)).toBe('oldman_intro');
    expect(hasNews(file, 'oldman', d)).toBe(true);
    d.flags.talked_oldman = true;
    expect(pickDialog(file, 'oldman', d)).toBe('oldman_ch1');
    expect(hasNews(file, 'oldman', d)).toBe(false); // repetible
    d.chapter = 4;
    expect(pickDialog(file, 'oldman', d)).toBe('oldman_ch4');
    d.flags[seenFlag('oldman_ch4')] = true;
    expect(pickDialog(file, 'oldman', d)).toBe('oldman_ch4_repeat');
  });

  it('el modo libre usa diálogos libres', () => {
    const d = createNewSave(0, 'free');
    expect(pickDialog(file, 'crupier', d)).toBe('mari_free');
  });

  it('condiciones compuestas', () => {
    const d = createNewSave(0, 'story');
    d.counters.bj_hands = 2;
    expect(checkCond({ counterMin: { bj_hands: 3 } }, d)).toBe(false);
    d.counters.bj_hands = 3;
    expect(checkCond({ counterMin: { bj_hands: 3 } }, d)).toBe(true);
    expect(checkCond({ any: [{ flag: 'x' }, { mode: 'story' }] }, d)).toBe(true);
    expect(checkCond({ quest: 'q', questState: 'none' }, d)).toBe(true);
    d.quests.q = 'active';
    expect(checkCond({ quest: 'q' }, d)).toBe(true);
  });
});
