import cfg from '../data/time.json';

/**
 * Reloj del juego (lógica pura, sin Phaser). El día empieza a las 7:00 y termina a las 4:00
 * de la madrugada siguiente: los minutos se cuentan desde las 0:00 del día de juego, así que
 * las 2:30 de la madrugada son el minuto 26*60+30 del mismo día.
 */
export const TIME = cfg;

export interface DayClock {
  day: number;
  minute: number;
  /** Instantánea al empezar el día (para el resumen al dormir). */
  startChips: number;
  startRounds: number;
  startQuests: number;
}

/** "HH:MM" -> minuto del día de juego (las horas antes del inicio del día cuentan como madrugada). */
export function parseHM(s: string): number {
  const [h, m] = s.split(':').map((n) => parseInt(n, 10));
  const v = h * 60 + (m || 0);
  return v < DAY_START_RAW ? v + 1440 : v;
}

const DAY_START_RAW = (() => {
  const [h, m] = cfg.dayStart.split(':').map((n) => parseInt(n, 10));
  return h * 60 + (m || 0);
})();

export const DAY_START = DAY_START_RAW;
export const DAY_END = parseHM(cfg.dayEnd);
export const WARN_AT = parseHM(cfg.warnAt);
/** Minutos de juego que dura un día (7:00 -> 4:00). */
export const DAY_LENGTH = DAY_END - DAY_START;

export function hhmm(minute: number): string {
  const m = ((Math.floor(minute) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

export function weekday(day: number): string {
  return cfg.weekdays[(((day - 1) % 7) + 7) % 7];
}

/** "LUN · DÍA 3 · 21:45" */
export function clockLabel(c: { day: number; minute: number }): string {
  return `${weekday(c.day)} · DÍA ${c.day} · ${hhmm(c.minute)}`;
}

/** ¿Está `minute` dentro de la franja [from, to)? Admite franjas que cruzan la medianoche. */
export function inWindow(minute: number, from: string, to: string): boolean {
  const a = parseHM(from);
  let b = parseHM(to);
  if (b <= a) b += 1440;
  return minute >= a && minute < b;
}

export type Phase = 'day' | 'dusk' | 'night' | 'late';

export function phaseAt(minute: number): Phase {
  for (const p of cfg.phases) if (inWindow(minute, p.from, p.to)) return p.id as Phase;
  return 'late';
}

/** Duración real de un minuto de juego según el ajuste de velocidad. */
export function msPerMinute(speed: 'slow' | 'normal' | 'fast' = 'normal'): number {
  return cfg.msPerMinute * ((cfg.speedSetting as Record<string, number>)[speed] ?? 1);
}

export function minutesPerRound(game: string): number {
  return (cfg.perRound as Record<string, number>)[game] ?? cfg.defaultPerRound;
}

/** Lo que ha pasado al avanzar el reloj. */
export interface ClockStep {
  /** Minutos exactos que se han cruzado (en orden). */
  passed: number[];
  hourChanged: boolean;
  warned: boolean;
  /** Se ha llegado a las 4:00. */
  ended: boolean;
}

/** Avanza el reloj minuto a minuto. Se para en las 4:00 (el que llama decide: dormir, desmayo o modo relajado). */
export function advance(c: DayClock, minutes: number): ClockStep {
  const step: ClockStep = { passed: [], hourChanged: false, warned: false, ended: false };
  for (let i = 0; i < minutes; i++) {
    if (c.minute >= DAY_END) {
      step.ended = true;
      break;
    }
    c.minute++;
    step.passed.push(c.minute);
    if (c.minute % 60 === 0) step.hourChanged = true;
    if (c.minute === WARN_AT) step.warned = true;
    if (c.minute >= DAY_END) {
      step.ended = true;
      break;
    }
  }
  return step;
}

/** ¿Se ha cruzado la hora "HH:MM" en este paso? */
export function crossed(step: ClockStep, at: string): boolean {
  return step.passed.includes(parseHM(at));
}

export interface DayTotals {
  chips: number;
  rounds: number;
  quests: number;
}

export interface DaySummary {
  day: number;
  net: number;
  rounds: number;
  quests: number;
  /** Nivel de Fiebre (todavía no existe: null). */
  fever: number | null;
  /** Fichas que te han quitado al desmayarte. */
  penalty: number;
  passedOut: boolean;
}

export function newClock(totals: DayTotals, day = 1): DayClock {
  return { day, minute: DAY_START, startChips: totals.chips, startRounds: totals.rounds, startQuests: totals.quests };
}

export function summarizeDay(c: DayClock, now: DayTotals, passedOut: boolean, penalty = 0): DaySummary {
  return {
    day: c.day,
    net: now.chips - c.startChips,
    rounds: now.rounds - c.startRounds,
    quests: now.quests - c.startQuests,
    fever: null,
    penalty,
    passedOut,
  };
}

/** Fichas que se pierden al desmayarse ("alguien te ha registrado los bolsillos"). */
export function passOutPenalty(chips: number): number {
  return Math.floor(Math.max(0, chips) * cfg.penalty);
}

/** Pasa al día siguiente a las 7:00. */
export function nextDay(c: DayClock, totals: DayTotals): void {
  Object.assign(c, newClock(totals, c.day + 1));
}

/** Minutos de juego desde ahora hasta el final (las 4:00) del día `day`. */
export function minutesUntilEndOf(c: { day: number; minute: number }, day: number): number {
  if (day < c.day) return 0;
  return Math.max(0, (day - c.day) * DAY_LENGTH + (DAY_END - c.minute));
}

/** "2 días y 5 h", "3 h y 20 min", "45 min" */
export function formatSpan(minutes: number): string {
  const d = Math.floor(minutes / DAY_LENGTH);
  const rest = minutes - d * DAY_LENGTH;
  const h = Math.floor(rest / 60);
  const m = rest % 60;
  if (d > 0) return `${d} ${d === 1 ? 'día' : 'días'}${h ? ` y ${h} h` : ''}`;
  if (h > 0) return `${h} h${m ? ` y ${m} min` : ''}`;
  return `${m} min`;
}
