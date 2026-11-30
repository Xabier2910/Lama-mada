import type { Rng } from '../../core/rng';

/** Cara o cruz: paga 1 a 1. */
export function coinFlip(r: Rng): 'cara' | 'cruz' {
  return r.chance(0.5) ? 'cara' : 'cruz';
}

/** Mayor o menor: si la siguiente carta es igual, gana Lukeng. */
export function hiLoResult(current: number, next: number, guess: 'mayor' | 'menor'): boolean {
  if (next === current) return false;
  return guess === 'mayor' ? next > current : next < current;
}

/** Aplica el bonus de amistad a la ganancia (no a la apuesta). */
export function withBonus(stake: number, returned: number, bonus: number): number {
  if (returned <= stake) return returned;
  return stake + Math.floor((returned - stake) * bonus);
}

/** Serpiente: premio en fichas según la puntuación. */
export const ARCADE_COST = 50;
export function arcadePrize(score: number): number {
  return score * 10 + (score > 25 ? 250 : 0);
}

export type Dir = { x: number; y: number };

/** Lógica de la serpiente (rejilla w x h). */
export class Snake {
  body: { x: number; y: number }[];
  dir: Dir = { x: 1, y: 0 };
  nextDir: Dir = { x: 1, y: 0 };
  food: { x: number; y: number };
  alive = true;
  score = 0;

  constructor(
    public w: number,
    public h: number,
    private r: Rng,
  ) {
    const cx = Math.floor(w / 2);
    const cy = Math.floor(h / 2);
    this.body = [
      { x: cx, y: cy },
      { x: cx - 1, y: cy },
      { x: cx - 2, y: cy },
    ];
    this.food = this.placeFood();
  }

  private placeFood(): { x: number; y: number } {
    for (let i = 0; i < 1000; i++) {
      const p = { x: this.r.int(0, this.w - 1), y: this.r.int(0, this.h - 1) };
      if (!this.body.some((b) => b.x === p.x && b.y === p.y)) return p;
    }
    return { x: 0, y: 0 };
  }

  turn(d: Dir): void {
    if (d.x === -this.dir.x && d.y === -this.dir.y) return; // no se puede dar media vuelta
    this.nextDir = d;
  }

  /** Avanza un paso. Devuelve true si ha comido. */
  step(): boolean {
    if (!this.alive) return false;
    this.dir = this.nextDir;
    const head = { x: this.body[0].x + this.dir.x, y: this.body[0].y + this.dir.y };
    if (head.x < 0 || head.y < 0 || head.x >= this.w || head.y >= this.h || this.body.some((b) => b.x === head.x && b.y === head.y)) {
      this.alive = false;
      return false;
    }
    this.body.unshift(head);
    if (head.x === this.food.x && head.y === this.food.y) {
      this.score++;
      this.food = this.placeFood();
      return true;
    }
    this.body.pop();
    return false;
  }
}
