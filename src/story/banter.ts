import dialogsJson from './dialogs.json';
import { settings } from '../core/settings';
import { rng } from '../core/rng';

/**
 * Piques entre colegas (humor con mala leche): motes, pullas y respuestas de cada uno a su manera.
 * Los textos están en dialogs.json > banter. La frecuencia depende de Ajustes > Nivel de pique.
 */
export interface BanterData {
  who: string[];
  names: Record<string, string>;
  taunts: Record<string, string[]>;
  replies: Record<string, string[]>;
  gossip: Record<string, string[]>;
  table: Record<string, string[]>;
  gloat: Record<string, string[]>;
  fight: Record<string, string[]>;
  gossipChoices: { t: string; stir?: boolean; calm?: boolean; laugh?: boolean }[];
  gossipAfter: Record<'stir' | 'calm' | 'laugh', string[]>;
}

export const BANTER = (dialogsJson as unknown as { banter: BanterData }).banter;

export type BanterLevel = 'low' | 'normal' | 'high';

/** Milisegundos entre pullas al pasar, según el nivel de pique. */
export function banterInterval(level: BanterLevel = settings.banterLevel): [number, number] {
  return { low: [45000, 80000], normal: [18000, 32000], high: [8000, 15000] }[level] as [number, number];
}

/** Probabilidad de que, al hablar con uno, te cuente algo de otro. */
export function gossipChance(level: BanterLevel = settings.banterLevel): number {
  return { low: 0.08, normal: 0.2, high: 0.4 }[level];
}

/** Probabilidad de pique en las mesas y peleas. */
export function tableChance(level: BanterLevel = settings.banterLevel): number {
  return { low: 0.2, normal: 0.5, high: 0.85 }[level];
}

const last: Record<string, number> = {};

/** Frase al azar de una lista, sin repetir la anterior de esa misma lista. */
export function pick(list: string[] | undefined, key: string, rand: () => number = () => rng.next()): string {
  if (!list?.length) return '';
  let i = Math.floor(rand() * list.length);
  if (list.length > 1 && i === last[key]) i = (i + 1) % list.length;
  last[key] = i;
  return list[i];
}

export const taunt = (target: string, rand?: () => number) => pick(BANTER.taunts[target], `t:${target}`, rand);
export const reply = (who: string, rand?: () => number) => pick(BANTER.replies[who], `r:${who}`, rand);
export const gossipAbout = (target: string, rand?: () => number) => pick(BANTER.gossip[target], `g:${target}`, rand);
export const tableTaunt = (loser: string, rand?: () => number) => pick(BANTER.table[loser], `tb:${loser}`, rand);
export const gloat = (winner: string, rand?: () => number) => pick(BANTER.gloat[winner], `gl:${winner}`, rand);
export const fightTaunt = (target: string, rand?: () => number) => pick(BANTER.fight[target], `f:${target}`, rand);

export type GossipChoice = 'stir' | 'calm' | 'laugh';

/** Meter cizaña sube la amistad con el que te lo cuenta y baja con el otro; calmar, al revés. */
export function gossipEffect(choice: GossipChoice): { speaker: number; target: number } {
  return { stir: { speaker: 3, target: -2 }, calm: { speaker: -1, target: 2 }, laugh: { speaker: 1, target: 0 } }[choice];
}

/** Elige con quién meterse: otro de la pandilla distinto de `from`. */
export function otherThan(from: string, pool: string[] = BANTER.who, rand: () => number = () => rng.next()): string {
  const others = pool.filter((w) => w !== from && BANTER.taunts[w]);
  return others[Math.floor(rand() * others.length)];
}
