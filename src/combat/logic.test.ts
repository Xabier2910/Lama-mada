import { describe, it, expect } from 'vitest';
import { MOVES, COMBOS, ENEMIES, ALLIES, PLAYER_DEF, makeFighter, damageFor, applyHit, ComboTracker, canSpecial, gainMeter, inRange, aiChoose, METER_MAX } from './logic';
import { applyFight, koPenalty } from './outcomes';
import { createNewSave } from '../core/state';
import type { FightResult } from './fights';

const P = () => makeFighter('player', PLAYER_DEF, 'player', 100, 120);

describe('combate: daño y K.O.', () => {
  it('el daño depende de fuerza, combo y defensa', () => {
    const p = P();
    const s = makeFighter('scooby', ENEMIES.scooby, 'enemy', 120, 120);
    const base = damageFor(MOVES.punch, p, s);
    expect(base).toBe(Math.round((MOVES.punch.damage * 1) / ENEMIES.scooby.defense));
    expect(damageFor(MOVES.punch, p, s, 2)).toBeGreaterThan(base);
    expect(damageFor(MOVES.kick, p, s)).toBeGreaterThan(base);
    // el saco de arena no pega
    const dummy = makeFighter('dummy', ENEMIES.dummy, 'enemy', 0, 0);
    expect(damageFor(MOVES.punch, dummy, p)).toBe(0);
  });

  it('con un solo brazo, la mitad de daño', () => {
    const p = P();
    const t = makeFighter('cheater', ENEMIES.cheater, 'enemy', 120, 120);
    const full = damageFor(MOVES.kick, p, t, 1, 1000);
    p.oneArmUntil = 5000;
    expect(damageFor(MOVES.kick, p, t, 1, 1000)).toBe(Math.max(1, Math.round(full / 2)));
  });

  it('a 0 de vida, K.O. (nadie muere) y ya no recibe más', () => {
    const t = makeFighter('cheater', ENEMIES.cheater, 'enemy', 120, 120);
    expect(applyHit(t, 10, 0).ko).toBe(false);
    expect(t.state).toBe('hit');
    const r = applyHit(t, 999, 100);
    expect(r.ko).toBe(true);
    expect(t.hp).toBe(0);
    expect(t.state).toBe('ko');
    expect(applyHit(t, 5, 200).blocked).toBe(true);
  });

  it('esquivar da invulnerabilidad', () => {
    const p = P();
    p.invulnUntil = 500;
    expect(applyHit(p, 20, 100).blocked).toBe(true);
    expect(p.hp).toBe(p.maxHp);
  });

  it('la barra de especial se llena y se gasta', () => {
    const p = P();
    expect(canSpecial(p)).toBe(false);
    gainMeter(p, 250);
    expect(p.meter).toBe(METER_MAX);
    expect(canSpecial(p)).toBe(true);
  });

  it('alcance: Lukeng llega mucho más lejos', () => {
    const p = P();
    const l = makeFighter('lukeng', ALLIES.lukeng, 'ally', 100, 120);
    const t = makeFighter('drunk', ENEMIES.drunk, 'enemy', 140, 120);
    expect(inRange(p, t, MOVES.punch.range)).toBe(false);
    expect(inRange(l, t, MOVES.punch.range)).toBe(true);
    t.y = 150; // fuera de la calle
    expect(inRange(l, t, MOVES.punch.range)).toBe(false);
  });
});

describe('combate: combos', () => {
  it('reconoce secuencias dentro de la ventana de tiempo', () => {
    const c = new ComboTracker();
    expect(c.push('punch', 0)).toBeNull();
    expect(c.push('punch', 200)).toBeNull();
    expect(c.push('punch', 400)?.id).toBe('neon');
  });

  it('el combo más largo gana y la ventana caduca', () => {
    const c = new ComboTracker();
    c.push('kick', 0);
    expect(c.push('punch', 300)).toBeNull();
    expect(c.push('kick', 600)?.id).toBe('tornado');
    const d = new ComboTracker();
    d.push('kick', 0);
    expect(d.push('kick', 5000)).toBeNull(); // demasiado lento
    expect(d.push('kick', 5300)?.id).toBe('doble');
  });

  it('todos los combos usan golpes que existen', () => {
    for (const c of COMBOS) for (const s of c.seq) expect(MOVES[s], `${c.id}: ${s}`).toBeDefined();
  });
});

describe('combate: IA y consecuencias', () => {
  it('la IA se acerca y luego golpea; el saco no hace nada', () => {
    const p = P();
    const e = makeFighter('cheater', { ...ENEMIES.cheater, aggro: 1 }, 'enemy', 200, 120);
    expect(aiChoose(e, [p], () => 0.1).kind).toBe('move');
    e.x = 110;
    e.facing = -1;
    expect(aiChoose(e, [p], () => 0.1).kind).toBe('attack');
    const dummy = makeFighter('dummy', ENEMIES.dummy, 'enemy', 110, 120);
    expect(aiChoose(dummy, [p], () => 0.1).kind).toBe('wait');
  });

  it('Daniel lanza objetos de lejos y Oier embiste', () => {
    const e = makeFighter('drunk', ENEMIES.drunk, 'enemy', 200, 120);
    const dan = makeFighter('daniel', ALLIES.daniel, 'ally', 100, 120);
    expect(aiChoose(dan, [e], () => 0.1).kind).toBe('throwItem');
    const oier = makeFighter('oier', ALLIES.oier, 'ally', 120, 120);
    expect(aiChoose(oier, [e], () => 0.1).kind).toBe('charge');
  });

  const res = (kind: string, won: boolean, training = false): FightResult => ({
    config: { kind, arena: 'bar', enemies: [], allies: [], room: 'bar', training },
    won,
    stats: { hits: 3, combos: ['neon'], specials: 0 },
  });

  it('perder contra Scooby: se lleva un objeto y pierdes fichas', () => {
    const d = createNewSave(0, 'story');
    d.chips = 1000;
    d.flags.has_console = true;
    d.counters.beto_debt = 500;
    d.counters.beto_due_day = 0;
    const a = applyFight(d, res('scooby', false), () => 0.5, ['slots']);
    expect(a.visit).toEqual({ kind: 'seize', item: 'has_console' });
    expect(a.lost).toBe(koPenalty(1000));
    expect(d.chips).toBe(900);
    expect(d.counters.fights_lost).toBe(1);
  });

  it('ganar a Scooby: hoy no cobra; ganar en el bar da fichas', () => {
    const d = createNewSave(0, 'story');
    applyFight(d, res('scooby', true), () => 0.5);
    expect(d.counters.scooby_beaten).toBe(1);
    expect(d.counters.beto_visit_day).toBe(d.time.day);
    const before = d.chips;
    const a = applyFight(d, res('bar', true), () => 0.5);
    expect(a.reward).toBeGreaterThan(0);
    expect(d.chips).toBe(before + a.reward);
    expect(d.counters.combos_distinct).toBe(1); // el mismo combo no cuenta dos veces
  });

  it('el entrenamiento no tiene consecuencias', () => {
    const d = createNewSave(0, 'story');
    const before = d.chips;
    applyFight(d, res('training', false, true), () => 0.5);
    expect(d.chips).toBe(before);
    expect(d.counters.trainings).toBe(1);
  });
});
