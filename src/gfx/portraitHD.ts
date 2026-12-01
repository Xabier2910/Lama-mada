import Phaser from 'phaser';
import { PAL } from './palette';

/**
 * Retratos en alta resolución (128x128) para el cuadro de diálogo, los menús y las mesas.
 * Se dibujan con trazos suaves, degradados y brillos (menos "pixel art" que los sprites) y se
 * muestran escalados a 32x32 del juego con filtro suave, así en el iPad se ven con detalle.
 */
export const PORTRAIT_SIZE = 128;
/** Escala para mostrar un retrato HD al tamaño clásico de 32x32. */
export const PORTRAIT_SCALE = 32 / PORTRAIT_SIZE;

export type HairStyle =
  | 'short' | 'long' | 'longcurly' | 'bald' | 'slick' | 'bun' | 'fluffy' | 'mop' | 'quiff'
  | 'mullet' | 'curls' | 'mohawk' | 'buzz' | 'ponytail';

export type Expr = 'normal' | 'smile' | 'grin' | 'serious' | 'calm' | 'smirk' | 'open';

export interface Look {
  skin: string;
  skinShade: string;
  hair: string;
  hairHi: string;
  hairStyle: HairStyle;
  shirt: string;
  accent: string;
  bg: [string, string];
  /** Ancho y alto relativos de la cara (1 = normal). */
  faceW?: number;
  faceH?: number;
  expr?: Expr;
  talk?: boolean;
  shine?: boolean;
  iris?: string;
  browW?: number;
  browAngry?: boolean;
  noBrows?: boolean;
  noseSize?: number;
  eyeSize?: number;
  /** Tamaño de las orejas (1 normal, 2 enormes, 0.7 pequeñas). */
  ears?: number;
  earsUp?: boolean;
  headwear?: { kind: 'cap' | 'capback' | 'hat'; color: string; band?: string };
  glasses?: 'bottle' | 'shades' | 'shadesGold' | { kind: 'shades'; color: string };
  facial?: 'mustache' | 'mustacheBig' | 'mustacheFlat' | 'pencil' | 'beard' | 'goatee';
  collar?: 'tee' | 'vneck' | 'shirt' | 'suit' | 'vest' | 'tracksuit' | 'hawaiian' | 'jacket' | 'hoodie';
  tie?: 'tie' | 'bowtie';
  chain?: string;
  stripes?: boolean;
  earpiece?: boolean;
  earring?: boolean;
  backpack?: boolean;
  holes?: boolean;
  food?: boolean;
  cigar?: boolean;
  goldTooth?: boolean;
  doubleChin?: boolean;
  blush?: boolean;
  wide?: boolean;
  /** Silueta en sombra (Txomin antes de revelarse). */
  shadow?: boolean;
}

type C = CanvasRenderingContext2D;

export function col(c: string): string {
  return (PAL as Record<string, string>)[c] ?? c;
}

