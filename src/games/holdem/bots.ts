import type { Card } from '../cards';
import { newDeck } from '../cards';
import { evaluateBest } from '../pokerEval';
import type { Rng } from '../../core/rng';
import type { Action, HoldemHand } from './engine';

/**
 * Personalidades:
 *  - calm (Lukeng): tranquilo y calculador, juega por probabilidades del bote, apenas farolea.
 *  - aggressive (Oier): agresivo y farolero, sube a menudo y paga con poco.
 *  - math (Daniel): matemático y conservador, solo entra con ventaja clara.
 *  - velvet (Sr. Velvet): el más difícil; más simulaciones, apuestas por valor y faroles en el river.
 *  - allin (Ibonardo): all-in con cualquier cosa. "Esta es la buena".
 */
export type Personality = 'calm' | 'aggressive' | 'math' | 'velvet' | 'allin';

interface Profile {
  sims: number;
  margin: number;
  raiseAt: number;
  bluff: number;
  sizing: number;
  looseness: number;
}

export const PROFILES: Record<Personality, Profile> = {
  calm: { sims: 220, margin: 0.02, raiseAt: 0.66, bluff: 0.05, sizing: 0.6, looseness: 0 },
  aggressive: { sims: 140, margin: -0.08, raiseAt: 0.5, bluff: 0.3, sizing: 0.9, looseness: 0.08 },
  math: { sims: 260, margin: 0.07, raiseAt: 0.74, bluff: 0, sizing: 0.5, looseness: -0.04 },
  velvet: { sims: 400, margin: 0.0, raiseAt: 0.6, bluff: 0.16, sizing: 0.75, looseness: 0 },
  allin: { sims: 0, margin: -1, raiseAt: 0, bluff: 1, sizing: 9, looseness: 1 },
};

/** Equity por Monte Carlo contra `opponents` manos aleatorias. */
export function estimateEquity(hole: Card[], board: Card[], opponents: number, sims: number, rng: Rng): number {
  const known = new Set([...hole, ...board].map((c) => c.suit * 13 + c.rank));
  const rest = newDeck().filter((c) => !known.has(c.suit * 13 + c.rank));
  let score = 0;
  for (let s = 0; s < sims; s++) {
    // barajado parcial
    const need = 5 - board.length + opponents * 2;
    for (let i = 0; i < need; i++) {
      const j = i + Math.floor(rng.next() * (rest.length - i));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    const fullBoard = [...board, ...rest.slice(0, 5 - board.length)];
    const mine = evaluateBest([...hole, ...fullBoard]).score;
    let best = true;
    let tie = 0;
    for (let o = 0; o < opponents; o++) {
      const k = 5 - board.length + o * 2;
      const theirs = evaluateBest([rest[k], rest[k + 1], ...fullBoard]).score;
      if (theirs > mine) {
        best = false;
        break;
      }
      if (theirs === mine) tie++;
    }
    if (best) score += tie ? 1 / (tie + 1) : 1;
  }
  return score / sims;
}

/** Fuerza preflop rápida (0..1) para no simular en cada mano de la mesa de cash. */
export function preflopStrength(hole: Card[]): number {
  const [a, b] = hole.map((c) => c.rank).sort((x, y) => y - x);
  const suited = hole[0].suit === hole[1].suit;
  let s = (a + b) / 28;
  if (a === b) s = 0.5 + (a / 14) * 0.5;
  if (suited) s += 0.04;
  if (a - b === 1) s += 0.03;
  return Math.min(1, s);
}

export interface BotMemory {
  /** Agresividad observada del humano (sube cuando farolea/sube mucho). */
  humanAggression: number;
}

export function decide(hand: HoldemHand, seat: number, p: Personality, rng: Rng, mem?: BotMemory): Action {
  const prof = PROFILES[p];
  const s = hand.seats[seat];
  const L = hand.legal(seat);
  if (p === 'allin') {
    // Ibonardo no conoce otra jugada
    if (L.canRaise) return { type: 'allin' };
    return L.canCheck ? { type: 'check' } : { type: 'call' };
  }
  const opponents = hand.inHand.length - 1;
  let eq = estimateEquity(s.hole, hand.board, Math.max(1, opponents), prof.sims, rng);
  if (hand.street === 'preflop') eq = eq * 0.6 + preflopStrength(s.hole) * 0.4 * (opponents > 1 ? 0.8 : 1);
  eq += prof.looseness;
  if (p === 'velvet' && mem && L.callAmount > 0) eq += Math.min(0.1, mem.humanAggression * 0.05);
  const pot = hand.pot;
  const potOdds = L.callAmount / (pot + L.callAmount || 1);
  const sizeTo = (frac: number) => Math.round(hand.currentBet + Math.max(hand.minRaise, (pot + L.callAmount) * frac));
  const raise = (frac: number): Action => {
    if (!L.canRaise) return L.callAmount ? { type: 'call' } : { type: 'check' };
    const to = Math.min(L.maxRaiseTo, Math.max(L.minRaiseTo, sizeTo(frac)));
    return to >= L.maxRaiseTo ? { type: 'allin' } : { type: 'raise', to };
  };
  const bluffing = rng.chance(prof.bluff * (hand.street === 'river' && p === 'velvet' ? 1.8 : 1));

  if (L.canCheck) {
    if (eq > prof.raiseAt + 0.15 && rng.chance(0.8)) return raise(prof.sizing * 1.2);
    if (eq > prof.raiseAt && rng.chance(0.7)) return raise(prof.sizing);
    if (bluffing) return raise(prof.sizing);
    return { type: 'check' };
  }
  // hay que pagar
  if (eq > prof.raiseAt + 0.12 && rng.chance(0.6)) return raise(prof.sizing);
  if (eq >= potOdds + prof.margin) {
    // no arriesgar todo con equity floja
    if (L.callAmount >= s.stack * 0.6 && eq < 0.5 && p === 'math') return { type: 'fold' };
    return { type: 'call' };
  }
  if (bluffing && L.callAmount < s.stack * 0.3) return raise(prof.sizing);
  return { type: 'fold' };
}
