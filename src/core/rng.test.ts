import { describe, it, expect } from 'vitest';
import { createRng } from './rng';

describe('rng', () => {
  it('es determinista con semilla', () => {
    const a = createRng(42);
    const b = createRng(42);
    const sa = Array.from({ length: 10 }, () => a.next());
    const sb = Array.from({ length: 10 }, () => b.next());
    expect(sa).toEqual(sb);
  });

  it('int respeta los límites y es aproximadamente uniforme', () => {
    const r = createRng(7);
    const counts = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 60000; i++) {
      const v = r.int(1, 6);
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(6);
      counts[v - 1]++;
    }
    for (const c of counts) expect(Math.abs(c - 10000)).toBeLessThan(500);
  });

  it('shuffle conserva los elementos', () => {
    const r = createRng(1);
    const arr = Array.from({ length: 52 }, (_, i) => i);
    const sh = r.shuffle([...arr]);
    expect([...sh].sort((x, y) => x - y)).toEqual(arr);
    expect(sh).not.toEqual(arr);
  });
});
