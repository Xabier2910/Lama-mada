import Phaser from 'phaser';
import { makeTexture, rect, dot, dither } from './pixel';
import { PAL, type PalName } from './palette';

/**
 * Personajes generados por código: se dibujan en un búfer de píxeles y se les
 * añade un contorno automático. Cada hoja tiene 11 frames de 16 x H:
 *  0-2 abajo (quieto, paso A, paso B) · 3-5 arriba · 6-8 lado (derecha; izquierda = flipX)
 *  9 idle (respira/parpadea) · 10 especial (Lukeng se agacha, Oier salta, Daniel brillo de gafas)
 */
export type Hair = 'short' | 'long' | 'bald' | 'slick' | 'bun' | 'fluffy' | 'cap' | 'capback' | 'hat' | 'mop' | 'quiff';
export type Extra =
  | 'backpack' | 'food' | 'bowtie' | 'tie' | 'glasses' | 'beard' | 'vest' | 'skirt' | 'shades' | 'ears' | 'earsUp' | 'chain' | 'holes' | 'baggy'
  | 'longhair' | 'mustache' | 'mustacheFlat' | 'earpiece' | 'shadesGold' | 'stripes' | 'sneakers' | 'earring' | 'armHang';

export interface CharSpec {
  key: string;
  h: number;
  headW: number;
  headH: number;
  bodyW: number;
  bodyH: number;
  legH: number;
  legW: number;
  armW?: number;
  hair: Hair;
  skin: PalName;
  hairC: PalName;
  hairHi?: PalName;
  shirt: PalName;
  accent: PalName;
  pants: PalName;
  shoes: PalName;
  hat?: PalName;
  extras?: Extra[];
}

const base = { h: 16, headW: 10, headH: 8, bodyW: 8, bodyH: 4, legH: 3, legW: 3 };

export const CHARS: CharSpec[] = [
  { key: 'player', ...base, hair: 'mop', skin: 'skin1', hairC: 'brown', hairHi: 'orange', shirt: 'pink', accent: 'cyan', pants: 'night3', shoes: 'white' },
  { key: 'oldman', ...base, hair: 'bald', skin: 'skin2', hairC: 'grey1', shirt: 'brown', accent: 'cream', pants: 'grey2', shoes: 'darkBrown', extras: ['beard'] },
  { key: 'crupier', ...base, hair: 'long', skin: 'skin1', hairC: 'darkBrown', hairHi: 'brown', shirt: 'redDark', accent: 'white', pants: 'night0', shoes: 'night0', extras: ['vest', 'bowtie'] },
  { key: 'barman', ...base, hair: 'slick', skin: 'skin3', hairC: 'night0', hairHi: 'night3', shirt: 'white', accent: 'red', pants: 'night0', shoes: 'night0', extras: ['bowtie'] },
  { key: 'detective', ...base, hair: 'hat', hat: 'cream', skin: 'skin2', hairC: 'darkBrown', shirt: 'orange', accent: 'cyan', pants: 'white', shoes: 'brown', extras: ['shades'] },
  { key: 'txomin', ...base, hair: 'slick', skin: 'skin1', hairC: 'grey1', hairHi: 'white', shirt: 'purple', accent: 'gold', pants: 'purple', shoes: 'night0', extras: ['tie'] },
  { key: 'lefty', ...base, hair: 'short', skin: 'skin1', hairC: 'red', hairHi: 'orange', shirt: 'grey2', accent: 'white', pants: 'grey3', shoes: 'night0', extras: ['tie'] },
  { key: 'cashier', ...base, hair: 'bun', skin: 'skin2', hairC: 'gold', hairHi: 'cream', shirt: 'teal', accent: 'white', pants: 'night1', shoes: 'night0' },
  { key: 'doorman', ...base, hair: 'cap', hat: 'night0', skin: 'skin3', hairC: 'night0', shirt: 'night1', accent: 'gold', pants: 'night0', shoes: 'night0', extras: ['shades'] },
  { key: 'patron0', ...base, hair: 'short', skin: 'skin1', hairC: 'night0', shirt: 'cyanDark', accent: 'white', pants: 'night1', shoes: 'brown' },
  { key: 'patron1', ...base, hair: 'long', skin: 'skin2', hairC: 'gold', shirt: 'pinkDark', accent: 'pinkLight', pants: 'night0', shoes: 'red', extras: ['skirt'] },
  { key: 'patron2', ...base, hair: 'bald', skin: 'skin3', hairC: 'night0', shirt: 'felt', accent: 'feltLight', pants: 'brown', shoes: 'night0' },
  { key: 'patron3', ...base, hair: 'bun', skin: 'skin1', hairC: 'lilac', shirt: 'blue', accent: 'white', pants: 'night3', shoes: 'white' },
  // Clientes que solo vienen de noche
  { key: 'patron4', ...base, hair: 'long', skin: 'skin3', hairC: 'night0', hairHi: 'purple', shirt: 'gold', accent: 'goldDark', pants: 'night0', shoes: 'gold', extras: ['skirt'] },
  { key: 'patron5', ...base, hair: 'slick', skin: 'skin1', hairC: 'brown', hairHi: 'orange', shirt: 'white', accent: 'pink', pants: 'white', shoes: 'night0' },
  { key: 'patron6', ...base, hair: 'fluffy', skin: 'skin2', hairC: 'pink', hairHi: 'pinkLight', shirt: 'night3', accent: 'cyan', pants: 'night1', shoes: 'white' },
  { key: 'patron7', ...base, hair: 'short', skin: 'skin2', hairC: 'grey1', shirt: 'redDark', accent: 'gold', pants: 'night0', shoes: 'night0', extras: ['tie'] },
  // Gilliguayo: pelo largo por debajo de los hombros y un bigote enorme que se mueve al hablar.
  // De serio (19:00), el bigote se queda quieto y recto.
  { key: 'gilliguayo', ...base, hair: 'long', skin: 'skin1', hairC: 'darkBrown', hairHi: 'brown', shirt: 'blue', accent: 'white', pants: 'night3', shoes: 'white', extras: ['longhair', 'mustache'] },
  { key: 'gilliguayo_serio', ...base, hair: 'long', skin: 'skin1', hairC: 'darkBrown', hairHi: 'brown', shirt: 'blue', accent: 'white', pants: 'night3', shoes: 'white', extras: ['longhair', 'mustache', 'mustacheFlat'] },
  // Yamu: el más moderno del casino, un paso por delante de los 80. Chaqueta blanca de diseño con franjas de neón,
  // tupé cuidado, gafas de sol de marca con montura dorada, cadena, pendiente y zapatillas carísimas.
  { key: 'yamu', ...base, hair: 'quiff', skin: 'skin2', hairC: 'night0', hairHi: 'cyan', shirt: 'white', accent: 'pink', pants: 'night0', shoes: 'white', extras: ['shadesGold', 'chain', 'stripes', 'sneakers', 'earring'] },
  { key: 'croupier2', ...base, hair: 'short', skin: 'skin2', hairC: 'darkBrown', shirt: 'white', accent: 'redDark', pants: 'night0', shoes: 'night0', extras: ['vest', 'bowtie'] },
  // --- NPCs especiales ---
  // Lukeng: casi el doble de alto que el jugador, flaquísimo, brazos y piernas largos.
  { key: 'lukeng', h: 31, headW: 8, headH: 8, bodyW: 6, bodyH: 10, legH: 12, legW: 2, armW: 1, hair: 'short', skin: 'skin2', hairC: 'night0', hairHi: 'night3', shirt: 'night3', accent: 'lilac', pants: 'night1', shoes: 'brown' },
  // Oier: rubio, redondo, pelo brillante, con comida en la mano.
  { key: 'oier', h: 23, headW: 12, headH: 10, bodyW: 14, bodyH: 5, legH: 2, legW: 4, hair: 'fluffy', skin: 'skin1', hairC: 'gold', hairHi: 'cream', shirt: 'red', accent: 'white', pants: 'blue', shoes: 'white', extras: ['food'] },
  // Daniel: bajito y gordo, gafas de culo de botella, camiseta friki y mochila.
  // Ibonardo: más bajito que Daniel, flaquísimo, orejas enormes, chupa grande con agujeros, cadena y gorra hacia atrás.
  { key: 'ibonardo', h: 13, headW: 8, headH: 7, bodyW: 6, bodyH: 3, legH: 2, legW: 2, armW: 1, hair: 'capback', hat: 'red', skin: 'skin1', hairC: 'brown', shirt: 'darkBrown', accent: 'gold', pants: 'blue', shoes: 'white', extras: ['ears', 'shades', 'chain', 'holes', 'baggy'] },
  // Ibonardo rescatado: ropa limpia, orejas levantadas y contento.
  { key: 'ibonardo_ok', h: 13, headW: 8, headH: 7, bodyW: 6, bodyH: 3, legH: 2, legW: 2, armW: 1, hair: 'mop', skin: 'skin1', hairC: 'brown', hairHi: 'orange', shirt: 'white', accent: 'cyan', pants: 'night3', shoes: 'white', extras: ['ears', 'earsUp'] },
  // Scooby, el guardaespaldas de Beto: grandullón, traje oscuro, gafas de sol, auricular y calvo.
  { key: 'scooby', h: 20, headW: 10, headH: 8, bodyW: 12, bodyH: 6, legH: 4, legW: 4, armW: 2, hair: 'bald', skin: 'skin2', hairC: 'night1', shirt: 'night1', accent: 'white', pants: 'night1', shoes: 'night0', extras: ['shades', 'tie', 'earpiece'] },
  { key: 'daniel', h: 14, headW: 10, headH: 8, bodyW: 12, bodyH: 4, legH: 2, legW: 3, hair: 'mop', skin: 'skin1', hairC: 'darkBrown', hairHi: 'brown', shirt: 'feltDark', accent: 'feltLight', pants: 'night3', shoes: 'red', extras: ['glasses', 'backpack'] },
  // Daniel con el hombro salido: el brazo le cuelga (easter egg)
  { key: 'daniel_arm', h: 16, headW: 10, headH: 8, bodyW: 12, bodyH: 4, legH: 2, legW: 3, hair: 'mop', skin: 'skin1', hairC: 'darkBrown', hairHi: 'brown', shirt: 'feltDark', accent: 'feltLight', pants: 'night3', shoes: 'red', extras: ['glasses', 'backpack', 'armHang'] },
];