function rgb(hex: string): [number, number, number] {
  const h = col(hex).replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** Aclara (amt > 0) u oscurece (amt < 0) un color. */
export function tone(hex: string, amt: number): string {
  const [r, g, b] = rgb(hex);
  const f = (v: number) => Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}

function alpha(hex: string, a: number): string {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

function lin(ctx: C, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

function rad(ctx: C, x: number, y: number, r0: number, x1: number, y1: number, r1: number, stops: [number, string][]): CanvasGradient {
  const g = ctx.createRadialGradient(x, y, r0, x1, y1, r1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

function ell(ctx: C, x: number, y: number, rx: number, ry: number, rot = 0): void {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2);
}

/** Dibuja un retrato en un lienzo de 64x64 unidades (se escala al tamaño real). */
export function drawPortraitHD(ctx: C, L: Look, size = PORTRAIT_SIZE): void {
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.scale(size / 64, size / 64);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const fw = L.faceW ?? 1;
  const fh = L.faceH ?? 1;
  const cx = 32;
  const cy = 28;
  const rw = 12.5 * fw;
  const rh = 15 * fh;
  const skin = col(L.skin);
  const shade = col(L.skinShade);
  const hair = col(L.hair);
  const hairHi = col(L.hairHi);
  const ink = tone(L.skinShade, -0.55);

  // ---------- fondo: degradado, halo de neón y viñeta
  ctx.fillStyle = lin(ctx, 0, 0, 0, 64, [
    [0, tone(L.bg[1], 0.05)],
    [1, tone(L.bg[0], -0.35)],
  ]);
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = rad(ctx, cx, cy - 4, 2, cx, cy - 4, 34, [
    [0, alpha(L.bg[1], 0.55)],
    [1, alpha(L.bg[1], 0)],
  ]);
  ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 0.5;
  for (let y = 1; y < 64; y += 2) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(64, y);
    ctx.stroke();
  }

  if (L.shadow) {
    drawShadow(ctx);
    ctx.restore();
    return;
  }

  // ---------- pelo de detrás
  drawHairBack(ctx, L, cx, cy, rw, rh, hair, hairHi);

  // ---------- hombros y ropa
  drawTorso(ctx, L, cx, cy, rw, rh, skin, shade);

  // ---------- cuello
  ctx.fillStyle = lin(ctx, cx, cy + rh - 6, cx, cy + rh + 8, [
    [0, tone(L.skinShade, -0.15)],
    [1, shade],
  ]);
  ctx.beginPath();
  ctx.moveTo(cx - rw * 0.42, cy + rh - 6);
  ctx.lineTo(cx - rw * 0.5, cy + rh + 9);
  ctx.quadraticCurveTo(cx, cy + rh + 13, cx + rw * 0.5, cy + rh + 9);
  ctx.lineTo(cx + rw * 0.42, cy + rh - 6);
  ctx.fill();
  drawCollarFront(ctx, L, cx, cy, rw, rh, skin);

  // ---------- orejas
  const er = L.ears ?? 1;
  const earY = cy + 1 - (L.earsUp ? 4 : 0);
  for (const s of [-1, 1]) {
    const ex = cx + s * (rw - 0.5 + (er > 1.5 ? 3.5 : 0));
    ctx.fillStyle = lin(ctx, ex - 3, earY, ex + 3, earY, s < 0 ? [[0, shade], [1, skin]] : [[0, skin], [1, shade]]);
    ell(ctx, ex, earY, 2.6 * er, 4.2 * er, s * 0.15);
    ctx.fill();
    ctx.fillStyle = alpha(L.skinShade, 0.7);
    ell(ctx, ex + s * 0.3, earY + 0.4, 1.3 * er, 2.6 * er, s * 0.15);
    ctx.fill();
    if (L.earring && s < 0) {
      ctx.fillStyle = col('gold');
      ell(ctx, ex - 0.5, earY + 4.5 * er, 1.1, 1.1);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ell(ctx, ex - 0.8, earY + 4.1 * er, 0.35, 0.35);
      ctx.fill();
    }
  }
  if (L.earpiece) {
    const ex = cx + rw + 0.5;
    ctx.fillStyle = col('night0');
    ell(ctx, ex, earY + 0.5, 1.4, 1.6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(230,230,240,0.9)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(ex, earY + 2);
    for (let t = 0; t < 14; t += 1) ctx.lineTo(ex + 1.6 + Math.sin(t * 1.6) * 0.9, earY + 3 + t * 1.1);
    ctx.stroke();
  }

  // ---------- cara
  facePath(ctx, cx, cy, rw, rh, L.doubleChin);
  ctx.fillStyle = rad(ctx, cx - rw * 0.35, cy - rh * 0.35, 1, cx, cy, rw * 1.45, [
    [0, tone(L.skin, 0.18)],
    [0.55, skin],
    [1, shade],
  ]);
  ctx.fill();
  // sombra lateral y del pelo sobre la frente
  ctx.save();
  facePath(ctx, cx, cy, rw, rh, L.doubleChin);
  ctx.clip();
  ctx.fillStyle = alpha(L.skinShade, 0.45);
  ell(ctx, cx + rw * 0.95, cy + 2, rw * 0.38, rh, 0);
  ctx.fill();
  if (L.hairStyle !== 'bald' && L.hairStyle !== 'buzz') {
    ctx.fillStyle = alpha(L.skinShade, 0.4);
    ell(ctx, cx, cy - rh * 0.78, rw * 1.1, rh * 0.28);
    ctx.fill();
  }
  if (L.doubleChin) {
    ctx.strokeStyle = alpha(L.skinShade, 0.9);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(cx, cy + rh * 0.62, rw * 0.6, 0.35, Math.PI - 0.35);
    ctx.stroke();
  }
  ctx.restore();
  if (L.blush) {
    for (const s of [-1, 1]) {
      ctx.fillStyle = rad(ctx, cx + s * rw * 0.55, cy + rh * 0.25, 0, cx + s * rw * 0.55, cy + rh * 0.25, 4, [
        [0, 'rgba(255,110,140,0.55)'],
        [1, 'rgba(255,110,140,0)'],
      ]);
      ctx.fillRect(cx + s * rw * 0.55 - 5, cy + rh * 0.25 - 5, 10, 10);
    }
  }

  drawEyes(ctx, L, cx, cy, rw, rh, ink, hair);
  drawNose(ctx, L, cx, cy, rh, shade);
  drawMouth(ctx, L, cx, cy, rw, rh, ink);
  drawFacial(ctx, L, cx, cy, rw, rh, hair, hairHi);
  drawGlasses(ctx, L, cx, cy, rw);
  drawHairFront(ctx, L, cx, cy, rw, rh, hair, hairHi);
  drawHeadwear(ctx, L, cx, cy, rw, rh);
  if (L.cigar) drawCigar(ctx, cx + rw * 0.45, cy + rh * 0.62);
  if (L.food) drawSandwich(ctx);

  // ---------- marco
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = col('night0');
  ctx.strokeRect(0.75, 0.75, 62.5, 62.5);
  ctx.lineWidth = 0.5;
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.strokeRect(1.75, 1.75, 60.5, 60.5);
  ctx.restore();
}

function facePath(ctx: C, cx: number, cy: number, rw: number, rh: number, fat?: boolean): void {
  const jaw = fat ? 0.95 : 0.78;
  ctx.beginPath();
  ctx.moveTo(cx, cy - rh);
  ctx.bezierCurveTo(cx + rw * 0.8, cy - rh, cx + rw * 1.02, cy - rh * 0.45, cx + rw, cy);
  ctx.bezierCurveTo(cx + rw * 0.98, cy + rh * 0.45, cx + rw * jaw, cy + rh * 0.8, cx, cy + rh);
  ctx.bezierCurveTo(cx - rw * jaw, cy + rh * 0.8, cx - rw * 0.98, cy + rh * 0.45, cx - rw, cy);
  ctx.bezierCurveTo(cx - rw * 1.02, cy - rh * 0.45, cx - rw * 0.8, cy - rh, cx, cy - rh);
  ctx.closePath();
}

function drawTorso(ctx: C, L: Look, cx: number, cy: number, _rw: number, rh: number, skin: string, shade: string): void {
  const top = cy + rh + 5;
  const w = L.wide ? 30 : 25;
  ctx.fillStyle = lin(ctx, cx - w, top, cx + w, 64, [
    [0, tone(L.shirt, 0.22)],
    [0.6, col(L.shirt)],
    [1, tone(L.shirt, -0.35)],
  ]);
  ctx.beginPath();
  ctx.moveTo(cx - w - 4, 66);
  ctx.bezierCurveTo(cx - w, top + 2, cx - 12, top - 1, cx, top - 1);
  ctx.bezierCurveTo(cx + 12, top - 1, cx + w, top + 2, cx + w + 4, 66);
  ctx.closePath();
  ctx.fill();
  // pliegues
  ctx.strokeStyle = alpha(tone(L.shirt, -0.4), 0.6);
  ctx.lineWidth = 0.7;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + s * 15, 66);
    ctx.quadraticCurveTo(cx + s * 13, top + 7, cx + s * 18, top + 3);
    ctx.stroke();
  }
  if (L.backpack) {
    ctx.fillStyle = lin(ctx, 0, top, 0, 64, [[0, col('orange')], [1, col('goldDark')]]);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + s * 13, top + 1);
      ctx.lineTo(cx + s * 16.5, top + 1);
      ctx.lineTo(cx + s * 18, 66);
      ctx.lineTo(cx + s * 14, 66);
      ctx.fill();
    }
  }
  if (L.stripes) {
    for (const [s, c] of [[-1, 'cyan'], [1, 'pink']] as [number, string][]) {
      ctx.strokeStyle = col(c);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx + s * 22, top + 5);
      ctx.lineTo(cx + s * 26, 66);
      ctx.stroke();
      ctx.strokeStyle = alpha(c, 0.5);
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(cx + s * 19.5, top + 6);
      ctx.lineTo(cx + s * 23, 66);
      ctx.stroke();
    }
  }
  if (L.holes) {
    ctx.fillStyle = col('night0');
    ell(ctx, cx - 16, top + 9, 1.4, 1, 0.3);
    ctx.fill();
    ctx.fillStyle = skin;
    ell(ctx, cx + 17, top + 7, 1.2, 0.9);
    ctx.fill();
  }
  void shade;
}

