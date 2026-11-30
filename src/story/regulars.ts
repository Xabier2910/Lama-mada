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

export type YamuKind = 'gesture' | 'brag' | 'cal' | 'police';
export type YamuTic = { kind: YamuKind; id: string; text: string };

const YAMU_POOL: Record<YamuKind, string> = { gesture: 'yamu_gesture', brag: 'yamu_brag', cal: 'yamu_cal', police: 'yamu_police' };

/** Lo que hace Yamu, con probabilidades (police: muy de vez en cuando). */
export function yamuPick(odds: Partial<Record<YamuKind, number>>, rand: () => number = () => rng.next()): YamuTic {
  const kinds = Object.keys(odds) as YamuKind[];
  const total = kinds.reduce((a, k) => a + (odds[k] ?? 0), 0);
  let r = rand() * total;
  let kind = kinds[kinds.length - 1];
  for (const k of kinds) {
    r -= odds[k] ?? 0;
    if (r < 0) {
      kind = k;
      break;
    }
  }
  const id = pickFrom(YAMU_POOL[kind], store.d, rand);
  return { kind, id, text: textOf(id) };
}

/** Tic de ambiente (bocadillo): calorías a menudo, fanfarronadas, algún "…" y, muy rara vez, la policía. */
export function yamuTic(rand: () => number = () => rng.next(), policeChance = 0.07): YamuTic {
  if (rand() < policeChance) return yamuPick({ police: 1 }, rand);
  return yamuPick({ cal: 0.55, brag: 0.3, gesture: 0.15 }, rand);
}

/** Al tocarle: casi siempre un gesto o "…"; a veces fanfarronea; tics de vez en cuando. */
export function yamuTouch(rand: () => number = () => rng.next()): YamuTic {
  return yamuPick({ gesture: 0.55, brag: 0.25, cal: 0.14, police: 0.06 }, rand);
}

/** Lo has oído: cuenta para los logros "Contador oficial" y "Todo bien en casa". */
export function heardYamu(t: YamuTic): void {
  if (t.kind === 'gesture' || t.kind === 'brag') return;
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
