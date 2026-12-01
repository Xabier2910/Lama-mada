import { MAIN_COLLECTIBLES, mainCollected } from './collectibleCount';
import type { SaveData, Ending } from '../core/state';
import chaptersJson from './chapters.json';
import collectiblesJson from './collectibles.json';

export type Requirement =
  | { type: 'chips'; target: number; label: string }
  | { type: 'flag'; flag: string; label: string }
  | { type: 'counter'; counter: string; target: number; label: string; since?: 'chapter' }
  | { type: 'collectibles'; target: number; kind?: string; label: string };

export interface ChapterDef {
  id: number;
  title: string;
  subtitle: string;
  requirements: Requirement[];
  unlocks?: string;
  cutscene?: string;
  opener?: string;
  quest?: string;
  final?: boolean;
}

export interface Rules {
  bankruptThreshold: number;
  loan: number;
  vipFee: number;
  badEndingChapter: number;
  badEndingChips: number;
  victoryPrize: number;
}

export const CHAPTERS = chaptersJson.chapters as ChapterDef[];
export const RULES = chaptersJson.rules as Rules;
const KINDS = new Map(collectiblesJson.items.filter((c) => !(c as { secret?: boolean }).secret).map((c) => [c.id, c.kind]));
export const TOTAL_COLLECTIBLES = MAIN_COLLECTIBLES;

export interface ReqProgress {
  label: string;
  current: number;
  target: number;
  done: boolean;
}

export function reqProgress(r: Requirement, d: SaveData): ReqProgress {
  let current = 0;
  let target = 1;
  switch (r.type) {
    case 'chips':
      current = d.chips;
      target = r.target;
      break;
    case 'flag':
      current = d.flags[r.flag] ? 1 : 0;
      break;
    case 'counter':
      // 'since: chapter': solo cuenta lo conseguido desde que empezó el capítulo (todos los juegos están
      // disponibles desde el capítulo 1, así que lo jugado antes no adelanta el capítulo siguiente)
      current = (d.counters[r.counter] ?? 0) - (r.since === 'chapter' ? d.chapterCounterSnapshot[r.counter] ?? 0 : 0);
      target = r.target;
      break;
    case 'collectibles':
      current = d.collectibles.filter((id) => KINDS.has(id) && (!r.kind || KINDS.get(id) === r.kind)).length;
      target = r.target;
      break;
  }
  return { label: r.label, current: Math.min(current, target), target, done: current >= target };
}

export function chapterDef(n: number): ChapterDef | undefined {
  return CHAPTERS.find((c) => c.id === n);
}

export function chapterProgress(d: SaveData): ReqProgress[] {
  const ch = chapterDef(d.chapter);
  return ch ? ch.requirements.map((r) => reqProgress(r, d)) : [];
}

/** ¿Se cumplen ya todos los requisitos del capítulo actual? (no aplica al capítulo final) */
export function canAdvance(d: SaveData): boolean {
  if (d.mode !== 'story') return false;
  const ch = chapterDef(d.chapter);
  if (!ch || ch.final) return false;
  return ch.requirements.every((r) => reqProgress(r, d).done);
}

/** Pasa al siguiente capítulo (las fichas se comprueban en este momento y luego da igual). */
export function advanceChapter(d: SaveData): ChapterDef | null {
  if (!canAdvance(d)) return null;
  const ch = chapterDef(d.chapter)!;
  d.chapter += 1;
  d.chapterStartChips = d.chips;
  d.loanUsedThisChapter = false;
  d.chapterCounterSnapshot = { ...d.counters };
  d.pendingCutscene = ch.cutscene ?? null;
  return ch;
}

export type BankruptcyOutcome = 'none' | 'loan' | 'restart';

/**
 * Bancarrota (solo modo historia): por debajo de 100 fichas el camarero presta 500,
 * una vez por capítulo. Si vuelve a pasar, se reinicia el capítulo con las fichas iniciales.
 */
export function checkBankruptcy(d: SaveData): BankruptcyOutcome {
  if (d.mode !== 'story' || d.chapter > 5 || d.chips >= RULES.bankruptThreshold) return 'none';
  // en la planta VIP ya se ha pagado la entrada: el torneo usa fichas propias
  if (d.chapter === 5 && d.flags.vip_paid) return 'none';
  if (!d.loanUsedThisChapter) {
    d.chips += RULES.loan;
    d.loanUsedThisChapter = true;
    return 'loan';
  }
  restartChapter(d);
  return 'restart';
}

export function restartChapter(d: SaveData): void {
  d.chips = Math.max(d.chapterStartChips, RULES.bankruptThreshold);
  d.counters = { ...d.chapterCounterSnapshot };
  d.loanUsedThisChapter = false;
}

/** Resultado del torneo. Devuelve el final si la partida ha terminado (o null si sigue). */
export function tournamentResult(d: SaveData, stage: number, won: boolean): Ending | null {
  if (won && stage === 1) {
    d.flags.tournament_stage1 = true;
    return null;
  }
  if (won && stage === 2) {
    d.flags.tournament_won = true;
    const ending: Ending = mainCollected(d.collectibles) >= TOTAL_COLLECTIBLES ? 'good' : 'normal';
    d.endings.push(ending);
    d.chapter = 6;
    d.chips += RULES.victoryPrize;
    return ending;
  }
  // derrota en cualquier fase: final malo
  d.endings.push('bad');
  d.chapter = RULES.badEndingChapter;
  d.chips = RULES.badEndingChips;
  d.chapterStartChips = RULES.badEndingChips;
  d.loanUsedThisChapter = false;
  d.flags.vip_paid = false;
  d.flags.tournament_stage1 = false;
  d.chapterCounterSnapshot = { ...d.counters };
  d.room = 'basement';
  d.pos = { x: -1, y: -1 };
  return 'bad';
}
