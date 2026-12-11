import { describe, it, expect } from 'vitest';
import { limitsFrom, originAllowed, validateRequest, hitRate, emptyRate } from './limits';
import { CHARACTER_IDS, characterBlock, contextBlock, unlocked, RULES, rageLine } from './prompt';

const L = limitsFrom({});
const ok = (extra: object = {}) => ({ character: 'oier', messages: [{ role: 'user', content: 'hola, rubia' }], ...extra });

describe('worker: protección', () => {
  it('solo acepta la web del juego', () => {
    expect(originAllowed('https://xabier2910.github.io', 'https://xabier2910.github.io')).toBe(true);
    expect(originAllowed('https://evil.example', 'https://xabier2910.github.io')).toBe(false);
    expect(originAllowed(null, 'https://xabier2910.github.io')).toBe(false);
    expect(originAllowed('http://localhost:5173', 'https://xabier2910.github.io, http://localhost:5173')).toBe(true);
  });

  it('límites configurables con valores por defecto', () => {
    expect(L.perMinute).toBe(6);
    expect(limitsFrom({ PER_DAY: '10', PER_MINUTE: 'x' })).toMatchObject({ perDay: 10, perMinute: 6 });
  });

  it('valida personaje, turnos y longitud', () => {
    expect(validateRequest(ok(), CHARACTER_IDS, L).ok).toBe(true);
    expect(validateRequest(ok({ character: 'pepe' }), CHARACTER_IDS, L)).toEqual({ ok: false, error: 'character' });
    expect(validateRequest(ok({ messages: [{ role: 'user', content: 'x'.repeat(L.maxInputChars + 1) }] }), CHARACTER_IDS, L)).toEqual({ ok: false, error: 'too_long' });
    expect(validateRequest(ok({ messages: [{ role: 'assistant', content: 'hola' }] }), CHARACTER_IDS, L).ok).toBe(false);
    expect(validateRequest(ok({ messages: [{ role: 'user', content: 'a' }, { role: 'user', content: 'b' }] }), CHARACTER_IDS, L).ok).toBe(false);
    expect(validateRequest('basura', CHARACTER_IDS, L).ok).toBe(false);
  });

  it('recorta el historial y limpia el contexto', () => {
    const msgs = Array.from({ length: 15 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `m${i}` }));
    const v = validateRequest(ok({ messages: msgs, context: { chips: -5, chapter: 99, time: 'mal', flags: ['a', 3] } }), CHARACTER_IDS, L);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(v.value.messages.length).toBeLessThanOrEqual(L.maxHistory);
    expect(v.value.messages[0].role).toBe('user');
    expect(v.value.context).toMatchObject({ chips: 0, chapter: 6, time: '21:00', flags: ['a'] });
  });

  it('mensajes por minuto y por día', () => {
    let s = emptyRate();
    const t0 = Date.UTC(2026, 11, 3, 12, 0, 0);
    for (let i = 0; i < 3; i++) {
      const r = hitRate(s, t0 + i, 3, 5);
      expect(r.ok).toBe(true);
      s = r.state;
    }
    expect(hitRate(s, t0 + 10, 3, 5).ok).toBe(false); // cuarto en el mismo minuto
    let r = hitRate(s, t0 + 61_000, 3, 5);
    expect(r.ok).toBe(true);
    s = hitRate(r.state, t0 + 61_500, 3, 5).state;
    r = hitRate(s, t0 + 62_000, 3, 5);
    expect(r.ok).toBe(false); // 5 en el día
    expect(r.remainingToday).toBe(0);
    expect(hitRate(s, t0 + 86_400_000, 3, 5).ok).toBe(true); // al día siguiente
  });
});

describe('worker: instrucciones de los personajes', () => {
  it('están todos los del busca', () => {
    for (const id of ['lukeng', 'oier', 'daniel', 'ibonardo', 'gilliguayo', 'yamu', 'beto', 'scooby', 'crupier', 'cashier', 'detective', 'barman', 'doorman', 'oldman', 'txomin'])
      expect(CHARACTER_IDS, id).toContain(id);
  });

  it('no destripa la historia antes de tiempo', () => {
    const early = characterBlock('daniel', { chapter: 1, flags: [] });
    expect(early).not.toContain('Beto es su padre');
    const late = characterBlock('daniel', { chapter: 4, flags: ['father_revealed'] });
    expect(late).toContain('Beto es su padre');
    expect(unlocked({ chapterMin: 4 }, { chapter: 3, flags: [] })).toBe(false);
  });

  it('las reglas cubren el personaje, los límites y la memoria', () => {
    expect(RULES).toContain('Nunca digas que eres una IA');
    expect(RULES).toContain('racistas');
    expect(RULES).toContain('homófobos');
    expect(RULES).toContain('memory');
    const ctx = contextBlock(
      { playerName: 'Xabi', time: '23:10', day: 2, chapter: 3, mode: 'story', chips: 500, debt: 2000, debtDueDay: 4, friendship: 5, where: 'el bar', inPerson: false, flags: [] },
      'Le llamó rubia ayer.',
    );
    expect(ctx).toContain('23:10');
    expect(ctx).toContain('2000');
    expect(ctx).toContain('busca');
    expect(ctx).toContain('Le llamó rubia ayer.');
  });
});

import { parseFree, freeMessages } from './free';
describe('worker: modo gratis', () => {
  it('entiende la respuesta en cualquier forma', () => {
    expect(parseFree({ reply: 'Qué pasa, pringao', insult: true, crossed_line: false, memory: 'Le saludó.' }, '')).toEqual({ reply: 'Qué pasa, pringao', insult: true, crossed_line: false, memory: 'Le saludó.' });
    expect(parseFree('Vale: {"reply":"Hola","insult":false,"crossed_line":false,"memory":""} fin', 'antes').memory).toBe('antes');
    expect(parseFree('"Lárgate, farola."', 'm')).toEqual({ reply: 'Lárgate, farola.', insult: false, crossed_line: false, memory: 'm' });
    expect(parseFree('Como modelo de lenguaje no puedo...', '').reply).toBe('…');
    expect(parseFree(undefined, 'm').reply).toBe('');
  });
  it('mete las instrucciones como mensaje de sistema', () => {
    const m = freeMessages('PERSONAJE', 'CONTEXTO', [{ role: 'user', content: 'hola' }]);
    expect(m[0].role).toBe('system');
    expect(m[0].content).toContain('JSON');
    expect(m[1]).toEqual({ role: 'user', content: 'hola' });
  });
});

describe('worker: cabreo', () => {
  it('cuanto más cabreado, más fuerte insulta, y nunca deja de contestar', () => {
    expect(RULES).toContain('NUNCA dejes de contestar');
    expect(rageLine(0)).toBe('');
    expect(rageLine(3)).toContain('FURIOSO');
    expect(rageLine(9)).toContain('FURIOSO');
    const base = { playerName: 'Xabi', time: '23:10', day: 2, chapter: 3, mode: 'story' as const, chips: 500, debt: 0, debtDueDay: 0, friendship: 5, where: 'el bar', inPerson: false, flags: [] };
    expect(contextBlock({ ...base, rage: 2 }, '')).toContain('CABREADO');
    expect(contextBlock(base, '')).not.toContain('Cabreo');
    const v = validateRequest({ character: 'oier', messages: [{ role: 'user', content: 'hola' }], context: { rage: 50 } }, CHARACTER_IDS, L);
    expect(v.ok && v.value.context.rage).toBe(3);
  });
});
