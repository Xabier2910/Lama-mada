import { describe, it, expect } from 'vitest';
import { TUTORIALS } from './tutorials';
import { GAME_IDS, MINIGAME_IDS } from '../config';

describe('tutorials.json', () => {
  it('cada juego tiene tutorial y ayuda en 4 pestañas', () => {
    for (const g of GAME_IDS.filter((x) => !(MINIGAME_IDS as readonly string[]).includes(x))) {
      const t = TUTORIALS[g];
      expect(t, g).toBeTruthy();
      expect(t.intro.length, g).toBeGreaterThan(1);
      expect(t.help?.how.length, g).toBeGreaterThan(0);
      expect(t.help?.bets.length, g).toBeGreaterThan(0);
      expect(t.help?.pays, g).toBeTruthy();
      expect(t.help?.tips.length, g).toBeGreaterThan(0);
    }
  });

  it('los minijuegos de los NPCs tienen explicación', () => {
    for (const m of ['lukeng', 'oier', 'arcade']) expect(TUTORIALS[m]?.intro.length).toBeGreaterThan(0);
  });
});