export type Buf = (string | null)[][];

export function newBuf(w: number, h: number): Buf {
  return Array.from({ length: h }, () => Array<string | null>(w).fill(null));
}

export function fill(b: Buf, x: number, y: number, w: number, h: number, c: PalName | string): void {
  const col = (PAL as Record<string, string>)[c] ?? c;
  for (let j = Math.max(0, Math.floor(y)); j < Math.min(b.length, Math.floor(y + h)); j++)
    for (let i = Math.max(0, Math.floor(x)); i < Math.min(b[0].length, Math.floor(x + w)); i++) b[j][i] = col;
}

export function px(b: Buf, x: number, y: number, c: PalName | string): void {
  fill(b, x, y, 1, 1, c);
}

/** Rectángulo con esquinas redondeadas (1 px). */
export function blob(b: Buf, x: number, y: number, w: number, h: number, c: PalName): void {
  fill(b, x + 1, y, w - 2, h, c);
  fill(b, x, y + 1, w, h - 2, c);
}

export function outlineBuf(b: Buf, color: string): Buf {
  const h = b.length;
  const w = b[0].length;
  const out = b.map((r) => [...r]);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (b[y][x]) continue;
      const n = [b[y - 1]?.[x], b[y + 1]?.[x], b[y][x - 1], b[y][x + 1]];
      if (n.some((v) => v)) out[y][x] = color;
    }
  return out;
}

type Dir = 'down' | 'up' | 'side';

