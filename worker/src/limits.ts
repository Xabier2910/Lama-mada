/**
 * Protección del Worker (lógica pura, sin dependencias de Cloudflare): origen permitido,
 * validación de la petición y límites de mensajes por minuto y por día.
 */

export interface Limits {
  perMinute: number;
  perDay: number;
  globalPerDay: number;
  maxInputChars: number;
  maxReplyChars: number;
  maxMemoryChars: number;
  maxHistory: number;
  maxOutputTokens: number;
}

export interface LimitEnv {
  PER_MINUTE?: string;
  PER_DAY?: string;
  GLOBAL_PER_DAY?: string;
  MAX_INPUT_CHARS?: string;
  MAX_REPLY_CHARS?: string;
  MAX_MEMORY_CHARS?: string;
  MAX_HISTORY?: string;
  MAX_OUTPUT_TOKENS?: string;
}

const num = (v: string | undefined, def: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : def;
};

export function limitsFrom(env: LimitEnv): Limits {
  return {
    perMinute: num(env.PER_MINUTE, 6),
    perDay: num(env.PER_DAY, 80),
    globalPerDay: num(env.GLOBAL_PER_DAY, 2000),
    maxInputChars: num(env.MAX_INPUT_CHARS, 300),
    maxReplyChars: num(env.MAX_REPLY_CHARS, 320),
    maxMemoryChars: num(env.MAX_MEMORY_CHARS, 400),
    maxHistory: num(env.MAX_HISTORY, 10),
    maxOutputTokens: num(env.MAX_OUTPUT_TOKENS, 1024),
  };
}

/** ¿Viene la petición de la web del juego? (lista separada por comas) */
export function originAllowed(origin: string | null, allowed: string): boolean {
  if (!origin) return false;
  return allowed
    .split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean)
    .includes(origin.replace(/\/$/, ''));
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

/** Contexto del juego que manda el cliente con cada mensaje. */
export interface ChatContext {
  playerName: string;
  time: string;
  day: number;
  chapter: number;
  mode: 'story' | 'free';
  chips: number;
  debt: number;
  debtDueDay: number;
  friendship: number;
  /** Cabreo por insultos de hoy: 0 tranquilo … 3 furioso. */
  rage?: number;
  where: string;
  inPerson: boolean;
  flags: string[];
}

export interface ChatRequest {
  character: string;
  messages: ChatTurn[];
  memory: string;
  context: ChatContext;
}

export type Valid<T> = { ok: true; value: T } | { ok: false; error: string };

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const int = (v: unknown, min: number, max: number, def = 0) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : def;
  return Math.max(min, Math.min(max, n));
};

/** Valida y recorta la petición. Rechaza lo que no tenga forma de conversación. */
export function validateRequest(body: unknown, characters: string[], L: Limits): Valid<ChatRequest> {
  if (!body || typeof body !== 'object') return { ok: false, error: 'json' };
  const b = body as Record<string, unknown>;
  const character = typeof b.character === 'string' ? b.character : '';
  if (!characters.includes(character)) return { ok: false, error: 'character' };
  if (!Array.isArray(b.messages) || b.messages.length === 0) return { ok: false, error: 'messages' };
  const msgs: ChatTurn[] = [];
  for (const m of b.messages.slice(-L.maxHistory)) {
    if (!m || typeof m !== 'object') return { ok: false, error: 'messages' };
    const role = (m as ChatTurn).role;
    const content = (m as ChatTurn).content;
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string' || !content.trim()) return { ok: false, error: 'messages' };
    const max = role === 'user' ? L.maxInputChars : L.maxReplyChars;
    if (content.length > max) {
      if (role === 'user') return { ok: false, error: 'too_long' };
    }
    msgs.push({ role, content: content.slice(0, max) });
  }
  // la conversación empieza por el jugador, se alternan los turnos y acaba con el jugador
  while (msgs.length && msgs[0].role !== 'user') msgs.shift();
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return { ok: false, error: 'messages' };
  for (let i = 1; i < msgs.length; i++) if (msgs[i].role === msgs[i - 1].role) return { ok: false, error: 'messages' };
  const c = (b.context ?? {}) as Record<string, unknown>;
  const context: ChatContext = {
    playerName: str(c.playerName, 24) || 'Forastero',
    time: /^\d\d:\d\d$/.test(String(c.time)) ? String(c.time) : '21:00',
    day: int(c.day, 1, 9999, 1),
    chapter: int(c.chapter, 1, 6, 1),
    mode: c.mode === 'free' ? 'free' : 'story',
    chips: int(c.chips, 0, 1e9),
    debt: int(c.debt, 0, 1e9),
    debtDueDay: int(c.debtDueDay, 0, 9999),
    friendship: int(c.friendship, 0, 100),
    rage: int(c.rage, 0, 3),
    where: str(c.where, 40),
    inPerson: c.inPerson === true,
    flags: Array.isArray(c.flags) ? c.flags.filter((f): f is string => typeof f === 'string').slice(0, 40).map((f) => f.slice(0, 40)) : [],
  };
  return { ok: true, value: { character, messages: msgs, memory: str(b.memory, L.maxMemoryChars), context } };
}

/** Contador por minuto y por día (UTC). Se guarda en un Durable Object por cliente y uno global. */
export interface RateState {
  minute: number;
  minuteCount: number;
  day: string;
  dayCount: number;
}

export function emptyRate(): RateState {
  return { minute: 0, minuteCount: 0, day: '', dayCount: 0 };
}

export interface RateResult {
  ok: boolean;
  retryAfter: number;
  remainingToday: number;
  state: RateState;
}

export function hitRate(prev: RateState, now: number, perMinute: number, perDay: number): RateResult {
  const minute = Math.floor(now / 60_000);
  const day = new Date(now).toISOString().slice(0, 10);
  const s: RateState = { ...prev };
  if (s.minute !== minute) {
    s.minute = minute;
    s.minuteCount = 0;
  }
  if (s.day !== day) {
    s.day = day;
    s.dayCount = 0;
  }
  if (s.dayCount >= perDay) {
    const tomorrow = Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), new Date(now).getUTCDate() + 1);
    return { ok: false, retryAfter: Math.ceil((tomorrow - now) / 1000), remainingToday: 0, state: s };
  }
  if (s.minuteCount >= perMinute) return { ok: false, retryAfter: Math.ceil(((minute + 1) * 60_000 - now) / 1000), remainingToday: perDay - s.dayCount, state: s };
  s.minuteCount++;
  s.dayCount++;
  return { ok: true, retryAfter: 0, remainingToday: perDay - s.dayCount, state: s };
}
