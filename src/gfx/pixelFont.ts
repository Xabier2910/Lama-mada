import Phaser from 'phaser';
import { wrapLines } from './wrap';
export { wrapLines };

/**
 * Fuente bitmap generada a partir de "Press Start 2P" (incluida en el proyecto con @fontsource).
 * Cada glifo se dibuja una vez en un canvas y se umbraliza el alfa: los píxeles quedan 100 % opacos
 * o transparentes, sin antialiasing, así que al escalar la pantalla se ven nítidos.
 * Hay una textura por tamaño y color, creada la primera vez que se usa.
 */
export const PIXEL_FONT_FAMILY = '"Press Start 2P"';

const ASCII = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');
const EXTRA = 'ÁÉÍÓÚáéíóúÑñÜüÇç¡¿·ºª€àèìòùâêîôû▸…—–‘’“”•≡';
export const PIXEL_FONT_CHARS = ASCII + EXTRA;

/** Alto de la celda: la fuente ocupa `size` px; se deja margen para tildes y descendentes. */
export function cellHeight(size: number): number {
  return size + Math.ceil(size / 4);
}

export function pixelFontKey(scene: Phaser.Scene, size: number, color: string): string {
  const key = `pf-${size}-${color.replace('#', '')}`;
  if (scene.cache.bitmapFont.exists(key)) return key;
  const chars = PIXEL_FONT_CHARS;
  const cw = size;
  const ch = cellHeight(size);
  const top = Math.ceil(size / 8); // hueco para las tildes de las minúsculas
  const tex = scene.textures.createCanvas(key, chars.length * cw, ch)!;
  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = false;
  ctx.font = `${size}px ${PIXEL_FONT_FAMILY}`;
  ctx.textBaseline = 'top';
  ctx.fillStyle = color;
  [...chars].forEach((c, i) => ctx.fillText(c, i * cw, top));
  // umbral: cada píxel es todo o nada
  const img = ctx.getImageData(0, 0, chars.length * cw, ch);
  const r = parseInt(color.slice(1, 3), 16);
  const g = parseInt(color.slice(3, 5), 16);
  const b = parseInt(color.slice(5, 7), 16);
  for (let p = 0; p < img.data.length; p += 4) {
    const on = img.data[p + 3] >= 110;
    img.data[p] = r;
    img.data[p + 1] = g;
    img.data[p + 2] = b;
    img.data[p + 3] = on ? 255 : 0;
  }
  ctx.putImageData(img, 0, 0);
  tex.refresh();
  const data = Phaser.GameObjects.RetroFont.Parse(scene, {
    image: key,
    width: cw,
    height: ch,
    chars,
    charsPerRow: chars.length,
    'spacing.x': 0,
    'spacing.y': 0,
    'offset.x': 0,
    'offset.y': 0,
    lineSpacing: 0,
  } as unknown as Phaser.Types.GameObjects.BitmapText.RetroFontConfig);
  scene.cache.bitmapFont.add(key, data);
  return key;
}

export interface PixelTextOpts {
  size: number;
  color: string;
  align: 'left' | 'center' | 'right';
  wrap?: number;
  lineSpacing: number;
}

/**
 * Texto pixel nítido (BitmapText) con la misma interfaz que usaba el resto del juego:
 * setColor, setWordWrapWidth, getWrappedText...
 */
export class PixelText extends Phaser.GameObjects.BitmapText {
  private raw!: string;
  private wrapW!: number;
  private fsize!: number;

  constructor(scene: Phaser.Scene, x: number, y: number, s: string, o: PixelTextOpts) {
    super(scene, x, y, pixelFontKey(scene, o.size, o.color), '');
    this.fsize = o.size;
    this.wrapW = o.wrap ?? 0;
    this.setLineSpacing(o.lineSpacing - (cellHeight(o.size) - o.size));
    if (o.align === 'center') this.setCenterAlign();
    else if (o.align === 'right') this.setRightAlign();
    this.setText(s);
    scene.add.existing(this);
  }

  override setText(value: string | string[]): this {
    const v = Array.isArray(value) ? value.join('\n') : String(value ?? '');
    this.raw = v;
    if (this.fsize === undefined) return super.setText(v);
    return super.setText(this.wrapW ? wrapLines(v, this.wrapW, this.fsize).join('\n') : v);
  }

  setColor(color: string): this {
    this.setFont(pixelFontKey(this.scene, this.fsize, color));
    return this;
  }

  setWordWrapWidth(w: number): this {
    this.wrapW = w;
    return this.setText(this.raw);
  }

  getWrappedText(text: string): string[] {
    return this.wrapW ? wrapLines(text, this.wrapW, this.fsize) : text.split('\n');
  }

  /** Compatibilidad: el texto bitmap ya es nítido a cualquier escala. */
  setResolution(_r: number): this {
    return this;
  }
}