function drawChar(s: CharSpec, dir: Dir, step: number, mode: 'normal' | 'idle' | 'special'): Buf {
  const W = 16;
  const b = newBuf(W, s.h);
  const cx = 8;
  const crouch = mode === 'special' && s.key === 'lukeng';
  const legH = crouch ? Math.floor(s.legH / 2) : s.legH;
  const breathe = mode === 'idle' ? 1 : 0;
  const feetY = s.h - 1;
  const legTop = feetY - legH + 1;
  const bodyH = s.bodyH - (crouch ? 1 : 0);
  const bodyTop = legTop - bodyH + breathe;
  const nod = mode === 'special' && s.key === 'yamu' ? 1 : 0;
  const headTop = bodyTop - s.headH + (crouch ? 1 : 0) + nod;
  const armW = s.armW ?? 2;
  const ex = s.extras ?? [];

  // --- piernas ---
  const lw = s.legW;
  if (dir === 'side') {
    const a = step === 1 ? -2 : step === 2 ? 2 : 0;
    fill(b, cx - 1 - lw / 2 + a, legTop, lw, legH, s.pants);
    fill(b, cx - 1 - lw / 2 - a, legTop, lw, legH, s.pants);
    fill(b, cx - 1 - lw / 2 + a, feetY, lw + 1, 1, s.shoes);
    if (a) fill(b, cx - 1 - lw / 2 - a, feetY, lw + 1, 1, s.shoes);
  } else {
    const gap = Math.max(1, Math.floor((s.bodyW - lw * 2) / 2));
    const lx = cx - gap / 2 - lw;
    const rx = cx + gap / 2;
    const up1 = step === 1 ? 1 : 0;
    const up2 = step === 2 ? 1 : 0;
    if (crouch) {
      fill(b, lx - 2, legTop, lw, legH, s.pants);
      fill(b, rx + 2, legTop, lw, legH, s.pants);
      fill(b, lx - 1, feetY, lw, 1, s.shoes);
      fill(b, rx + 1, feetY, lw, 1, s.shoes);
    } else {
      fill(b, lx, legTop, lw, legH - up1, s.pants);
      fill(b, rx, legTop, lw, legH - up2, s.pants);
      fill(b, lx, feetY - up1, lw, 1, s.shoes);
      fill(b, rx, feetY - up2, lw, 1, s.shoes);
    }
  }

  if (ex.includes('sneakers')) {
    // zapatillas caras: suela de neón
    for (let x = 0; x < W; x++) if (b[feetY][x] === PAL[s.shoes]) px(b, x, feetY, x % 2 ? 'pink' : 'cyan');
  }

  // --- mochila (detrás del cuerpo) ---
  if (ex.includes('backpack') && dir !== 'down') {
    const bx = dir === 'side' ? cx - s.bodyW / 2 - 3 : cx - 4;
    blob(b, bx, bodyTop - 1, dir === 'side' ? 4 : 8, bodyH + 2, 'orange');
    fill(b, bx + 1, bodyTop + 1, dir === 'side' ? 2 : 6, 1, 'goldDark');
  }

  // --- torso ---
  const bx0 = cx - s.bodyW / 2;
  const tw = dir === 'side' ? Math.max(4, s.bodyW - 2) : s.bodyW;
  const tx = dir === 'side' ? cx - tw / 2 : bx0;
  blob(b, tx, bodyTop, tw, bodyH, s.shirt);
  if (s.key === 'oier' || s.key === 'daniel') {
    // barriga
    if (dir !== 'up') fill(b, tx + (dir === 'side' ? tw - 1 : 1), bodyTop + 1, dir === 'side' ? 2 : tw - 2, bodyH - 1, s.shirt);
  }
  if (ex.includes('baggy')) {
    // la chupa le queda grande: más ancha que el cuerpo
    blob(b, tx - 1, bodyTop, tw + 2, bodyH + 1, s.shirt);
    fill(b, tx - 1, bodyTop, 1, 1, 'brown');
  }
  if (dir === 'down') {
    if (ex.includes('chain')) {
      fill(b, cx - 2, bodyTop, 4, 1, 'gold');
      px(b, cx, bodyTop + 1, 'cream');
    }
    if (ex.includes('holes')) {
      px(b, tx, bodyTop + 2, 'night0');
      px(b, tx + tw - 1, bodyTop + 1, 'skin1');
    }
    if (ex.includes('vest')) {
      fill(b, tx + 1, bodyTop, 2, bodyH, s.accent === 'white' ? 'night0' : s.accent);
      fill(b, tx + tw - 3, bodyTop, 2, bodyH, s.accent === 'white' ? 'night0' : s.accent);
      fill(b, cx - 1, bodyTop, 2, bodyH, 'white');
    } else if (s.key === 'daniel') {
      // camiseta friki: un invasor pixelado
      fill(b, cx - 2, bodyTop + 1, 4, 1, s.accent);
      px(b, cx - 2, bodyTop + 2, s.accent);
      px(b, cx + 1, bodyTop + 2, s.accent);
      fill(b, cx - 1, bodyTop, 2, 1, s.accent);
    } else if (s.key === 'lukeng') {
      fill(b, cx - 1, bodyTop, 2, bodyH - 2, s.accent);
    } else if (s.key === 'detective') {
      for (let k = 0; k < 4; k++) px(b, tx + 1 + k * 2, bodyTop + 1 + (k % 2), s.accent);
    } else {
      fill(b, cx - 1, bodyTop, 2, Math.min(2, bodyH), s.accent);
    }
    if (ex.includes('tie')) fill(b, cx - 0.5, bodyTop + 1, 1, bodyH - 1, s.accent === 'white' ? 'red' : s.accent);
    if (ex.includes('bowtie')) {
      px(b, cx - 2, bodyTop, s.accent === 'white' ? 'red' : s.accent);
      px(b, cx + 1, bodyTop, s.accent === 'white' ? 'red' : s.accent);
    }
    if (ex.includes('backpack')) {
      px(b, tx + 1, bodyTop, 'orange');
      px(b, tx + tw - 2, bodyTop, 'orange');
    }
    if (ex.includes('skirt')) fill(b, tx - 1, bodyTop + bodyH - 1, tw + 2, 2, s.shirt);
    if (ex.includes('stripes')) {
      // chaqueta de diseño con franjas de neón
      px(b, tx, bodyTop + 1, 'cyan');
      px(b, tx + 1, bodyTop + 2, 'cyan');
      px(b, tx + tw - 1, bodyTop + 1, 'pink');
      px(b, tx + tw - 2, bodyTop + 2, 'pink');
    }
  }

  // --- brazos ---
  const armLen = s.key === 'lukeng' ? 11 : bodyH;
  const swing = step === 1 ? 1 : step === 2 ? -1 : 0;
  const jump = mode === 'special' && s.key === 'oier';
  if (dir === 'side') {
    const ax = cx - armW / 2 + swing;
    fill(b, ax, bodyTop + 1, armW, armLen - 1, s.shirt);
    px(b, ax, bodyTop + armLen - 1, s.skin);
  } else if (jump) {
    fill(b, bx0 - armW, bodyTop - 4, armW, 5, s.shirt);
    fill(b, bx0 + s.bodyW, bodyTop - 4, armW, 5, s.shirt);
    fill(b, bx0 - armW, bodyTop - 5, armW, 1, s.skin);
    fill(b, bx0 + s.bodyW, bodyTop - 5, armW, 1, s.skin);
  } else {
    fill(b, bx0 - armW, bodyTop + 1 + Math.max(0, swing), armW, armLen - 1, s.shirt);
    fill(b, bx0 + s.bodyW, bodyTop + 1 + Math.max(0, -swing), armW, armLen - 1, s.shirt);
    fill(b, bx0 - armW, bodyTop + armLen + Math.max(0, swing) - 1, armW, 1, s.skin);
    fill(b, bx0 + s.bodyW, bodyTop + armLen + Math.max(0, -swing) - 1, armW, 1, s.skin);
    if (ex.includes('armHang')) {
      // hombro salido: el brazo derecho cuelga, más largo y separado del cuerpo
      fill(b, bx0 + s.bodyW, bodyTop + 1, armW, armLen + 3, null as unknown as string);
      fill(b, bx0 + s.bodyW + 1, bodyTop + 2, armW, armLen + 2, s.shirt);
      fill(b, bx0 + s.bodyW + 1, bodyTop + armLen + 3, armW, 1, s.skin);
    }
    if (ex.includes('stripes')) {
      fill(b, bx0 - armW, bodyTop + 1 + Math.max(0, swing), armW, 1, 'cyan');
      fill(b, bx0 + s.bodyW, bodyTop + 1 + Math.max(0, -swing), armW, 1, 'pink');
    }
    if (ex.includes('food') && dir === 'down') {
      // bocadillo en la mano derecha
      fill(b, bx0 + s.bodyW + armW - 1, bodyTop + armLen - 3, 3, 3, 'goldDark');
      fill(b, bx0 + s.bodyW + armW - 1, bodyTop + armLen - 2, 3, 1, 'feltLight');
    }
  }

  // --- cabeza ---
  const hw = s.headW;
  const hx = cx - hw / 2;
  const round = s.key === 'oier' || s.key === 'daniel';
  blob(b, hx, headTop, hw, s.headH, s.skin);
  if (round) {
    fill(b, hx - 1, headTop + 2, hw + 2, s.headH - 4, s.skin);
  }
  const hi = s.hairHi ?? s.hairC;
  const eyeY = headTop + Math.floor(s.headH * 0.55);
  // pelo
  const hairRows = s.hair === 'bald' ? 0 : s.hair === 'fluffy' ? 4 : 3;
  if (dir === 'up') {
    if (s.hair === 'bald') {
      fill(b, hx, headTop + 3, 1, s.headH - 4, s.hairC);
      fill(b, hx + hw - 1, headTop + 3, 1, s.headH - 4, s.hairC);
    } else blob(b, hx - (round ? 1 : 0), headTop, hw + (round ? 2 : 0), s.headH - 1, s.hairC);
    if (s.hair === 'long') {
      if (ex.includes('longhair')) fill(b, hx + 1, headTop + 2, hw - 2, s.headH + 5, s.hairC);
      else fill(b, hx, headTop + 2, hw, s.headH + 2, s.hairC);
    }
    if (s.hair === 'bun') blob(b, cx - 2, headTop - 2, 4, 3, s.hairC);
    if (s.hair === 'quiff') blob(b, hx + 1, headTop - 2, hw - 2, 3, s.hairC);
  } else {
    if (s.hair === 'quiff') {
      // tupé alto y cuidado, con brillo
      blob(b, hx + 1, headTop - 3, hw - 2, 4, s.hairC);
      px(b, hx + 3, headTop - 3, hi);
      px(b, hx + 4, headTop - 2, hi);
      if (dir === 'side') blob(b, hx + hw - 5, headTop - 3, 5, 3, s.hairC);
    }
    if (s.hair !== 'bald') {
      blob(b, hx - (s.hair === 'fluffy' ? 1 : 0), headTop - (s.hair === 'fluffy' ? 1 : 0), hw + (s.hair === 'fluffy' ? 2 : 0), hairRows + 1, s.hairC);
      if (dir === 'side') fill(b, hx, headTop, 3, s.headH - 2, s.hairC);
      if (s.hair === 'long') {
        // melena: por debajo de los hombros si es 'longhair'
        const long = ex.includes('longhair');
        const lh = s.headH + (long ? 6 : 2);
        if (long) {
          // la melena cae por fuera de la cara, por debajo de los hombros
          fill(b, hx - 1, headTop + 2, 2, lh, s.hairC);
          if (dir === 'down') fill(b, hx + hw - 1, headTop + 2, 2, lh, s.hairC);
          if (dir === 'side') fill(b, hx - 1, headTop + 2, 4, lh, s.hairC);
        } else {
          fill(b, hx, headTop + 2, 2, lh, s.hairC);
          if (dir === 'down') fill(b, hx + hw - 2, headTop + 2, 2, lh, s.hairC);
        }
      }
      if (s.hair === 'mop') {
        px(b, hx + 2, headTop + hairRows, s.hairC);
        px(b, hx + 5, headTop + hairRows, s.hairC);
      }
      if (s.hair === 'bun') blob(b, cx - 2, headTop - 2, 4, 3, s.hairC);
      if (s.hair === 'fluffy') {
        // pelo rubio brillante: reflejos
        px(b, hx + 2, headTop, hi);
        px(b, hx + 3, headTop, hi);
        px(b, hx + 7, headTop + 1, hi);
        px(b, hx + 1, headTop + 2, hi);
      } else if (s.hairHi) px(b, hx + 2, headTop, hi);
    } else {
      fill(b, hx, headTop + 3, 1, 3, s.hairC);
      if (dir === 'down') fill(b, hx + hw - 1, headTop + 3, 1, 3, s.hairC);
      px(b, hx + 3, headTop + 1, 'white');
    }
    // ojos
    const blink = mode === 'idle';
    if (dir === 'down') {
      const e1 = cx - 3;
      const e2 = cx + 2;
      if (ex.includes('glasses')) {
        const shine = mode === 'special';
        for (const gx of [e1 - 1, e2 - 1]) {
          fill(b, gx, eyeY - 1, 3, 3, 'grey1');
          px(b, gx + 1, eyeY, shine ? 'white' : 'cyan');
          if (shine) px(b, gx, eyeY - 1, 'white');
        }
        px(b, cx, eyeY, 'grey1');
      } else if (ex.includes('shadesGold')) {
        // gafas de marca: montura dorada y cristales degradados
        fill(b, e1 - 1, eyeY, hw - 2, 1, 'gold');
        fill(b, e1, eyeY + 1, 2, 1, 'purple');
        fill(b, e2, eyeY + 1, 2, 1, 'purple');
        px(b, e1, eyeY + 1, 'pinkLight');
      } else if (ex.includes('shades')) {
        fill(b, e1 - 1, eyeY, hw - 2, 1, 'night0');
        fill(b, e1, eyeY + 1, 2, 1, 'night0');
        fill(b, e2, eyeY + 1, 2, 1, 'night0');
      } else {
        px(b, e1, eyeY, 'night0');
        px(b, e2, eyeY, 'night0');
        if (!blink) {
          px(b, e1, eyeY + 1, 'night0');
          px(b, e2, eyeY + 1, 'night0');
        }
      }
      if (round) {
        px(b, e1 - 1, eyeY + 2, 'pinkLight');
        px(b, e2 + 1, eyeY + 2, 'pinkLight');
        fill(b, cx - 1, eyeY + 3, 2, 1, s.key === 'oier' ? 'redDark' : 'skin2');
      }
      if (ex.includes('beard')) fill(b, hx + 1, eyeY + 2, hw - 2, s.headH - (eyeY - headTop) - 2, s.hairC);
      if (ex.includes('mustache')) {
        // bigotazo: lo primero que se ve. Al hablar (frame especial) se mueve; de serio, quieto y recto.
        const my = eyeY + 2;
        const mc = 'night0';
        if (ex.includes('mustacheFlat')) {
          fill(b, cx - 6, my + 1, 12, 2, mc);
        } else {
          const talk = mode === 'special' ? 1 : 0;
          const lift = mode === 'idle' ? -1 : 0;
          fill(b, cx - 5, my + talk, 10, 2, mc);
          fill(b, cx - 6, my + 1 + talk + lift, 1, 3, mc);
          fill(b, cx + 5, my + 1 + talk + lift, 1, 3, mc);
          px(b, cx - 3, my + talk, s.hairC);
          px(b, cx + 2, my + talk, s.hairC);
          if (talk) fill(b, cx - 1, my + 2 + talk, 2, 1, 'redDark');
        }
      }
      if (ex.includes('earpiece')) {
        // auricular con su cable rizado
        px(b, hx + hw, eyeY, 'grey1');
        px(b, hx + hw, eyeY + 1, 'white');
        px(b, hx + hw - 1, eyeY + 2, 'white');
      }
      if (ex.includes('earring')) px(b, hx - 1, eyeY + 1, 'gold');
    } else if (dir === 'side') {
      const e = hx + hw - 3;
      if (ex.includes('glasses')) {
        fill(b, e - 1, eyeY - 1, 3, 3, 'grey1');
        px(b, e, eyeY, mode === 'special' ? 'white' : 'cyan');
      } else if (ex.includes('shadesGold')) {
        fill(b, e - 1, eyeY, 4, 1, 'gold');
        fill(b, e - 1, eyeY + 1, 3, 1, 'purple');
      } else if (ex.includes('shades')) fill(b, e - 1, eyeY, 4, 2, 'night0');
      else {
        px(b, e, eyeY, 'night0');
        if (!blink) px(b, e, eyeY + 1, 'night0');
      }
      if (ex.includes('beard')) fill(b, e - 3, eyeY + 2, 4, 2, s.hairC);
      if (ex.includes('mustache')) {
        const talk = mode === 'special' && !ex.includes('mustacheFlat') ? 1 : 0;
        fill(b, e - 3, eyeY + 2 + talk, 6, 2, 'night0');
        if (!ex.includes('mustacheFlat')) fill(b, e + 3, eyeY + 2 + talk, 1, 2, 'night0');
      }
      if (ex.includes('earpiece')) {
        px(b, hx + 2, eyeY, 'grey1');
        px(b, hx + 2, eyeY + 1, 'white');
      }
    }
  }
  // orejas enormes (se mueven al hablar/emocionarse y hacen sombra en la cara)
  if (ex.includes('ears')) {
    const up = mode === 'special' || ex.includes('earsUp');
    const wig = mode === 'idle' ? 1 : 0;
    const ey = headTop + 1 + (up ? -2 : 0) + wig;
    const ear = (x: number, inner: number) => {
      blob(b, x, ey, 3, 5, s.skin);
      fill(b, inner, ey + 1, 1, 3, 'skin2');
    };
    if (dir === 'side') ear(hx, hx + 1);
    else {
      ear(hx - 3, hx - 2);
      ear(hx + hw, hx + hw + 1);
      // sombra de las orejas sobre la cara
      if (dir === 'down') {
        fill(b, hx, ey + 1, 1, 2, 'skin3');
        fill(b, hx + hw - 1, ey + 1, 1, 2, 'skin3');
      }
    }
  }
  if (s.hair === 'capback') {
    // gorra hacia atrás: visera hacia la nuca
    const hc = s.hat ?? 'red';
    fill(b, hx, headTop - 1, hw, 3, hc);
    fill(b, hx + 2, headTop - 1, hw - 4, 1, 'white');
    if (dir === 'up') fill(b, hx, headTop + 2, hw, 1, hc);
    else if (dir === 'side') fill(b, hx - 2, headTop + 1, 3, 1, hc);
  }
  // sombrero / gorra
  if (s.hair === 'hat' || s.hair === 'cap') {
    const hc = s.hat ?? 'night0';
    fill(b, hx, headTop - 2, hw, 3, hc);
    if (s.hair === 'hat') fill(b, hx - 2, headTop + 1, hw + 4, 1, hc);
    else if (dir !== 'up') fill(b, dir === 'side' ? hx + hw - 2 : hx, headTop + 1, dir === 'side' ? 4 : hw, 1, hc);
    fill(b, hx, headTop, hw, 1, s.hair === 'hat' ? 'pink' : 'gold');
  }

  if (jump) {
    // desplaza todo 5 px arriba
    const out = newBuf(W, s.h);
    for (let y = 0; y < s.h - 5; y++) out[y] = b[y + 5];
    return outlineBuf(out, PAL.night0);
  }
  return outlineBuf(b, PAL.night0);
}

