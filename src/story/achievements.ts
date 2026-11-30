import achievementsJson from './achievements.json';
import type { SaveData } from '../core/state';
import { checkCond, type Cond } from './dialogEngine';
import { GAME_IDS, MINIGAME_IDS } from '../config';

export interface AchievementDef {
  id: string;
  name: string;
  desc: string;
  when?: Cond;
  special?: 'biggestWin' | 'playTime' | 'allGames' | 'ending';
  min?: number;
  ending?: string;
}

export const ACHIEVEMENTS = achievementsJson.achievements as AchievementDef[];

export function achieved(a: AchievementDef, d: SaveData): boolean {
  switch (a.special) {
    case 'biggestWin':
      return d.biggestWin >= (a.min ?? 1);
    case 'playTime':
      return d.playTimeMs >= (a.min ?? 60) * 60_000;
    case 'allGames':
      return GAME_IDS.filter((g) => g !== 'cursed' && !(MINIGAME_IDS as readonly string[]).includes(g)).every((g) => (d.stats[g]?.rounds ?? 0) > 0);
    case 'ending':
      return d.endings.includes(a.ending as never);
  }
  return a.when ? checkCond(a.when, d) : false;
}

/** Devuelve los logros recién desbloqueados (y los añade a la partida). */
export function unlockNew(d: SaveData): AchievementDef[] {
  const out: AchievementDef[] = [];
  for (const a of ACHIEVEMENTS) {
    if (d.achievements.includes(a.id)) continue;
    if (achieved(a, d)) {
      d.achievements.push(a.id);
      out.push(a);
    }
  }
  return out;
}
