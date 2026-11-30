import eggsJson from './easter-eggs.json';
import { store } from '../core/store';
import { bus } from '../core/events';
import { checkCond, type Cond } from './dialogEngine';
import type { SaveData } from '../core/state';

/** Easter eggs (src/story/easter-eggs.json): condiciones, descubrimiento y sección "Secretos" del diario. */
export interface EggDef {
  id: string;
  name: string;
  journal: string;
  when?: Cond;
  chance?: Record<string, number>;
  clues?: string[];
  cluesMin?: number;
  fallback?: { chapterMin: number; cluesMin: number };
  room?: string;
  needs?: string[];
  playerHitsNeeded?: number;
  oneArmMs?: number;
  softFriendship?: number;
  softInterest?: number;
}

export const EGGS = eggsJson.eggs as EggDef[];
export const egg = (id: string): EggDef => EGGS.find((e) => e.id === id)!;

export function eggFound(id: string, d: SaveData | null = store.data): boolean {
  return !!d?.flags[`egg:${id}`];
}

/** Marca el secreto como descubierto (diario > SECRETOS). */
export function discoverEgg(id: string): void {
  if (!store.data || eggFound(id)) return;
  store.setFlag(`egg:${id}`);
  bus.emit('toast', { text: `¡Secreto descubierto! ${egg(id).name}`, color: '#ff9bd2', icon: 'icon-star' });
  store.requestSave('egg');
}

export function chance(id: string, kind: string): number {
  return egg(id).chance?.[kind] ?? 0;
}

/** Pistas de que Beto es el padre de Daniel que ya has visto. */
export function fatherClues(d: SaveData): number {
  return (egg('father').clues ?? []).filter((c) => d.flags[c]).length;
}

/** ¿Toca la revelación? (capítulo 4+ con 3 pistas, o capítulo 5 con al menos 1) */
export function fatherRevealDue(d: SaveData): boolean {
  const e = egg('father');
  if (!checkCond(e.when, d)) return false;
  const n = fatherClues(d);
  return n >= (e.cluesMin ?? 3) || (!!e.fallback && d.chapter >= e.fallback.chapterMin && n >= e.fallback.cluesMin);
}

/** Beto se ablanda (intereses a la mitad) si ya se sabe y tienes mucha amistad con Daniel. */
export function betoSoft(d: SaveData): boolean {
  const e = egg('father');
  return !!d.flags.father_revealed && (d.friendship.daniel ?? 0) >= (e.softFriendship ?? 60);
}

export function beatingDue(d: SaveData): boolean {
  return checkCond(egg('beating').when, d);
}

/** El hombro de Daniel: cuenta para el logro "Hombro de goma". */
export function shoulderPopped(): void {
  store.inc('shoulder_seen');
  discoverEgg('shoulder');
}