export function blit(ctx: CanvasRenderingContext2D, b: Buf, ox: number, oy: number): void {
  for (let y = 0; y < b.length; y++)
    for (let x = 0; x < b[0].length; x++) {
      const c = b[y][x];
      if (c) {
        ctx.fillStyle = c;
        ctx.fillRect(ox + x, oy + y, 1, 1);
      }
    }
}

export const CHAR_FRAMES = 11;

export function generateCharacters(scene: Phaser.Scene): void {
  for (const s of CHARS) {
    const key = `char-${s.key}`;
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
    const tex = makeTexture(scene, key, 16 * CHAR_FRAMES, s.h, (ctx) => {
      frames.forEach(([d, st, m], i) => blit(ctx, drawChar(s, d, st, m), i * 16, 0));
    });
    frames.forEach((_, i) => tex.add(i, 0, i * 16, 0, 16, s.h));
  }
  generatePortraits(scene);
}

/** Crea las animaciones de un personaje (una vez por juego). */
export function ensureCharAnims(scene: Phaser.Scene, who: string): void {
  const key = `char-${who}`;
  const a = scene.anims;
  const mk = (name: string, frames: number[], rate: number, repeat = -1) => {
    const k = `${who}-${name}`;
    if (!a.exists(k)) a.create({ key: k, frames: frames.map((f) => ({ key, frame: f })), frameRate: rate, repeat });
  };
  mk('walk-down', [1, 0, 2, 0], 8);
  mk('walk-up', [4, 3, 5, 3], 8);
  mk('walk-side', [7, 6, 8, 6], 8);
  mk('idle', [0, 0, 0, 0, 0, 9, 0, 0, 0, 0, 0, 0, 9, 9], 4);
  mk('special', [10], 1, 0);
  if (who === 'oier') mk('cheer', [10, 0, 10, 0, 10, 0], 6, 0);
  if (who === 'gilliguayo') mk('talk', [10, 0, 10, 0, 10, 0, 10, 0], 7, 0);
  if (who === 'yamu') mk('nod', [0, 10, 0, 10, 0], 4, 0);
  if (who === 'daniel') mk('shine', [0, 0, 0, 0, 0, 0, 10, 0, 0, 9, 0, 0, 0, 0], 5);
  if (who.startsWith('ibonardo')) {
    mk('ears', [0, 9, 0, 10, 0, 9], 8, 0);
    mk('excited', [10, 0, 10, 0, 10, 0, 10, 0], 8, 0);
  }
}