function drawCollarFront(ctx: C, L: Look, cx: number, cy: number, _rw: number, rh: number, skin: string): void {
  const top = cy + rh + 5;
  const acc = col(L.accent);
  const kind = L.collar ?? 'tee';
  const v = (depth: number, w: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(cx - w, top - 1);
    ctx.lineTo(cx, top + depth);
    ctx.lineTo(cx + w, top - 1);
    ctx.closePath();
    ctx.fill();
  };
  switch (kind) {
    case 'tee':
    case 'hoodie':
      // cuello redondo: ribete de la camiseta
      ctx.strokeStyle = tone(L.shirt, 0.25);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(cx, top - 1.2, 6.6, 3.4, 0, 0.15, Math.PI - 0.15);
      ctx.stroke();
      if (kind === 'tee') {
        ctx.fillStyle = acc;
        ctx.fillRect(cx - 3, top + 6, 6, 4);
      }
      break;
    case 'vneck':
      v(8, 6, skin);
      break;
    case 'tracksuit':
      v(5, 5, skin);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, top + 5);
      ctx.lineTo(cx, 66);
      ctx.moveTo(cx - 6, top);
      ctx.lineTo(cx + 6, top);
      ctx.stroke();
      break;
    case 'hawaiian':
      v(7, 6, skin);
      for (const [x, y, c] of [[-14, 8, 'cream'], [-8, 13, 'feltLight'], [9, 9, 'feltLight'], [15, 14, 'cream'], [-18, 15, 'pinkLight'], [19, 7, 'pinkLight']] as [number, number, string][]) {
        ctx.fillStyle = col(c);
        for (let k = 0; k < 5; k++) {
          ell(ctx, cx + x + Math.cos(k * 1.256) * 1.3, top + y + Math.sin(k * 1.256) * 1.3, 0.9, 0.9);
          ctx.fill();
        }
      }
      break;
    case 'shirt':
    case 'suit':
    case 'vest':
    case 'jacket': {
      // camisa (blanca o del color de acento) con solapas
      const shirtCol = kind === 'jacket' ? col('white') : kind === 'vest' ? col('white') : acc;
      v(14, 7, shirtCol);
      ctx.fillStyle = tone(L.shirt, -0.25);
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + s * 7, top - 1);
        ctx.lineTo(cx + s * 1.5, top + 13);
        ctx.lineTo(cx + s * 9, top + 6);
        ctx.closePath();
        ctx.fill();
      }
      if (kind === 'vest') {
        ctx.fillStyle = col('night0');
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(cx + s * 4, top + 6);
          ctx.lineTo(cx + s * 1.5, top + 14);
          ctx.lineTo(cx + s * 1.5, 66);
          ctx.lineTo(cx + s * 13, 66);
          ctx.lineTo(cx + s * 11, top + 4);
          ctx.closePath();
          ctx.fill();
        }
      }
      break;
    }
  }
  if (L.tie === 'tie') {
    const tc = L.accent === 'white' ? col('red') : acc;
    ctx.fillStyle = lin(ctx, cx - 2, 0, cx + 2, 0, [[0, tone(tc, 0.2)], [1, tone(tc, -0.3)]]);
    ctx.beginPath();
    ctx.moveTo(cx - 1.8, top + 1);
    ctx.lineTo(cx + 1.8, top + 1);
    ctx.lineTo(cx + 1.2, top + 3);
    ctx.lineTo(cx + 2.6, top + 14);
    ctx.lineTo(cx, top + 17);
    ctx.lineTo(cx - 2.6, top + 14);
    ctx.lineTo(cx - 1.2, top + 3);
    ctx.closePath();
    ctx.fill();
  }
  if (L.tie === 'bowtie') {
    const tc = L.accent === 'white' ? col('red') : acc;
    ctx.fillStyle = tc;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx, top + 2);
      ctx.lineTo(cx + s * 5, top - 0.5);
      ctx.lineTo(cx + s * 5, top + 4.5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = tone(tc, -0.3);
    ell(ctx, cx, top + 2, 1.3, 1.5);
    ctx.fill();
  }
  if (L.chain) {
    const cc = col(L.chain);
    ctx.strokeStyle = cc;
    ctx.lineWidth = 1;
    ctx.setLineDash([1.2, 0.6]);
    ctx.beginPath();
    ctx.moveTo(cx - 8, top);
    ctx.quadraticCurveTo(cx, top + 10, cx + 8, top);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = cc;
    ell(ctx, cx, top + 5.6, 1.8, 2.2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ell(ctx, cx - 0.5, top + 5, 0.5, 0.6);
    ctx.fill();
  }
}

