import type { SaveData } from '../core/state';
import { doVisit, type Visit } from '../story/beto';
import type { FightResult } from './fights';

/** Consecuencias de las peleas (lógica pura sobre la partida). */

/** Fichas que pierdes si te dejan K.O. (te despiertas en la entrada con los bolsillos más ligeros). */
export function koPenalty(chips: number): number {
  return Math.floor(Math.max(0, chips) * 0.1);
}

/** Lo que suelta un tramposo o un borracho del bar al salir por la puerta. */
export function barReward(rand: () => number): number {
  return 100 + Math.round(rand() * 6) * 50;
}

export interface FightAftermath {
  /** Fichas perdidas al quedar K.O. */
  lost: number;
  /** Fichas ganadas. */
  reward: number;
  /** Lo que se lleva Scooby si pierdes contra él. */
  visit?: Visit;
}

/** Aplica el resultado de una pelea a la partida (no toca el reloj: eso lo hace quien llama). */
export function applyFight(d: SaveData, r: FightResult, rand: () => number, unlockedRooms: string[] = []): FightAftermath {
  const c = (k: string, by = 1) => (d.counters[k] = (d.counters[k] ?? 0) + by);
  const out: FightAftermath = { lost: 0, reward: 0 };
  for (const id of r.stats.combos)
    if (!d.flags[`combo:${id}`]) {
      d.flags[`combo:${id}`] = true;
      c('combos_distinct');
    }
  if (r.config.training) {
    c('trainings');
    return out;
  }
  if (r.won) {
    c('fights_won');
    if (r.config.kind === 'scooby') {
      c('scooby_beaten');
      // Beto se va sin cobrar hoy
      d.counters.beto_visit_day = d.time.day;
    }
    if (r.config.kind === 'bar') {
      out.reward = barReward(rand);
      d.chips += out.reward;
      c('bar_fights_won');
    }
    return out;
  }
  c('fights_lost');
  if (r.config.kind === 'scooby') out.visit = doVisit(d, 'entrance', unlockedRooms);
  out.lost = koPenalty(d.chips);
  d.chips -= out.lost;
  return out;
}
