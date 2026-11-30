import { describe, it, expect } from 'vitest';
import { cards } from './cards';
import { evaluate5, evaluateBest, compareHands } from './pokerEval';
import { classifyVP, vpPayPerCoin, VPRound } from './videopoker/logic';
import { Shoe } from './cards';
import { createRng } from '../core/rng';

const cat = (s: string) => evaluate5(cards(s)).cat;

describe('evaluador de manos', () => {
  it('reconoce todas las categorías', () => {
    expect(cat('AS 9H 6D 4C 2S')).toBe(0);
    expect(cat('JS JH 4D 8C 2S')).toBe(1);
    expect(cat('5S 5H 9D 9C KS')).toBe(2);
    expect(cat('7S 7H 7D 2C KS')).toBe(3);
    expect(cat('5S 6H 7D 8C 9S')).toBe(4);
    expect(cat('AS 2H 3D 4C 5S')).toBe(4);
    expect(cat('2D 6D 9D JD KD')).toBe(5);
    expect(cat('KS KH KD 4C 4S')).toBe(6);
    expect(cat('9S 9H 9D 9C 2S')).toBe(7);
    expect(cat('5H 6H 7H 8H 9H')).toBe(8);
    expect(cat('TS JS QS KS AS')).toBe(9);
    expect(cat('QS KS AS 2S 3S')).toBe(5); // no hay escalera "de vuelta"
  });

  it('desempates', () => {
    expect(compareHands(cards('AS AH KD 4C 2S'), cards('AD AC QD 4H 2D'))).toBeGreaterThan(0);
    expect(compareHands(cards('KS KH 2D 2C 9S'), cards('QS QH JD JC AS'))).toBeGreaterThan(0);
    expect(compareHands(cards('AS 2H 3D 4C 5S'), cards('2S 3H 4D 5C 6S'))).toBeLessThan(0); // la rueda es la escalera más baja
    expect(compareHands(cards('5S 5H 5D 2C 2S'), cards('4S 4H 4D AC AS'))).toBeGreaterThan(0);
    expect(compareHands(cards('AS KH 9D 4C 2S'), cards('AD KC 9H 4S 2D'))).toBe(0);
  });

  it('mejor mano de 7 cartas', () => {
    const r = evaluateBest(cards('AS KS QS JS 2H 3D TS'));
    expect(r.cat).toBe(9);
    const r2 = evaluateBest(cards('2S 2H 2D 9C 9S 9H KD'));
    expect(r2.cat).toBe(6);
    expect(r2.kickers.slice(0, 2)).toEqual([9, 2]);
  });
});

describe('video póker Jacks or Better', () => {
  it('clasifica y paga según la tabla 9/6', () => {
    expect(classifyVP(cards('JS JH 4D 8C 2S'))).toBe('jacks');
    expect(classifyVP(cards('TS TH 4D 8C 2S'))).toBeNull();
    expect(classifyVP(cards('KS KH KD 4C 4S'))).toBe('fullHouse');
    expect(vpPayPerCoin('fullHouse', 1)).toBe(9);
    expect(vpPayPerCoin('flush', 3)).toBe(6);
    expect(vpPayPerCoin('royal', 4)).toBe(250);
    expect(vpPayPerCoin('royal', 5)).toBe(800);
  });

  it('ronda completa: guardar y cambiar', () => {
    const preset = cards('AS AH 3D 8C 2S KD KS 9H');
    const r = new VPRound(new Shoe(1, createRng(1), preset), 5, 10);
    r.deal();
    r.toggle(0);
    r.toggle(1);
    r.draw();
    expect(r.hand.slice(0, 2).map((c) => c.rank)).toEqual([14, 14]);
    expect(r.result).toBe('twoPair');
    expect(r.payout).toBe(2 * 5 * 10);
  });
});
