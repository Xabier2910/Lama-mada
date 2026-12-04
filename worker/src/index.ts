import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { DurableObject } from 'cloudflare:workers';
import { z } from 'zod';
import { limitsFrom, originAllowed, validateRequest, hitRate, emptyRate, type RateState, type LimitEnv } from './limits';
import { CHARACTER_IDS, characterBlock, contextBlock } from './prompt';
import { FREE_MODEL_DEFAULT, FREE_JSON_SCHEMA, freeMessages, parseFree } from './free';

/**
 * Lama Mada · intermediario con la API de Anthropic.
 * La clave (ANTHROPIC_API_KEY) es un secreto del Worker: nunca está en el juego ni en el repositorio.
 * Sin clave, usa la IA gratuita de Cloudflare (Workers AI, binding AI): no cuesta nada.
 */
export interface Env extends LimitEnv {
  ANTHROPIC_API_KEY?: string;
  ALLOWED_ORIGINS: string;
  MODEL?: string;
  FREE_MODEL?: string;
  AI?: { run(model: string, input: unknown): Promise<unknown> };
  LIMITER: DurableObjectNamespace<RateLimiter>;
}

/** Contador de mensajes (uno por cliente y uno global para todo el día). */
export class RateLimiter extends DurableObject {
  async hit(perMinute: number, perDay: number) {
    const prev = (await this.ctx.storage.get<RateState>('rate')) ?? emptyRate();
    const r = hitRate(prev, Date.now(), perMinute, perDay);
    await this.ctx.storage.put('rate', r.state);
    return { ok: r.ok, retryAfter: r.retryAfter, remainingToday: r.remainingToday };
  }
}

const Reply = z.object({
  reply: z.string(),
  insult: z.boolean(),
  crossed_line: z.boolean(),
  memory: z.string(),
});

function cors(origin: string | null, env: Env): Record<string, string> {
  const h: Record<string, string> = { 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' };
  if (originAllowed(origin, env.ALLOWED_ORIGINS)) h['Access-Control-Allow-Origin'] = origin!;
  return h;
}

function json(data: unknown, status: number, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(data), { status, headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' } });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    const h = cors(origin, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    const L = limitsFrom(env);
    // /health se puede abrir desde el navegador para comprobar que está desplegado (no gasta nada)
    if (url.pathname === '/health' && request.method === 'GET') {
      return json({ ok: true, configured: !!env.ANTHROPIC_API_KEY || !!env.AI, engine: env.ANTHROPIC_API_KEY ? 'claude' : env.AI ? 'free' : 'none', perDay: L.perDay }, 200, h);
    }
    if (!originAllowed(origin, env.ALLOWED_ORIGINS)) return json({ error: 'origin' }, 403, h);
    if (url.pathname !== '/chat' || request.method !== 'POST') return json({ error: 'not_found' }, 404, h);
    if (!env.ANTHROPIC_API_KEY && !env.AI) return json({ error: 'not_configured' }, 503, h);

    let body: unknown;
    try {
      const text = await request.text();
      if (text.length > 20_000) return json({ error: 'too_long' }, 413, h);
      body = JSON.parse(text);
    } catch {
      return json({ error: 'json' }, 400, h);
    }
    const v = validateRequest(body, CHARACTER_IDS, L);
    if (!v.ok) return json({ error: v.error }, 400, h);
    const req = v.value;

    // límites: por cliente (IP) y global (protege la factura)
    const ip = request.headers.get('CF-Connecting-IP') ?? 'anon';
    const mine = await env.LIMITER.get(env.LIMITER.idFromName(`ip:${ip}`)).hit(L.perMinute, L.perDay);
    if (!mine.ok) return json({ error: 'limit', retryAfter: mine.retryAfter, remainingToday: mine.remainingToday }, 429, h);
    const all = await env.LIMITER.get(env.LIMITER.idFromName('global')).hit(Math.max(L.perMinute * 50, 60), L.globalPerDay);
    if (!all.ok) return json({ error: 'limit', retryAfter: all.retryAfter, remainingToday: 0 }, 429, h);

    if (!env.ANTHROPIC_API_KEY && env.AI) {
      // modo gratis: IA de Cloudflare
      try {
        const out = (await env.AI.run(env.FREE_MODEL || FREE_MODEL_DEFAULT, {
          messages: freeMessages(characterBlock(req.character, req.context), contextBlock(req.context, req.memory), req.messages),
          max_tokens: Math.min(L.maxOutputTokens, 400),
          temperature: 0.8,
          response_format: { type: 'json_schema', json_schema: FREE_JSON_SCHEMA },
        })) as { response?: unknown };
        const p = parseFree(out?.response, req.memory);
        return json(
          {
            reply: p.reply.slice(0, L.maxReplyChars) || '…',
            insult: p.insult,
            crossedLine: p.crossed_line,
            memory: p.memory.slice(0, L.maxMemoryChars),
            remainingToday: mine.remainingToday,
          },
          200,
          h,
        );
      } catch {
        // casi siempre: se ha gastado lo gratis de hoy
        return json({ error: 'busy' }, 503, h);
      }
    }

    const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY!, maxRetries: 1, timeout: 25_000 });
    try {
      const res = await client.messages.parse({
        model: env.MODEL || 'claude-haiku-5-5',
        max_tokens: L.maxOutputTokens,
        output_config: { effort: 'low', format: zodOutputFormat(Reply) },
        system: [
          { type: 'text', text: characterBlock(req.character, req.context) },
          { type: 'text', text: contextBlock(req.context, req.memory) },
        ],
        messages: req.messages,
      });
      // si el filtro de seguridad corta la respuesta, el personaje no dice nada
      if (res.stop_reason === 'refusal' || !res.parsed_output) {
        return json({ reply: '…', insult: false, crossedLine: res.stop_reason === 'refusal', memory: req.memory, remainingToday: mine.remainingToday }, 200, h);
      }
      const out = res.parsed_output;
      return json(
        {
          reply: out.reply.trim().slice(0, L.maxReplyChars) || '…',
          insult: out.insult,
          crossedLine: out.crossed_line,
          memory: out.memory.trim().slice(0, L.maxMemoryChars),
          remainingToday: mine.remainingToday,
        },
        200,
        h,
      );
    } catch (error) {
      if (error instanceof Anthropic.AuthenticationError) return json({ error: 'not_configured' }, 503, h);
      if (error instanceof Anthropic.RateLimitError) return json({ error: 'busy' }, 503, h);
      if (error instanceof Anthropic.APIError) return json({ error: 'upstream', status: error.status }, 502, h);
      return json({ error: 'upstream' }, 502, h);
    }
  },
} satisfies ExportedHandler<Env>;
