import movesJson from './data/moves.json';
import combosJson from './data/combos.json';
import fightersJson from './data/fighters.json';

/**
 * Combate estilo beat 'em up (lógica pura, sin Phaser): daño, K.O., barra de especial, combos e IA.
 * Nadie muere: con 0 de vida se queda K.O. (estrellitas) y se levanta o se lo llevan a rastras.
 * Lo usa FightScene y está pensado para reutilizarse (DLC "Calle Abajo", modo Tycoon).
 */

export type MoveId = 'punch' | 'kick' | 'grab' | 'dodge' | 'special';
export type Team = 'player' | 'ally' | 'enemy';
export type Style = 'normal' | 'longreach' | 'charge' | 'throw' | 'flurry' | 'dummy' | 'drunk' | 'victim';

export interface MoveDef {
  name: string;
  damage: number;
  throwDamage?: number;
  range: number;
  radius?: number;
  cost?: number;
  cooldown: number;
  meter: number;
  knockback: number;
  knockdown?: boolean;
  iframes?: number;
  distance?: number;
  fx: string[];
}

export interface ComboDef {
  id: string;
  name: string;
  seq: MoveId[];
  mult: number;
  knockdown?: boolean;
}

export interface FighterDef {
  name: string;
  sprite: string;
  hp: number;
  speed: number;
  power: number;
  defense: number;
  reach: number;
  aggro: number;
  think: number;
  style: Style;
  koExit?: 'getup' | 'dragged';
  moves?: MoveId[];
}

export const MOVES = movesJson as unknown as Record<MoveId, MoveDef>;
export const COMBOS = combosJson.combos as ComboDef[];
export const COMBO_WINDOW = combosJson.window;
export const PLAYER_DEF = fightersJson.player as FighterDef;
export const ENEMIES = fightersJson.enemies as Record<string, FighterDef>;
export const ALLIES = fightersJson.allies as Record<string, FighterDef>;

export const METER_MAX = 100;
/** Alto de la "calle": dos luchadores se pueden golpear si están a menos de esta distancia vertical. */
export const LANE = 10;

export type FState = 'idle' | 'walk' | 'attack' | 'hit' | 'down' | 'ko' | 'dodge' | 'grabbed';

export interface Fighter {
  id: string;
  def: FighterDef;
  team: Team;
  hp: number;
  maxHp: number;
  meter: number;
  x: number;
  y: number;
  facing: 1 | -1;
  state: FState;
  stateUntil: number;
  cooldownUntil: number;
  invulnUntil: number;
  nextThink: number;
  /** Luchando con un solo brazo hasta este momento (el hombro de Daniel). */
  oneArmUntil: number;
  combo: ComboTracker;
}

export function makeFighter(id: string, def: FighterDef, team: Team, x: number, y: number, hpMult = 1): Fighter {
  const hp = Math.round(def.hp * hpMult);
  return {
    id,
    def,
    team,
    hp,
    maxHp: hp,
    meter: 0,
    x,
    y,
    facing: team === 'enemy' ? -1 : 1,
    state: 'idle',
    stateUntil: 0,
    cooldownUntil: 0,
    invulnUntil: 0,
    nextThink: 0,
    oneArmUntil: 0,
    combo: new ComboTracker(),
  };
}

export function alive(f: Fighter): boolean {
  return f.state !== 'ko';
}

/** Daño de un golpe: base x fuerza x combo / defensa (mínimo 1). Con un brazo, la mitad. */
export function damageFor(move: MoveDef, attacker: Fighter, defender: Fighter, mult = 1, now = 0): number {
  const base = move.throwDamage ?? move.damage;
  if (base <= 0 || attacker.def.power <= 0) return 0;
  const oneArm = attacker.oneArmUntil > now ? 0.5 : 1;
  return Math.max(1, Math.round((base * attacker.def.power * mult * oneArm) / defender.def.defense));
}

export interface HitResult {
  dmg: number;
  ko: boolean;
  blocked: boolean;
}

/** Aplica el daño. Con 0 de vida: K.O. (nadie muere). Durante el esquive no entra nada. */
export function applyHit(f: Fighter, dmg: number, now: number, knockdown = false): HitResult {
  if (f.state === 'ko' || f.invulnUntil > now) return { dmg: 0, ko: false, blocked: true };
  f.hp = Math.max(0, f.hp - dmg);
  gainMeter(f, Math.round(dmg * 0.6));
  if (f.hp === 0) {
    f.state = 'ko';
    f.stateUntil = Infinity;
    return { dmg, ko: true, blocked: false };
  }
  f.state = knockdown ? 'down' : 'hit';
  f.stateUntil = now + (knockdown ? 900 : 260);
  return { dmg, ko: false, blocked: false };
}

