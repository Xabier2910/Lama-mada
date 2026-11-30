/**
 * Generador de números aleatorios (mulberry32).
 * - Sin semilla: se siembra con crypto (o Math.random como último recurso).
 * - Con semilla: secuencia determinista, útil en tests.
 */
export interface Rng {
  /** Float en [0, 1). */
  next(): number;
  /** Entero en [min, max] (ambos incluidos). */
  int(min: number, max: number): number;
  pick<T>(arr: readonly T[]): T;
  /** Baraja in-place (Fisher-Yates) y devuelve el mismo array. */
  shuffle<T>(arr: T[]): T[];
  chance(p: number): boolean;
  readonly seed: number;
}

function randomSeed(): number {
  try {
    const a = new Uint32Array(1);
    globalThis.crypto.getRandomValues(a);
    return a[0];
  } catch {
    return Math.floor(Math.random() * 0xffffffff);
  }
}

export function createRng(seed?: number): Rng {
  const initial = (seed ?? randomSeed()) >>> 0;
  let s = initial;
  const next = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    seed: initial,
    next,
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    pick(arr) {
      return arr[Math.floor(next() * arr.length)];
    },
    shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    },
    chance(p) {
      return next() < p;
    },
  };
}

/** RNG global del juego. Los tests pueden re-sembrarlo con setGlobalSeed. */
export let rng: Rng = createRng();

export function setGlobalSeed(seed?: number): void {
  rng = createRng(seed);
}
