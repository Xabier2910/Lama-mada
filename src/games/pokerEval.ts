import type { Card } from './cards';

export const HAND_NAMES = [
  'Carta alta',
  'Pareja',
  'Doble pareja',
  'Trío',
  'Escalera',
  'Color',
  'Full',
  'Póker',
  'Escalera de color',
  'Escalera real',
] as const;

export interface HandEval {
  /** 0 carta alta ... 8 escalera de color, 9 escalera real */
  cat: number;
  /** Rangos de desempate (de más a menos importante). */
  kickers: number[];
  /** Puntuación comparable: mayor = mejor. */
  score: number;
  name: string;
}

function scoreOf(cat: number, kickers: number[]): number {
  let s = Math.min(cat, 8);
  for (let i = 0; i < 5; i++) s = s * 15 + (kickers[i] ?? 0);
  return s;
}

/** Evalúa exactamente 5 cartas. */
export function evaluate5(cs: Card[]): HandEval {
  const ranks = cs.map((c) => c.rank).sort((a, b) => b - a);
  const flush = cs.every((c) => c.suit === cs[0].suit);
  const uniq = [...new Set(ranks)];
  let straightHigh = 0;
  if (uniq.length === 5) {
    if (ranks[0] - ranks[4] === 4) straightHigh = ranks[0];
    else if (ranks[0] === 14 && ranks[1] === 5) straightHigh = 5; // A-2-3-4-5
  }
  const counts = new Map<number, number>();
  ranks.forEach((r) => counts.set(r, (counts.get(r) ?? 0) + 1));
  // grupos ordenados por (cantidad, rango)
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const byGroup = groups.map((g) => g[0]);
  let cat: number;
  let kickers: number[];
  if (straightHigh && flush) {
    cat = straightHigh === 14 ? 9 : 8;
    kickers = [straightHigh];
  } else if (groups[0][1] === 4) {
    cat = 7;
    kickers = byGroup;
  } else if (groups[0][1] === 3 && groups[1][1] === 2) {
    cat = 6;
    kickers = byGroup;
  } else if (flush) {
    cat = 5;
    kickers = ranks;
  } else if (straightHigh) {
    cat = 4;
    kickers = [straightHigh];
  } else if (groups[0][1] === 3) {
    cat = 3;
    kickers = byGroup;
  } else if (groups[0][1] === 2 && groups[1][1] === 2) {
    cat = 2;
    kickers = byGroup;
  } else if (groups[0][1] === 2) {
    cat = 1;
    kickers = byGroup;
  } else {
    cat = 0;
    kickers = ranks;
  }
  return { cat, kickers, score: scoreOf(cat, kickers), name: HAND_NAMES[cat] };
}

/** Mejor mano de 5 entre 5, 6 o 7 cartas. */
export function evaluateBest(cs: Card[]): HandEval & { cards: Card[] } {
  if (cs.length < 5) throw new Error('Hacen falta al menos 5 cartas');
  let best: (HandEval & { cards: Card[] }) | null = null;
  const n = cs.length;
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++)
      for (let c = b + 1; c < n; c++)
        for (let d = c + 1; d < n; d++)
          for (let e = d + 1; e < n; e++) {
            const hand = [cs[a], cs[b], cs[c], cs[d], cs[e]];
            const ev = evaluate5(hand);
            if (!best || ev.score > best.score) best = { ...ev, cards: hand };
          }
  return best!;
}

export function compareHands(a: Card[], b: Card[]): number {
  return evaluateBest(a).score - evaluateBest(b).score;
}
