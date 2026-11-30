import { describe, it, expect } from 'vitest';
import { Shoe, cards } from '../cards';
import { BlackjackRound, handValue, isBlackjack } from './logic';
import { createRng } from '../../core/rng';

/** Orden de reparto: jugador, crupier, jugador, crupier, y luego robos. */
function round(seq: string, bet = 100): BlackjackRound {
  const r = new BlackjackRound(new Shoe(1, createRng(1), cards(seq)), bet);
  r.deal();
  return r;
}

describe('valor de mano', () => {
  it('ases blandos y duros', () => {
    expect(handValue(cards('AS 6H'))).toEqual({ total: 17, soft: true });
    expect(handValue(cards('AS 6H KD'))).toEqual({ total: 17, soft: false });
    expect(handValue(cards('AS AH 9D'))).toEqual({ total: 21, soft: true });
    expect(isBlackjack(cards('AS KH'))).toBe(true);
    expect(isBlackjack(cards('AS 5H 5D'))).toBe(false);
  });
});

describe('blackjack', () => {
  it('blackjack natural paga 3:2', () => {
    const r = round('AS 9H KD 7C');
    expect(r.phase).toBe('done');
    expect(r.hands[0].result).toBe('blackjack');
    expect(r.totalReturned).toBe(250);
  });

  it('gana 1:1 y empate devuelve la apuesta', () => {
    let r = round('KS 9H QD 8C');
    r.stand();
    expect(r.hands[0].result).toBe('win');
    expect(r.totalReturned).toBe(200);
    r = round('KS 9H 8D 9C');
    r.stand();
    expect(r.hands[0].result).toBe('push');
    expect(r.totalReturned).toBe(100);
  });

  it('pasarse pierde y el crupier no roba si todos se pasan', () => {
    const r = round('KS 6H 6D TC 9S 5D');
    r.hit();
    expect(r.hands[0].result).toBe('bust');
    expect(r.dealer.length).toBe(2);
    expect(r.totalReturned).toBe(0);
  });

  it('el crupier se planta en 17 blando', () => {
    const r = round('KS 6H 9D AC 5S');
    r.stand();
    expect(r.dealer.length).toBe(2);
    expect(r.hands[0].result).toBe('win');
  });

  it('el crupier pide con 16', () => {
    const r = round('KS TH 9D 6C 5S');
    r.stand();
    expect(r.dealer.length).toBe(3);
    expect(handValue(r.dealer).total).toBe(21);
    expect(r.hands[0].result).toBe('lose');
  });

  it('doblar duplica la apuesta y da una sola carta', () => {
    const r = round('5S 6H 6D TC TS 2D');
    expect(r.canDouble()).toBe(true);
    expect(r.double()).toBe(100);
    expect(r.hands[0].cards.length).toBe(3);
    expect(r.hands[0].bet).toBe(200);
    // crupier 6+10 = 16 -> roba 2 = 18, jugador 21
    expect(r.hands[0].result).toBe('win');
    expect(r.totalReturned).toBe(400);
    expect(r.totalWagered).toBe(200);
  });

  it('dividir crea dos manos y se juegan por separado', () => {
    // jugador 8,8 ; crupier 6, 10
    const r = round('8S 6H 8D TC 3S KD TH 2C');
    expect(r.canSplit()).toBe(true);
    expect(r.split()).toBe(100);
    expect(r.hands.length).toBe(2);
    // mano 1: 8+3 = 11 -> doblar con K = 21
    expect(r.hands[0].cards.map((c) => c.rank)).toEqual([8, 3]);
    r.double();
    // mano 2: 8+K = 18 -> plantarse
    expect(r.active).toBe(1);
    r.stand();
    // crupier 16 -> roba 2 = 18
    expect(r.hands[0].result).toBe('win');
    expect(r.hands[1].result).toBe('push');
    expect(r.totalReturned).toBe(400 + 100);
  });

  it('21 tras dividir no es blackjack', () => {
    const r = round('AS 9H AD 7C KS QD 5H');
    r.split();
    expect(r.hands.every((h) => h.done)).toBe(true);
    // crupier 9+7 = 16 -> roba 5 = 21... ambas manos 21 -> empate
    expect(r.hands[0].result).toBe('push');
    expect(r.hands[1].result).toBe('push');
  });

  it('seguro paga 2:1 si el crupier tiene blackjack', () => {
    const r = round('TS AH 9D KC');
    expect(r.phase).toBe('insurance');
    r.insurance(true);
    expect(r.phase).toBe('done');
    expect(r.hands[0].result).toBe('lose');
    expect(r.insuranceBet).toBe(50);
    expect(r.totalReturned).toBe(150);
  });

  it('seguro se pierde si el crupier no tiene blackjack', () => {
    const r = round('TS AH 9D 5C');
    r.insurance(true);
    expect(r.phase).toBe('player');
    r.stand();
    expect(r.insurancePayout).toBe(0);
  });

  it('blackjack contra blackjack es empate', () => {
    const r = round('AS KH KD AC');
    // el crupier enseña un 10 (K) y mira: tiene blackjack
    expect(r.hands[0].result).toBe('push');
    expect(r.totalReturned).toBe(100);
  });

  it('zapato de 6 barajas con carta de corte', () => {
    const s = new Shoe(6, createRng(3));
    expect(s.remaining).toBe(312);
    for (let i = 0; i < 234; i++) s.draw();
    expect(s.needsShuffle).toBe(true);
  });
});
