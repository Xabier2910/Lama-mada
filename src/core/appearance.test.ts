import { describe, it, expect } from 'vitest';
import { COSMETICS, SLOTS, availableItems, defaultAppearance, randomAppearance, sanitizeAppearance, barberChanged, cosmetic } from './appearance';
import { createRng } from './rng';
import { createNewSave, SAVE_VERSION } from './state';
import { migrate } from '../save/migrations';
import { checksum } from '../save/checksum';
import { decodeEnvelope } from '../save/codec';
import tutorials from '../story/tutorials.json';
import { ROOMS } from '../world/rooms';

describe('aspecto del personaje por capas', () => {
  it('el catálogo de cosméticos es coherente', () => {
    const ids = COSMETICS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of SLOTS) expect(availableItems(s).length).toBeGreaterThan(1);
    // peinados pedidos y ropa inicial
    for (const h of ['mullet', 'tupe', 'rizos', 'cresta', 'rapado', 'coleta', 'calvo']) expect(COSMETICS.some((c) => c.render === h)).toBe(true);
    expect(availableItems('outfit').length).toBeGreaterThanOrEqual(4);
  });

  it('los objetos desbloqueables solo aparecen con su condición', () => {
    expect(availableItems('accessory').some((c) => c.id === 'acc_gafas_ibonardo')).toBe(false);
    expect(availableItems('accessory', { has_ibo_glasses: true }).some((c) => c.id === 'acc_gafas_ibonardo')).toBe(true);
  });

  it('aleatorio siempre válido y saneado corrige datos rotos', () => {
    const r = createRng(3);
    for (let i = 0; i < 200; i++) {
      const a = randomAppearance(r);
      expect(sanitizeAppearance(a)).toEqual(a);
      for (const s of SLOTS) expect(cosmetic(a.slots[s])?.slot).toBe(s);
    }
    const bad = sanitizeAppearance({ skin: 99, height: 'gigante' as never, slots: { hair: 'no-existe' } as never });
    expect(bad.skin).toBe(defaultAppearance().skin);
    expect(bad.height).toBe('normal');
    expect(bad.slots.hair).toBe(defaultAppearance().slots.hair);
  });

  it('la peluquería solo cobra si cambian pelo, cara o vello', () => {
    const a = defaultAppearance();
    const b = { ...a, outfitColor: 3, slots: { ...a.slots, outfit: 'outfit_chandal' } };
    expect(barberChanged(a, b)).toBe(false);
    expect(barberChanged(a, { ...a, hairColor: 5 })).toBe(true);
  });
});

describe('migración v2 -> v3', () => {
  it('las partidas antiguas reciben personaje por defecto y no repiten el tutorial', () => {
    const v2: any = createNewSave(0, 'story');
    v2.version = 2;
    delete v2.appearance;
    const m = migrate(v2);
    expect(m.version).toBe(SAVE_VERSION);
    expect(m.appearance).toEqual(defaultAppearance());
    expect(m.flags.tutorial_done).toBe(true);
    const r = decodeEnvelope({ v: 2, data: v2, sum: checksum(v2) });
    expect(r.ok).toBe(true);
  });

  it('una partida nueva empieza con creador y tutorial pendientes', () => {
    const d = createNewSave(0, 'story');
    expect(d.flags.tutorial_done).toBeFalsy();
    expect(d.appearance).toEqual(defaultAppearance());
  });
});

describe('tutorial inicial', () => {
  const op = (tutorials as any).opening;
  it('tiene los pasos pedidos y objetivos válidos', () => {
    const ids = op.steps.map((s: any) => s.id);
    for (const id of ['move', 'talk', 'letter', 'cashier', 'btn_objectives', 'btn_help', 'btn_inventory', 'btn_menu', 'save', 'slot']) expect(ids).toContain(id);
    const ent = ROOMS.entrance;
    for (const s of op.steps) {
      if (s.target.tile) expect(ent.map[s.target.tile[1]][s.target.tile[0]]).not.toBe('#');
      if (s.target.obj) expect(ent.objects.some((o) => o.id === s.target.obj)).toBe(true);
    }
    expect(op.daniel.some((l: any) => l.s === 'daniel')).toBe(true);
  });
});