function drawEyes(ctx: C, L: Look, cx: number, cy: number, rw: number, _rh: number, ink: string, hair: string): void {
  const expr = L.expr ?? 'normal';
  const es = L.eyeSize ?? 1;
  const ey = cy + 0.5;
  const dx = rw * 0.44;
  const iris = col(L.iris ?? 'brown');
  for (const s of [-1, 1]) {
    const ex = cx + s * dx;
    const w = 3.6 * es;
    const h = 2.4 * es;
    const lid = expr === 'calm' ? 0.55 : expr === 'grin' ? 0.35 : expr === 'serious' ? 0.25 : expr === 'smirk' && s > 0 ? 0.3 : 0;
    if (!L.glasses || L.glasses === 'bottle') {
      // blanco del ojo
      ctx.fillStyle = '#fbf8f2';
      ctx.beginPath();
      ctx.moveTo(ex - w, ey);
      ctx.quadraticCurveTo(ex, ey - h * 1.5, ex + w, ey);
      ctx.quadraticCurveTo(ex, ey + h * 1.2, ex - w, ey);
      ctx.fill();
      // iris, pupila y brillo
      ctx.save();
      ctx.clip();
      ctx.fillStyle = rad(ctx, ex, ey - 0.3, 0.2, ex, ey, 2.2 * es, [[0, tone(iris, 0.3)], [1, tone(iris, -0.35)]]);
      ell(ctx, ex + s * 0.2, ey - 0.2, 2.1 * es, 2.2 * es);
      ctx.fill();
      ctx.fillStyle = '#120a1c';
      ell(ctx, ex + s * 0.2, ey - 0.2, 1 * es, 1.05 * es);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ell(ctx, ex - 0.6 + s * 0.2, ey - 1, 0.6 * es, 0.6 * es);
      ctx.fill();
      // párpado (tranquilo, sonriente, serio)
      if (lid > 0) {
        ctx.fillStyle = col(L.skin);
        ctx.fillRect(ex - w - 1, ey - h * 2, w * 2 + 2, h * 2 * lid + h * 0.6);
      }
      ctx.restore();
      // línea del párpado y pestañas
      ctx.strokeStyle = ink;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      const ly = ey - h * 1.5 * (1 - lid) + (lid ? h * 0.2 : 0);
      ctx.moveTo(ex - w - 0.3, ey + 0.1);
      ctx.quadraticCurveTo(ex, ly - 0.3, ex + w + 0.3, ey - 0.1);
      ctx.stroke();
      if (expr === 'grin') {
        ctx.strokeStyle = alpha(L.skinShade, 0.8);
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.arc(ex, ey + 2.6, 2.4, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
    }
    // cejas
    if (!L.noBrows) {
      const bw = L.browW ?? 1.3;
      const angry = L.browAngry || expr === 'serious';
      const up = expr === 'smirk' && s < 0 ? -1.6 : 0;
      const by = ey - 4.6 * es + up;
      ctx.strokeStyle = tone(hair, -0.25);
      ctx.lineWidth = bw;
      ctx.beginPath();
      const inner = cx + s * dx * 0.42;
      const outer = cx + s * dx * 1.55;
      ctx.moveTo(inner, by + (angry ? 1.4 : 0.3));
      ctx.quadraticCurveTo(cx + s * dx, by - (angry ? 0.2 : 1.1), outer, by + (angry ? -0.6 : 0.6));
      ctx.stroke();
    }
  }
}

function drawNose(ctx: C, L: Look, cx: number, cy: number, rh: number, shade: string): void {
  const n = L.noseSize ?? 1;
  const ny = cy + 1.5;
  ctx.strokeStyle = alpha(L.skinShade, 0.95);
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(cx + 0.6, ny);
  ctx.quadraticCurveTo(cx + 2.2 * n, ny + rh * 0.3 * n, cx + 0.3, ny + rh * 0.36 * n);
  ctx.stroke();
  ctx.fillStyle = alpha(L.skinShade, 0.9);
  ell(ctx, cx - 1.3 * n, ny + rh * 0.36 * n, 0.8 * n, 0.5 * n);
  ctx.fill();
  ell(ctx, cx + 1.5 * n, ny + rh * 0.36 * n, 0.8 * n, 0.5 * n);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ell(ctx, cx - 0.4, ny + rh * 0.2 * n, 0.6, 1.4 * n);
  ctx.fill();
  void shade;
}

function drawMouth(ctx: C, L: Look, cx: number, cy: number, rw: number, rh: number, ink: string): void {
  const my = cy + rh * 0.56;
  const expr = L.talk ? 'open' : L.expr ?? 'normal';
  const lip = tone(L.skin, -0.35);
  const mw = rw * 0.36;
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = ink;
  const open = (w: number, h: number, teeth = true) => {
    ctx.fillStyle = '#4a1020';
    ctx.beginPath();
    ctx.moveTo(cx - w, my);
    ctx.quadraticCurveTo(cx, my - h * 0.25, cx + w, my);
    ctx.quadraticCurveTo(cx, my + h * 1.6, cx - w, my);
    ctx.fill();
    ctx.save();
    ctx.clip();
    if (teeth) {
      ctx.fillStyle = '#fbf6ec';
      ctx.fillRect(cx - w, my - 1, w * 2, h * 0.45 + 0.6);
      if (L.goldTooth) {
        ctx.fillStyle = col('gold');
        ctx.fillRect(cx + w * 0.25, my - 1, w * 0.3, h * 0.45 + 0.6);
      }
    }
    ctx.fillStyle = '#c84a5a';
    ell(ctx, cx, my + h * 1.1, w * 0.6, h * 0.5);
    ctx.fill();
    ctx.restore();
    ctx.stroke();
  };
  switch (expr) {
    case 'open':
      open(mw * 0.8, 2.6);
      break;
    case 'grin':
      open(mw * 1.25, 3.2);
      break;
    case 'smile':
      ctx.beginPath();
      ctx.moveTo(cx - mw, my - 0.6);
      ctx.quadraticCurveTo(cx, my + 2.6, cx + mw, my - 0.6);
      ctx.stroke();
      break;
    case 'serious':
      ctx.beginPath();
      ctx.moveTo(cx - mw * 0.9, my + 0.4);
      ctx.lineTo(cx + mw * 0.9, my + 0.4);
      ctx.stroke();
      break;
    case 'calm':
      ctx.beginPath();
      ctx.moveTo(cx - mw * 0.7, my + 0.2);
      ctx.quadraticCurveTo(cx + mw * 0.2, my + 1.2, cx + mw * 0.85, my - 0.6);
      ctx.stroke();
      break;
    case 'smirk':
      ctx.beginPath();
      ctx.moveTo(cx - mw * 0.8, my + 0.4);
      ctx.quadraticCurveTo(cx + mw * 0.3, my + 1.4, cx + mw * 1.05, my - 1.2);
      ctx.stroke();
      break;
    default:
      ctx.beginPath();
      ctx.moveTo(cx - mw * 0.85, my);
      ctx.quadraticCurveTo(cx, my + 1.6, cx + mw * 0.85, my);
      ctx.stroke();
  }
  if (L.goldTooth && expr !== 'grin' && expr !== 'open') {
    ctx.fillStyle = col('gold');
    ctx.fillRect(cx + 1, my, 1.4, 1.2);
  }
  if (L.goldTooth && L.shine) {
    // destello del diente de oro
    ctx.fillStyle = '#fff';
    const sx = cx + mw * 0.5;
    const sy = my - 1.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 3.5);
    ctx.lineTo(sx + 0.6, sy - 0.6);
    ctx.lineTo(sx + 3.5, sy);
    ctx.lineTo(sx + 0.6, sy + 0.6);
    ctx.lineTo(sx, sy + 3.5);
    ctx.lineTo(sx - 0.6, sy + 0.6);
    ctx.lineTo(sx - 3.5, sy);
    ctx.lineTo(sx - 0.6, sy - 0.6);
    ctx.fill();
  }
  // labio inferior
  if (expr !== 'open' && expr !== 'grin') {
    ctx.fillStyle = alpha(lip, 0.35);
    ell(ctx, cx, my + 1.8, mw * 0.55, 0.8);
    ctx.fill();
  }
}

function strands(ctx: C, color: string, x0: number, y0: number, x1: number, y1: number, n: number, bend = 2): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.6;
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    const sx = x0 + (x1 - x0) * t;
    ctx.beginPath();
    ctx.moveTo(sx, y0);
    ctx.quadraticCurveTo(sx + bend, (y0 + y1) / 2, sx + bend * 0.4, y1);
    ctx.stroke();
  }
}

