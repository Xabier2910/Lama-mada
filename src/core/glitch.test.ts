import { describe, it, expect } from 'vitest';
import { glitchCodeOk, glitchAmount, GLITCH_MAX } from './glitch';
import { ROOMS } from '../world/rooms';

describe('glitch de la esquina', () => {
  it('la clave es 2910', () => {
    expect(glitchCodeOk('2910')).toBe(true);
    expect(glitchCodeOk('1234')).toBe(false);
    expect(glitchCodeOk('')).toBe(false);
  });
  it('cantidad de fichas', () => {
    expect(glitchAmount('50000')).toBe(50000);
    expect(glitchAmount('')).toBe(0);
    expect(glitchAmount('0')).toBe(0);
    expect(glitchAmount('9999999999')).toBe(GLITCH_MAX);
  });
  it('está en una esquina de la recepción', () => {
    const g = ROOMS.entrance.objects.find((o) => o.id === 'glitch')!;
    expect(g).toBeDefined();
    expect(ROOMS.entrance.map[g.y + 1][g.x + 1]).toBe('#');
  });
});
