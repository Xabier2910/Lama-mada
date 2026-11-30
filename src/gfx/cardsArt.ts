import Phaser from 'phaser';
import { makeTexture, rect, dot, pix, disc, outline, dither } from './pixel';
import { miniText, miniWidth } from './miniFont';
import type { PalName } from './palette';
import { DENOMS } from '../config';

export const CARD_W = 20;
export const CARD_H = 28;

const SUIT_PIX = [
  ['..x..', '.xxx.', 'xxxxx', 'xx.xx', '..x..'], // picas
  ['.x.x.', 'xxxxx', 'xxxxx', '.xxx.', '..x..'], // corazones
  ['..x..', '.xxx.', 'xxxxx', '.xxx.', '..x..'], // diamantes
  ['.xxx.', '.xxx.', 'xxxxx', 'xxxxx', '..x..'], // tréboles
];

function suitAt(ctx: CanvasRenderingContext2D, suit: number, x: number, y: number, scale: number, color: PalName): void {
  const p = SUIT_PIX[suit];
  for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) if (p[j][i] === 'x') rect(ctx, x + i * scale, y + j * scale, scale, scale, color);
}

function cardBase(ctx: CanvasRenderingContext2D, ox: number): void {
  rect(ctx, ox + 1, 0, CARD_W - 2, CARD_H, 'grey2');
  rect(ctx, ox, 1, CARD_W, CARD_H - 2, 'grey2');
  rect(ctx, ox + 1, 1, CARD_W - 2, CARD_H - 2, 'white');
  rect(ctx, ox + 1, CARD_H - 2, CARD_W - 2, 1, 'grey1');
}

const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