function drawFacial(ctx: C, L: Look, cx: number, cy: number, rw: number, rh: number, hair: string, hairHi: string): void {
  if (!L.facial) return;
  const my = cy + rh * 0.42;
  const dark = tone(hair, -0.2);
  const fill = (g: CanvasGradient | string) => (ctx.fillStyle = g);
  switch (L.facial) {
    case 'beard': {
      fill(lin(ctx, cx, cy, cx, cy + rh + 3, [[0, hair], [1, dark]]));
      ctx.beginPath();
      ctx.moveTo(cx - rw * 0.98, cy + 1);
      ctx.bezierCurveTo(cx - rw * 0.95, cy + rh * 1.1, cx - rw * 0.4, cy + rh * 1.3, cx, cy + rh * 1.25);
      ctx.bezierCurveTo(cx + rw * 0.4, cy + rh * 1.3, cx + rw * 0.95, cy + rh * 1.1, cx + rw * 0.98, cy + 1);
      ctx.bezierCurveTo(cx + rw * 0.7, cy + rh * 0.35, cx + rw * 0.4, cy + rh * 0.35, cx, cy + rh * 0.36);
      ctx.bezierCurveTo(cx - rw * 0.4, cy + rh * 0.35, cx - rw * 0.7, cy + rh * 0.35, cx - rw * 0.98, cy + 1);
      ctx.fill();
      // hueco de la boca
      ctx.fillStyle = '#4a1020';
      ell(ctx, cx, cy + rh * 0.58, rw * 0.25, 1);
      ctx.fill();
      strands(ctx, alpha(hairHi, 0.5), cx - rw * 0.7, cy + rh * 0.5, cx + rw * 0.7, cy + rh * 1.1, 9, 0.6);
      break;
    }
    case 'goatee':
      fill(hair);
      ell(ctx, cx, cy + rh * 0.86, rw * 0.22, rh * 0.18);
      ctx.fill();
      break;
    case 'pencil':
      ctx.strokeStyle = hair;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(cx - rw * 0.4, my + 1.6);
      ctx.quadraticCurveTo(cx, my, cx + rw * 0.4, my + 1.6);
      ctx.stroke();
      break;
    case 'mustache': {
      fill(lin(ctx, cx, my - 2, cx, my + 3, [[0, hair], [1, dark]]));
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx, my);
        ctx.quadraticCurveTo(cx + s * rw * 0.3, my - 1.8, cx + s * rw * 0.55, my + 1.2);
        ctx.quadraticCurveTo(cx + s * rw * 0.3, my + 1.4, cx, my + 1.4);
        ctx.fill();
      }
      break;
    }
    case 'mustacheBig': {
      // bigotazo poblado: lo primero que se ve. Al hablar se mueve
      const t = L.talk ? -1.2 : 0;
      const m = my + t;
      fill(lin(ctx, cx, m - 3, cx, m + 8, [[0, tone(hair, 0.1)], [1, tone(hair, -0.45)]]));
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx, m - 1.2);
        ctx.bezierCurveTo(cx + s * rw * 0.45, m - 3.6, cx + s * rw * 0.95, m - 0.8, cx + s * rw * 1.02, m + 6.5);
        ctx.quadraticCurveTo(cx + s * rw * 0.85, m + 4.5, cx + s * rw * 0.7, m + 4.2);
        ctx.bezierCurveTo(cx + s * rw * 0.5, m + 3, cx + s * rw * 0.2, m + 3.4, cx, m + 2.6);
        ctx.fill();
      }
      strands(ctx, alpha(hairHi, 0.55), cx - rw * 0.8, m - 1.4, cx + rw * 0.8, m + 3.4, 14, 0.4);
      ctx.strokeStyle = alpha('#000000', 0.35);
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(cx, m - 1);
      ctx.lineTo(cx, m + 2.4);
      ctx.stroke();
      break;
    }
    case 'mustacheFlat': {
      // serio: bigote quieto y recto, como una regla
      fill(lin(ctx, cx, my - 1, cx, my + 3, [[0, hair], [1, tone(hair, -0.45)]]));
      ctx.beginPath();
      ctx.moveTo(cx - rw * 1.02, my + 0.2);
      ctx.lineTo(cx + rw * 1.02, my + 0.2);
      ctx.lineTo(cx + rw * 0.98, my + 3.2);
      ctx.lineTo(cx - rw * 0.98, my + 3.2);
      ctx.closePath();
      ctx.fill();
      strands(ctx, alpha(hairHi, 0.4), cx - rw * 0.95, my + 0.4, cx + rw * 0.95, my + 3, 16, 0);
      break;
    }
  }
}

