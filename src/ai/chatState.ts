import { store } from '../core/store';
import { hhmm, parseHM } from '../core/time';
import type { SaveData } from '../core/state';
import { debt, dueDay } from '../story/beto';
import { addFriendship, FRIENDS } from '../story/storyState';
import { contactWhere } from './contacts';
import type { ChatContext, ChatTurn } from './chatClient';

/**
 * Estado del chat con IA guardado en la partida: resumen de lo hablado con cada personaje (memoria),
 * cabreo (insultos del día: cuanto más le insultas, más fuerte te insulta; nunca deja de contestar). Más el contador de mensajes de hoy.
 */
export interface ChatSave {
  memories: Record<string, string>;
  /** Ya no se usa (antes: hasta cuándo no contestaba). Se conserva por las partidas guardadas. */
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

/** Amistad de partida con un personaje (los que no son de la pandilla empiezan en 30). */
export function chatFriendship(id: string, d: SaveData): number {
  const f = d.friendship[id];
  if (f !== undefined) return f;
  return (FRIENDS as readonly string[]).includes(id) ? 0 : 30;
}

/** Cabreo de hoy por insultos: 0 tranquilo, 1 picado, 2 cabreado, 3 furioso. */
export function rageLevel(id: string, d: SaveData): number {
  const ins = chatSave(d).insults[id];
  return ins && ins.day === d.time.day ? Math.min(3, ins.count) : 0;
}

export const RAGE_LABEL = ['', 'PICADO', 'CABREADO', 'FURIOSO'];

/** Gilliguayo: a partir de las 19:00 (y antes de las 12:00) no está y no contesta. */
export function gilliGone(d: SaveData): boolean {
  return d.time.minute >= parseHM('19:00') || d.time.minute < parseHM('12:00');
}

/** Respuesta sin IA cuando el personaje no va a contestar. null = puede contestar. */
export function cannedReply(id: string, d: SaveData): string | null {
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
    rage: rageLevel(id, d),
    where: contactWhere(id, d),
    inPerson,
    flags: STORY_FLAGS.filter((f) => d.flags[f]),
  };
}

export interface ReplyEffects {
  friendshipDelta: number;
  /** Cabreo después de esta respuesta (0-3). */
  rage: number;
  /** true si acaba de ponerse furioso (llega a 3). */
  furious: boolean;
}

/** Aplica la respuesta: memoria, amistad (insultar la baja) y cabreo (sube con cada insulto del día). */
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
  // ya no se enfada callándose: se cabrea más y te insulta más fuerte
  cs.angryUntil = {};
  const rage = rageLevel(id, d);
  store.requestSave('chat');
  return { friendshipDelta: after - before, rage, furious: delta < 0 && rage === 3 && (cs.insults[id]?.count ?? 0) === 3 };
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
