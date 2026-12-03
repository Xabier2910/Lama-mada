import Phaser from 'phaser';
import { createRng } from '../core/rng';
import { makeTexture, makeSheet, rect, dot, pix, outline, dither, disc, type Ctx } from './pixel';
import type { PalName } from './palette';

import { T, TILE_COUNT } from './tiles';
export { T, TILE_COUNT };

function wallFace(ctx: Ctx, ox: number, strip: PalName, stripDark: PalName): void {
  rect(ctx, ox, 0, 16, 16, 'night2');
  for (let x = 0; x < 16; x += 4) rect(ctx, ox + x, 5, 1, 9, 'night3');
  rect(ctx, ox, 0, 16, 2, 'goldDark');
  rect(ctx, ox, 2, 16, 1, stripDark);
  rect(ctx, ox, 3, 16, 1, strip);
  rect(ctx, ox, 4, 16, 1, stripDark);
  rect(ctx, ox, 14, 16, 2, 'darkBrown');
  rect(ctx, ox, 14, 16, 1, 'brown');
}

function drawTiles(ctx: Ctx, i: number, ox: number): void {
  const r = createRng(100 + i);
  switch (i) {
    case T.empty:
      rect(ctx, ox, 0, 16, 16, 'black');
      break;
    case T.wallTop:
      rect(ctx, ox, 0, 16, 16, 'night0');
      for (let y = 0; y < 16; y += 4) {
        rect(ctx, ox, y, 16, 1, 'night1');
        const off = (y / 4) % 2 ? 4 : 0;
        for (let x = off; x < 16; x += 8) rect(ctx, ox + x, y, 1, 4, 'night1');
      }
      break;
    case T.wallFace:
      wallFace(ctx, ox, 'pink', 'pinkDark');
      break;
    case T.wallFaceCyan:
      wallFace(ctx, ox, 'cyan', 'cyanDark');
      break;
    case T.carpetPurple:
      rect(ctx, ox, 0, 16, 16, 'night2');
      for (let k = 0; k < 8; k++) {
        dot(ctx, ox + 7 - k, k, 'purple');
        dot(ctx, ox + 8 + k, k, 'purple');
        dot(ctx, ox + k, 8 + k, 'purple');
        dot(ctx, ox + 15 - k, 8 + k, 'purple');
      }
      dot(ctx, ox + 7, 7, 'pink');
      dot(ctx, ox + 8, 8, 'pink');
      dot(ctx, ox, 0, 'cyanDark');
      break;
    case T.carpetRed:
      rect(ctx, ox, 0, 16, 16, 'redDark');
      for (let k = 0; k < 16; k += 4) {
        dot(ctx, ox + k + 1, k + 1, 'goldDark');
        dot(ctx, ox + 14 - k, k + 1, 'goldDark');
      }
      rect(ctx, ox + 6, 6, 4, 4, 'night1');
      dot(ctx, ox + 7, 7, 'gold');
      dot(ctx, ox + 8, 8, 'gold');
      dot(ctx, ox + 0, 8, 'orange');
      dot(ctx, ox + 8, 0, 'orange');
      break;
    case T.wood:
      rect(ctx, ox, 0, 16, 16, 'brown');
      for (let y = 0; y < 16; y += 4) {
        rect(ctx, ox, y + 3, 16, 1, 'darkBrown');
        const seam = (y * 5 + 3) % 16;
        rect(ctx, ox + seam, y, 1, 3, 'darkBrown');
        for (let n = 0; n < 2; n++) dot(ctx, ox + r.int(0, 15), y + r.int(0, 2), 'goldDark');
      }
      break;
    case T.concrete:
      rect(ctx, ox, 0, 16, 16, 'grey3');
      for (let n = 0; n < 10; n++) dot(ctx, ox + r.int(0, 15), r.int(0, 15), r.chance(0.5) ? 'grey2' : 'night3');
      rect(ctx, ox, 15, 16, 1, 'night3');
      rect(ctx, ox + 15, 0, 1, 16, 'night3');
      break;
    case T.vip:
      rect(ctx, ox, 0, 16, 16, 'night0');
      rect(ctx, ox, 0, 8, 8, 'night1');
      rect(ctx, ox + 8, 8, 8, 8, 'night1');
      dot(ctx, ox + 3, 3, 'purple');
      dot(ctx, ox + 11, 11, 'purple');
      rect(ctx, ox, 0, 16, 1, 'goldDark');
      rect(ctx, ox, 0, 1, 16, 'goldDark');
      break;
    case T.rug:
      rect(ctx, ox, 0, 16, 16, 'pinkDark');
      for (let k = 0; k < 8; k++) {
        dot(ctx, ox + 7 - k, k, 'redDark');
        dot(ctx, ox + 8 + k, k, 'redDark');
        dot(ctx, ox + k, 8 + k, 'redDark');
        dot(ctx, ox + 15 - k, 8 + k, 'redDark');
      }
      dot(ctx, ox + 7, 8, 'gold');
      break;
    case T.doorOpen:
      wallFace(ctx, ox, 'pink', 'pinkDark');
      rect(ctx, ox + 1, 1, 14, 15, 'goldDark');
      rect(ctx, ox + 2, 2, 12, 14, 'night0');
      dither(ctx, ox + 2, 10, 12, 6, 'night0', 'night1', 0.5);
      rect(ctx, ox + 2, 2, 12, 1, 'gold');
      break;
    case T.doorLocked:
    case T.exitDoor:
      wallFace(ctx, ox, 'pink', 'pinkDark');
      rect(ctx, ox + 1, 1, 14, 15, 'goldDark');
      rect(ctx, ox + 2, 2, 12, 14, i === T.exitDoor ? 'teal' : 'redDark');
      rect(ctx, ox + 7, 2, 2, 14, 'night0');
      rect(ctx, ox + 3, 4, 3, 5, i === T.exitDoor ? 'cyanDark' : 'red');
      rect(ctx, ox + 10, 4, 3, 5, i === T.exitDoor ? 'cyanDark' : 'red');
      dot(ctx, ox + 6, 10, 'gold');
      dot(ctx, ox + 9, 10, 'gold');
      if (i === T.doorLocked) {
        rect(ctx, ox + 6, 9, 4, 4, 'gold');
        dot(ctx, ox + 7, 10, 'night0');
        dot(ctx, ox + 7, 11, 'night0');
      }
      break;
    case T.elevator:
    case T.elevatorLocked:
      wallFace(ctx, ox, 'cyan', 'cyanDark');
      rect(ctx, ox + 1, 1, 14, 15, 'gold');
      rect(ctx, ox + 2, 3, 12, 13, 'grey1');
      rect(ctx, ox + 7, 3, 2, 13, 'grey2');
      rect(ctx, ox + 2, 3, 12, 1, 'white');
      rect(ctx, ox + 6, 1, 4, 2, i === T.elevator ? 'feltLight' : 'red');
      break;
    case T.stairs:
    case T.stairsLocked:
      wallFace(ctx, ox, 'cyan', 'cyanDark');
      rect(ctx, ox + 1, 1, 14, 15, 'grey2');
      for (let s = 0; s < 6; s++) {
        rect(ctx, ox + 2, 2 + s * 2 + 2, 12, 2, s % 2 ? 'grey3' : 'night3');
      }
      rect(ctx, ox + 2, 2, 12, 2, 'night0');
      if (i === T.stairsLocked) {
        rect(ctx, ox + 1, 6, 14, 2, 'gold');
        rect(ctx, ox + 1, 10, 14, 2, 'gold');
        for (let x = 1; x < 15; x += 4) {
          rect(ctx, ox + x, 6, 2, 2, 'night0');
          rect(ctx, ox + x + 2, 10, 2, 2, 'night0');
        }
      }
      break;
    case T.poster: {
      wallFace(ctx, ox, 'pink', 'pinkDark');
      rect(ctx, ox + 3, 5, 10, 9, 'gold');
      rect(ctx, ox + 4, 6, 8, 7, 'night0');
      rect(ctx, ox + 5, 7, 6, 2, 'pink');
      rect(ctx, ox + 5, 10, 6, 2, 'cyan');
      break;
    }
    case T.window:
      wallFace(ctx, ox, 'cyan', 'cyanDark');
      rect(ctx, ox + 2, 5, 12, 9, 'grey2');
      rect(ctx, ox + 3, 6, 10, 7, 'night1');
      dot(ctx, ox + 5, 8, 'white');
      dot(ctx, ox + 10, 7, 'cyan');
      rect(ctx, ox + 3, 11, 10, 2, 'night3');
      rect(ctx, ox + 8, 6, 1, 7, 'grey2');
      break;
    case T.shelf:
      wallFace(ctx, ox, 'gold', 'goldDark');
      rect(ctx, ox, 8, 16, 1, 'brown');
      rect(ctx, ox, 13, 16, 1, 'brown');
      for (let b = 0; b < 4; b++) {
        const c = (['feltLight', 'red', 'cyan', 'gold'] as PalName[])[(b + i) % 4];
        rect(ctx, ox + 1 + b * 4, 5, 2, 3, c);
        dot(ctx, ox + 1 + b * 4, 4, c);
        rect(ctx, ox + 2 + b * 4, 10, 2, 3, (['orange', 'pink', 'feltLight', 'white'] as PalName[])[b]);
      }
      break;
    case T.cashier:
      wallFace(ctx, ox, 'gold', 'goldDark');
      rect(ctx, ox + 1, 5, 14, 10, 'goldDark');
      rect(ctx, ox + 2, 6, 12, 8, 'teal');
      for (let x = 3; x < 14; x += 3) rect(ctx, ox + x, 6, 1, 8, 'gold');
      rect(ctx, ox + 1, 13, 14, 2, 'brown');
      break;
    case T.neonSign:
      wallFace(ctx, ox, 'pink', 'pinkDark');
      rect(ctx, ox + 1, 6, 14, 7, 'night0');
      rect(ctx, ox + 2, 8, 3, 3, 'pink');
      rect(ctx, ox + 6, 8, 4, 3, 'cyan');
      rect(ctx, ox + 11, 8, 3, 3, 'gold');
      break;
  }
}

