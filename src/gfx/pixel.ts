import Phaser from 'phaser';
import { PAL, type PalName } from './palette';

export type Ctx = CanvasRenderingContext2D;

/** Crea (o reemplaza) una textura de canvas y la dibuja con `draw`. */
export function makeTexture(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  draw: (ctx: Ctx) => void,
): Phaser.Textures.CanvasTexture {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex = scene.textures.createCanvas(key, w, h)!;
  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  tex.refresh();
  return tex;
}

/** Igual que makeTexture pero dividiendo la textura en frames de fw x fh (numerados 0..n). */
export function makeSheet(
  scene: Phaser.Scene,
  key: string,
  fw: number,
  fh: number,
  frames: number,
  draw: (ctx: Ctx, frame: number, ox: number, oy: number) => void,
): Phaser.Textures.CanvasTexture {
  const tex = makeTexture(scene, key, fw * frames, fh, (ctx) => {
    for (let i = 0; i < frames; i++) draw(ctx, i, i * fw, 0);
  });
  for (let i = 0; i < frames; i++) tex.add(i, 0, i * fw, 0, fw, fh);
  return tex;
}

export function rect(ctx: Ctx, x: number, y: number, w: number, h: number, color: PalName | string): void {
  ctx.fillStyle = (PAL as Record<string, string>)[color] ?? color;
  ctx.fillRect(x, y, w, h);
}

export function dot(ctx: Ctx, x: number, y: number, color: PalName | string): void {
  rect(ctx, x, y, 1, 1, color);
}

/** Contorno de 1 px. */
export function outline(ctx: Ctx, x: number, y: number, w: number, h: number, color: PalName | string): void {
  rect(ctx, x, y, w, 1, color);
  rect(ctx, x, y + h - 1, w, 1, color);
  rect(ctx, x, y, 1, h, color);
  rect(ctx, x + w - 1, y, 1, h, color);
}

/**
 * Dibuja un sprite descrito como filas de caracteres. Cada carácter se busca en `map`
 * (nombre de paleta o color). '.' y ' ' son transparentes.
 */
export function pix(
  ctx: Ctx,
  rows: readonly string[],
  map: Record<string, PalName | string>,
  ox = 0,
  oy = 0,
  flipX = false,
): void {
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const c = row[x];
      if (c === '.' || c === ' ') continue;
      const col = map[c];
      if (!col) continue;
      const dx = flipX ? row.length - 1 - x : x;
      dot(ctx, ox + dx, oy + y, col);
    }
  }
}

/** Patrón de tramado 2x2 (dithering) entre dos colores. */
export function dither(ctx: Ctx, x: number, y: number, w: number, h: number, a: PalName, b: PalName, density = 0.5): void {
  const bayer = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
  ];
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const t = (bayer[(y + j) & 3][(x + i) & 3] + 0.5) / 16;
      dot(ctx, x + i, y + j, t < density ? b : a);
    }
}

/** Degradado vertical tramado entre una lista de colores. */
export function gradient(ctx: Ctx, x: number, y: number, w: number, h: number, colors: PalName[]): void {
  const seg = h / (colors.length - 1);
  for (let j = 0; j < h; j++) {
    const k = Math.min(colors.length - 2, Math.floor(j / seg));
    const t = (j - k * seg) / seg;
    for (let i = 0; i < w; i++) {
      const bayer = [
        [0, 8, 2, 10],
        [12, 4, 14, 6],
        [3, 11, 1, 9],
        [15, 7, 13, 5],
      ][(y + j) & 3][(x + i) & 3];
      dot(ctx, x + i, y + j, (bayer + 0.5) / 16 < t ? colors[k + 1] : colors[k]);
    }
  }
}

/** Círculo relleno pixelado. */
export function disc(ctx: Ctx, cx: number, cy: number, r: number, color: PalName | string): void {
  for (let y = -r; y <= r; y++)
    for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.8) dot(ctx, cx + x, cy + y, color);
}