/** Baraja francesa (52 frames + dorso = 53), fichas por denominación y dados. */
export function generateCardsArt(scene: Phaser.Scene): void {
  const tex = makeTexture(scene, 'cards', CARD_W * 53, CARD_H, (ctx) => {
    for (let s = 0; s < 4; s++)
      for (let r = 0; r < 13; r++) {
        const ox = (s * 13 + r) * CARD_W;
        const col: PalName = s === 1 || s === 2 ? 'red' : 'night0';
        cardBase(ctx, ox);
        const label = RANKS[r];
        miniText(ctx, label, ox + 2, 2, col);
        suitAt(ctx, s, ox + 2, 8, 1, col);
        miniText(ctx, label, ox + CARD_W - 2 - miniWidth(label), CARD_H - 8, col);
        if (r >= 9 && r <= 11) {
          // figura
          const fx = ox + 6;
          rect(ctx, fx - 1, 6, 10, 16, col === 'red' ? 'pinkLight' : 'grey1');
          outline(ctx, fx - 1, 6, 10, 16, 'goldDark');
          disc(ctx, fx + 4, 11, 2, 'skin1');
          dot(ctx, fx + 3, 11, 'night0');
          dot(ctx, fx + 5, 11, 'night0');
          if (r === 11) pix(ctx, ['y.y.y', 'yyyyy'], { y: 'gold' }, fx + 2, 7);
          else if (r === 10) pix(ctx, ['.y.y.', 'yyyyy', 'b...b', 'b...b'], { y: 'gold', b: 'brown' }, fx + 2, 7);
          else pix(ctx, ['rrrrr', 'r...r'], { r: col === 'red' ? 'red' : 'blue' }, fx + 2, 8);
          rect(ctx, fx + 1, 14, 7, 7, col === 'red' ? 'red' : 'blue');
          rect(ctx, fx + 4, 14, 1, 7, 'gold');
          suitAt(ctx, s, fx + 2, 16, 1, 'white');
        } else if (r === 12) {
          suitAt(ctx, s, ox + 5, 9, 2, col);
        } else {
          suitAt(ctx, s, ox + 5, 10, 2, col);
        }
      }
    // dorso
    const ox = 52 * CARD_W;
    rect(ctx, ox + 1, 0, CARD_W - 2, CARD_H, 'night0');
    rect(ctx, ox, 1, CARD_W, CARD_H - 2, 'night0');
    rect(ctx, ox + 1, 1, CARD_W - 2, CARD_H - 2, 'gold');
    rect(ctx, ox + 2, 2, CARD_W - 4, CARD_H - 4, 'purple');
    for (let y = 3; y < CARD_H - 3; y++)
      for (let x = 3; x < CARD_W - 3; x++) if ((x + y) % 4 === 0 || (x - y + 40) % 4 === 0) dot(ctx, ox + x, y, 'pinkDark');
    rect(ctx, ox + 7, 10, 6, 8, 'night0');
    miniText(ctx, 'N', ox + 9, 11, 'pink');
  });
  for (let i = 0; i < 53; i++) tex.add(i, 0, i * CARD_W, 0, CARD_W, CARD_H);

  // ---------- fichas ----------
  const chipCols: Record<number, [PalName, PalName, PalName]> = {
    1: ['white', 'grey1', 'night0'],
    5: ['red', 'redDark', 'white'],
    25: ['felt', 'feltDark', 'white'],
    100: ['night1', 'night0', 'white'],
    500: ['purple', 'night3', 'white'],
    1000: ['gold', 'goldDark', 'night0'],
    5000: ['cyan', 'cyanDark', 'night0'],
  };
  for (const dn of DENOMS) {
    const [c, cd, tc] = chipCols[dn];
    const label = dn >= 1000 ? `${dn / 1000}K` : String(dn);
    makeTexture(scene, `chip-${dn}`, 16, 16, (ctx) => {
      disc(ctx, 8, 8, 7, 'night0');
      disc(ctx, 8, 8, 6, c);
      for (let a = 0; a < 8; a++) {
        const x = Math.round(8 + Math.cos((a / 8) * Math.PI * 2) * 5.5);
        const y = Math.round(8 + Math.sin((a / 8) * Math.PI * 2) * 5.5);
        rect(ctx, x - (a % 4 === 0 ? 0 : 0), y, 1, 1, c === 'white' ? 'red' : 'white');
      }
      disc(ctx, 8, 8, 4, cd);
      miniText(ctx, label, 8 - Math.floor(miniWidth(label) / 2), 6, tc);
    });
    // ficha de lado para pilas (12x4)
    makeTexture(scene, `chipS-${dn}`, 12, 4, (ctx) => {
      rect(ctx, 1, 0, 10, 4, 'night0');
      rect(ctx, 0, 1, 12, 2, 'night0');
      rect(ctx, 1, 1, 10, 2, c);
      for (let x = 2; x < 11; x += 3) dot(ctx, x, 1, c === 'white' ? 'red' : 'white');
      rect(ctx, 1, 0, 10, 1, cd === 'night0' ? 'grey3' : cd);
    });
  }

  // ---------- símbolos de tragaperras (16x16) ----------
  const SYM: Record<string, { rows: string[]; map: Record<string, PalName> }> = {
    C: {
      rows: ['.......gg.......', '......gg........', '.....g..g.......', '....g....g......', '...g......g.....', '..rrr....rrr....', '.rrrrr..rrrrr...', '.rwrrr..rwrrr...', '.rrrrr..rrrrr...', '..rrr....rrr....'],
      map: { g: 'felt', r: 'red', w: 'white' },
    },
    L: {
      rows: ['......yy........', '...yyyyyyyy.....', '..yyyyyyyyyy....', '.ywyyyyyyyyyy...', 'yyyyyyyyyyyyyy..', 'yyyyyyyyyyyyyy..', '.yyyyyyyyyyyy...', '..yyyyyyyyyy....', '...yyyyyyyy.....', '......yy........'],
      map: { y: 'gold', w: 'cream' },
    },
    B: {
      rows: ['.......gg.......', '......gyyg......', '.....gyyyyg.....', '....gywyyyyg....', '....gywyyyyg....', '...gyyyyyyyyg...', '...gyyyyyyyyg...', '..gyyyyyyyyyyg..', '..gggggggggggg..', '.......gg.......'],
      map: { g: 'goldDark', y: 'gold', w: 'cream' },
    },
    R: {
      rows: ['kkkkkkkkkkkkkkkk', 'kwwwwwwwwwwwwwwk', 'kwkkwkwwkwkkwwwk', 'kwkwkwkkwkwkwkwk', 'kwkkwkkkkwkkwwwk', 'kwkwkwkkwkwkwkwk', 'kwkkwkwwkwkwkwwk', 'kwwwwwwwwwwwwwwk', 'kkkkkkkkkkkkkkkk'],
      map: { k: 'night0', w: 'red' },
    },
    D: {
      rows: ['...cccccccc.....', '..cwcccccccc....', '.cwccccccccc....', 'ccccccccccccc...', '.ccccccccccc....', '..ccccccccc.....', '...ccccccc......', '....ccccc.......', '.....ccc........', '......c.........'],
      map: { c: 'cyan', w: 'white' },
    },
    '7': {
      rows: ['.rrrrrrrrrrr....', '.rrrrrrrrrrr....', '.........rrr....', '........rrr.....', '.......rrr......', '......rrr.......', '.....rrr........', '.....rrr........', '....rrr.........', '....rrr.........'],
      map: { r: 'red' },
    },
    W: {
      rows: ['.......p........', '......ppp.......', '......pwp.......', 'ppppppppppppp...', '.ppppwpppppp....', '..ppppppppp.....', '...ppppppp......', '..ppp...ppp.....', '.pp.......pp....', 'p...........p...'],
      map: { p: 'pink', w: 'white' },
    },
    $: {
      rows: ['....yyyyy.......', '..yyyyyyyyy.....', '.yyykkkkkyyy....', '.yykyyyyyyyy....', 'yyykkkkkyyyyy...', 'yyyyyyyykyyyy...', '.yykkkkkyyyy....', '.yyyyyyyyyyy....', '..yyyyyyyyy.....', '....yyyyy.......'],
      map: { y: 'gold', k: 'goldDark' },
    },
  };
  for (const [k, v] of Object.entries(SYM)) {
    makeTexture(scene, `sym-${k}`, 16, 16, (ctx) => {
      const w = Math.max(...v.rows.map((r) => r.replace(/\.+$/, '').length));
      pix(ctx, v.rows, v.map, Math.floor((16 - w) / 2), Math.floor((16 - v.rows.length) / 2));
    });
  }

  // ---------- rueda de ruleta (96x96) ----------
  makeTexture(scene, 'wheel', 96, 96, (ctx) => {
    const order = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
    const reds = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
    const step = (Math.PI * 2) / 37;
    for (let y = 0; y < 96; y++)
      for (let x = 0; x < 96; x++) {
        const dx = x - 47.5;
        const dy = y - 47.5;
        const r = Math.hypot(dx, dy);
        if (r > 47) continue;
        let a = Math.atan2(dy, dx);
        if (a < 0) a += Math.PI * 2;
        const i = Math.floor(a / step);
        const frac = a / step - i;
        let c: PalName;
        if (r > 43) c = 'darkBrown';
        else if (r > 41) c = 'goldDark';
        else if (r > 30) {
          const n = order[i];
          c = frac < 0.08 ? 'gold' : n === 0 ? 'felt' : reds.has(n) ? 'red' : 'night0';
          if (r > 38 && r < 39.5 && frac > 0.3 && frac < 0.7) c = n === 0 ? 'feltLight' : 'white';
        } else if (r > 28) c = 'gold';
        else if (r > 8) c = Math.floor(a / (Math.PI / 4)) % 2 ? 'brown' : 'darkBrown';
        else c = 'gold';
        rect(ctx, x, y, 1, 1, c);
      }
    rect(ctx, 46, 20, 4, 56, 'goldDark');
    rect(ctx, 20, 46, 56, 4, 'goldDark');
    disc(ctx, 48, 48, 5, 'gold');
    disc(ctx, 48, 48, 2, 'cream');
  });
  makeTexture(scene, 'ball', 4, 4, (ctx) => {
    rect(ctx, 1, 0, 2, 4, 'white');
    rect(ctx, 0, 1, 4, 2, 'white');
    dot(ctx, 1, 1, 'cream');
  });

  // ---------- fondos de mesa ----------
  const bg = (key: string, a: PalName, b: PalName, rim: PalName) =>
    makeTexture(scene, key, 320, 180, (ctx) => {
      rect(ctx, 0, 0, 320, 180, a);
      dither(ctx, 0, 0, 320, 180, a, b, 0.18);
      for (let i = 0; i < 6; i++) dither(ctx, i, i, 320 - i * 2, 1, a, b, 0.6 - i * 0.08);
      // borde acolchado de la mesa
      rect(ctx, 0, 176, 320, 4, rim);
      rect(ctx, 0, 175, 320, 1, 'goldDark');
    });
  bg('bg-felt', 'felt', 'feltDark', 'brown');
  bg('bg-felt-blue', 'teal', 'night2', 'darkBrown');
  bg('bg-felt-red', 'redDark', 'night1', 'darkBrown');
  bg('bg-dark', 'night1', 'night0', 'night3');

  // ---------- dados (6 caras + 2 de giro) ----------
  const pips: number[][][] = [
    [[1, 1]],
    [[0, 0], [2, 2]],
    [[0, 0], [1, 1], [2, 2]],
    [[0, 0], [2, 0], [0, 2], [2, 2]],
    [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
    [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]],
  ];
  const dtex = makeTexture(scene, 'dice', 12 * 8, 12, (ctx) => {
    for (let f = 0; f < 8; f++) {
      const ox = f * 12;
      rect(ctx, ox + 1, 0, 10, 12, 'night0');
      rect(ctx, ox, 1, 12, 10, 'night0');
      rect(ctx, ox + 1, 1, 10, 10, 'white');
      rect(ctx, ox + 1, 10, 10, 1, 'grey1');
      if (f < 6) for (const [px, py] of pips[f]) rect(ctx, ox + 3 + px * 2, 3 + py * 2, 2, 2, f === 0 ? 'red' : 'night0');
      else dither(ctx, ox + 2, 2, 8, 8, 'white', 'grey1', 0.5);
    }
  });
  for (let f = 0; f < 8; f++) dtex.add(f, 0, f * 12, 0, 12, 12);
}