// ------------------------------------------------------------------
// Retratos 32x32 para el cuadro de diálogo
// ------------------------------------------------------------------

interface PortraitSpec {
  bg: [PalName, PalName];
  faceW: number;
  faceH: number;
}

const PORTRAIT_SHAPES: Record<string, PortraitSpec> = {
  lukeng: { bg: ['night2', 'teal'], faceW: 12, faceH: 19 },
  oier: { bg: ['redDark', 'orange'], faceW: 20, faceH: 17 },
  daniel: { bg: ['feltDark', 'teal'], faceW: 19, faceH: 16 },
  ibonardo: { bg: ['purple', 'pinkDark'], faceW: 12, faceH: 15 },
  ibonardo_ok: { bg: ['teal', 'cyanDark'], faceW: 12, faceH: 15 },
  gilliguayo: { bg: ['blue', 'cyanDark'], faceW: 15, faceH: 17 },
  gilliguayo_serio: { bg: ['night0', 'redDark'], faceW: 15, faceH: 17 },
  yamu: { bg: ['pinkDark', 'cyanDark'], faceW: 14, faceH: 17 },
};

export function ellipse(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, c: PalName | string): void {
  for (let y = -ry; y <= ry; y++)
    for (let x = -rx; x <= rx; x++) if ((x * x) / (rx * rx) + (y * y) / (ry * ry) <= 1.05) dot(ctx, cx + x, cy + y, c);
}

