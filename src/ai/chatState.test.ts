import { describe, it, expect, beforeEach } from 'vitest';
import { store } from '../core/store';
import { createNewSave } from '../core/state';
import { parseHM } from '../core/time';
import { buildContext, applyReply, cannedReply, isAngry, chatFriendship, chatSave, clearMemory, countMessage, usageToday } from './chatState';
import { contacts, contactName, contactWhere } from './contacts';

const reply = (o: Partial<{ insult: boolean; crossedLine: boolean; memory: string }> = {}) => ({ insult: false, crossedLine: false, memory: '', ...o });

describe('chat con IA: estado en la partida', () => {
  beforeEach(() => store.setData(createNewSave(0, 'story')));

  it('contactos del busca; Txomin solo cuando se le descubre', () => {
    const d = store.d;
    const list = contacts(d);
    expect(list).toHaveLength(14);
    expect(list).not.toContain('txomin');
    expect(list.map((id) => contactName(id))).toEqual(
      expect.arrayContaining(['Lukeng', 'Oier', 'Daniel', 'Ibonardo', 'Gilliguayo', 'Yamu', 'Beto', 'Scooby', 'Amaia', 'Graciela', 'Cristina', 'Josebo', 'Iván', 'Don Pollo']),
    );
    d.flags['seen:txomin_intro'] = true;
    expect(contacts(d)).toContain('txomin');
  });

  it('el contexto lleva hora, capítulo, fichas, deuda, amistad y dónde está', () => {
    const d = store.d;
    d.time.minute = parseHM('22:30');
    d.chips = 1234;
    d.counters.beto_debt = 2000;
    d.counters.beto_due_day = 4;
    d.friendship.oier = 40;
    d.flags.father_revealed = true;
    const c = buildContext('beto', d, false);
    expect(c).toMatchObject({ time: '22:30', chapter: 1, chips: 1234, debt: 2000, debtDueDay: 4, inPerson: false, where: 'en el bar' });
    expect(c.flags).toContain('father_revealed');
    expect(buildContext('oier', d, true).friendship).toBe(40);
    expect(contactWhere('beto', { ...d, time: { ...d.time, minute: parseHM('10:00') } })).toBe('fuera del casino');
  });

  it('Gilliguayo no contesta a partir de las 19:00', () => {
    const d = store.d;
    d.time.minute = parseHM('14:00');
    expect(cannedReply('gilliguayo', d)).toBeNull();
    d.time.minute = parseHM('19:30');
    expect(cannedReply('gilliguayo', d)).toMatch(/siete/);
    expect(cannedReply('oier', d)).toBeNull();
  });

  it('guarda el resumen de lo hablado (memoria) y se puede borrar', () => {
    const d = store.d;
    applyReply('oier', d, reply({ memory: 'Le prometió un bocadillo.' }));
    expect(chatSave(d).memories.oier).toBe('Le prometió un bocadillo.');
    clearMemory('oier', d);
    expect(chatSave(d).memories.oier).toBeUndefined();
  });

  it('charlar sube la amistad una vez al día; insultar la baja', () => {
    const d = store.d;
    expect(chatFriendship('crupier', d)).toBe(30); // los que no son de la pandilla empiezan en 30
    expect(applyReply('crupier', d, reply()).friendshipDelta).toBe(2);
    expect(applyReply('crupier', d, reply()).friendshipDelta).toBe(0);
    expect(applyReply('crupier', d, reply({ insult: true })).friendshipDelta).toBe(-5);
    expect(applyReply('crupier', d, reply({ crossedLine: true, insult: true })).friendshipDelta).toBe(-10);
  });

  it('si le insultas mucho se enfada y no contesta durante un día de juego', () => {
    const d = store.d;
    d.friendship.lukeng = 50;
    applyReply('lukeng', d, reply({ insult: true }));
    applyReply('lukeng', d, reply({ insult: true }));
    expect(isAngry('lukeng', d)).toBe(false);
    const fx = applyReply('lukeng', d, reply({ insult: true }));
    expect(fx.angered).toBe(true);
    expect(isAngry('lukeng', d)).toBe(true);
    expect(cannedReply('lukeng', d)).toMatch(/enfadado/);
    d.time.day += 1; // un día después, misma hora
    expect(isAngry('lukeng', d)).toBe(false);
  });

  it('con la amistad por los suelos, un insulto basta', () => {
    const d = store.d;
    d.friendship.oier = 4;
    expect(applyReply('oier', d, reply({ insult: true })).angered).toBe(true);
  });

  it('cuenta los mensajes de hoy', () => {
    const mem: Record<string, string> = {};
    (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => (mem[k] = v) };
    const day = new Date('2026-12-03T10:00:00Z');
    expect(usageToday(day)).toBe(0);
    countMessage(day);
    countMessage(day);
    expect(usageToday(day)).toBe(2);
    expect(usageToday(new Date('2026-12-04T10:00:00Z'))).toBe(0);
  });
});
