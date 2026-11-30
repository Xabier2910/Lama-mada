import { store } from '../core/store';
import { rng } from '../core/rng';
import { DIALOGS } from './storyState';
import type { DialogLine } from './dialogEngine';
import { lt } from '../core/i18n';
import type { SaveData } from '../core/state';

/**
 * Gilliguayo y Yamu: frases al azar sin repetir, rachas y contadores para los logros.
 * Las frases están en dialogs.json (gilli_leave_N, gilli_why_N, gilli_chat_N, yamu_cal_N, yamu_police_N, yamu_chat_N).
 */

/** Ids "prefijo_1", "prefijo_2"... que existen en dialogs.json. */
export function poolIds(prefix: string): string[] {
  const out: string[] = [];
  for (let i = 1; DIALOGS.dialogs[`${prefix}_${i}`]; i++) out.push(`${prefix}_${i}`);
  return out;
}

/** Elige una variante al azar distinta de la última que salió. */
export function pickFrom(prefix: string, d: SaveData = store.d, rand: () => number = () => rng.next()): string {
  const ids = poolIds(prefix);
  const last = d.counters[`last:${prefix}`] ?? 0;
  let n = 1 + Math.floor(rand() * ids.length);
  if (ids.length > 1 && n === last) n = (n % ids.length) + 1;
  d.counters[`last:${prefix}`] = n;
  return `${prefix}_${n}`;
}

export function lineOf(id: string): DialogLine {
  return DIALOGS.dialogs[id].lines[0];
}

export function textOf(id: string): string {
  return lt(lineOf(id).t);
}

// ------------------------------------------------------------------ Gilliguayo

/** Has visto a Gilliguayo irse a las 19:00: contador y racha de días seguidos. */
export function witnessGilliLeave(d: SaveData = store.d): void {
  const day = d.time.day;
  const last = d.counters.gilli_last_day ?? 0;
  if (last === day) return;
  const streak = last === day - 1 ? (d.counters.gilli_streak ?? 0) + 1 : 1;
  store.setCounter('gilli_last_day', day);
  store.setCounter('gilli_streak', streak);
  store.setMax('gilli_streak_max', streak);
  store.inc('gilli_seen');
}

/** Frase seria de despedida del día (cambia cada día). */
export function gilliLeaveLine(d: SaveData = store.d): DialogLine {
  const key = `gilli_leave_day`;
  if ((d.counters[key] ?? 0) !== d.time.day || !d.counters['last:gilli_leave']) {
    d.counters[key] = d.time.day;
    pickFrom('gilli_leave', d);
  }
  return lineOf(`gilli_leave_${d.counters['last:gilli_leave']}`);
}

// ------------------------------------------------------------------ Yamu

export type YamuTic = { kind: 'cal' | 'police'; id: string; text: string };

/** Un tic de Yamu: casi siempre calorías; muy de vez en cuando, lo de la policía. */
export function yamuTic(rand: () => number = () => rng.next(), policeChance = 0.07): YamuTic {
  const kind = rand() < policeChance ? 'police' : 'cal';
  const id = pickFrom(kind === 'police' ? 'yamu_police' : 'yamu_cal', store.d, rand);
  return { kind, id, text: textOf(id) };
}

/** Lo has oído: cuenta para los logros "Contador oficial" y "Todo bien en casa". */
export function heardYamu(t: YamuTic): void {
  if (t.kind === 'police') {
    store.inc('yamu_police');
    return;
  }
  const f = `yamu_heard:${t.id}`;
  if (store.flag(f)) return;
  store.setFlag(f);
  store.inc('yamu_cal_distinct');
}

/** ¿Está Cristina cerca? (lo decide el vestíbulo antes de abrir el diálogo) */
export const yamuContext = { cristinaNear: false };
