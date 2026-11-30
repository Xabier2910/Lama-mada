/**
 * Dados (craps simplificado): Pass Line, Don't Pass, Come y Field.
 */
export type CrapsBetKind = 'pass' | 'dontPass' | 'come' | 'field';

export interface CrapsEvent {
  bet: CrapsBetKind | 'comePoint';
  amount: number;
  result: 'win' | 'lose' | 'push';
  /** Fichas devueltas (apuesta + ganancia). */
  returned: number;
  num?: number;
}

export interface RollResult {
  total: number;
  events: CrapsEvent[];
  returned: number;
  /** Suma de las apuestas resueltas en esta tirada. */
  resolvedStake: number;
  pointBefore: number | null;
  pointAfter: number | null;
}

export const POINTS = [4, 5, 6, 8, 9, 10];

export class CrapsTable {
  point: number | null = null;
  pass = 0;
  dontPass = 0;
  field = 0;
  come = 0;
  comePoints: { num: number; amount: number }[] = [];

  get comeOut(): boolean {
    return this.point === null;
  }

  canBet(kind: CrapsBetKind): boolean {
    if (kind === 'pass' || kind === 'dontPass') return this.comeOut;
    if (kind === 'come') return !this.comeOut;
    return true;
  }

  place(kind: CrapsBetKind, amount: number): void {
    if (!this.canBet(kind)) throw new Error(`No se puede apostar a ${kind} ahora`);
    this[kind] += amount;
  }

  /** Fichas en la mesa (para saber si se puede abandonar). */
  get onTable(): number {
    return this.pass + this.dontPass + this.field + this.come + this.comePoints.reduce((a, c) => a + c.amount, 0);
  }

  roll(d1: number, d2: number): RollResult {
    const t = d1 + d2;
    const ev: CrapsEvent[] = [];
    const pointBefore = this.point;
    const win = (bet: CrapsEvent['bet'], amount: number, mult = 1, num?: number) =>
      ev.push({ bet, amount, result: 'win', returned: amount * (mult + 1), num });
    const lose = (bet: CrapsEvent['bet'], amount: number, num?: number) => ev.push({ bet, amount, result: 'lose', returned: 0, num });
    const push = (bet: CrapsEvent['bet'], amount: number) => ev.push({ bet, amount, result: 'push', returned: amount });

    // Field (una tirada)
    if (this.field) {
      if (t === 2) win('field', this.field, 2);
      else if (t === 12) win('field', this.field, 3);
      else if ([3, 4, 9, 10, 11].includes(t)) win('field', this.field, 1);
      else lose('field', this.field);
      this.field = 0;
    }

    // Puntos de Come ya establecidos
    const keep: { num: number; amount: number }[] = [];
    for (const cp of this.comePoints) {
      if (t === cp.num) win('comePoint', cp.amount, 1, cp.num);
      else if (t === 7) lose('comePoint', cp.amount, cp.num);
      else keep.push(cp);
    }
    this.comePoints = keep;

    // Nueva apuesta Come: se comporta como una salida
    if (this.come) {
      if (t === 7 || t === 11) win('come', this.come);
      else if ([2, 3, 12].includes(t)) lose('come', this.come);
      else this.comePoints.push({ num: t, amount: this.come });
      this.come = 0;
    }

    if (this.comeOut) {
      if (t === 7 || t === 11) {
        if (this.pass) win('pass', this.pass);
        if (this.dontPass) lose('dontPass', this.dontPass);
        this.pass = 0;
        this.dontPass = 0;
      } else if (t === 2 || t === 3 || t === 12) {
        if (this.pass) lose('pass', this.pass);
        if (this.dontPass) (t === 12 ? push : (b: CrapsEvent['bet'], a: number) => win(b, a))('dontPass', this.dontPass);
        this.pass = 0;
        this.dontPass = 0;
      } else this.point = t;
    } else if (t === this.point) {
      if (this.pass) win('pass', this.pass);
      if (this.dontPass) lose('dontPass', this.dontPass);
      this.pass = 0;
      this.dontPass = 0;
      this.point = null;
    } else if (t === 7) {
      if (this.pass) lose('pass', this.pass);
      if (this.dontPass) win('dontPass', this.dontPass);
      this.pass = 0;
      this.dontPass = 0;
      this.point = null;
    }
    return {
      total: t,
      events: ev,
      returned: ev.reduce((a, e) => a + e.returned, 0),
      resolvedStake: ev.reduce((a, e) => a + e.amount, 0),
      pointBefore,
      pointAfter: this.point,
    };
  }
}

/** Duelo de Oier: 5 tiradas de 2 dados cada uno; gana la suma mayor. */
export function duelWinner(player: number[], oier: number[]): 'player' | 'oier' | 'tie' {
  const a = player.reduce((x, y) => x + y, 0);
  const b = oier.reduce((x, y) => x + y, 0);
  return a > b ? 'player' : b > a ? 'oier' : 'tie';
}
