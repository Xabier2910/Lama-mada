import type { Rng } from '../core/rng';
import { rng as globalRng } from '../core/rng';

/** Palos: 0 picas ♠, 1 corazones ♥, 2 diamantes ♦, 3 tréboles ♣. Rango 2..14 (14 = as). */
export interface Card {
  rank: number;
  suit: number;
}

export const SUITS = ['S', 'H', 'D', 'C'] as const;
export const RANK_LABEL: Record<number, string> = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };

export function rankLabel(r: number): string {
  return RANK_LABEL[r] ?? String(r);
}

export function cardName(c: Card): string {
  return rankLabel(c.rank) + SUITS[c.suit];
}

/** Atajo para tests: "AS", "10H", "KD", "2C". */
export function parseCard(s: string): Card {
  const suit = SUITS.indexOf(s.slice(-1).toUpperCase() as (typeof SUITS)[number]);
  const r = s.slice(0, -1).toUpperCase();
  const rank = r === 'A' ? 14 : r === 'K' ? 13 : r === 'Q' ? 12 : r === 'J' ? 11 : r === 'T' ? 10 : parseInt(r, 10);
  if (suit < 0 || !(rank >= 2 && rank <= 14)) throw new Error(`Carta inválida: ${s}`);
  return { rank, suit };
}

export function cards(s: string): Card[] {
  return s.trim().split(/\s+/).map(parseCard);
}

export function isRed(c: Card): boolean {
  return c.suit === 1 || c.suit === 2;
}

/** Índice de frame en la textura 'cards' (52 = dorso). */
export function cardFrame(c: Card): number {
  return c.suit * 13 + (c.rank - 2);
}
export const CARD_BACK = 52;

export function newDeck(): Card[] {
  const out: Card[] = [];
  for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) out.push({ rank: r, suit: s });
  return out;
}

/**
 * Zapato de N barajas con carta de corte. `preset` permite fijar el orden (tests):
 * se roba desde el principio del array.
 */
export class Shoe {
  private cards: Card[] = [];
  private dealt = 0;
  private total = 0;

  constructor(
    public decks = 6,
    private rng: Rng = globalRng,
    preset?: Card[],
    private penetration = 0.75,
  ) {
    if (preset) {
      this.cards = [...preset];
      this.total = preset.length;
    } else this.shuffle();
  }

  shuffle(): void {
    this.cards = [];
    for (let i = 0; i < this.decks; i++) this.cards.push(...newDeck());
    this.rng.shuffle(this.cards);
    this.total = this.cards.length;
    this.dealt = 0;
  }

  /** ¿Se ha pasado la carta de corte? (barajar antes de la siguiente ronda) */
  get needsShuffle(): boolean {
    return this.dealt >= this.total * this.penetration;
  }

  get remaining(): number {
    return this.cards.length;
  }

  draw(): Card {
    if (!this.cards.length) this.shuffle();
    this.dealt++;
    return this.cards.shift()!;
  }
}
