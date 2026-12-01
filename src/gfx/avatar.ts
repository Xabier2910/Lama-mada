import Phaser from 'phaser';
import { makeTexture, dither, rect, dot } from './pixel';
import { PAL, type PalName } from './palette';
import { makePortraitTexture, type Look, type HairStyle } from './portraitHD';
import { newBuf, fill, px, blob, outlineBuf, blit, ellipse, CHAR_FRAMES, type Buf } from './characters';
import {
  cosmetic,
  SKINS,
  HAIR_COLORS,
  OUTFIT_COLORS,
  type Appearance,
  type CosmeticItem,
} from '../core/appearance';

/**
 * Render del personaje del jugador por capas, a partir de su Appearance.
 * Orden de capas: pelo de detrás · piernas · torso (ropa) · brazos · cuello (cadena) · cabeza y orejas ·
 * ojos y cejas · vello · pelo de delante · accesorio de cabeza.
 * Frames (16x22, igual que el resto de personajes): 0-2 abajo, 3-5 arriba, 6-8 lado, 9 idle, 10 contento.
 */
export const AVATAR_H = 22;

type Dir = 'down' | 'up' | 'side';

interface Resolved {
  skin: PalName;
  skinShade: PalName;
  hair: PalName;
  hairHi: PalName;
  hairStyle: string;
  facial: string;
  outfit: CosmeticItem;
  top: PalName;
  pants: PalName;
  shoes: PalName;
  acc: string;
  accColor: PalName;
}

function resolve(a: Appearance): Resolved {
  const color = OUTFIT_COLORS[a.outfitColor][0];
  const param = (it: CosmeticItem | undefined, key: string, def: PalName): PalName => {
    const v = it?.params?.[key];
    if (!v) return def;
    return (v === '$color' ? color : v) as PalName;
  };
  const outfit = cosmetic(a.slots.outfit) ?? cosmetic('outfit_tee')!;
  const acc = cosmetic(a.slots.accessory);
  return {
    skin: SKINS[a.skin][0],
    skinShade: SKINS[a.skin][1],
    hair: HAIR_COLORS[a.hairColor][0],
    hairHi: HAIR_COLORS[a.hairColor][1],
    hairStyle: cosmetic(a.slots.hair)?.render ?? 'mullet',
    facial: cosmetic(a.slots.facial)?.render ?? 'none',
    outfit,
    top: param(outfit, 'top', color),
    pants: param(outfit, 'pants', 'blue'),
    shoes: param(outfit, 'shoes', 'white'),
    acc: acc?.render ?? 'none',
    accColor: param(acc, 'color', 'night0'),
  };
}

function dims(a: Appearance) {
  const legH = { short: 2, normal: 3, tall: 5 }[a.height];
  const bodyH = { short: 3, normal: 4, tall: 5 }[a.height];
  const bodyW = { thin: 6, normal: 8, strong: 10, fat: 10 }[a.build];
  const armW = a.build === 'thin' ? 1 : 2;
  const legW = a.build === 'thin' ? 2 : 3;
  return { legH, bodyH, bodyW, armW, legW, headW: 10, headH: 8 };
}

