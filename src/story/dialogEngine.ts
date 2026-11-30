import { inWindow } from '../core/time';
import { mainCollected } from './collectibleCount';
import type { SaveData } from '../core/state';
import type { LText } from '../core/i18n';

/** Condición de los JSON de historia. Todas las claves presentes deben cumplirse. */
export interface Cond {
  flag?: string | string[];
  notFlag?: string | string[];
  chapterMin?: number;
  chapterMax?: number;
  mode?: 'story' | 'free';
  quest?: string;
  questState?: 'none' | 'active' | 'done';
  counterMin?: Record<string, number>;
  counterMax?: Record<string, number>;
  chipsMin?: number;
  friendMin?: Record<string, number>;
  collectiblesMin?: number;
  hasCollectible?: string;
  notCollectible?: string;
  seen?: string;
  notSeen?: string;
  any?: Cond[];
  /** Franja horaria del reloj del juego ["HH:MM", "HH:MM"]. */
  hours?: [string, string];
}

export type Action =
  | { do: 'flag'; flag: string; value?: boolean }
  | { do: 'inc'; counter: string; by?: number }
  | { do: 'chips'; amount: number }
  | { do: 'quest'; id: string; state: 'active' | 'done' }
  | { do: 'collectible'; id: string }
  | { do: 'friend'; who: string; by: number }
  | { do: 'friendTalk'; who: string }
  | { do: 'open'; what: string; id?: string }
  | { do: 'clue' }
  | { do: 'event'; name: string }
  | { do: 'goto'; dialog: string };

export interface DialogLine {
  s: string;
  t: LText;
}

export interface DialogChoice {
  t: LText;
  goto?: string;
  actions?: Action[];
  when?: Cond;
  /** Coste en fichas: si no las tienes, la opción sale desactivada. */
  cost?: number;
}

export interface DialogDef {
  lines: DialogLine[];
  choices?: DialogChoice[];
  actions?: Action[];
  next?: string;
  /** Diálogos repetibles no muestran "!" tras la primera vez. */
  repeat?: boolean;
  /** Diálogo importante: autoguardado al terminar. */
  important?: boolean;
}

export interface NpcEntry {
  when?: Cond;
  dialog: string;
}

export interface Speaker {
  name: LText;
  portrait: string;
}

export interface DialogFile {
  speakers: Record<string, Speaker>;
  npcs: Record<string, NpcEntry[]>;
  dialogs: Record<string, DialogDef>;
}

const arr = (x: string | string[] | undefined): string[] => (x === undefined ? [] : Array.isArray(x) ? x : [x]);

export function seenFlag(id: string): string {
  return `seen:${id}`;
}

export function checkCond(c: Cond | undefined, d: SaveData): boolean {
  if (!c) return true;
  if (c.any && !c.any.some((x) => checkCond(x, d))) return false;
  if (arr(c.flag).some((f) => !d.flags[f])) return false;
  if (arr(c.notFlag).some((f) => d.flags[f])) return false;
  if (c.chapterMin !== undefined && d.chapter < c.chapterMin) return false;
  if (c.chapterMax !== undefined && d.chapter > c.chapterMax) return false;
  if (c.mode && d.mode !== c.mode) return false;
  if (c.quest) {
    const st = d.quests[c.quest] ?? 'none';
    if ((c.questState ?? 'active') !== st) return false;
  }
  if (c.counterMin && Object.entries(c.counterMin).some(([k, v]) => (d.counters[k] ?? 0) < v)) return false;
  if (c.counterMax && Object.entries(c.counterMax).some(([k, v]) => (d.counters[k] ?? 0) > v)) return false;
  if (c.chipsMin !== undefined && d.chips < c.chipsMin) return false;
  if (c.friendMin && Object.entries(c.friendMin).some(([k, v]) => (d.friendship[k] ?? 0) < v)) return false;
  if (c.collectiblesMin !== undefined && mainCollected(d.collectibles) < c.collectiblesMin) return false;
  if (c.hasCollectible && !d.collectibles.includes(c.hasCollectible)) return false;
  if (c.notCollectible && d.collectibles.includes(c.notCollectible)) return false;
  if (c.seen && !d.flags[seenFlag(c.seen)]) return false;
  if (c.notSeen && d.flags[seenFlag(c.notSeen)]) return false;
  if (c.hours && d.time && !inWindow(d.time.minute, c.hours[0], c.hours[1])) return false;
  return true;
}

/** Primer diálogo cuyo `when` se cumple. */
export function pickDialog(file: DialogFile, npc: string, d: SaveData): string | null {
  const list = file.npcs[npc];
  if (!list) return null;
  for (const e of list) if (checkCond(e.when, d)) return e.dialog;
  return null;
}

/** ¿Tiene el NPC algo nuevo que decir? (muestra el "!") */
export function hasNews(file: DialogFile, npc: string, d: SaveData): boolean {
  const id = pickDialog(file, npc, d);
  if (!id) return false;
  const def = file.dialogs[id];
  return !!def && !def.repeat && !d.flags[seenFlag(id)];
}

/** Valida referencias del JSON (para tests): goto/next/npcs apuntan a diálogos existentes y hablantes definidos. */
export function validateDialogFile(file: DialogFile): string[] {
  const errs: string[] = [];
  const ids = new Set(Object.keys(file.dialogs));
  for (const [npc, list] of Object.entries(file.npcs))
    for (const e of list) if (!ids.has(e.dialog)) errs.push(`npc ${npc} -> ${e.dialog} no existe`);
  for (const [id, dlg] of Object.entries(file.dialogs)) {
    // un diálogo sin líneas solo vale si sus líneas las pone un evento (p. ej. yamu_touch)
    if (!dlg.lines?.length && !dlg.actions?.some((a) => a.do === 'event')) errs.push(`${id} sin líneas`);
    for (const l of dlg.lines ?? []) if (l.s !== 'player' && l.s !== 'narrator' && !file.speakers[l.s]) errs.push(`${id}: hablante ${l.s}`);
    if (dlg.next && !ids.has(dlg.next)) errs.push(`${id}: next ${dlg.next}`);
    for (const c of dlg.choices ?? []) if (c.goto && !ids.has(c.goto)) errs.push(`${id}: goto ${c.goto}`);
    for (const a of [...(dlg.actions ?? []), ...(dlg.choices ?? []).flatMap((c) => c.actions ?? [])])
      if (a.do === 'goto' && !ids.has(a.dialog)) errs.push(`${id}: action goto ${a.dialog}`);
  }
  return errs;
}
