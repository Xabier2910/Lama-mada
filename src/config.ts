export const WIDTH = 320;
export const HEIGHT = 180;
export const TILE = 16;

export const GAME_IDS = [
  'slots',
  'cursed',
  'roulette',
  'blackjack',
  'holdem',
  'videopoker',
  'craps',
  'baccarat',
  'lukeng',
  'oier',
  'arcade',
  'ibonardo',
] as const;
/** Minijuegos de los NPCs (no tienen ayuda de 4 pestañas). */
export const MINIGAME_IDS = ['lukeng', 'oier', 'arcade', 'ibonardo'] as const;
export type GameId = (typeof GAME_IDS)[number];

export const ROOM_IDS = ['entrance', 'slots', 'tables', 'bar', 'basement', 'vip', 'terrace'] as const;
export type RoomId = (typeof ROOM_IDS)[number];

/** Denominaciones de fichas. 1000 y 5000 son "placas" que se desbloquean en la caja. */
export const DENOMS = [1, 5, 25, 100, 500, 1000, 5000] as const;
export type Denom = (typeof DENOMS)[number];

export const STORY_START_CHIPS = 1000;
export const FREE_START_CHIPS = 10000;
export const DAILY_REFILL = 5000;
export const SLOT_COUNT = 3;
export const AUTOSAVE_INTERVAL_MS = 30_000;
export const BANKRUPT_THRESHOLD = 100;
export const BARMAN_LOAN = 500;

export const IS_DEV = import.meta.env?.DEV ?? false;
