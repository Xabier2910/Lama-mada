/**
 * Búsqueda de camino en la rejilla de tiles (BFS en 4 direcciones).
 * `solid[y][x]` = true si no se puede pisar.
 */
export interface Tile {
  x: number;
  y: number;
}

export function findPath(solid: boolean[][], from: Tile, to: Tile, maxNodes = 4000): Tile[] | null {
  const H = solid.length;
  const W = solid[0]?.length ?? 0;
  const ok = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && !solid[y][x];
  if (!ok(to.x, to.y)) return null;
  if (from.x === to.x && from.y === to.y) return [];
  const prev = new Map<number, number>();
  const key = (x: number, y: number) => y * W + x;
  const start = key(from.x, from.y);
  prev.set(start, -1);
  const queue = [start];
  let n = 0;
  while (queue.length && n++ < maxNodes) {
    const k = queue.shift()!;
    const x = k % W;
    const y = Math.floor(k / W);
    if (x === to.x && y === to.y) {
      const path: Tile[] = [];
      let c = k;
      while (c !== start) {
        path.unshift({ x: c % W, y: Math.floor(c / W) });
        c = prev.get(c)!;
      }
      return path;
    }
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = x + dx;
      const ny = y + dy;
      const nk = key(nx, ny);
      if (ok(nx, ny) && !prev.has(nk)) {
        prev.set(nk, k);
        queue.push(nk);
      }
    }
  }
  return null;
}

/** Casilla pisable más cercana (en pasos) a un objetivo sólido, alrededor de un rectángulo de tiles. */
export function nearestFreeAround(solid: boolean[][], rect: { x: number; y: number; w: number; h: number }, from: Tile): Tile | null {
  const H = solid.length;
  const W = solid[0]?.length ?? 0;
  const cands: Tile[] = [];
  for (let y = rect.y - 1; y <= rect.y + rect.h; y++)
    for (let x = rect.x - 1; x <= rect.x + rect.w; x++) {
      const inside = x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
      const diag = (x < rect.x || x >= rect.x + rect.w) && (y < rect.y || y >= rect.y + rect.h);
      if (inside || diag || x < 0 || y < 0 || x >= W || y >= H || solid[y][x]) continue;
      cands.push({ x, y });
    }
  let best: Tile | null = null;
  let bestLen = Infinity;
  for (const c of cands) {
    const p = findPath(solid, from, c);
    if (p && p.length < bestLen) {
      bestLen = p.length;
      best = c;
    }
  }
  return best;
}