function drawAvatar(a: Appearance, dir: Dir, step: number, mode: 'normal' | 'idle' | 'special'): Buf {
  const r = resolve(a);
  const D = dims(a);
  const W = 16;
  const H = AVATAR_H;
  const b = newBuf(W, H);
  const cx = 8;
  const breathe = mode === 'idle' ? 1 : 0;
  const feetY = H - 1;
  const legTop = feetY - D.legH + 1;
  const bodyTop = legTop - D.bodyH + breathe;
  const headTop = bodyTop - D.headH;
  const hw = D.headW;
  const hx = cx - hw / 2;
  const eyeY = headTop + 4;
  const style = r.hairStyle;

  // 1 · pelo de detrás
  if (style === 'coleta' && dir !== 'down') {
    const tx = dir === 'side' ? hx - 1 : cx - 1;
    fill(b, tx, headTop + 3, 2, 6, r.hair);
  }
  if (style === 'melena' || style === 'mullet') {
    const len = style === 'melena' ? 7 : 5;
    if (dir === 'up') fill(b, hx, headTop + 2, hw, len + 2, r.hair);
    else if (dir === 'side') fill(b, hx, headTop + 2, 3, len, r.hair);
    else {
      fill(b, hx - (style === 'melena' ? 1 : 0), headTop + 3, 2, len, r.hair);
      fill(b, hx + hw - (style === 'melena' ? 1 : 2), headTop + 3, 2, len, r.hair);
    }
  }

  // 2 · piernas y zapatos
  const lw = D.legW;
  if (dir === 'side') {
    const s = step === 1 ? -2 : step === 2 ? 2 : 0;
    fill(b, cx - 1 - lw / 2 + s, legTop, lw, D.legH, r.pants);
    fill(b, cx - 1 - lw / 2 - s, legTop, lw, D.legH, r.pants);
    fill(b, cx - 1 - lw / 2 + s, feetY, lw + 1, 1, r.shoes);
    if (s) fill(b, cx - 1 - lw / 2 - s, feetY, lw + 1, 1, r.shoes);
  } else {
    const gap = Math.max(1, Math.floor((D.bodyW - lw * 2) / 2));
    const lx = cx - gap / 2 - lw;
    const rx = cx + gap / 2;
    const up1 = step === 1 ? 1 : 0;
    const up2 = step === 2 ? 1 : 0;
    fill(b, lx, legTop, lw, D.legH - up1, r.pants);
    fill(b, rx, legTop, lw, D.legH - up2, r.pants);
    fill(b, lx, feetY - up1, lw, 1, r.shoes);
    fill(b, rx, feetY - up2, lw, 1, r.shoes);
    if (r.outfit.render === 'tracksuit') {
      px(b, lx, legTop, 'white');
      px(b, rx + lw - 1, legTop, 'white');
    }
  }

  // 3 · torso (ropa)
  const tw = dir === 'side' ? Math.max(4, D.bodyW - 2) : D.bodyW;
  const tx = cx - tw / 2;
  blob(b, tx, bodyTop, tw, D.bodyH, r.top);
  if (a.build === 'fat' && dir !== 'up') fill(b, dir === 'side' ? tx + tw - 1 : tx + 1, bodyTop + 1, dir === 'side' ? 2 : tw - 2, D.bodyH, r.top);
  if (dir === 'down') {
    switch (r.outfit.render) {
      case 'tee':
        fill(b, cx - 1, bodyTop, 2, 1, r.skin);
        break;
      case 'tracksuit':
        fill(b, cx - 0.5, bodyTop, 1, D.bodyH, 'white');
        break;
      case 'hawaiian':
        for (let k = 0; k < 4; k++) px(b, tx + 1 + ((k * 3) % (tw - 1)), bodyTop + 1 + (k % 2), k % 2 ? 'cream' : 'felt');
        fill(b, cx - 1, bodyTop, 2, 1, r.skin);
        break;
      case 'blazer':
        fill(b, cx - 1, bodyTop, 2, D.bodyH, 'white');
        fill(b, cx - 0.5, bodyTop + 1, 1, D.bodyH - 1, 'red');
        break;
      case 'jacket':
        fill(b, cx - 1, bodyTop, 2, D.bodyH, 'white');
        px(b, tx, bodyTop + 1, 'grey2');
        px(b, tx + tw - 1, bodyTop + 1, 'grey2');
        break;
    }
  }

  // 4 · brazos
  const armLen = D.bodyH;
  const swing = step === 1 ? 1 : step === 2 ? -1 : 0;
  const shortSleeve = r.outfit.render === 'tee' || r.outfit.render === 'hawaiian';
  const arm = (x: number, y: number, len: number) => {
    fill(b, x, y, D.armW, len - 1, shortSleeve ? r.skin : r.top);
    if (shortSleeve) fill(b, x, y, D.armW, 1, r.top);
    fill(b, x, y + len - 1, D.armW, 1, r.skin);
  };
  if (mode === 'special' && dir === 'down') {
    // brazos arriba, contento
    fill(b, tx - D.armW, bodyTop - 4, D.armW, 5, r.top);
    fill(b, tx + tw, bodyTop - 4, D.armW, 5, r.top);
    fill(b, tx - D.armW, bodyTop - 5, D.armW, 1, r.skin);
    fill(b, tx + tw, bodyTop - 5, D.armW, 1, r.skin);
  } else if (dir === 'side') arm(cx - D.armW / 2 + swing, bodyTop + 1, armLen);
  else {
    arm(cx - D.bodyW / 2 - D.armW, bodyTop + 1 + Math.max(0, swing), armLen);
    arm(cx + D.bodyW / 2, bodyTop + 1 + Math.max(0, -swing), armLen);
  }

  // 5 · cadena
  if (r.acc === 'chain' && dir === 'down') {
    fill(b, cx - 2, bodyTop, 4, 1, r.accColor);
    px(b, cx, bodyTop + 1, 'cream');
  }

  // 6 · cabeza y orejas
  blob(b, hx, headTop, hw, D.headH, r.skin);
  if (a.build === 'fat') fill(b, hx - 1, headTop + 2, hw + 2, D.headH - 4, r.skin);
  if (a.ears === 1) {
    const ear = (x: number) => {
      blob(b, x, eyeY - 3, 3, 5, r.skin);
      fill(b, x + 1, eyeY - 2, 1, 3, r.skinShade);
    };
    if (dir === 'side') ear(hx);
    else {
      ear(hx - 3);
      ear(hx + hw);
    }
  } else if (a.ears === 0 && dir !== 'up') {
    px(b, hx - 1, eyeY, r.skin);
    if (dir === 'down') px(b, hx + hw, eyeY, r.skin);
  }

  // 7 · ojos y cejas
  const blink = mode === 'idle';
  const eye = (x: number) => {
    switch (a.eyes) {
      case 1:
        fill(b, x, eyeY - 1, 2, 2, 'white');
        px(b, x + 1, eyeY, 'night0');
        break;
      case 2:
        fill(b, x, eyeY, 2, 1, 'night0');
        break;
      case 3:
        px(b, x, eyeY, 'night0');
        px(b, x + 1, eyeY - 1, 'night0');
        break;
      default:
        px(b, x, eyeY, 'night0');
        if (!blink) px(b, x, eyeY + 1, 'night0');
    }
  };
  const brow = (x: number, mirror: boolean) => {
    if (a.brows === 3) return;
    const c = r.hair === 'grey1' ? 'grey2' : r.hair;
    if (a.brows === 1) fill(b, x, eyeY - 2, 2, 1, c);
    else if (a.brows === 2) {
      px(b, mirror ? x + 1 : x, eyeY - 2, c);
      px(b, mirror ? x : x + 1, eyeY - 1 - (a.eyes === 1 ? 1 : 0), c);
    } else px(b, x, eyeY - 2, c);
  };
  if (dir === 'down') {
    eye(cx - 3);
    eye(cx + 2);
    brow(cx - 3, false);
    brow(cx + 2, true);
  } else if (dir === 'side') {
    eye(hx + hw - 3);
    brow(hx + hw - 3, false);
  }

  // 8 · vello facial
  if (dir !== 'up') {
    const mx = dir === 'side' ? hx + hw - 4 : cx - 2;
    if (r.facial === 'bigote') fill(b, mx, eyeY + 2, 4, 1, r.hair);
    if (r.facial === 'barba') {
      fill(b, dir === 'side' ? hx + 3 : hx + 1, eyeY + 2, dir === 'side' ? 6 : hw - 2, headTop + D.headH - eyeY - 2, r.hair);
      fill(b, mx + 1, eyeY + 3, 2, 1, r.skinShade);
    }
    if (r.facial === 'perilla') fill(b, mx + 1, headTop + D.headH - 2, 2, 2, r.hair);
  }

  // 9 · pelo de delante
  const H_ = r.hair;
  const hi = r.hairHi;
  switch (style) {
    case 'mullet':
    case 'melena':
    case 'coleta':
      if (dir === 'up') blob(b, hx, headTop, hw, D.headH - 1, H_);
      else {
        blob(b, hx, headTop - 1, hw, 4, H_);
        if (dir === 'side') fill(b, hx, headTop, 4, D.headH - 3, H_);
        px(b, hx + 2, headTop - 1, hi);
        if (style === 'coleta' && dir === 'down') fill(b, hx + hw, headTop + 1, 2, 2, H_);
      }
      break;
    case 'tupe':
      if (dir === 'up') blob(b, hx, headTop - 1, hw, D.headH - 1, H_);
      else {
        blob(b, hx, headTop - 1, hw, 3, H_);
        blob(b, dir === 'side' ? hx + 4 : hx + 1, headTop - 4, dir === 'side' ? 7 : hw - 2, 4, H_);
        px(b, dir === 'side' ? hx + 6 : hx + 3, headTop - 3, hi);
        if (dir === 'side') fill(b, hx, headTop, 3, 4, H_);
      }
      break;
    case 'rizos': {
      const rw = hw + 2;
      blob(b, hx - 1, headTop - 3, rw, dir === 'up' ? D.headH + 2 : 6, H_);
      if (dir === 'down') {
        fill(b, hx - 1, headTop + 2, 2, 4, H_);
        fill(b, hx + hw - 1, headTop + 2, 2, 4, H_);
      }
      for (let k = 0; k < 4; k++) px(b, hx + k * 3, headTop - 2 + (k % 2), hi);
      break;
    }
    case 'cresta':
      if (dir === 'side') fill(b, hx + 1, headTop - 3, hw - 2, 3, H_);
      else fill(b, cx - 1, headTop - 4, 2, dir === 'up' ? D.headH + 1 : 6, H_);
      px(b, cx - 1, headTop - 4, hi);
      break;
    case 'rapado':
      fill(b, hx + 1, headTop, hw - 2, 1, H_);
      if (dir === 'up') fill(b, hx + 1, headTop, hw - 2, D.headH - 3, H_);
      else if (dir === 'side') fill(b, hx, headTop, 3, 4, H_);
      for (let k = 0; k < 3; k++) px(b, hx + 2 + k * 3, headTop + 1, H_);
      break;
    case 'calvo':
      if (dir !== 'up') px(b, hx + 3, headTop + 1, 'white');
      break;
  }

  // 10 · accesorio de cabeza
  if (r.acc === 'shades' && dir !== 'up') {
    if (dir === 'down') {
      fill(b, cx - 4, eyeY, hw - 2, 1, r.accColor);
      fill(b, cx - 3, eyeY + 1, 2, 1, r.accColor);
      fill(b, cx + 2, eyeY + 1, 2, 1, r.accColor);
    } else fill(b, hx + hw - 4, eyeY, 4, 2, r.accColor);
  }
  if (r.acc === 'cap') {
    fill(b, hx, headTop - 2, hw, 3, r.accColor);
    fill(b, hx + 2, headTop - 2, hw - 4, 1, 'white');
    if (dir === 'down') fill(b, hx, headTop + 1, hw, 1, r.accColor);
    else if (dir === 'side') fill(b, hx + hw - 2, headTop + 1, 4, 1, r.accColor);
  }
  return outlineBuf(b, PAL.night0);
}

