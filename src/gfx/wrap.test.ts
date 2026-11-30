import { describe, it, expect } from 'vitest';
import { wrapLines } from './wrap';

describe('partido de líneas de la fuente pixel', () => {
  it('ninguna línea supera el ancho', () => {
    const lines = wrapLines('Neon Bay, 1987. La lluvia ácida de agosto hace brillar el paseo marítimo como una tragaperras.', 266, 8);
    for (const l of lines) expect(l.length * 8).toBeLessThanOrEqual(266);
    expect(lines.join(' ')).toBe('Neon Bay, 1987. La lluvia ácida de agosto hace brillar el paseo marítimo como una tragaperras.');
  });

  it('respeta los saltos de línea y corta palabras demasiado largas', () => {
    expect(wrapLines('A\nB', 100, 8)).toEqual(['A', 'B']);
    expect(wrapLines('ABCDEFGHIJ', 32, 8)).toEqual(['ABCD', 'EFGH', 'IJ']);
  });
});
