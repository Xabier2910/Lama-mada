/**
 * Cliente del chat con los personajes. Habla con el Worker (worker/), que es el único que tiene la
 * clave de la API. Si no hay Worker configurado o falla, devuelve "sin cobertura" y el juego sigue igual.
 */
export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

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

export type ChatResult =
  | { ok: true; reply: string; insult: boolean; crossedLine: boolean; memory: string; remainingToday: number }
  | { ok: false; reason: 'nocoverage' | 'limit' | 'too_long'; retryAfter?: number; remainingToday?: number };

const OVERRIDE_KEY = 'lama-mada:chat-url';

/** Dirección del Worker: la del build (VITE_CHAT_URL) o una puesta a mano en este navegador. */
export function chatUrl(): string {
  let o = '';
  try {
    o = globalThis.localStorage?.getItem(OVERRIDE_KEY) ?? '';
  } catch {
    /* sin localStorage */
  }
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return (o || env?.VITE_CHAT_URL || '').replace(/\/+$/, '');
}

export function setChatUrl(url: string): void {
  try {
    if (url) globalThis.localStorage?.setItem(OVERRIDE_KEY, url.trim());
    else globalThis.localStorage?.removeItem(OVERRIDE_KEY);
  } catch {
    /* ignorado */
  }
}

async function call(path: string, init: RequestInit, timeoutMs: number, fetcher: typeof fetch): Promise<Response | null> {
  const base = chatUrl();
  if (!base) return null;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetcher(`${base}${path}`, { ...init, signal: ctrl.signal });
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

/** ¿Hay cobertura? (Worker desplegado y con clave) */
export async function chatHealth(fetcher: typeof fetch = fetch): Promise<boolean> {
  const r = await call('/health', { method: 'GET' }, 6000, fetcher);
  if (!r?.ok) return false;
  try {
    return !!((await r.json()) as { configured?: boolean }).configured;
  } catch {
    return false;
  }
}

export async function sendChat(req: ChatRequest, fetcher: typeof fetch = fetch): Promise<ChatResult> {
  const r = await call('/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(req) }, 30000, fetcher);
  if (!r) return { ok: false, reason: 'nocoverage' };
  let data: Record<string, unknown> = {};
  try {
    data = (await r.json()) as Record<string, unknown>;
  } catch {
    return { ok: false, reason: 'nocoverage' };
  }
  if (r.status === 429) return { ok: false, reason: 'limit', retryAfter: Number(data.retryAfter) || 60, remainingToday: Number(data.remainingToday) || 0 };
  if (r.status === 400 && data.error === 'too_long') return { ok: false, reason: 'too_long' };
  if (!r.ok || typeof data.reply !== 'string') return { ok: false, reason: 'nocoverage' };
  return {
    ok: true,
    reply: data.reply,
    insult: data.insult === true,
    crossedLine: data.crossedLine === true,
    memory: typeof data.memory === 'string' ? data.memory : '',
    remainingToday: Number(data.remainingToday) || 0,
  };
}
