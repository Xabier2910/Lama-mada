import type { RoomId } from '../config';

/**
 * Configuración de una pelea y su resultado. La escena de pelea (FightScene) es genérica:
 * quien la abre decide los rivales, los aliados, el escenario y qué pasa al ganar o perder.
 * Así se podrá reutilizar en el DLC "Calle Abajo" y en el modo Tycoon.
 */
export type Arena = 'bar' | 'terrace' | 'entrance' | 'slots' | 'tables' | 'basement' | 'vip' | 'street';

export interface FightConfig {
  /** Tipo de pelea (lo usa quien la abre para aplicar las consecuencias): scooby, bar, training... */
  kind: string;
  arena: Arena;
  enemies: string[];
  allies: string[];
  /** Entrenamiento: el saco no se cae, se ven los combos y no hay consecuencias. */
  training?: boolean;
  title?: string;
  /** Sala a la que se vuelve. */
  room: RoomId;
  /** Datos extra para quien la abre (p. ej. qué rival del bar era). */
  data?: Record<string, unknown>;
  /** Multiplicador de vida de los rivales (dificultad). */
  enemyHp?: number;
  /** Guion especial (p. ej. 'beating': la paliza de broma a Daniel). */
  script?: 'beating';
  /** Gente mirando al fondo (sprites): p. ej. Josebo y Yamu. */
  spectators?: string[];
}

export interface FightResult {
  config: FightConfig;
  won: boolean;
  /** Golpes y combos (para logros). */
  stats: { hits: number; combos: string[]; specials: number; events?: string[] };
}

let pending: FightResult | null = null;

export function setFightResult(r: FightResult): void {
  pending = r;
}

export function consumeFightResult(): FightResult | null {
  const r = pending;
  pending = null;
  return r;
}

export const ARENA_NAMES: Record<Arena, string> = {
  bar: 'EL BAR',
  terrace: 'LA TERRAZA',
  entrance: 'LA ENTRADA',
  slots: 'LAS TRAGAPERRAS',
  tables: 'LAS MESAS',
  basement: 'EL SÓTANO',
  vip: 'PLANTA VIP',
  street: 'LA CALLE',
};