/** Crea (o recrea) las texturas del jugador: 'char-player' y 'portrait-player'. */
export function generateAvatar(scene: Phaser.Scene, a: Appearance, key = 'player'): void {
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
  // las animaciones guardan referencias a los frames: se borran para recrearlas con la textura nueva
  for (const anim of ['walk-down', 'walk-up', 'walk-side', 'idle', 'special']) scene.anims.remove(`${key}-${anim}`);
  const tex = makeTexture(scene, `char-${key}`, 16 * CHAR_FRAMES, AVATAR_H, (ctx) => {
    frames.forEach(([d, st, m], i) => blit(ctx, drawAvatar(a, d, st, m), i * 16, 0));
  });
  frames.forEach((_, i) => tex.add(i, 0, i * 16, 0, 16, AVATAR_H));
  makePortraitTexture(scene, `portrait-${key}`, avatarLook(a));
}

/** Retrato 32x32 del jugador con todos los rasgos de la cara. */
/** Rasgos del retrato HD del jugador a partir de lo elegido en el creador. */
export function avatarLook(a: Appearance): Look {
  const r = resolve(a);
  const style: Record<string, HairStyle> = {
    mullet: 'mullet', tupe: 'quiff', rizos: 'curls', cresta: 'mohawk', rapado: 'buzz', coleta: 'ponytail', melena: 'long', calvo: 'bald',
  };
  const collar: Record<string, Look['collar']> = { tee: 'tee', tracksuit: 'tracksuit', hawaiian: 'hawaiian', blazer: 'suit', jacket: 'jacket' };
  const facial: Record<string, Look['facial']> = { bigote: 'mustache', barba: 'beard', perilla: 'goatee' };
  const expr: Look['expr'][] = ['smile', 'serious', 'open', 'smirk'];
  return {
    skin: r.skin,
    skinShade: r.skinShade,
    hair: r.hair,
    hairHi: r.hairHi,
    hairStyle: style[r.hairStyle] ?? 'short',
    shirt: r.top,
    accent: r.outfit.render === 'blazer' ? 'white' : r.top,
    bg: ['night2', 'purple'],
    faceW: { thin: 0.88, normal: 1, strong: 1.1, fat: 1.22 }[a.build],
    expr: expr[a.mouth] ?? 'smile',
    eyeSize: [1, 1.25, 0.9, 1][a.eyes] ?? 1,
    browW: [1, 2, 1.6, 0][a.brows] ?? 1,
    browAngry: a.brows === 2,
    noBrows: a.brows === 3,
    noseSize: [0.85, 1.3, 0.9][a.nose] ?? 1,
    ears: [1, 2, 0.75][a.ears] ?? 1,
    collar: collar[r.outfit.render] ?? 'tee',
    tie: r.outfit.render === 'blazer' ? 'tie' : undefined,
    facial: facial[r.facial],
    glasses: r.acc === 'shades' ? { kind: 'shades', color: r.accColor } : undefined,
    headwear: r.acc === 'cap' ? { kind: 'cap', color: r.accColor } : undefined,
    chain: r.acc === 'chain' ? r.accColor : undefined,
  };
}

