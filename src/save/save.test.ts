import { describe, it, expect } from 'vitest';
import { createNewSave, SAVE_VERSION } from '../core/state';
import { checksum } from './checksum';
import { decodeEnvelope, encodeEnvelope, exportCode, importCode } from './codec';
import { migrate } from './migrations';
import { SaveManager } from './saveManager';
import { MemoryStorage } from './storage';

describe('codec', () => {
  it('codifica y decodifica un guardado', () => {
    const s = createNewSave(0, 'story');
    s.chips = 4321;
    const r = decodeEnvelope(JSON.stringify(encodeEnvelope(s)));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data.chips).toBe(4321);
  });

  it('detecta fichas editadas a mano (checksum)', () => {
    const env = encodeEnvelope(createNewSave(0, 'story'));
    env.data.chips = 999999;
    const r = decodeEnvelope(JSON.stringify(env));
    expect(r).toEqual({ ok: false, reason: 'checksum' });
  });

  it('rechaza basura', () => {
    expect(decodeEnvelope('no json').ok).toBe(false);
    expect(decodeEnvelope(undefined)).toEqual({ ok: false, reason: 'empty' });
    expect(decodeEnvelope({ foo: 1 }).ok).toBe(false);
  });

  it('rechaza datos inválidos aunque el checksum cuadre', () => {
    const s = createNewSave(0, 'story') as any;
    s.chips = -50;
    const env = { v: SAVE_VERSION, data: s, sum: checksum(s) };
    expect(decodeEnvelope(env)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('exporta e importa por código de texto (con acentos)', () => {
    const s = createNewSave(1, 'free', 'Íñigo');
    s.chips = 777;
    const code = exportCode(s);
    expect(code.startsWith('GNEON1:')).toBe(true);
    const r = importCode(code);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.name).toBe('Íñigo');
      expect(r.data.chips).toBe(777);
    }
    expect(importCode('GNEON1:@@@').ok).toBe(false);
    expect(importCode('hola').ok).toBe(false);
  });
});

describe('migraciones', () => {
  it('migra un guardado v1 a la versión actual', () => {
    const v1: any = createNewSave(0, 'story');
    v1.version = 1;
    v1.money = 1500;
    delete v1.chips;
    delete v1.tray;
    delete v1.endings;
    delete v1.progressiveJackpot;
    const m = migrate(v1);
    expect(m.version).toBe(SAVE_VERSION);
    expect(m.chips).toBe(1500);
    expect(m.tray).toEqual([5, 25, 100, 500]);
    // Y se carga a través del codec con checksum del dato antiguo
    const env = { v: 1, data: v1, sum: checksum(v1) };
    const r = decodeEnvelope(env);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.migrated).toBe(true);
  });

  it('v3 -> v4: aparece el reloj y los días de Beto siguen cuadrando', () => {
    const v3: any = createNewSave(0, 'story');
    v3.version = 3;
    delete v3.time;
    v3.playTimeMs = 25 * 60_000; // antes: 10 min de partida = 1 día
    v3.counters.beto_due_day = 5;
    const m = migrate(v3);
    expect(m.version).toBe(SAVE_VERSION);
    expect(m.time.day).toBe(3);
    expect(m.time.minute).toBe(7 * 60);
    expect(m.time.startChips).toBe(v3.chips);
    expect(m.counters.beto_due_day).toBe(5);
  });

  it('falla con versiones futuras', () => {
    expect(() => migrate({ version: SAVE_VERSION + 1 })).toThrow();
  });
});

describe('SaveManager', () => {
  it('guarda, carga y mantiene copia del anterior', async () => {
    const st = new MemoryStorage();
    const sm = new SaveManager(st);
    const s = createNewSave(0, 'story');
    s.chips = 1000;
    await sm.save(s);
    s.chips = 2000;
    await sm.save(s);
    const r = await sm.load(0);
    expect(r?.source).toBe('main');
    expect(r?.data.chips).toBe(2000);
    const bak = decodeEnvelope(st.map.get('slot0.bak'));
    expect(bak.ok && bak.data.chips).toBe(1000);
  });

  it('usa la copia si el principal está manipulado', async () => {
    const st = new MemoryStorage();
    const sm = new SaveManager(st);
    const s = createNewSave(2, 'story');
    await sm.save(s);
    s.chips = 1500;
    await sm.save(s);
    const env = JSON.parse(st.map.get('slot2')!);
    env.data.chips = 50_000_000; // trampa
    st.map.set('slot2', JSON.stringify(env));
    const r = await sm.load(2);
    expect(r?.source).toBe('backup');
    expect(r?.mainProblem).toBe('checksum');
    expect(r?.data.chips).toBe(1000);
  });

  it('usa la copia si el principal está corrupto', async () => {
    const st = new MemoryStorage();
    const sm = new SaveManager(st);
    const s = createNewSave(1, 'free');
    await sm.save(s);
    await sm.save(s);
    st.map.set('slot1', '{roto');
    const r = await sm.load(1);
    expect(r?.source).toBe('backup');
  });

  it('prefiere el guardado de emergencia si es más reciente', async () => {
    const st = new MemoryStorage();
    const sm = new SaveManager(st);
    const s = createNewSave(0, 'story');
    await sm.save(s);
    await new Promise((r) => setTimeout(r, 5));
    s.chips = 1234;
    sm.saveSync(s);
    const r = await sm.load(0);
    expect(r?.source).toBe('emergency');
    expect(r?.data.chips).toBe(1234);
  });

  it('resúmenes y borrado de ranuras', async () => {
    const sm = new SaveManager(new MemoryStorage());
    await sm.save(createNewSave(1, 'story', 'Ana'));
    let sums = await sm.summaries();
    expect(sums[0]).toBeNull();
    expect(sums[1]?.name).toBe('Ana');
    await sm.delete(1);
    sums = await sm.summaries();
    expect(sums[1]).toBeNull();
  });
});
