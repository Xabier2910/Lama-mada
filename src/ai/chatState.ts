import { store } from '../core/store';
import { DAY_LENGTH, hhmm, parseHM } from '../core/time';
import type { SaveData } from '../core/state';
import { debt, dueDay } from '../story/beto';
import { addFriendship, FRIENDS } from '../story/storyState';
import { contactWhere, contactName } from './contacts';
import type { ChatContext, ChatTurn } from './chatClient';

/**
 * Estado del chat con IA guardado en la partida: resumen de lo hablado con cada personaje (memoria),
 * enfados (un día de juego sin contestar) e insultos del día. Más el contador de mensajes de hoy.
 */
export interface ChatSave {
  memories: Record<string, string>;
  /** Minuto absoluto de juego (día * 1440 + minuto) hasta el que no contesta. */
  angryUntil: Record<string, number>;
  insults: Record<string, { day: number; count: number }>;
}

export function emptyChat(): ChatSave {
  return { memories: {}, angryUntil: {}, insults: {} };
}

export function chatSave(d: SaveData): ChatSave {
  d.chat ??= emptyChat();
  return d.chat;
}

const absMinute = (d: SaveData) => d.time.day * 1440 + d.time.minute;

/** Amistad de partida con un personaje (los que no son de la pandilla empiezan en 30). */
export function chatFriendship(id: string, d: SaveData): number {
  const f = d.friendship[id];
  if (f !== undefined) return f;
  return (FRIENDS as readonly string[]).includes(id) ? 0 : 30;
}

export function isAngry(id: string, d: SaveData): boolean {
  return (chatSave(d).angryUntil[id] ?? 0) > absMinute(d);
}

/** Gilliguayo: a partir de las 19:00 (y antes de las 12:00) no está y no contesta. */
export function gilliGone(d: SaveData): boolean {
  return d.time.minute >= parseHM('19:00') || d.time.minute < parseHM('12:00');
}

/** Respuesta sin IA cuando el personaje no va a contestar. null = puede contestar. */
export function cannedReply(id: string, d: SaveData): string | null {
  if (isAngry(id, d)) return `(${contactName(id)} no te contesta. Sigue enfadado contigo.)`;
  if (id === 'gilliguayo' && gilliGone(d))
    return d.time.minute >= parseHM('19:00') ? '(Gilliguayo no contesta. Son más de las siete: se ha ido. No preguntes.)' : '(Gilliguayo todavía no ha llegado. No aparece hasta las 12:00.)';
  return null;
}

/** Banderas de la historia que la IA puede usar para saber qué se ha descubierto. */
const STORY_FLAGS = ['father_revealed', 'beating_done', 'ibo_rescued', 'follow_done', 'cursed_fixed', 'seen:txomin_intro', 'tournament_won', 'met_beto'];

export function buildContext(id: string, d: SaveData, inPerson: boolean): ChatContext {
  return {
    playerName: d.name,
    time: hhmm(d.time.minute),
    day: d.time.day,
    chapter: d.mode === 'story' ? Math.min(6, d.chapter) : 6,
    mode: d.mode,
    chips: Math.floor(d.chips),
    debt: debt(d),
    debtDueDay: dueDay(d),
    friendship: chatFriendship(id, d),
    where: contactWhere(id, d),
    inPerson,
    flags: STORY_FLAGS.filter((f) => d.flags[f]),
  };
}

export interface ReplyEffects {
  friendshipDelta: number;
  angered: boolean;
}

/** Aplica la respuesta: memoria, amistad (insultar la baja) y enfado si te pasas. */
export function applyReply(id: string, d: SaveData, r: { insult: boolean; crossedLine: boolean; memory: string }): ReplyEffects {
  const cs = chatSave(d);
  if (r.memory) cs.memories[id] = r.memory;
  if (d.friendship[id] === undefined) d.friendship[id] = chatFriendship(id, d);
  let delta = 0;
  if (r.insult || r.crossedLine) {
    delta = r.crossedLine ? -10 : -5;
    const day = d.time.day;
    const ins = cs.insults[id]?.day === day ? cs.insults[id] : { day, count: 0 };
    ins.count++;
    cs.insults[id] = ins;
  } else {
    // charlar sube un poco la amistad (una vez por día de juego)
    const key = `chat:${id}:${d.time.day}`;
    if (!d.flags[key]) {
      d.flags[key] = true;
      delta = 2;
    }
  }
  const before = chatFriendship(id, d);
  if (delta) addFriendship(id, delta);
  const after = chatFriendship(id, d);
  // si le insultas mucho o la amistad cae muy baja, se enfada y no te contesta durante un día de juego
  const angered = delta < 0 && (after <= 5 || (cs.insults[id]?.count ?? 0) >= 3 || (r.crossedLine && before - after >= 10 && after < 20));
  if (angered) {
    cs.angryUntil[id] = absMinute(d) + DAY_LENGTH;
    cs.insults[id] = { day: d.time.day, count: 0 };
  }
  store.requestSave('chat');
  return { friendshipDelta: after - before, angered };
}

export function clearMemory(id: string | 'all', d: SaveData): void {
  const cs = chatSave(d);
  if (id === 'all') cs.memories = {};
  else delete cs.memories[id];
  store.requestSave('chat');
}

// ------------------------------------------------------------------ conversación en curso (no se guarda)

const sessions = new Map<string, ChatTurn[]>();

export function session(id: string): ChatTurn[] {
  let s = sessions.get(id);
  if (!s) sessions.set(id, (s = []));
  return s;
}

export function resetSessions(): void {
  sessions.clear();
}

// ------------------------------------------------------------------ mensajes de hoy (en este navegador)

const USAGE_KEY = 'lama-mada:chat-usage';

export function usageToday(now = new Date()): number {
  try {
    const u = JSON.parse(globalThis.localStorage?.getItem(USAGE_KEY) ?? '{}') as { date?: string; used?: number };
    return u.date === now.toISOString().slice(0, 10) ? u.used ?? 0 : 0;
  } catch {
    return 0;
  }
}

export function countMessage(now = new Date()): number {
  const used = usageToday(now) + 1;
  try {
    globalThis.localStorage?.setItem(USAGE_KEY, JSON.stringify({ date: now.toISOString().slice(0, 10), used }));
  } catch {
    /* ignorado */
  }
  return used;
}