/** Tileset del mundo + objetos (máquinas, mesas, muebles) + elementos decorativos. */
export function generateWorldArt(scene: Phaser.Scene): void {
  // Tileset como imagen simple (Phaser.Tilemaps lo trocea en 16x16)
  makeTexture(scene, 'tiles', TILE_COUNT * 16, 16, (ctx) => {
    for (let i = 0; i < TILE_COUNT; i++) drawTiles(ctx, i, i * 16);
  });
  makeTexture(scene, 'coltiles', 32, 16, (ctx) => rect(ctx, 16, 0, 16, 16, 'red'));

  // ------- Tragaperras (16x28) en 3 colores + "Lucky Lucy" -------
  const slotColors: [string, PalName, PalName][] = [
    ['obj-slot-0', 'pink', 'pinkDark'],
    ['obj-slot-1', 'cyan', 'cyanDark'],
    ['obj-slot-2', 'gold', 'goldDark'],
    ['obj-slot-lucy', 'feltLight', 'felt'],
  ];
  for (const [key, c, cd] of slotColors) {
    makeSheet(scene, key, 18, 28, 2, (ctx, f, ox) => {
      rect(ctx, ox + 1, 2, 15, 26, 'night0');
      rect(ctx, ox + 2, 3, 13, 24, cd);
      rect(ctx, ox + 2, 3, 13, 5, c);
      for (let x = 0; x < 6; x++) dot(ctx, ox + 3 + x * 2, 4, (x + f) % 2 ? 'cream' : 'white');
      rect(ctx, ox + 3, 9, 11, 7, 'night0');
      rect(ctx, ox + 4, 10, 3, 5, 'white');
      rect(ctx, ox + 7, 10, 3, 5, 'white');
      rect(ctx, ox + 10, 10, 3, 5, 'white');
      dot(ctx, ox + 5, 12, f ? 'red' : 'gold');
      dot(ctx, ox + 8, 12, 'red');
      dot(ctx, ox + 11, 12, f ? 'gold' : 'red');
      rect(ctx, ox + 3, 18, 11, 2, 'night1');
      rect(ctx, ox + 5, 18, 2, 1, 'gold');
      rect(ctx, ox + 3, 22, 11, 4, 'night1');
      rect(ctx, ox + 6, 23, 5, 1, 'grey2');
      rect(ctx, ox + 16, 6, 1, 8, 'grey1');
      rect(ctx, ox + 15, 4, 3, 3, 'red');
      rect(ctx, ox + 1, 27, 15, 1, 'black');
    });
  }
  // Máquina maldita "La Viuda" (24x32)
  makeSheet(scene, 'obj-cursed', 24, 32, 2, (ctx, f, ox) => {
    rect(ctx, ox + 1, 2, 22, 30, 'black');
    rect(ctx, ox + 2, 3, 20, 28, 'night1');
    rect(ctx, ox + 2, 3, 20, 6, 'redDark');
    for (let x = 0; x < 9; x++) dot(ctx, ox + 3 + x * 2, 5, (x + f) % 3 ? 'redDark' : 'red');
    rect(ctx, ox + 4, 11, 16, 9, 'black');
    for (let k = 0; k < 4; k++) rect(ctx, ox + 5 + k * 4, 12, 3, 7, 'grey2');
    // calavera
    pix(ctx, ['.www.', 'wkwkw', 'wwwww', '.w.w.'], { w: f ? 'white' : 'grey1', k: 'black' }, ox + 10, 22);
    rect(ctx, ox + 3, 28, 18, 2, 'night0');
    rect(ctx, ox + 22, 8, 1, 10, 'grey2');
    rect(ctx, ox + 21, 6, 3, 3, 'purple');
  });
  // Video póker (16x28)
  makeSheet(scene, 'obj-vp', 18, 28, 2, (ctx, f, ox) => {
    rect(ctx, ox + 1, 2, 16, 26, 'night0');
    rect(ctx, ox + 2, 3, 14, 24, 'blue');
    rect(ctx, ox + 2, 3, 14, 4, 'purple');
    rect(ctx, ox + 3, 8, 12, 9, 'night0');
    for (let k = 0; k < 5; k++) rect(ctx, ox + 3 + k * 2 + (k > 2 ? 1 : 0), 11, 2, 4, 'white');
    dot(ctx, ox + 4, 12, 'red');
    dot(ctx, ox + 8, 12, 'red');
    rect(ctx, ox + 4, 9, 10, 1, f ? 'gold' : 'goldDark');
    for (let k = 0; k < 5; k++) rect(ctx, ox + 3 + k * 2 + (k > 2 ? 1 : 0), 19, 2, 2, k % 2 ? 'gold' : 'feltLight');
    rect(ctx, ox + 3, 23, 12, 3, 'night1');
  });

  // ------- Mesas -------
  const feltTable = (key: string, w: number, h: number, extra: (ctx: Ctx) => void) =>
    makeTexture(scene, key, w, h, (ctx) => {
      rect(ctx, 0, 2, w, h - 2, 'black');
      rect(ctx, 1, 2, w - 2, h - 4, 'brown');
      rect(ctx, 1, 2, w - 2, 1, 'goldDark');
      rect(ctx, 3, 4, w - 6, h - 9, 'felt');
      dither(ctx, 3, h - 9, w - 6, 4, 'felt', 'feltDark', 0.5);
      outline(ctx, 3, 4, w - 6, h - 9, 'feltDark');
      rect(ctx, 2, h - 4, w - 4, 2, 'darkBrown');
      extra(ctx);
    });
  // Mesitas compactas (2 casillas) para tener todos los juegos en todas las salas
  feltTable('obj-mini-blackjack', 32, 24, (ctx) => {
    rect(ctx, 9, 7, 6, 8, 'white');
    rect(ctx, 17, 6, 6, 8, 'white');
    dot(ctx, 11, 9, 'red');
    rect(ctx, 19, 8, 2, 2, 'night0');
    outline(ctx, 7, 5, 18, 12, 'feltLight');
  });
  feltTable('obj-mini-roulette', 32, 24, (ctx) => {
    disc(ctx, 16, 11, 6, 'darkBrown');
    disc(ctx, 16, 11, 5, 'red');
    for (let k = 0; k < 8; k++) dot(ctx, 16 + Math.round(Math.cos(k * 0.785) * 4), 11 + Math.round(Math.sin(k * 0.785) * 4), k % 2 ? 'night0' : 'red');
    disc(ctx, 16, 11, 2, 'gold');
    dot(ctx, 19, 8, 'white');
  });
  feltTable('obj-mini-craps', 32, 24, (ctx) => {
    outline(ctx, 5, 5, 22, 11, 'white');
    rect(ctx, 11, 8, 4, 4, 'white');
    rect(ctx, 17, 9, 4, 4, 'white');
    dot(ctx, 12, 9, 'black');
    dot(ctx, 13, 10, 'black');
    dot(ctx, 19, 11, 'black');
  });
  feltTable('obj-mini-baccarat', 32, 24, (ctx) => {
    outline(ctx, 5, 6, 9, 9, 'cyan');
    outline(ctx, 18, 6, 9, 9, 'red');
    rect(ctx, 8, 8, 3, 5, 'white');
    rect(ctx, 21, 8, 3, 5, 'white');
  });
  feltTable('obj-mini-holdem', 32, 24, (ctx) => {
    for (let k = 0; k < 3; k++) rect(ctx, 9 + k * 5, 7, 4, 6, 'white');
    dot(ctx, 10, 9, 'red');
    dot(ctx, 21, 9, 'night0');
    disc(ctx, 6, 13, 2, 'red');
    disc(ctx, 26, 13, 2, 'blue');
  });
  feltTable('obj-table-bj', 64, 32, (ctx) => {
    for (let k = 0; k < 5; k++) outline(ctx, 8 + k * 11, 16, 7, 9, 'feltLight');
    rect(ctx, 26, 5, 12, 5, 'night1');
    for (let k = 0; k < 5; k++) rect(ctx, 27 + k * 2, 6, 1, 3, (['red', 'blue', 'feltLight', 'gold', 'white'] as PalName[])[k]);
    rect(ctx, 14, 8, 5, 7, 'white');
    rect(ctx, 20, 8, 5, 7, 'white');
    dot(ctx, 16, 10, 'red');
  });
  feltTable('obj-table-roulette', 80, 32, (ctx) => {
    disc(ctx, 15, 15, 9, 'brown');
    disc(ctx, 15, 15, 7, 'night0');
    for (let a = 0; a < 16; a++) {
      const x = Math.round(15 + Math.cos((a / 16) * Math.PI * 2) * 6);
      const y = Math.round(15 + Math.sin((a / 16) * Math.PI * 2) * 6);
      dot(ctx, x, y, a % 2 ? 'red' : 'night1');
    }
    disc(ctx, 15, 15, 2, 'gold');
    for (let c = 0; c < 12; c++)
      for (let rr = 0; rr < 3; rr++) rect(ctx, 30 + c * 4, 7 + rr * 5, 3, 4, (c + rr) % 2 ? 'red' : 'night0');
    rect(ctx, 27, 7, 2, 14, 'feltLight');
  });
  feltTable('obj-table-craps', 64, 32, (ctx) => {
    outline(ctx, 6, 7, 52, 18, 'white');
    rect(ctx, 10, 10, 20, 4, 'feltLight');
    rect(ctx, 34, 10, 20, 4, 'redDark');
    rect(ctx, 26, 17, 4, 4, 'white');
    rect(ctx, 32, 18, 4, 4, 'white');
    dot(ctx, 27, 18, 'black');
    dot(ctx, 34, 20, 'black');
  });
  feltTable('obj-table-baccarat', 64, 32, (ctx) => {
    outline(ctx, 10, 8, 16, 12, 'cyan');
    outline(ctx, 38, 8, 16, 12, 'red');
    outline(ctx, 27, 9, 10, 8, 'gold');
    rect(ctx, 14, 11, 4, 6, 'white');
    rect(ctx, 44, 11, 4, 6, 'white');
  });
  makeTexture(scene, 'obj-table-poker', 96, 40, (ctx) => {
    for (let y = 0; y < 38; y++) {
      const t = Math.abs(y - 19) / 19;
      const half = Math.round(47 * Math.sqrt(1 - Math.min(1, t * t)) + 0);
      rect(ctx, 48 - half, y + 1, half * 2, 1, 'brown');
      const inner = Math.max(0, half - 5);
      if (y > 3 && y < 35) rect(ctx, 48 - inner, y + 1, inner * 2, 1, y > 26 ? 'feltDark' : 'felt');
    }
    for (let k = 0; k < 5; k++) rect(ctx, 30 + k * 7, 16, 5, 7, 'white');
    dot(ctx, 32, 18, 'red');
    dot(ctx, 46, 18, 'night0');
    disc(ctx, 48, 30, 2, 'gold');
  });

  // ------- Muebles -------
  makeTexture(scene, 'obj-plant', 16, 24, (ctx) =>
    pix(
      ctx,
      [
        '.....g..g.......',
        '...g.gg.g..g....',
        '..ggGgggGg.gg...',
        '.gGggGggggGgg...',
        '.ggGgggGgGggGg..',
        'gGggggGggggggg..',
        '.ggGggggGggGgg..',
        '..gggGggggggg...',
        '...ggggGgggg....',
        '.....gggggg.....',
        '......dgd.......',
        '....bbbbbbbb....',
        '....brrrrrrb....',
        '....brrrrrrb....',
        '.....brrrrb.....',
        '.....brrrrb.....',
        '......bbbb......',
      ],
      { g: 'felt', G: 'feltLight', d: 'feltDark', b: 'darkBrown', r: 'goldDark' },
      0,
      6,
    ),
  );
  makeTexture(scene, 'obj-column', 16, 32, (ctx) => {
    rect(ctx, 2, 0, 12, 4, 'gold');
    rect(ctx, 3, 4, 10, 24, 'white');
    rect(ctx, 5, 4, 2, 24, 'grey1');
    rect(ctx, 10, 4, 2, 24, 'grey1');
    rect(ctx, 3, 4, 1, 24, 'grey2');
    rect(ctx, 2, 28, 12, 4, 'gold');
    rect(ctx, 2, 31, 12, 1, 'goldDark');
  });
  makeTexture(scene, 'obj-stool', 16, 16, (ctx) => {
    disc(ctx, 8, 6, 4, 'redDark');
    disc(ctx, 8, 5, 3, 'red');
    rect(ctx, 7, 9, 2, 5, 'grey1');
    rect(ctx, 5, 14, 6, 1, 'grey2');
  });
  makeTexture(scene, 'obj-sofa', 32, 20, (ctx) => {
    rect(ctx, 1, 2, 30, 10, 'purple');
    rect(ctx, 1, 2, 30, 2, 'lilac');
    rect(ctx, 0, 6, 4, 12, 'night3');
    rect(ctx, 28, 6, 4, 12, 'night3');
    rect(ctx, 3, 10, 26, 7, 'lilac');
    rect(ctx, 15, 10, 1, 7, 'purple');
    rect(ctx, 1, 17, 30, 2, 'night1');
  });
  makeTexture(scene, 'obj-crate', 16, 18, (ctx) => {
    rect(ctx, 0, 2, 16, 16, 'brown');
    outline(ctx, 0, 2, 16, 16, 'darkBrown');
    rect(ctx, 0, 9, 16, 1, 'darkBrown');
    for (let k = 1; k < 15; k++) dot(ctx, k, 2 + k, 'darkBrown');
    rect(ctx, 0, 2, 16, 1, 'goldDark');
  });
  makeTexture(scene, 'obj-counter', 16, 20, (ctx) => {
    rect(ctx, 0, 0, 16, 5, 'brown');
    rect(ctx, 0, 0, 16, 1, 'gold');
    rect(ctx, 0, 5, 16, 14, 'darkBrown');
    rect(ctx, 0, 5, 16, 1, 'night0');
    for (let x = 1; x < 16; x += 5) rect(ctx, x, 8, 3, 8, 'redDark');
    rect(ctx, 0, 19, 16, 1, 'black');
  });
  makeTexture(scene, 'obj-piano', 32, 26, (ctx) => {
    rect(ctx, 0, 0, 32, 20, 'night0');
    rect(ctx, 1, 1, 30, 18, 'black');
    rect(ctx, 2, 2, 28, 2, 'night1');
    rect(ctx, 2, 12, 28, 4, 'white');
    for (let k = 3; k < 30; k += 3) rect(ctx, k, 12, 1, 2, 'black');
    rect(ctx, 3, 20, 2, 6, 'night0');
    rect(ctx, 27, 20, 2, 6, 'night0');
  });
  makeTexture(scene, 'obj-trash', 16, 16, (ctx) => {
    rect(ctx, 3, 4, 10, 11, 'grey2');
    rect(ctx, 2, 3, 12, 2, 'grey1');
    for (let x = 5; x < 12; x += 2) rect(ctx, x, 6, 1, 8, 'grey3');
    rect(ctx, 6, 1, 4, 2, 'white');
    dot(ctx, 7, 2, 'red');
  });
  makeTexture(scene, 'obj-fusebox', 16, 16, (ctx) => {
    rect(ctx, 2, 1, 12, 14, 'grey2');
    outline(ctx, 2, 1, 12, 14, 'night0');
    rect(ctx, 4, 3, 8, 6, 'night1');
    rect(ctx, 5, 4, 2, 1, 'red');
    rect(ctx, 8, 4, 2, 1, 'feltLight');
    rect(ctx, 4, 11, 8, 2, 'gold');
    pix(ctx, ['y.y', '.y.', 'y.y'], { y: 'gold' }, 6, 5);
  });
  makeTexture(scene, 'obj-jukebox', 16, 26, (ctx) => {
    rect(ctx, 1, 2, 14, 24, 'goldDark');
    disc(ctx, 8, 7, 6, 'gold');
    disc(ctx, 8, 7, 4, 'pink');
    rect(ctx, 3, 12, 10, 8, 'night1');
    for (let k = 0; k < 4; k++) rect(ctx, 4, 13 + k * 2, 8, 1, k % 2 ? 'cyan' : 'pinkLight');
    rect(ctx, 2, 22, 12, 3, 'brown');
  });
  makeTexture(scene, 'obj-rope', 32, 12, (ctx) => {
    for (const x of [1, 28]) {
      rect(ctx, x, 2, 3, 9, 'gold');
      rect(ctx, x - 1, 10, 5, 2, 'goldDark');
    }
    for (let x = 4; x < 28; x++) dot(ctx, x, 4 + Math.round(Math.sin(((x - 4) / 24) * Math.PI) * 3), 'red');
  });

  // Máquina arcade antigua de Daniel (18x30)
  makeSheet(scene, 'obj-arcade', 18, 30, 2, (ctx, f, ox) => {
    rect(ctx, ox + 1, 0, 16, 30, 'night0');
    rect(ctx, ox + 2, 1, 14, 28, 'purple');
    rect(ctx, ox + 2, 1, 14, 5, f ? 'cyan' : 'cyanDark');
    rect(ctx, ox + 4, 2, 10, 3, 'night0');
    rect(ctx, ox + 5, 3, 8, 1, f ? 'pink' : 'pinkLight');
    rect(ctx, ox + 3, 7, 12, 10, 'black');
    rect(ctx, ox + 4, 8, 10, 8, 'night1');
    // serpiente en pantalla
    for (let k = 0; k < 5; k++) dot(ctx, ox + 5 + k + f, 12, 'feltLight');
    dot(ctx, ox + 12, 10, 'red');
    rect(ctx, ox + 2, 18, 14, 4, 'lilac');
    dot(ctx, ox + 5, 19, 'red');
    dot(ctx, ox + 10, 19, 'gold');
    dot(ctx, ox + 12, 20, 'cyan');
    rect(ctx, ox + 3, 23, 12, 5, 'night1');
    rect(ctx, ox + 7, 24, 4, 2, 'gold');
  });
  // Espejo de cuerpo entero con luces (espejo / peluquería) 16x30
  makeSheet(scene, 'obj-mirror', 16, 30, 2, (ctx, f, ox) => {
    rect(ctx, ox + 1, 0, 14, 28, 'goldDark');
    rect(ctx, ox + 2, 1, 12, 26, 'gold');
    rect(ctx, ox + 3, 2, 10, 24, 'teal');
    rect(ctx, ox + 4, 4, 2, 12, 'cyanDark');
    for (let y = 3; y < 26; y += 5) {
      dot(ctx, ox + 1, y, (y + f) % 2 ? 'cream' : 'goldDark');
      dot(ctx, ox + 14, y, (y + f) % 2 ? 'goldDark' : 'cream');
    }
    rect(ctx, ox + 3, 28, 10, 2, 'darkBrown');
  });
  // Guardarropa: perchero con abrigos (32x28)
  makeTexture(scene, 'obj-cloakroom', 32, 28, (ctx) => {
    rect(ctx, 0, 20, 32, 8, 'brown');
    rect(ctx, 0, 20, 32, 1, 'gold');
    rect(ctx, 0, 27, 32, 1, 'darkBrown');
    rect(ctx, 2, 1, 28, 1, 'grey1');
    const coats: PalName[] = ['night3', 'redDark', 'teal', 'grey2', 'purple'];
    coats.forEach((c, i) => {
      rect(ctx, 3 + i * 6, 2, 5, 14, c);
      dot(ctx, 5 + i * 6, 1, 'grey1');
      rect(ctx, 5 + i * 6, 3, 1, 10, 'night0');
    });
    rect(ctx, 6, 22, 6, 3, 'white');
    dot(ctx, 8, 23, 'red');
  });
  // Mostrador del guardarropa / campanita
  // Brillo de coleccionable (4 frames, 10x10)
  makeSheet(scene, 'obj-sparkle', 10, 10, 4, (ctx, f, ox) => {
    const c: PalName = f === 2 ? 'white' : 'gold';
    const len = [2, 3, 4, 3][f];
    rect(ctx, ox + 4, 4 - len + 1, 2, len * 2, c);
    rect(ctx, ox + 4 - len + 1, 4, len * 2, 2, c);
    rect(ctx, ox + 4, 4, 2, 2, 'white');
  });
  // Luz para la sala oscura (círculo tramado)
  makeTexture(scene, 'light', 112, 112, (ctx) => {
    const R = 56;
    const bayer = [
      [0, 8, 2, 10],
      [12, 4, 14, 6],
      [3, 11, 1, 9],
      [15, 7, 13, 5],
    ];
    for (let y = 0; y < 112; y++)
      for (let x = 0; x < 112; x++) {
        const d = Math.hypot(x - R, y - R) / R;
        const v = Math.max(0, 1 - d) * 1.6;
        const step = Math.min(1, Math.round(v * 4) / 4);
        if (step > 0 && (bayer[y & 3][x & 3] + 0.5) / 16 < step) rect(ctx, x, y, 1, 1, '#ffffff');
      }
  });
  // Brillo de neón (se tiñe y se suma de noche) y viñeta de sueño (3:30-4:00)
  const bayer4 = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
  ];
  makeTexture(scene, 'glow', 28, 28, (ctx) => {
    for (let y = 0; y < 28; y++)
      for (let x = 0; x < 28; x++) {
        const v = Math.max(0, 1 - Math.hypot(x - 14, y - 14) / 14);
        if ((bayer4[y & 3][x & 3] + 0.5) / 16 < v * v * 1.4) rect(ctx, x, y, 1, 1, '#ffffff');
      }
  });
  makeTexture(scene, 'vignette', 320, 180, (ctx) => {
    for (let y = 0; y < 180; y++)
      for (let x = 0; x < 320; x++) {
        const dx = (x - 160) / 160;
        const dy = (y - 90) / 90;
        const v = Math.max(0, Math.hypot(dx * 0.95, dy * 0.9) - 0.55) / 0.55;
        if ((bayer4[y & 3][x & 3] + 0.5) / 16 < Math.min(1, v * 1.3)) rect(ctx, x, y, 1, 1, '#000000');
      }
  });
  // Glitch de la esquina: píxeles rotos de colores (2 frames que se alternan)
  makeSheet(scene, 'obj-glitch', 16, 16, 2, (ctx, i) => {
    const ox = i * 16;
    const cols = ['#ff4fa0', '#3ef0ff', '#ffd24a', '#ffffff', '#0b0618'];
    let seed = 7 + i * 13;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    for (let y = 2; y < 16; y += 1 + Math.floor(rnd() * 2)) {
      const x = Math.floor(rnd() * 10);
      ctx.fillStyle = cols[Math.floor(rnd() * cols.length)];
      ctx.fillRect(ox + x, y, 2 + Math.floor(rnd() * 6), 1);
    }
    ctx.fillStyle = 'rgba(62,240,255,0.5)';
    ctx.fillRect(ox + 3 + i, 4, 1, 10);
    ctx.fillStyle = 'rgba(255,79,160,0.5)';
    ctx.fillRect(ox + 11 - i, 3, 1, 11);
  });
  // Periódico doblado tirado en el suelo (recortes coleccionables)
  makeTexture(scene, 'obj-newspaper', 16, 12, (ctx) => {
    rect(ctx, 1, 2, 14, 9, 'night0');
    rect(ctx, 2, 1, 13, 9, 'cream');
    rect(ctx, 2, 1, 13, 1, 'white');
    // cabecera y columnas de texto
    rect(ctx, 3, 2, 8, 1, 'night0');
    rect(ctx, 3, 4, 5, 1, 'grey2');
    rect(ctx, 3, 6, 5, 1, 'grey2');
    rect(ctx, 3, 8, 5, 1, 'grey2');
    rect(ctx, 9, 4, 5, 3, 'grey3');
    rect(ctx, 9, 8, 5, 1, 'grey2');
    // esquina doblada
    rect(ctx, 13, 8, 2, 2, 'grey1');
    dot(ctx, 14, 9, 'night0');
    // sombra en el suelo
    rect(ctx, 2, 11, 13, 1, 'night0');
  });
  // Saco de arena de la terraza (entrenamiento)
  makeTexture(scene, 'obj-dummy', 16, 26, (ctx) => {
    rect(ctx, 2, 0, 12, 2, 'grey2');
    rect(ctx, 7, 2, 2, 3, 'grey1');
    rect(ctx, 3, 5, 10, 16, 'brown');
    rect(ctx, 4, 6, 8, 14, 'orange');
    rect(ctx, 3, 10, 10, 1, 'darkBrown');
    rect(ctx, 3, 15, 10, 1, 'darkBrown');
    rect(ctx, 5, 7, 2, 2, 'cream');
    rect(ctx, 1, 0, 2, 26, 'grey2');
    rect(ctx, 0, 24, 6, 2, 'grey3');
  });
  // Sombra bajo los personajes
  makeTexture(scene, 'shadow', 12, 4, (ctx) => {
    rect(ctx, 2, 0, 8, 4, 'black');
    rect(ctx, 0, 1, 12, 2, 'black');
  });
  // Bocadillo de "!" y "?"
  makeTexture(scene, 'bubble-alert', 9, 11, (ctx) => {
    rect(ctx, 0, 0, 9, 9, 'white');
    outline(ctx, 0, 0, 9, 9, 'night0');
    rect(ctx, 4, 2, 1, 3, 'red');
    dot(ctx, 4, 6, 'red');
    pix(ctx, ['k.', 'k.'], { k: 'night0' }, 2, 9);
  });
  makeTexture(scene, 'bubble-quest', 9, 11, (ctx) => {
    rect(ctx, 0, 0, 9, 9, 'gold');
    outline(ctx, 0, 0, 9, 9, 'night0');
    rect(ctx, 4, 2, 1, 3, 'night0');
    dot(ctx, 4, 6, 'night0');
    pix(ctx, ['k.', 'k.'], { k: 'night0' }, 2, 9);
  });
}
