import { describe, it, expect, beforeEach } from 'vitest';
import { store } from '../core/store';
import { createNewSave } from '../core/state';
import { parseHM } from '../core/time';
import { EGGS, egg, beatingDue, fatherRevealDue, fatherClues, betoSoft, discoverEgg, eggFound, shoulderPopped } from './easterEggs';
import { mainCollected, MAIN_COLLECTIBLES, SECRET_COLLECTIBLES } from './collectibleCount';
import achievements from './achievements.json';
import dialogs from './dialogs.json';

describe('easter eggs', () => {
  beforeEach(() => store.setData(createNewSave(0, 'story')));

  it('los tres están en easter-eggs.json con su texto del diario', () => {
    expect(EGGS.map((e) => e.id)).toEqual(['shoulder', 'beating', 'father']);
    for (const e of EGGS) expect(e.journal.length).toBeGreaterThan(20);
  });

  it('logros secretos', () => {
    for (const id of ['rubber_shoulder', 'true_friendship', 'like_father']) {
      const a = achievements.achievements.find((x) => x.id === id) as { secret?: boolean } | undefined;
      expect(a?.secret, id).toBe(true);
    }
  });

  it('descubrir un secreto lo apunta en el diario', () => {
    expect(eggFound('shoulder')).toBe(false);
    shoulderPopped();
    expect(eggFound('shoulder')).toBe(true);
    expect(store.counter('shoulder_seen')).toBe(1);
    discoverEgg('shoulder'); // no cuenta dos veces
    expect(store.d.flags['egg:shoulder']).toBe(true);
  });

  it('la paliza: capítulo 3, en el bar, de 17:00 a 2:00 y solo una vez', () => {
    const d = store.d;
    d.time.minute = parseHM('20:00');
    expect(beatingDue(d)).toBe(false);
    d.chapter = 3;
    expect(beatingDue(d)).toBe(true);
    d.time.minute = parseHM('12:00');
    expect(beatingDue(d)).toBe(false);
    d.time.minute = parseHM('20:00');
    d.flags.beating_done = true;
    expect(beatingDue(d)).toBe(false);
    expect(egg('beating').needs).toEqual(['lukeng', 'oier']);
  });

  it('Beto es el padre de Daniel: hacen falta pistas antes de la revelación', () => {
    const d = store.d;
    d.chapter = 4;
    d.flags.met_beto = true;
    expect(fatherRevealDue(d)).toBe(false);
    d.flags.clue_avoid = true;
    d.flags.clue_glasses = true;
    expect(fatherClues(d)).toBe(2);
    expect(fatherRevealDue(d)).toBe(false);
    d.flags.clue_photo = true;
    expect(fatherRevealDue(d)).toBe(true);
    // en el capítulo 5 basta con una pista
    const e = createNewSave(0, 'story');
    e.chapter = 5;
    e.flags.met_beto = true;
    e.flags.clue_chaval = true;
    expect(fatherRevealDue(e)).toBe(true);
    e.flags.father_revealed = true;
    expect(fatherRevealDue(e)).toBe(false);
  });

  it('Beto se ablanda con mucha amistad con Daniel', () => {
    const d = store.d;
    d.flags.father_revealed = true;
    d.friendship.daniel = 30;
    expect(betoSoft(d)).toBe(false);
    d.friendship.daniel = 60;
    expect(betoSoft(d)).toBe(true);
  });

  it('la foto vieja es un coleccionable secreto: no cuenta para los 10', () => {
    expect(SECRET_COLLECTIBLES.has('c11')).toBe(true);
    expect(MAIN_COLLECTIBLES).toBe(10);
    expect(mainCollected(['c01', 'c11'])).toBe(1);
  });

  it('diálogos: hombro, insistencia, revelación y reacciones de todos', () => {
    const D = (dialogs as { dialogs: Record<string, { lines: { s: string }[] }> }).dialogs;
    expect(D.daniel_shoulder_1).toBeDefined();
    expect(D.beating_insist_5).toBeDefined();
    const speakers = new Set(D.father_reveal.lines.map((l) => l.s));
    for (const s of ['beto', 'daniel', 'lukeng', 'oier', 'ibonardo', 'scooby']) expect(speakers.has(s), s).toBe(true);
    const after = D.beating_after.lines.map((l) => l.s);
    expect(after).toContain('barman');
    expect(after).toContain('yamu');
  });
});
