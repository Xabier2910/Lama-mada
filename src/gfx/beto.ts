import Phaser from 'phaser';
import { makeTexture, makeSheet, rect, dot, disc } from './pixel';
import { PAL } from './palette';
import { makePortraitTexture, type Look } from './portraitHD';
import { newBuf, fill, px, blob, outlineBuf, blit, CHAR_FRAMES, type Buf } from './characters';

/**
 * Beto, el prestamista: muy gordo y muy rico. Traje de seda blanco con camisa burdeos,
 * anillos de oro, cadenas gruesas, puro en la boca y un abanico de billetes.
 * Su sprite ocupa casi el doble de ancho que el del jugador (frames de 32x26).
 */
export const BETO_W = 32;
export const BETO_H = 26;

type Dir = 'down' | 'up' | 'side';

function drawBeto(dir: Dir, step: number, mode: 'normal' | 'idle' | 'special'): Buf {
  const b = newBuf(BETO_W, BETO_H);
  const cx = 16;
  const laugh = mode === 'special' ? 1 : 0; // la barriga rebota con el "jo jo jo"
  const feetY = BETO_H - 1;
  const legTop = feetY - 2;
  const bodyTop = legTop - 11 + laugh;
  const headTop = bodyTop - 9;
  const suit = 'white';
  const shade = 'grey1';
  // piernas cortas
  const s = step === 1 ? 1 : step === 2 ? -1 : 0;
  if (dir === 'side') {
    fill(b, cx - 3 + s, legTop, 4, 3, shade);
    fill(b, cx - 3 - s, legTop, 4, 3, suit);
    fill(b, cx - 3 + s, feetY, 5, 1, 'night0');
  } else {
    fill(b, cx - 7, legTop - (step === 1 ? 1 : 0), 5, 3, suit);
    fill(b, cx + 2, legTop - (step === 2 ? 1 : 0), 5, 3, suit);
    fill(b, cx - 7, feetY, 5, 1, 'redDark');
    fill(b, cx + 2, feetY, 5, 1, 'redDark');
  }
  // barriga enorme
  if (dir === 'side') {
    blob(b, cx - 8, bodyTop, 17, 11, suit);
    blob(b, cx + 2, bodyTop + 2, 9, 8, suit);
    fill(b, cx - 8, bodyTop + 3, 2, 6, shade);
  } else {
    blob(b, cx - 12, bodyTop, 24, 11, suit);
    blob(b, cx - 13, bodyTop + 3, 26, 7, suit);
    fill(b, cx - 12, bodyTop + 8, 24, 2, shade);
  }
  if (dir === 'down') {
    // camisa burdeos, solapas y cadenas gruesas de oro
    fill(b, cx - 3, bodyTop, 6, 9, 'redDark');
    fill(b, cx - 4, bodyTop, 1, 6, shade);
    fill(b, cx + 3, bodyTop, 1, 6, shade);
    for (let k = -3; k <= 3; k++) px(b, cx + k, bodyTop + 1 + Math.round(Math.abs(k) / 2), 'gold');
    for (let k = -4; k <= 4; k++) px(b, cx + k, bodyTop + 3 + Math.round(Math.abs(k) / 2), 'gold');
    px(b, cx, bodyTop + 5, 'cream');
    px(b, cx - 9, bodyTop + 2, 'pink'); // pañuelo en el bolsillo
  }
  // brazos gordos con anillos de oro y abanico de billetes
  const armY = bodyTop + 2;
  if (dir === 'side') {
    fill(b, cx - 1 + s, armY, 4, 8, suit);
    fill(b, cx - 1 + s, armY + 8, 4, 2, 'skin2');
    px(b, cx + s, armY + 9, 'gold');
  } else {
    fill(b, cx - 15, armY + s, 4, 8, suit);
    fill(b, cx + 11, armY - s, 4, 8, suit);
    fill(b, cx - 15, armY + 8 + s, 4, 2, 'skin2');
    fill(b, cx + 11, armY + 8 - s, 4, 2, 'skin2');
    // anillos en todos los dedos
    for (let k = 0; k < 4; k += 1) {
      px(b, cx - 15 + k, armY + 9 + s, k % 2 ? 'gold' : 'cream');
      px(b, cx + 11 + k, armY + 9 - s, k % 2 ? 'gold' : 'cream');
    }
    if (dir === 'down') {
      // abanico de billetes en la mano derecha
      for (let k = 0; k < 4; k++) fill(b, cx + 12 + k, armY + 3 - k, 2, 6, k % 2 ? 'feltLight' : 'felt');
    }
  }
  // cabeza grande con papada
  blob(b, cx - 6, headTop, 12, 10, 'skin2');
  fill(b, cx - 7, headTop + 3, 14, 5, 'skin2');
  fill(b, cx - 5, headTop + 8, 10, 2, 'skin3');
  // pelo engominado negro con canas en las sienes
  if (dir === 'up') blob(b, cx - 6, headTop, 12, 8, 'night1');
  else {
    blob(b, cx - 6, headTop - 1, 12, 4, 'night1');
    px(b, cx - 4, headTop - 1, 'night3');
    if (dir === 'down') {
      fill(b, cx - 7, headTop + 2, 1, 3, 'grey1');
      fill(b, cx + 6, headTop + 2, 1, 3, 'grey1');
    } else fill(b, cx - 6, headTop, 4, 6, 'night1');
  }
  if (dir !== 'up') {
    const ey = headTop + 5;
    const blink = mode === 'idle';
    if (dir === 'down') {
      // ojos pequeños bajo cejas gruesas
      fill(b, cx - 4, ey - 1, 3, 1, 'night1');
      fill(b, cx + 1, ey - 1, 3, 1, 'night1');
      px(b, cx - 3, ey, 'night0');
      px(b, cx + 2, ey, 'night0');
      if (!blink) {
        px(b, cx - 3, ey, 'night0');
        px(b, cx + 2, ey, 'night0');
      }
      // bigote, sonrisa con diente de oro y puro
      fill(b, cx - 3, ey + 2, 6, 1, 'night1');
      fill(b, cx - 2, ey + 3, 4, 1, laugh ? 'redDark' : 'skin3');
      px(b, cx + 1, ey + 3, 'gold');
      fill(b, cx + 2, ey + 3, 5, 1, 'brown');
      px(b, cx + 7, ey + 3, mode === 'idle' ? 'orange' : 'red');
    } else {
      fill(b, cx + 2, ey - 1, 3, 1, 'night1');
      px(b, cx + 3, ey, 'night0');
      fill(b, cx + 3, ey + 2, 3, 1, 'night1');
      fill(b, cx + 5, ey + 3, 5, 1, 'brown');
      px(b, cx + 10, ey + 3, 'orange');
    }
  }
  const out = outlineBuf(b, PAL.night0);
  // humo del puro (fuera del contorno, frame idle)
  if (mode === 'idle' && dir === 'down') {
    out[headTop + 5][cx + 8] = PAL.grey1;
    out[headTop + 3][cx + 9] = PAL.grey2;
    out[headTop + 1][cx + 8] = PAL.grey2;
  }
  return out;
}


