import { describe, it, expect } from 'vitest';
import { cards, Shoe } from '../cards';
import { bacTotal, bankerDraws, playBaccarat, bacReturn } from './logic';
import { createRng } from '../../core/rng';

// orden de reparto: J, B, J, B, (3ª jugador), (3ª banca)
const deal = (s: string) => playBaccarat(new Shoe(1, createRng(1), cards(s)));

describe('baccarat', () => {
  it('solo cuenta la última cifra', () => {
    expect(bacTotal(cards('7H 8S'))).toBe(5);
    expect(bacTotal(cards('KH QS'))).toBe(0);
    expect(bacTotal(cards('AH 9S'))).toBe(0);
  });

  it('natural: nadie roba', () => {
    const r = deal('8H 2S KH 3D 5C 5D');
    expect(r.natural).toBe(true);
    expect(r.player.length).toBe(2);
    expect(r.winner).toBe('player');
  });

  it('el jugador roba con 0-5 y se planta con 6-7', () => {
    expect(deal('2H 7S 3H KD 4C').player.length).toBe(3);
    expect(deal('3H 7S 3H KD 4C').player.length).toBe(2);
  });

  it('tabla de la banca', () => {
    expect(bankerDraws(3, cards('8H')[0])).toBe(false);
    expect(bankerDraws(3, cards('9H')[0])).toBe(true);
    expect(bankerDraws(4, cards('2H')[0])).toBe(true);
    expect(bankerDraws(4, cards('AH')[0])).toBe(false);
    expect(bankerDraws(5, cards('4H')[0])).toBe(true);
    expect(bankerDraws(5, cards('3H')[0])).toBe(false);
    expect(bankerDraws(6, cards('6H')[0])).toBe(true);
    expect(bankerDraws(6, cards('5H')[0])).toBe(false);
    expect(bankerDraws(7, cards('6H')[0])).toBe(false);
    expect(bankerDraws(5, null)).toBe(true);
    expect(bankerDraws(6, null)).toBe(false);
  });

  it('pagos', () => {
    expect(bacReturn('player', 100, 'player')).toBe(200);
    expect(bacReturn('banker', 100, 'banker')).toBe(195);
    expect(bacReturn('tie', 100, 'tie')).toBe(900);
    expect(bacReturn('banker', 100, 'tie')).toBe(100);
    expect(bacReturn('player', 100, 'banker')).toBe(0);
  });
});