function drawGlasses(ctx: C, L: Look, cx: number, cy: number, rw: number): void {
  if (!L.glasses) return;
  const ey = cy + 0.5;
  const dx = rw * 0.44;
  if (L.glasses === 'bottle') {
    // gafas de culo de botella
    for (const s of [-1, 1]) {
      const ex = cx + s * dx;
      ctx.fillStyle = 'rgba(170,230,255,0.28)';
      ell(ctx, ex, ey, 5, 4.6);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 0.4;
      for (const r of [1.4, 2.6, 3.6]) {
        ell(ctx, ex, ey, r, r * 0.92);
        ctx.stroke();
      }
      ctx.strokeStyle = col('grey2');
      ctx.lineWidth = 1.3;
      ell(ctx, ex, ey, 5, 4.6);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ell(ctx, ex - 2.2, ey - 2, 1, 0.6, -0.6);
      ctx.fill();
    }
    ctx.strokeStyle = col('grey2');
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - dx + 5, ey - 0.5);
    ctx.quadraticCurveTo(cx, ey - 2, cx + dx - 5, ey - 0.5);
    ctx.moveTo(cx - dx - 5, ey - 0.5);
    ctx.lineTo(cx - rw - 0.5, ey - 1.5);
    ctx.moveTo(cx + dx + 5, ey - 0.5);
    ctx.lineTo(cx + rw + 0.5, ey - 1.5);
    ctx.stroke();
    return;
  }
  const gold = L.glasses === 'shadesGold';
  const lens = typeof L.glasses === 'object' ? col(L.glasses.color) : null;
  for (const s of [-1, 1]) {
    const ex = cx + s * dx;
    ctx.fillStyle = gold
      ? lin(ctx, ex, ey - 3, ex, ey + 3, [[0, col('purple')], [1, col('pinkDark')]])
      : lens && lens !== col('night0')
        ? lin(ctx, ex, ey - 3, ex, ey + 3, [[0, tone(lens, 0.2)], [1, tone(lens, -0.4)]])
        : lin(ctx, ex, ey - 3, ex, ey + 3, [[0, '#2a2338'], [1, '#07050c']]);
    ctx.beginPath();
    ctx.moveTo(ex - 5, ey - 2.6);
    ctx.lineTo(ex + 5, ey - 2.6);
    ctx.quadraticCurveTo(ex + 5, ey + 3.4, ex, ey + 3.2);
    ctx.quadraticCurveTo(ex - 5, ey + 3.4, ex - 5, ey - 2.6);
    ctx.fill();
    ctx.strokeStyle = gold ? col('gold') : '#05030a';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.moveTo(ex - 3.5, ey - 1.8);
    ctx.lineTo(ex - 1.4, ey - 1.8);
    ctx.lineTo(ex - 3, ey + 1);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = gold ? col('gold') : '#05030a';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(cx - dx + 5, ey - 2);
  ctx.lineTo(cx + dx - 5, ey - 2);
  ctx.moveTo(cx - dx - 5, ey - 2.3);
  ctx.lineTo(cx - rw - 0.5, ey - 2.6);
  ctx.moveTo(cx + dx + 5, ey - 2.3);
  ctx.lineTo(cx + rw + 0.5, ey - 2.6);
  ctx.stroke();
  if (gold) {
    ctx.fillStyle = col('gold');
    ell(ctx, cx + dx + 4, ey - 2.3, 0.8, 0.8);
    ctx.fill();
  }
}

function hairGrad(ctx: C, cx: number, y0: number, y1: number, hair: string, hairHi: string): CanvasGradient {
  return lin(ctx, cx - 10, y0, cx + 8, y1, [
    [0, hairHi],
    [0.35, hair],
    [1, tone(hair, -0.45)],
  ]);
}

function drawHairBack(ctx: C, L: Look, cx: number, cy: number, rw: number, rh: number, hair: string, hairHi: string): void {
  const st = L.hairStyle;
  ctx.fillStyle = hairGrad(ctx, cx, cy - rh, 64, hair, hairHi);
  if (st === 'long' || st === 'longcurly') {
    // melena por debajo de los hombros
    const w = rw + (st === 'longcurly' ? 6.5 : 4.5);
    ctx.beginPath();
    ctx.moveTo(cx - rw * 0.9, cy - rh * 0.8);
    ctx.bezierCurveTo(cx - w - 2, cy - rh * 0.2, cx - w - 1, cy + rh, cx - w + 1, 63);
    ctx.lineTo(cx - rw * 0.55, 63);
    ctx.lineTo(cx - rw * 0.7, cy + rh * 0.4);
    ctx.lineTo(cx + rw * 0.7, cy + rh * 0.4);
    ctx.lineTo(cx + rw * 0.55, 63);
    ctx.lineTo(cx + w - 1, 63);
    ctx.bezierCurveTo(cx + w + 1, cy + rh, cx + w + 2, cy - rh * 0.2, cx + rw * 0.9, cy - rh * 0.8);
    ctx.closePath();
    ctx.fill();
    if (st === 'longcurly') {
      // rizos y ondas rubias
      for (const s of [-1, 1])
        for (let k = 0; k < 7; k++) {
          const x = cx + s * (w - 2.5 + Math.sin(k * 1.7) * 1.2);
          const y = cy - rh * 0.1 + k * 4.6;
          ctx.fillStyle = k % 2 ? tone(hair, -0.15) : hair;
          ell(ctx, x, y, 3.4, 3);
          ctx.fill();
          ctx.strokeStyle = alpha(hairHi, 0.8);
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          ctx.arc(x - s * 0.6, y - 0.4, 1.8, Math.PI * 0.9, Math.PI * 1.9);
          ctx.stroke();
        }
    } else {
      strands(ctx, alpha(hairHi, 0.45), cx - w + 1, cy, cx - rw * 0.7, 62, 4, -1);
      strands(ctx, alpha(hairHi, 0.45), cx + rw * 0.7, cy, cx + w - 1, 62, 4, 1);
    }
  } else if (st === 'mullet') {
    ctx.beginPath();
    ctx.moveTo(cx - rw - 1.5, cy - 2);
    ctx.lineTo(cx - rw - 2.5, cy + rh + 4);
    ctx.lineTo(cx + rw + 2.5, cy + rh + 4);
    ctx.lineTo(cx + rw + 1.5, cy - 2);
    ctx.closePath();
    ctx.fill();
  } else if (st === 'ponytail') {
    ctx.beginPath();
    ctx.ellipse(cx + rw + 3, cy + 4, 3, 9, -0.25, 0, Math.PI * 2);
    ctx.fill();
  } else if (st === 'bun') {
    ell(ctx, cx, cy - rh - 3.5, 5.5, 4.5);
    ctx.fill();
    ctx.strokeStyle = alpha(hairHi, 0.7);
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.arc(cx, cy - rh - 3.5, 3, Math.PI, Math.PI * 1.8);
    ctx.stroke();
  }
}