/** Beto en el retrato HD: cara ancha con papada, engominado con canas, bigote, diente de oro y puro. */
const BETO_LOOK: Look = {
  skin: 'skin2',
  skinShade: 'skin3',
  hair: 'night1',
  hairHi: 'grey1',
  hairStyle: 'slick',
  shirt: 'white',
  accent: 'redDark',
  bg: ['redDark', 'night1'],
  faceW: 1.38,
  faceH: 1.05,
  expr: 'grin',
  browW: 2.2,
  eyeSize: 0.8,
  noseSize: 1.3,
  facial: 'mustache',
  collar: 'suit',
  chain: 'gold',
  goldTooth: true,
  cigar: true,
  doubleChin: true,
  wide: true,
};

/** Texturas de Beto, su retrato (con brillo del diente) y el reservado del bar. */
export function generateBetoArt(scene: Phaser.Scene): void {
  const frames: [Dir, number, 'normal' | 'idle' | 'special'][] = [
    ['down', 0, 'normal'],
    ['down', 1, 'normal'],
    ['down', 2, 'normal'],
    ['up', 0, 'normal'],
    ['up', 1, 'normal'],
    ['up', 2, 'normal'],
    ['side', 0, 'normal'],
    ['side', 1, 'normal'],
    ['side', 2, 'normal'],
    ['down', 0, 'idle'],
    ['down', 0, 'special'],
  ];
  const tex = makeTexture(scene, 'char-beto', BETO_W * CHAR_FRAMES, BETO_H, (ctx) => {
    frames.forEach(([d, s, m], i) => blit(ctx, drawBeto(d, s, m), i * BETO_W, 0));
  });
  frames.forEach((_, i) => tex.add(i, 0, i * BETO_W, 0, BETO_W, BETO_H));
  makePortraitTexture(scene, 'portrait-beto', BETO_LOOK);
  makePortraitTexture(scene, 'portrait-beto-shine', { ...BETO_LOOK, shine: true });

  // sofá de terciopelo del reservado (48x22)
  makeTexture(scene, 'obj-velvet-sofa', 48, 22, (ctx) => {
    rect(ctx, 1, 0, 46, 14, 'redDark');
    rect(ctx, 3, 2, 42, 10, 'red');
    for (let x = 6; x < 44; x += 6) for (let y = 4; y < 11; y += 4) dot(ctx, x + ((y / 4) % 2) * 3, y, 'redDark');
    rect(ctx, 0, 8, 6, 13, 'redDark');
    rect(ctx, 42, 8, 6, 13, 'redDark');
    rect(ctx, 0, 8, 48, 1, 'gold');
    rect(ctx, 5, 12, 38, 7, 'red');
    rect(ctx, 0, 20, 48, 2, 'darkBrown');
  });
  // mesa llena de comida (48x18)
  makeSheet(scene, 'obj-food-table', 48, 18, 2, (ctx, f, ox) => {
    rect(ctx, ox, 4, 48, 10, 'white');
    rect(ctx, ox, 4, 48, 1, 'gold');
    rect(ctx, ox + 1, 14, 46, 2, 'grey1');
    rect(ctx, ox + 4, 16, 3, 2, 'darkBrown');
    rect(ctx, ox + 41, 16, 3, 2, 'darkBrown');
    // pollo, tarta, uvas, langosta, botella y billetes
    disc(ctx, ox + 8, 5, 3, 'goldDark');
    dot(ctx, ox + 7, 4, 'cream');
    rect(ctx, ox + 15, 1, 7, 5, 'pinkLight');
    rect(ctx, ox + 15, 1, 7, 1, 'white');
    dot(ctx, ox + 18, 0, 'red');
    for (const [x, y] of [[26, 4], [28, 4], [27, 3], [27, 5], [29, 3]]) dot(ctx, ox + x, y, 'purple');
    rect(ctx, ox + 32, 3, 6, 3, 'red');
    dot(ctx, ox + 31, 2, 'red');
    dot(ctx, ox + 38, 2, 'red');
    rect(ctx, ox + 41, 0, 2, 6, 'felt');
    rect(ctx, ox + 41, 0, 2, 1, 'gold');
    rect(ctx, ox + 3, 8, 6, 3, f ? 'feltLight' : 'felt');
    rect(ctx, ox + 36, 9, 6, 3, f ? 'felt' : 'feltLight');
  });
}

