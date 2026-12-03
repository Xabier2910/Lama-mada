import type { GameId, RoomId, Denom } from '../config';
import { STORY_START_CHIPS, FREE_START_CHIPS } from '../config';
import { defaultAppearance, type Appearance } from './appearance';
import { newClock, type DayClock, type DayTotals } from './time';

export type GameMode = 'story' | 'free';
export type Ending = 'good' | 'normal' | 'bad';

export interface GameStats {
  rounds: number;
  wagered: number;
  returned: number;
  biggestWin: number;
}

export interface SaveData {
  version: number;
  slot: number;
  mode: GameMode;
  name: string;
  createdAt: number;
  updatedAt: number;
  playTimeMs: number;

  chips: number;
  /** Capítulo actual (1..5). 6 = historia terminada. */
  chapter: number;
  chapterStartChips: number;
  loanUsedThisChapter: boolean;
  /** Copia de los contadores al empezar el capítulo (para reiniciarlo). */
  chapterCounterSnapshot: Record<string, number>;
  pendingCutscene: string | null;

  room: RoomId;
  pos: { x: number; y: number };

  flags: Record<string, boolean>;
  counters: Record<string, number>;
  collectibles: string[];
  quests: Record<string, 'active' | 'done'>;
  /** Amistad 0-100 con los NPCs especiales (lukeng, oier, daniel). */
  friendship: Record<string, number>;

  stats: Partial<Record<GameId, GameStats>>;
  biggestWin: number;
  achievements: string[];
  endings: Ending[];

  /** Denominaciones visibles en la bandeja de apuestas. */
  /** Aspecto del personaje por capas (creador de personaje / espejo / futura Boutique). */
  appearance: Appearance;
  tray: Denom[];
  /** Recarga gratis del modo libre: "day:N" del último día de juego en que se usó. */
  lastDailyRefill: string | null;
  progressiveJackpot: number;
  /** Reloj del juego: día y hora (7:00 -> 4:00). */
  time: DayClock;
  /** Chat con IA: memoria de cada personaje, enfados e insultos del día. */
  chat?: { memories: Record<string, string>; angryUntil: Record<string, number>; insults: Record<string, { day: number; count: number }> };
}

export const SAVE_VERSION = 4;
export const JACKPOT_SEED = 50_000;

export function emptyStats(): GameStats {
  return { rounds: 0, wagered: 0, returned: 0, biggestWin: 0 };
}

export function createNewSave(slot: number, mode: GameMode, name = 'Forastero', now = Date.now()): SaveData {
  const chips = mode === 'story' ? STORY_START_CHIPS : FREE_START_CHIPS;
  return {
    version: SAVE_VERSION,
    slot,
    mode,
    name,
    createdAt: now,
    updatedAt: now,
    playTimeMs: 0,
    chips,
    chapter: 1,
    chapterStartChips: chips,
    loanUsedThisChapter: false,
    chapterCounterSnapshot: {},
    pendingCutscene: mode === 'story' ? 'intro' : null,
    room: 'entrance',
    pos: { x: -1, y: -1 },
    flags: {},
    counters: {},
    collectibles: [],
    quests: {},
    friendship: {},
    stats: {},
    biggestWin: 0,
    achievements: [],
    endings: [],
    appearance: defaultAppearance(),
    tray: [5, 25, 100, 500],
    lastDailyRefill: null,
    progressiveJackpot: JACKPOT_SEED,
    time: newClock({ chips, rounds: 0, quests: 0 }),
  };
}

/** Totales que se comparan al final de cada día (resumen del día). */
export function dayTotals(d: Pick<SaveData, 'chips' | 'stats' | 'quests'>): DayTotals {
  let rounds = 0;
  for (const st of Object.values(d.stats)) rounds += st?.rounds ?? 0;
  const quests = Object.values(d.quests).filter((q) => q === 'done').length;
  return { chips: d.chips, rounds, quests };
}

/** Resumen para el menú "Continuar". */
export interface SaveSummary {
  slot: number;
  mode: GameMode;
  name: string;
  chapter: number;
  chips: number;
  playTimeMs: number;
  updatedAt: number;
  restoredFromBackup?: boolean;
}

export function summarize(d: SaveData): SaveSummary {
  return {
    slot: d.slot,
    mode: d.mode,
    name: d.name,
    chapter: d.chapter,
    chips: d.chips,
    playTimeMs: d.playTimeMs,
    updatedAt: d.updatedAt,
  };
}

export function formatPlayTime(ms: number): string {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${h}:${pad(m)}:${pad(s)}`;
}

export function formatChips(n: number): string {
  const v = Math.trunc(n);
  const sign = v < 0 ? '-' : '';
  return sign + String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
