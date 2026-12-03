import { describe, it, expect, beforeEach } from 'vitest';
import { sendChat, chatHealth, setChatUrl, chatUrl, type ChatRequest } from './chatClient';

const req: ChatRequest = {
  character: 'oier',
  messages: [{ role: 'user', content: 'hola' }],
  memory: '',
  context: { playerName: 'X', time: '21:00', day: 1, chapter: 1, mode: 'story', chips: 1000, debt: 0, debtDueDay: 0, friendship: 0, where: 'el bar', inPerson: false, flags: [] },
};
const respond = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe('cliente del chat', () => {
  beforeEach(() => {
    const mem: Record<string, string> = {};
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => mem[k] ?? null,
      setItem: (k: string, v: string) => (mem[k] = v),
      removeItem: (k: string) => delete mem[k],
    };
    setChatUrl('');
  });

  it('sin Worker configurado: no hay cobertura (y no se rompe nada)', async () => {
    expect(chatUrl()).toBe('');
    expect(await sendChat(req, respond(200, {}))).toEqual({ ok: false, reason: 'nocoverage' });
    expect(await chatHealth(respond(200, { configured: true }))).toBe(false);
  });

  it('respuesta normal, límite y errores', async () => {
    setChatUrl('https://x.workers.dev/');
    expect(chatUrl()).toBe('https://x.workers.dev');
    const ok = await sendChat(req, respond(200, { reply: '¡RUBIA TU ABUELA!', insult: true, crossedLine: false, memory: 'm', remainingToday: 79 }));
    expect(ok).toMatchObject({ ok: true, reply: '¡RUBIA TU ABUELA!', insult: true, remainingToday: 79 });
    expect(await sendChat(req, respond(429, { error: 'limit', retryAfter: 30 }))).toMatchObject({ ok: false, reason: 'limit', retryAfter: 30 });
    expect(await sendChat(req, respond(400, { error: 'too_long' }))).toMatchObject({ ok: false, reason: 'too_long' });
    expect(await sendChat(req, respond(503, { error: 'not_configured' }))).toEqual({ ok: false, reason: 'nocoverage' });
    const boom = (async () => {
      throw new Error('red');
    }) as unknown as typeof fetch;
    expect(await sendChat(req, boom)).toEqual({ ok: false, reason: 'nocoverage' });
    expect(await chatHealth(respond(200, { configured: false }))).toBe(false);
    expect(await chatHealth(respond(200, { configured: true }))).toBe(true);
  });
});
