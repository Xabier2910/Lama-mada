import Phaser from 'phaser';
import { makeTexture, rect } from './pixel';
import type { PalName } from './palette';

/** Fuente mini 3x5 para números de cartas, fichas y tapetes (claves: mini, mini-dark, mini-gold, mini-red). */
const G: Record<string, string> = {
  '0': '111101101101111', '1': '010110010010111', '2': '111001111100111', '3': '111001011001111',
  '4': '101101111001001', '5': '111100111001111', '6': '111100111101111', '7': '111001010010010',
  '8': '111101111101111', '9': '111101111001111', A: '010101111101101', B: '110101110101110',
  C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100',
  G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010',
  K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101',
  O: '010101101101010', P: '110101110100100', Q: '010101101110011', R: '110101110101101',
  S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010',
  W: '101101111111101', X: '101101010101101', Y: '101101010010010', Z: '111001010100111',
  '+': '000010111010000', '-': '000000111000000', x: '000101010101000', ':': '000010000010000',
  '/': '001001010100100', '.': '000000000000010', '%': '101001010100101', '!': '010010010000010',
  '?': '110001010000010', ' ': '000000000000000', '=': '000111000111000', '<': '001010100010001',
  '>': '100010001010100', '(': '010100100100010', ')': '010001001001010', $: '011110010011110',
  '#': '101111101111101', '·': '000000010000000', ',': '000000000010100', "'": '010010000000000', '*': '000101010101000',
};

export const MINI_CHARS = Object.keys(G).join('');

const VARIANTS: [string, PalName][] = [
  ['mini', 'white'],
  ['mini-dark', 'night0'],
  ['mini-gold', 'gold'],
  ['mini-red', 'red'],
  ['mini-cyan', 'cyan'],
  ['mini-pink', 'pink'],
];

export function generateMiniFonts(scene: Phaser.Scene): void {
  const chars = MINI_CHARS;
  for (const [key, color] of VARIANTS) {
    makeTexture(scene, key, chars.length * 4, 6, (ctx) => {
      [...chars].forEach((ch, i) => {
        const g = G[ch];
        for (let p = 0; p < 15; p++) if (g[p] === '1') rect(ctx, i * 4 + (p % 3), p / 3 | 0, 1, 1, color);
      });
    });
    const data = Phaser.GameObjects.RetroFont.Parse(scene, {
      image: key,
      width: 4,
      height: 6,
      chars,
      charsPerRow: chars.length,
      'spacing.x': 0,
      'spacing.y': 0,
      'offset.x': 0,
      'offset.y': 0,
      lineSpacing: 1,
    } as unknown as Phaser.Types.GameObjects.BitmapText.RetroFontConfig);
    scene.cache.bitmapFont.add(key, data);
  }
}

/** Dibuja texto mini directamente en un canvas (para texturas generadas: cartas, fichas...). */
export function miniText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: PalName | string): void {
  [...text.toUpperCase()].forEach((ch, i) => {
    const g = G[ch] ?? G['?'];
    for (let p = 0; p < 15; p++) if (g[p] === '1') rect(ctx, x + i * 4 + (p % 3), y + ((p / 3) | 0), 1, 1, color);
  });
}

export function miniWidth(text: string): number {
  return text.length * 4 - 1;
}