/** Variante "hablando" del retrato (bigote que se mueve). */
let TALK = false;

function drawPortrait(ctx: CanvasRenderingContext2D, s: CharSpec, ox: number): void {
  const shape = PORTRAIT_SHAPES[s.key] ?? { bg: ['night2', 'purple'] as [PalName, PalName], faceW: 15, faceH: 17 };
  dither(ctx, ox, 0, 32, 32, shape.bg[0], shape.bg[1], 0.25);
  const ex = s.extras ?? [];
  const cx = ox + 16;
  const rx = Math.floor(shape.faceW / 2);
  const ry = Math.floor(shape.faceH / 2);
  const cy = s.key === 'lukeng' ? 13 : 15;
  // hombros
  ellipse(ctx, cx, 34, s.key === 'lukeng' ? 9 : s.key === 'oier' ? 16 : 14, 8, s.shirt);
  rect(ctx, cx - 2, 26, 4, 4, s.skin);
  if (ex.includes('vest')) {
    rect(ctx, cx - 6, 28, 3, 4, 'night0');
    rect(ctx, cx + 3, 28, 3, 4, 'night0');
  }
  if (ex.includes('bowtie')) {
    rect(ctx, cx - 3, 28, 2, 2, s.accent === 'white' ? 'red' : s.accent);
    rect(ctx, cx + 1, 28, 2, 2, s.accent === 'white' ? 'red' : s.accent);
    dot(ctx, cx, 28, 'night0');
  } else if (ex.includes('tie')) {
    rect(ctx, cx - 1, 28, 2, 4, s.accent);
  } else rect(ctx, cx - 2, 29, 4, 3, s.accent);
  if (ex.includes('backpack')) {
    rect(ctx, cx - 11, 26, 2, 6, 'orange');
    rect(ctx, cx + 9, 26, 2, 6, 'orange');
  }
  if (s.key === 'daniel') {
    // invasor en la camiseta
    rect(ctx, cx - 2, 29, 4, 1, 'feltLight');
    dot(ctx, cx - 3, 30, 'feltLight');
    dot(ctx, cx + 2, 30, 'feltLight');
  }
  // orejas enormes del retrato (detrás de la cara)
  if (ex.includes('ears')) {
    const up = ex.includes('earsUp') ? -3 : 0;
    ellipse(ctx, cx - rx - 4, 13 + up, 4, 6, s.skin);
    ellipse(ctx, cx + rx + 4, 13 + up, 4, 6, s.skin);
    ellipse(ctx, cx - rx - 4, 13 + up, 2, 4, 'skin2');
    ellipse(ctx, cx + rx + 4, 13 + up, 2, 4, 'skin2');
  }
  if (ex.includes('chain')) {
    for (let k = -5; k <= 5; k++) dot(ctx, cx + k, 28 + Math.round(Math.abs(k) / 3), 'gold');
    rect(ctx, cx - 1, 30, 3, 2, 'gold');
  }
  if (ex.includes('holes')) {
    dot(ctx, cx - 9, 30, 'night0');
    dot(ctx, cx + 8, 29, 'skin1');
  }
  // pelo de fondo (largo; con 'longhair', melena que cae por encima de los hombros)
  if (s.hair === 'long') {
    const long = ex.includes('longhair');
    if (long) {
      // melena por debajo de los hombros: dos cortinas a los lados de la cara
      const hl = s.hairHi ?? s.hairC;
      ellipse(ctx, cx, cy - 2, rx + 4, ry, s.hairC);
      rect(ctx, cx - rx - 5, cy - 3, 6, 34 - cy, s.hairC);
      rect(ctx, cx + rx - 1, cy - 3, 6, 34 - cy, s.hairC);
      for (let y = cy; y < 31; y += 3) {
        dot(ctx, cx - rx - 3, y, hl);
        dot(ctx, cx + rx + 2, y + 1, hl);
      }
    } else {
      ellipse(ctx, cx, cy + 2, rx + 3, ry + 3, s.hairC);
      rect(ctx, cx - rx - 3, cy, rx * 2 + 6, 14, s.hairC);
    }
  }
  // cara
  ellipse(ctx, cx, cy, rx, ry, s.skin);
  // sombra lateral
  for (let y = -ry + 3; y < ry - 1; y++) dot(ctx, cx + rx - 1, cy + y, s.skin === 'skin1' ? 'skin2' : 'skin3');
  // orejas
  rect(ctx, cx - rx - 1, cy, 2, 3, s.skin);
  rect(ctx, cx + rx, cy, 2, 3, s.skin);
  // pelo
  const hi = s.hairHi ?? s.hairC;
  switch (s.hair) {
    case 'bald':
      rect(ctx, cx - rx - 1, cy - 3, 3, 5, s.hairC);
      rect(ctx, cx + rx - 1, cy - 3, 3, 5, s.hairC);
      rect(ctx, cx - 3, cy - ry + 2, 3, 1, 'white');
      break;
    case 'fluffy':
      for (let k = -rx - 2; k <= rx + 2; k += 3) ellipse(ctx, cx + k, cy - ry + 1, 3, 3, s.hairC);
      ellipse(ctx, cx, cy - ry, rx, 3, s.hairC);
      for (const [x, y] of [[-5, -ry - 1], [-4, -ry - 1], [3, -ry], [6, -ry + 1], [-8, -ry + 2], [0, -ry - 2]]) dot(ctx, cx + x, cy + y, hi);
      rect(ctx, cx - 6, cy - ry - 2, 3, 1, 'white');
      break;
    case 'capback': {
      const hc = s.hat ?? 'red';
      ellipse(ctx, cx, cy - ry + 2, rx + 1, 4, hc);
      rect(ctx, cx - rx, cy - ry + 3, rx * 2, 2, hc);
      rect(ctx, cx - 2, cy - ry - 1, 4, 1, 'white');
      break;
    }
    case 'hat':
    case 'cap': {
      const hc = s.hat ?? 'night0';
      rect(ctx, cx - rx, cy - ry - 4, rx * 2, 7, hc);
      rect(ctx, cx - rx - 4, cy - ry + 2, rx * 2 + 8, 2, hc);
      rect(ctx, cx - rx, cy - ry, rx * 2, 1, s.hair === 'hat' ? 'pink' : 'gold');
      break;
    }
    case 'bun':
      ellipse(ctx, cx, cy - ry + 2, rx + 1, 4, s.hairC);
      ellipse(ctx, cx, cy - ry - 3, 4, 3, s.hairC);
      dot(ctx, cx - 2, cy - ry - 4, hi);
      break;
    case 'quiff':
      // tupé alto, peinado hacia atrás y con brillo
      ellipse(ctx, cx, cy - ry + 2, rx + 1, 4, s.hairC);
      ellipse(ctx, cx + 1, cy - ry - 1, rx, 4, s.hairC);
      ellipse(ctx, cx + 3, cy - ry - 3, rx - 3, 2, s.hairC);
      for (const [x, y] of [[-3, -ry - 2], [-1, -ry - 3], [1, -ry - 4], [4, -ry - 4]]) dot(ctx, cx + x, cy + y, hi);
      rect(ctx, cx - rx - 1, cy - ry + 2, 2, 5, s.hairC);
      rect(ctx, cx + rx, cy - ry + 2, 2, 5, s.hairC);
      break;
    case 'slick':
      ellipse(ctx, cx, cy - ry + 2, rx + 1, 4, s.hairC);
      for (let k = -rx + 1; k < rx; k += 3) dot(ctx, cx + k, cy - ry + 1, hi);
      break;
    default:
      ellipse(ctx, cx, cy - ry + 2, rx + 1, 4, s.hairC);
      rect(ctx, cx - rx - 1, cy - ry + 2, 3, 5, s.hairC);
      if (s.hair === 'mop') rect(ctx, cx - 4, cy - ry + 4, 6, 2, s.hairC);
      dot(ctx, cx - 3, cy - ry, hi);
      dot(ctx, cx + 2, cy - ry + 1, hi);
  }
  // ojos
  const ey = cy + 1;
  const e1 = cx - Math.max(3, Math.floor(rx / 2));
  const e2 = cx + Math.max(2, Math.floor(rx / 2) - 1);
  if (ex.includes('glasses')) {
    for (const gx of [e1 - 2, e2 - 2]) {
      ellipse(ctx, gx + 2, ey, 3, 3, 'grey1');
      ellipse(ctx, gx + 2, ey, 2, 2, 'cyan');
      dot(ctx, gx + 2, ey, 'night0');
      rect(ctx, gx + 1, ey - 2, 2, 1, 'white');
    }
    rect(ctx, e1 + 1, ey - 1, e2 - e1 - 1, 1, 'grey1');
  } else if (ex.includes('shades')) {
    rect(ctx, e1 - 2, ey - 1, e2 - e1 + 5, 3, 'night0');
    dot(ctx, e1 - 1, ey - 1, 'pink');
  } else if (ex.includes('shadesGold')) {
    // gafas de marca: montura dorada y cristales degradados
    rect(ctx, e1 - 2, ey - 2, e2 - e1 + 6, 1, 'gold');
    rect(ctx, e1 - 2, ey - 1, 5, 3, 'purple');
    rect(ctx, e2 - 1, ey - 1, 5, 3, 'purple');
    rect(ctx, e1 - 2, ey + 1, 5, 1, 'pinkDark');
    rect(ctx, e2 - 1, ey + 1, 5, 1, 'pinkDark');
    dot(ctx, e1 - 1, ey - 1, 'pinkLight');
    dot(ctx, e2, ey - 1, 'pinkLight');
    dot(ctx, e1 + 3, ey - 1, 'gold');
  } else if (s.key === 'yamu') {
    // ojos entornados: siempre tranquilo
    rect(ctx, e1, ey, 2, 2, 'white');
    rect(ctx, e2, ey, 2, 2, 'white');
    rect(ctx, e1 + 1, ey + 1, 1, 1, 'night0');
    rect(ctx, e2 + 1, ey + 1, 1, 1, 'night0');
    rect(ctx, e1 - 1, ey - 1, 4, 1, s.skin === 'skin1' ? 'skin2' : 'skin3');
    rect(ctx, e2 - 1, ey - 1, 4, 1, s.skin === 'skin1' ? 'skin2' : 'skin3');
  } else if (s.key === 'gilliguayo_serio') {
    // cejas fruncidas y mirada fija
    rect(ctx, e1, ey - 1, 2, 3, 'white');
    rect(ctx, e2, ey - 1, 2, 3, 'white');
    rect(ctx, e1 + 1, ey, 1, 2, 'night0');
    rect(ctx, e2, ey, 1, 2, 'night0');
    rect(ctx, e1 - 1, ey - 3, 2, 1, s.hairC);
    rect(ctx, e1 + 1, ey - 2, 2, 1, s.hairC);
    rect(ctx, e2 - 1, ey - 2, 2, 1, s.hairC);
    rect(ctx, e2 + 1, ey - 3, 2, 1, s.hairC);
  } else {
    rect(ctx, e1, ey - 1, 2, 3, 'white');
    rect(ctx, e2, ey - 1, 2, 3, 'white');
    rect(ctx, e1 + 1, ey, 1, 2, 'night0');
    rect(ctx, e2 + 1, ey, 1, 2, 'night0');
    rect(ctx, e1, ey - 3, 3, 1, s.hair === 'bald' ? 'grey1' : s.hairC);
    rect(ctx, e2, ey - 3, 3, 1, s.hair === 'bald' ? 'grey1' : s.hairC);
  }
  // nariz y boca
  dot(ctx, cx, ey + 3, s.skin === 'skin1' ? 'skin2' : 'skin3');
  if (s.key === 'oier') {
    rect(ctx, cx - 3, ey + 5, 6, 2, 'redDark');
    rect(ctx, cx - 2, ey + 5, 4, 1, 'white');
    dot(ctx, cx - rx + 2, ey + 3, 'pinkLight');
    dot(ctx, cx + rx - 2, ey + 3, 'pinkLight');
  } else if (s.key === 'ibonardo') {
    // sonrisa de chulito, de medio lado
    rect(ctx, cx - 1, ey + 5, 4, 1, 'redDark');
    dot(ctx, cx + 3, ey + 4, 'redDark');
  } else if (s.key === 'ibonardo_ok') {
    rect(ctx, cx - 3, ey + 4, 6, 2, 'redDark');
    rect(ctx, cx - 2, ey + 4, 4, 1, 'white');
  } else if (s.key === 'gilliguayo') {
    // sonrisa de charlatán (debajo del bigote); hablando, la boca se abre
    if (TALK) rect(ctx, cx - 2, ey + 6, 4, 3, 'redDark');
    else rect(ctx, cx - 2, ey + 8, 4, 1, 'redDark');
  } else if (s.key === 'gilliguayo_serio') {
    rect(ctx, cx - 2, ey + 8, 4, 1, 'night0');
  } else if (s.key === 'yamu') {
    // media sonrisa tranquila
    rect(ctx, cx - 2, ey + 5, 4, 1, 'skin3');
    dot(ctx, cx + 2, ey + 4, 'skin3');
  } else if (s.key === 'lukeng') {
    rect(ctx, cx - 1, ey + 6, 3, 1, 'skin3');
    dot(ctx, cx + 2, ey + 5, 'skin3');
  } else {
    rect(ctx, cx - 2, ey + 5, 4, 1, s.key === 'txomin' ? 'redDark' : 'skin3');
  }
  if (ex.includes('beard')) {
    ellipse(ctx, cx, cy + ry - 2, rx - 1, 4, s.hairC);
    rect(ctx, cx - 2, ey + 4, 4, 1, 'night0');
  }
  if (ex.includes('mustache')) {
    const hl = s.hairC;
    const mc = 'night0';
    if (ex.includes('mustacheFlat')) {
      // serio: bigote quieto y recto
      rect(ctx, cx - 9, ey + 4, 18, 3, mc);
      for (const k of [-7, -3, 1, 5]) dot(ctx, cx + k, ey + 4, hl);
    } else {
      // bigotazo poblado con las puntas caídas; al hablar sube y baja
      const m = ey + 4 - (TALK ? 1 : 0);
      ellipse(ctx, cx - 4, m, 5, 2, mc);
      ellipse(ctx, cx + 4, m, 5, 2, mc);
      rect(ctx, cx - 10, m + 1, 3, 4, mc);
      rect(ctx, cx + 7, m + 1, 3, 4, mc);
      dot(ctx, cx - 10, m + 5, mc);
      dot(ctx, cx + 9, m + 5, mc);
      for (const k of [-7, -4, -1, 2, 5]) dot(ctx, cx + k, m - 1, hl);
    }
  }
  if (ex.includes('earpiece')) {
    // auricular y cable rizado hasta el cuello
    dot(ctx, cx + rx + 1, cy + 1, 'white');
    for (let y = cy + 2; y < 30; y++) dot(ctx, cx + rx + 1 + ((y >> 1) % 2), y, 'grey1');
  }
  if (ex.includes('earring')) dot(ctx, cx - rx - 1, cy + 3, 'gold');
  if (ex.includes('stripes')) {
    // chaqueta de diseño: solapas con franjas de neón
    rect(ctx, cx - 8, 27, 2, 5, 'cyan');
    rect(ctx, cx + 6, 27, 2, 5, 'pink');
    rect(ctx, cx - 11, 29, 2, 3, 'pink');
    rect(ctx, cx + 9, 29, 2, 3, 'cyan');
  }
  if (s.key === 'txomin') {
    rect(ctx, cx - 4, ey + 4, 3, 1, s.hairC);
    rect(ctx, cx + 1, ey + 4, 3, 1, s.hairC);
  }
  if (s.key === 'oier') {
    // bocadillo
    rect(ctx, ox + 24, 22, 7, 5, 'goldDark');
    rect(ctx, ox + 24, 24, 7, 1, 'feltLight');
    rect(ctx, ox + 24, 25, 7, 1, 'red');
    rect(ctx, ox + 23, 27, 3, 4, s.skin);
  }
  // marco
  rect(ctx, ox, 0, 32, 1, 'night0');
  rect(ctx, ox, 31, 32, 1, 'night0');
  rect(ctx, ox, 0, 1, 32, 'night0');
  rect(ctx, ox + 31, 0, 1, 32, 'night0');
}

export function generatePortraits(scene: Phaser.Scene): void {
  for (const s of CHARS) {
    makeTexture(scene, `portrait-${s.key}`, 32, 32, (ctx) => drawPortrait(ctx, s, 0));
    if (s.extras?.includes('mustache') && !s.extras.includes('mustacheFlat')) {
      TALK = true;
      makeTexture(scene, `portrait-${s.key}-talk`, 32, 32, (ctx) => drawPortrait(ctx, s, 0));
      TALK = false;
    }
  }
  // "Txomin" en sombra (antes de revelarse)
  makeTexture(scene, 'portrait-shadow', 32, 32, (ctx) => {
    dither(ctx, 0, 0, 32, 32, 'night0', 'night1', 0.4);
    ellipse(ctx, 16, 15, 7, 8, 'black');
    ellipse(ctx, 16, 34, 13, 8, 'black');
    rect(ctx, 12, 15, 2, 1, 'red');
    rect(ctx, 18, 15, 2, 1, 'red');
  });
}
