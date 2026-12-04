/**
 * Modo gratis: IA de Cloudflare (Workers AI, incluida en el plan gratuito) en vez de la API de Anthropic.
 * Lógica pura: arma los mensajes y entiende la respuesta aunque el modelo no devuelva un JSON perfecto.
 */
export const FREE_MODEL_DEFAULT = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';

export const FREE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    reply: { type: 'string' },
    insult: { type: 'boolean' },
    crossed_line: { type: 'boolean' },
    memory: { type: 'string' },
  },
  required: ['reply', 'insult', 'crossed_line', 'memory'],
} as const;

const FORMAT = `Formato de salida: responde SOLO con un objeto JSON, sin nada antes ni después, así:
{"reply": "lo que dices tú, en español, 1 a 3 frases", "insult": false, "crossed_line": false, "memory": "resumen breve actualizado"}`;

export type Turn = { role: 'user' | 'assistant'; content: string };

export function freeMessages(character: string, context: string, history: Turn[]) {
  return [{ role: 'system' as const, content: `${character}\n\n${context}\n\n${FORMAT}` }, ...history];
}

export interface Parsed {
  reply: string;
  insult: boolean;
  crossed_line: boolean;
  memory: string;
}

/** Entiende la salida del modelo: objeto, texto JSON, JSON con basura alrededor o texto suelto. */
export function parseFree(raw: unknown, prevMemory: string): Parsed {
  let o: unknown = raw;
  if (typeof raw === 'string') {
    const s = raw.trim();
    const a = s.indexOf('{');
    const b = s.lastIndexOf('}');
    o = null;
    if (a >= 0 && b > a) {
      try {
        o = JSON.parse(s.slice(a, b + 1));
      } catch {
        o = null;
      }
    }
    if (!o) return { reply: clean(s), insult: false, crossed_line: false, memory: prevMemory };
  }
  const r = (o ?? {}) as Record<string, unknown>;
  return {
    reply: clean(typeof r.reply === 'string' ? r.reply : ''),
    insult: r.insult === true,
    crossed_line: r.crossed_line === true,
    memory: typeof r.memory === 'string' && r.memory.trim() ? r.memory.trim() : prevMemory,
  };
}

/** Quita comillas sueltas y marcas de "soy una IA" que se le escapen al modelo. */
function clean(s: string): string {
  let t = s.trim().replace(/^["“]|["”]$/g, '').trim();
  if (/\b(modelo de lenguaje|soy una (ia|inteligencia artificial)|as an ai|language model)\b/i.test(t)) t = '…';
  return t;
}