function drawHairFront(ctx: C, L: Look, cx: number, cy: number, rw: number, rh: number, hair: string, hairHi: string): void {
  const st = L.hairStyle;
  const top = cy - rh;
  const g = hairGrad(ctx, cx, top - 4, cy, hair, hairHi);
  ctx.fillStyle = g;
  const cap = (fringe: number, side: number, extra = 0) => {
    ctx.beginPath();
    ctx.moveTo(cx - rw - 1.2, cy + side);
    ctx.bezierCurveTo(cx - rw - 2.2, top - 3 - extra, cx + rw + 2.2, top - 3 - extra, cx + rw + 1.2, cy + side);
    ctx.lineTo(cx + rw - 0.4, cy - rh * 0.25);
    ctx.quadraticCurveTo(cx + rw * 0.4, top + fringe + 1, cx, top + fringe);
    ctx.quadraticCurveTo(cx - rw * 0.5, top + fringe + 1.5, cx - rw + 0.4, cy - rh * 0.25);
    ctx.closePath();
    ctx.fill();
  };
  switch (st) {
    case 'bald':
      // calvo: pelo solo a los lados y brillo
      ctx.fillStyle = alpha(hair, 0.7);
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(cx + s * (rw - 0.8), cy - 2.5, 0.9, 3.2, s * 0.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ell(ctx, cx - rw * 0.35, top + 3.5, 3.5, 1.6, -0.4);
      ctx.fill();
      break;
    case 'buzz':
      ctx.fillStyle = alpha(hair, 0.55);
      ctx.beginPath();
      ctx.moveTo(cx - rw, cy - 3);
      ctx.bezierCurveTo(cx - rw - 0.5, top - 1, cx + rw + 0.5, top - 1, cx + rw, cy - 3);
      ctx.quadraticCurveTo(cx, top + 4, cx - rw, cy - 3);
      ctx.fill();
      break;
    case 'slick':
      cap(4.5, -2);
      // engominado hacia atrás: líneas de peine siguiendo la cabeza
      ctx.strokeStyle = alpha(hairHi, 0.55);
      ctx.lineWidth = 0.6;
      for (let k = 0; k < 4; k++) {
        ctx.beginPath();
        ctx.ellipse(cx + 2, cy - 1, rw * (0.95 - k * 0.12), rh * (0.98 - k * 0.1), 0, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ell(ctx, cx - rw * 0.3, top + 1, 4, 1.2, -0.2);
      ctx.fill();
      break;
    case 'quiff': {
      // tupé alto y cuidado
      cap(5, -3);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx - rw * 0.9, top + 3);
      ctx.bezierCurveTo(cx - rw * 0.9, top - 9, cx + rw * 1.1, top - 11, cx + rw * 0.9, top + 2);
      ctx.quadraticCurveTo(cx, top + 6, cx - rw * 0.9, top + 3);
      ctx.fill();
      strands(ctx, alpha(hairHi, 0.8), cx - rw * 0.6, top - 5, cx + rw * 0.6, top + 2, 6, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ell(ctx, cx - 2, top - 4, 4, 1.2, -0.3);
      ctx.fill();
      break;
    }
    case 'mop':
      cap(8.5, 1, 1);
      strands(ctx, alpha(hairHi, 0.6), cx - rw * 0.8, top, cx + rw * 0.6, top + 8, 8, -1.2);
      break;
    case 'mullet':
    case 'short':
      cap(5.5, st === 'mullet' ? 3 : -1);
      strands(ctx, alpha(hairHi, 0.55), cx - rw * 0.7, top + 1, cx + rw * 0.7, top + 5, 7, 1.5);
      break;
    case 'long':
    case 'longcurly': {
      // raya al medio y mechones a los lados de la cara
      cap(5, 6);
      ctx.fillStyle = g;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + s * 1, top + 1);
        ctx.bezierCurveTo(cx + s * rw * 0.9, top + 2, cx + s * (rw + 1.5), cy, cx + s * (rw + 0.8), cy + rh * 0.55);
        ctx.lineTo(cx + s * (rw - 1.8), cy - 1);
        ctx.quadraticCurveTo(cx + s * rw * 0.5, top + 6, cx + s * 1, top + 4);
        ctx.fill();
      }
      strands(ctx, alpha(hairHi, 0.6), cx - rw * 0.8, top + 1, cx - 2, top + 6, 4, -1);
      strands(ctx, alpha(hairHi, 0.6), cx + 2, top + 1, cx + rw * 0.8, top + 6, 4, 1);
      if (st === 'longcurly')
        for (let k = 0; k < 6; k++) {
          ctx.strokeStyle = alpha(hairHi, 0.85);
          ctx.lineWidth = 0.7;
          ctx.beginPath();
          ctx.arc(cx - rw + k * rw * 0.4, top + 1.5 + (k % 2), 1.6, Math.PI * 0.8, Math.PI * 2);
          ctx.stroke();
        }
      break;
    }
    case 'fluffy':
    case 'curls': {
      // pelo rizado con volumen
      cap(4.5, -1, 2);
      for (let k = 0; k < 11; k++) {
        const a = Math.PI + (k / 10) * Math.PI;
        const x = cx + Math.cos(a) * (rw + 1.5);
        const y = cy - 3 + Math.sin(a) * (rh + 1.5);
        ctx.fillStyle = k % 2 ? hair : tone(hair, -0.12);
        ell(ctx, x, y, 3.4, 3.1);
        ctx.fill();
        ctx.strokeStyle = alpha(hairHi, 0.85);
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.arc(x - 0.4, y - 0.4, 1.7, Math.PI * 0.9, Math.PI * 1.9);
        ctx.stroke();
      }
      break;
    }
    case 'mohawk':
      ctx.fillStyle = alpha(hair, 0.45);
      ctx.beginPath();
      ctx.moveTo(cx - rw, cy - 3);
      ctx.bezierCurveTo(cx - rw, top - 1, cx + rw, top - 1, cx + rw, cy - 3);
      ctx.quadraticCurveTo(cx, top + 4, cx - rw, cy - 3);
      ctx.fill();
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx - 3, top + 3);
      for (let k = 0; k <= 4; k++) ctx.lineTo(cx - 3 + k * 1.5, top - 8 - (k % 2) * 2);
      ctx.lineTo(cx + 3.5, top + 3);
      ctx.closePath();
      ctx.fill();
      break;
    case 'bun':
      cap(4, -2);
      break;
    case 'ponytail':
      cap(4.5, -1);
      break;
  }
}