export function drawAvatarPortrait(ctx: CanvasRenderingContext2D, a: Appearance): void {
  const r = resolve(a);
  dither(ctx, 0, 0, 32, 32, 'night2', 'purple', 0.25);
  const cx = 16;
  const rx = { thin: 6, normal: 7, strong: 8, fat: 9 }[a.build];
  const ry = 8;
  const cy = 15;
  const style = r.hairStyle;
  // pelo de detrás
  if (style === 'melena' || style === 'mullet') {
    ellipse(ctx, cx, cy + 2, rx + 3, ry + 3, r.hair);
    rect(ctx, cx - rx - 3, cy, rx * 2 + 6, style === 'melena' ? 14 : 10, r.hair);
  }
  if (style === 'coleta') rect(ctx, cx + rx + 1, cy - 2, 3, 12, r.hair);
  // hombros y ropa
  ellipse(ctx, cx, 34, a.build === 'thin' ? 11 : a.build === 'normal' ? 13 : 15, 8, r.top);
  rect(ctx, cx - 2, 25, 4, 4, r.skin);
  switch (r.outfit.render) {
    case 'blazer':
      rect(ctx, cx - 3, 28, 6, 4, 'white');
      rect(ctx, cx - 1, 28, 2, 4, 'red');
      break;
    case 'jacket':
      rect(ctx, cx - 3, 28, 6, 4, 'white');
      dot(ctx, cx - 6, 29, 'grey2');
      dot(ctx, cx + 5, 29, 'grey2');
      break;
    case 'tracksuit':
      rect(ctx, cx, 28, 1, 4, 'white');
      rect(ctx, cx - 3, 27, 6, 1, 'white');
      break;
    case 'hawaiian':
      for (const [x, y, c] of [[-8, 29, 'cream'], [-4, 31, 'felt'], [5, 29, 'felt'], [8, 31, 'cream']] as [number, number, PalName][])
        dot(ctx, cx + x, y, c);
      rect(ctx, cx - 2, 28, 4, 2, r.skin);
      break;
    default:
      rect(ctx, cx - 2, 28, 4, 2, r.skin);
  }
  if (r.acc === 'chain') for (let k = -4; k <= 4; k++) dot(ctx, cx + k, 29 + Math.round(Math.abs(k) / 3), r.accColor);
  // orejas
  if (a.ears === 1) {
    ellipse(ctx, cx - rx - 4, cy, 4, 6, r.skin);
    ellipse(ctx, cx + rx + 4, cy, 4, 6, r.skin);
    ellipse(ctx, cx - rx - 4, cy, 2, 4, r.skinShade);
    ellipse(ctx, cx + rx + 4, cy, 2, 4, r.skinShade);
  } else {
    const er = a.ears === 2 ? 1 : 2;
    rect(ctx, cx - rx - er, cy, er + 1, 3, r.skin);
    rect(ctx, cx + rx, cy, er + 1, 3, r.skin);
  }
  // cara
  ellipse(ctx, cx, cy, rx, ry, r.skin);
  for (let y = -ry + 3; y < ry - 1; y++) dot(ctx, cx + rx - 1, cy + y, r.skinShade);
  // ojos
  const ey = cy + 1;
  const e1 = cx - 4;
  const e2 = cx + 2;
  for (const ex of [e1, e2]) {
    switch (a.eyes) {
      case 1:
        rect(ctx, ex - 1, ey - 2, 3, 4, 'white');
        rect(ctx, ex, ey - 1, 2, 2, 'night0');
        break;
      case 2:
        rect(ctx, ex, ey, 2, 1, 'night0');
        rect(ctx, ex, ey - 1, 2, 1, r.skinShade);
        break;
      case 3:
        dot(ctx, ex, ey, 'night0');
        dot(ctx, ex + 1, ey - 1, 'night0');
        dot(ctx, ex + 2, ey, 'night0');
        break;
      default:
        rect(ctx, ex, ey - 1, 2, 3, 'white');
        rect(ctx, ex + 1, ey, 1, 2, 'night0');
    }
  }
  // cejas
  const bc = r.hair === 'grey1' ? 'grey2' : r.hair;
  if (a.brows === 0) {
    rect(ctx, e1, ey - 3, 3, 1, bc);
    rect(ctx, e2, ey - 3, 3, 1, bc);
  } else if (a.brows === 1) {
    rect(ctx, e1 - 1, ey - 4, 4, 2, bc);
    rect(ctx, e2, ey - 4, 4, 2, bc);
  } else if (a.brows === 2) {
    dot(ctx, e1, ey - 4, bc);
    rect(ctx, e1 + 1, ey - 3, 2, 1, bc);
    dot(ctx, e2 + 2, ey - 4, bc);
    rect(ctx, e2, ey - 3, 2, 1, bc);
  }
  // nariz
  if (a.nose === 0) dot(ctx, cx, ey + 3, r.skinShade);
  else if (a.nose === 1) rect(ctx, cx - 1, ey + 1, 2, 3, r.skinShade);
  else {
    dot(ctx, cx, ey + 2, r.skinShade);
    dot(ctx, cx + 1, ey + 3, r.skinShade);
  }
  // boca
  const my = ey + 5;
  switch (a.mouth) {
    case 1:
      rect(ctx, cx - 2, my, 4, 1, 'redDark');
      break;
    case 2:
      rect(ctx, cx - 2, my, 4, 2, 'redDark');
      rect(ctx, cx - 1, my, 2, 1, 'white');
      break;
    case 3:
      rect(ctx, cx - 1, my, 3, 1, 'redDark');
      dot(ctx, cx + 2, my - 1, 'redDark');
      break;
    default:
      rect(ctx, cx - 2, my, 4, 1, 'redDark');
      dot(ctx, cx - 3, my - 1, 'redDark');
      dot(ctx, cx + 2, my - 1, 'redDark');
  }
  // vello
  if (r.facial === 'bigote') rect(ctx, cx - 3, my - 1, 6, 1, r.hair);
  if (r.facial === 'barba') {
    ellipse(ctx, cx, cy + ry - 2, rx - 1, 4, r.hair);
    rect(ctx, cx - 2, my, 4, 1, 'redDark');
  }
  if (r.facial === 'perilla') rect(ctx, cx - 1, cy + ry - 2, 3, 3, r.hair);
  // pelo de delante
  switch (style) {
    case 'mullet':
    case 'melena':
    case 'coleta':
      ellipse(ctx, cx, cy - ry + 2, rx + 1, 4, r.hair);
      rect(ctx, cx - rx - 1, cy - ry + 2, 3, 5, r.hair);
      rect(ctx, cx + rx - 1, cy - ry + 2, 2, 4, r.hair);
      dot(ctx, cx - 3, cy - ry, r.hairHi);
      break;
    case 'tupe':
      ellipse(ctx, cx, cy - ry + 2, rx + 1, 3, r.hair);
      ellipse(ctx, cx + 1, cy - ry - 2, rx - 1, 4, r.hair);
      rect(ctx, cx - 2, cy - ry - 4, 4, 1, r.hairHi);
      break;
    case 'rizos':
      for (let k = -rx - 2; k <= rx + 2; k += 3) ellipse(ctx, cx + k, cy - ry + 1, 3, 3, r.hair);
      ellipse(ctx, cx, cy - ry - 1, rx, 3, r.hair);
      for (const k of [-5, -1, 3, 6]) dot(ctx, cx + k, cy - ry - 1, r.hairHi);
      rect(ctx, cx - rx - 2, cy - 3, 3, 6, r.hair);
      rect(ctx, cx + rx, cy - 3, 3, 6, r.hair);
      break;
    case 'cresta':
      rect(ctx, cx - 2, cy - ry - 6, 4, 9, r.hair);
      dot(ctx, cx - 1, cy - ry - 6, r.hairHi);
      for (const k of [-5, -3, 3, 5]) dot(ctx, cx + k, cy - ry + 2, r.skinShade);
      break;
    case 'rapado':
      ellipse(ctx, cx, cy - ry + 2, rx, 2, r.hair);
      for (const k of [-4, -1, 2, 5]) dot(ctx, cx + k, cy - ry + 4, r.hair);
      break;
    case 'calvo':
      rect(ctx, cx - 3, cy - ry + 2, 3, 1, 'white');
      break;
  }
  // accesorio
  if (r.acc === 'shades') {
    rect(ctx, e1 - 2, ey - 1, e2 - e1 + 5, 3, r.accColor);
    dot(ctx, e1 - 1, ey - 1, r.accColor === 'pink' ? 'pinkLight' : 'grey3');
  }
  if (r.acc === 'cap') {
    rect(ctx, cx - rx, cy - ry - 3, rx * 2, 6, r.accColor);
    rect(ctx, cx - rx - 3, cy - ry + 2, rx * 2 + 6, 2, r.accColor);
    rect(ctx, cx - 2, cy - ry - 2, 4, 2, 'white');
  }
  // marco
  rect(ctx, 0, 0, 32, 1, 'night0');
  rect(ctx, 0, 31, 32, 1, 'night0');
  rect(ctx, 0, 0, 1, 32, 'night0');
  rect(ctx, 31, 0, 1, 32, 'night0');
}

let appliedLook = '';

/** Aplica el aspecto guardado a las texturas del jugador (solo si ha cambiado). */
export function applyPlayerLook(scene: Phaser.Scene, a: Appearance): void {
  const k = JSON.stringify(a);
  if (k === appliedLook && scene.textures.exists('char-player')) return;
  appliedLook = k;
  generateAvatar(scene, a, 'player');
}