export function gainMeter(f: Fighter, n: number): void {
  f.meter = Math.min(METER_MAX, f.meter + Math.max(0, n));
}

export function canSpecial(f: Fighter): boolean {
  return f.meter >= (MOVES.special.cost ?? METER_MAX);
}

/** ¿Está `d` delante de `a` y a tiro del golpe? */
export function inRange(a: Fighter, d: Fighter, range: number): boolean {
  const dx = (d.x - a.x) * a.facing;
  return dx >= -4 && dx <= range * a.def.reach && Math.abs(d.y - a.y) <= LANE;
}

export function inRadius(a: Fighter, d: Fighter, radius: number): boolean {
  return Math.hypot(d.x - a.x, (d.y - a.y) * 2) <= radius;
}

/** Recuerda los últimos botones y reconoce combos (el más largo que encaje). */
export class ComboTracker {
  private buf: { b: MoveId; t: number }[] = [];

  push(b: MoveId, t: number): ComboDef | null {
    const last = this.buf[this.buf.length - 1];
    if (last && t - last.t > COMBO_WINDOW) this.buf = [];
    this.buf.push({ b, t });
    if (this.buf.length > 6) this.buf.shift();
    const seq = this.buf.map((x) => x.b);
    let best: ComboDef | null = null;
    for (const c of COMBOS) {
      if (c.seq.length > seq.length) continue;
      const tail = seq.slice(seq.length - c.seq.length);
      if (tail.every((x, i) => x === c.seq[i]) && (!best || c.seq.length > best.seq.length)) best = c;
    }
    if (best) this.buf = [];
    return best;
  }

  reset(): void {
    this.buf = [];
  }
}

export type AiAction = { kind: 'wait' } | { kind: 'move'; dx: number; dy: number } | { kind: 'attack'; move: MoveId } | { kind: 'throwItem' } | { kind: 'charge' };

/** Objetivo más cercano vivo. */
export function nearest(self: Fighter, targets: Fighter[]): Fighter | null {
  let best: Fighter | null = null;
  let bd = Infinity;
  for (const t of targets) {
    if (!alive(t)) continue;
    const d = Math.hypot(t.x - self.x, (t.y - self.y) * 2);
    if (d < bd) {
      bd = d;
      best = t;
    }
  }
  return best;
}

/** IA sencilla: se acerca, se alinea en la calle y golpea según su estilo. */
export function aiChoose(self: Fighter, targets: Fighter[], rand: () => number): AiAction {
  if (self.def.style === 'dummy') return { kind: 'wait' };
  const t = nearest(self, targets);
  if (!t) return { kind: 'wait' };
  if (self.def.style === 'victim') {
    // huye del que tenga más cerca (sin pegar a nadie)
    const away = self.x < 40 || self.x > 280 ? -Math.sign(self.x - 160) : Math.sign(self.x - t.x) || 1;
    return { kind: 'move', dx: away * (0.6 + rand() * 0.4), dy: (rand() - 0.5) * 1.4 };
  }
  const dx = t.x - self.x;
  const dy = t.y - self.y;
  const dist = Math.abs(dx);
  const moves = self.def.moves?.length ? self.def.moves : (['punch'] as MoveId[]);
  if (self.def.style === 'throw' && dist > 40 && Math.abs(dy) <= LANE && rand() < self.def.aggro) return { kind: 'throwItem' };
  if (self.def.style === 'charge' && dist > 30 && dist < 110 && Math.abs(dy) <= LANE && rand() < 0.5) return { kind: 'charge' };
  const reach = MOVES.punch.range * self.def.reach;
  if (dist <= reach && Math.abs(dy) <= LANE) {
    if (rand() < self.def.aggro) return { kind: 'attack', move: moves[Math.floor(rand() * moves.length)] };
    return { kind: 'wait' };
  }
  const wobble = self.def.style === 'drunk' ? (rand() - 0.5) * 1.6 : 0;
  const keep = self.def.style === 'throw' ? 60 : reach * 0.8;
  const mx = dist > keep ? Math.sign(dx) : 0;
  const my = Math.abs(dy) > 3 ? Math.sign(dy) : 0;
  return { kind: 'move', dx: mx + wobble, dy: my };
}