function drawHeadwear(ctx: C, L: Look, cx: number, cy: number, rw: number, rh: number): void {
  const h = L.headwear;
  if (!h) return;
  const top = cy - rh;
  const c = col(h.color);
  ctx.fillStyle = lin(ctx, cx - rw, top - 6, cx + rw, top + 4, [[0, tone(h.color, 0.25)], [1, tone(h.color, -0.35)]]);
  if (h.kind === 'hat') {
    // sombrero de ala (Cristina)
    ell(ctx, cx, top + 3.5, rw + 9, 3.2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - rw * 0.85, top + 3);
    ctx.bezierCurveTo(cx - rw * 0.9, top - 9, cx + rw * 0.9, top - 9, cx + rw * 0.85, top + 3);
    ctx.fill();
    ctx.fillStyle = col(h.band ?? 'pink');
    ctx.fillRect(cx - rw * 0.86, top - 0.5, rw * 1.72, 2.2);
    return;
  }
  // gorra
  ctx.beginPath();
  ctx.moveTo(cx - rw - 1, top + 5);
  ctx.bezierCurveTo(cx - rw - 1, top - 7, cx + rw + 1, top - 7, cx + rw + 1, top + 5);
  ctx.closePath();
  ctx.fill();
  if (h.kind === 'cap') {
    ctx.fillStyle = tone(h.color, -0.3);
    ell(ctx, cx, top + 5.5, rw + 2, 2.4);
    ctx.fill();
    if (h.band) {
      ctx.fillStyle = col(h.band);
      ctx.fillRect(cx - rw - 0.5, top + 2.5, rw * 2 + 1, 1.4);
      ctx.fillStyle = col(h.band);
      ell(ctx, cx, top - 1.5, 2, 1.6);
      ctx.fill();
    }
  } else {
    // gorra hacia atrás: visera hacia la nuca, con botón
    ctx.fillStyle = tone(h.color, -0.35);
    ctx.fillRect(cx - rw - 0.5, top + 3.5, rw * 2 + 1, 2);
    ctx.fillStyle = '#fff';
    ctx.fillRect(cx - 3, top - 0.5, 6, 1.6);
    ctx.fillStyle = tone(h.color, 0.3);
    ell(ctx, cx, top - 3.6, 1.2, 1);
    ctx.fill();
  }
  void c;
}

function drawCigar(ctx: C, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.12);
  ctx.fillStyle = lin(ctx, 0, -1.6, 0, 1.6, [[0, '#a8683a'], [1, '#5a3418']]);
  ctx.fillRect(0, -1.6, 15, 3.2);
  ctx.fillStyle = col('goldDark');
  ctx.fillRect(2, -1.6, 2.2, 3.2);
  ctx.fillStyle = '#ff8a3a';
  ell(ctx, 15, 0, 1.2, 1.6);
  ctx.fill();
  ctx.restore();
  // humo
  ctx.strokeStyle = 'rgba(220,220,235,0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 15, y - 3);
  ctx.bezierCurveTo(x + 19, y - 8, x + 13, y - 12, x + 18, y - 18);
  ctx.stroke();
}

function drawSandwich(ctx: C): void {
  // bocadillo de Oier, abajo a la derecha
  const x = 46;
  const y = 52;
  ctx.fillStyle = lin(ctx, x, y - 4, x, y + 6, [[0, '#f2c46e'], [1, '#b8742c']]);
  ell(ctx, x + 7, y, 9, 3.6, -0.15);
  ctx.fill();
  ctx.fillStyle = col('feltLight');
  ctx.fillRect(x - 1, y + 1.2, 16, 1.4);
  ctx.fillStyle = col('red');
  ctx.fillRect(x, y + 2.4, 15, 1.2);
  ctx.fillStyle = lin(ctx, x, y + 3, x, y + 8, [[0, '#e6b25e'], [1, '#a5662a']]);
  ell(ctx, x + 7, y + 4.6, 8.5, 2.6, -0.15);
  ctx.fill();
}

function drawShadow(ctx: C): void {
  ctx.fillStyle = '#05030a';
  ell(ctx, 32, 28, 13, 15);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(4, 66);
  ctx.bezierCurveTo(8, 46, 20, 45, 32, 45);
  ctx.bezierCurveTo(44, 45, 56, 46, 60, 66);
  ctx.fill();
  for (const s of [-1, 1]) {
    ctx.fillStyle = rad(ctx, 32 + s * 5.5, 28, 0, 32 + s * 5.5, 28, 4, [[0, 'rgba(255,60,60,0.95)'], [1, 'rgba(255,60,60,0)']]);
    ctx.fillRect(32 + s * 5.5 - 4, 24, 8, 8);
    ctx.fillStyle = '#ff5a5a';
    ell(ctx, 32 + s * 5.5, 28, 1.8, 0.8);
    ctx.fill();
  }
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = col('night0');
  ctx.strokeRect(0.75, 0.75, 62.5, 62.5);
}

/** Crea una textura de retrato HD con filtro suave. */
export function makePortraitTexture(scene: Phaser.Scene, key: string, look: Look): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex = scene.textures.createCanvas(key, PORTRAIT_SIZE, PORTRAIT_SIZE)!;
  const ctx = tex.getContext();
  drawPortraitHD(ctx, look);
  tex.refresh();
  tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
}
