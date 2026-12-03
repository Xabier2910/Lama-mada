import Phaser from 'phaser';
import { COL, PAL } from '../gfx/palette';
import { sfx } from '../audio/sfx';
import { PixelText } from '../gfx/pixelFont';
export { PixelText };

export const FONT = '"Press Start 2P", monospace';

export interface TextOpts {
  size?: number;
  color?: string;
  align?: 'left' | 'center' | 'right';
  wrap?: number;
  origin?: [number, number];
  lineSpacing?: number;
}

/**
 * La fuente pixel dibuja las mayúsculas acentuadas apretadas (parecen minúsculas):
 * como en los juegos de la época, se quitan las tildes de las mayúsculas.
 */
export function fixCaps(s: string): string {
  return s.replace(/[ÁÉÍÓÚ]/g, (c) => ({ Á: 'A', É: 'E', Í: 'I', Ó: 'O', Ú: 'U' })[c]!);
}

/** Texto con la fuente pixel (8 px por defecto), como BitmapText nítido. */
export function txt(scene: Phaser.Scene, x: number, y: number, s: string, o: TextOpts = {}): PixelText {
  const t = new PixelText(scene, Math.round(x), Math.round(y), fixCaps(s), {
    size: o.size ?? 8,
    color: o.color ?? PAL.white,
    align: o.align ?? 'left',
    wrap: o.wrap,
    lineSpacing: o.lineSpacing ?? 3,
  });
  if (o.origin) t.setOrigin(o.origin[0], o.origin[1]);
  return t;
}

export function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** Texto con la fuente mini 3x5 (BitmapText). */
export function mini(
  scene: Phaser.Scene,
  x: number,
  y: number,
  s: string,
  variant: '' | 'dark' | 'gold' | 'red' | 'cyan' | 'pink' = '',
): Phaser.GameObjects.BitmapText {
  return scene.add.bitmapText(Math.round(x), Math.round(y), variant ? `mini-${variant}` : 'mini', stripAccents(s));
}

export type PanelStyle = 'dark' | 'neon' | 'gold' | 'felt' | 'light';

const PANEL_STYLES: Record<PanelStyle, { fill: number; border: number; inner: number }> = {
  dark: { fill: COL.night1, border: COL.lilac, inner: COL.night3 },
  neon: { fill: COL.night0, border: COL.pink, inner: COL.pinkDark },
  gold: { fill: COL.night1, border: COL.gold, inner: COL.goldDark },
  felt: { fill: COL.feltDark, border: COL.gold, inner: COL.felt },
  light: { fill: COL.white, border: COL.grey2, inner: COL.grey1 },
};

/** Panel con borde doble y esquinas recortadas, estilo menú de RPG de 16 bits. */
export function drawPanel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, style: PanelStyle = 'dark'): void {
  const s = PANEL_STYLES[style];
  g.fillStyle(s.fill, style === 'dark' || style === 'neon' ? 0.94 : 1);
  g.fillRect(x + 1, y + 1, w - 2, h - 2);
  g.fillStyle(s.border, 1);
  g.fillRect(x + 1, y, w - 2, 1);
  g.fillRect(x + 1, y + h - 1, w - 2, 1);
  g.fillRect(x, y + 1, 1, h - 2);
  g.fillRect(x + w - 1, y + 1, 1, h - 2);
  g.fillStyle(s.inner, 1);
  g.fillRect(x + 2, y + 2, w - 4, 1);
  g.fillRect(x + 2, y + 2, 1, h - 4);
}

export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, style: PanelStyle = 'dark'): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  drawPanel(g, x, y, w, h, style);
  return g;
}

export interface BtnOpts {
  w?: number;
  h?: number;
  style?: PanelStyle;
  color?: string;
  size?: number;
  disabled?: boolean;
  sound?: boolean;
  /** Texto en varias líneas alineado a la izquierda (requiere w). */
  wrap?: boolean;
}

/** Botón pixel art clicable/tocable. */
export class Btn extends Phaser.GameObjects.Container {
  label: PixelText;
  private bg: Phaser.GameObjects.Graphics;
  private _disabled = false;
  private _selected = false;
  bw: number;
  bh: number;
  private style: PanelStyle;
  private baseColor: string;

  constructor(scene: Phaser.Scene, x: number, y: number, text: string, private onClick: () => void, o: BtnOpts = {}) {
    super(scene, Math.round(x), Math.round(y));
    this.style = o.style ?? 'dark';
    this.baseColor = o.color ?? PAL.white;
    this.label = txt(scene, 0, 0, text, {
      size: o.size ?? 8,
      color: this.baseColor,
      align: o.wrap ? 'left' : 'center',
      wrap: o.wrap && o.w ? o.w - 10 : undefined,
      lineSpacing: 2,
    });
    this.bw = o.w ?? Math.max(24, this.label.width + 10);
    this.bh = o.h ?? (o.wrap ? this.label.height + 6 : 14);
    this.label.setPosition(
      o.wrap ? 5 : Math.round((this.bw - this.label.width) / 2),
      Math.round((this.bh - this.label.height) / 2) + 1,
    );
    this.bg = scene.add.graphics();
    this.add([this.bg, this.label]);
    this.setSize(this.bw, this.bh);
    this.checkFit();
    this.setInteractive(new Phaser.Geom.Rectangle(this.bw / 2, this.bh / 2, this.bw, this.bh), Phaser.Geom.Rectangle.Contains);
    this.on('pointerover', () => this.setSelected(true));
    this.on('pointerout', () => this.setSelected(false));
    this.on('pointerup', (_p: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
      ev?.stopPropagation?.();
      this.activate(o.sound !== false);
    });
    this.setDisabled(!!o.disabled);
    scene.add.existing(this);
  }

  /** En desarrollo, registra los botones cuyo texto no cabe (se revisan con tests de pantalla). */
  private checkFit(): void {
    if (this.label.width > this.bw - 4 && typeof window !== 'undefined') {
      const w = window as unknown as { __overflows?: string[] };
      (w.__overflows ??= []).push(`${this.scene.scene.key}: "${this.label.text}" (${this.label.width} > ${this.bw - 4})`);
    }
  }

  activate(sound = true): void {
    if (this._disabled || !this.visible) return;
    if (sound) sfx('select');
    this.onClick();
  }

  setText(s: string): this {
    this.label.setText(fixCaps(s));
    this.checkFit();
    this.label.setPosition(Math.round((this.bw - this.label.width) / 2), Math.round((this.bh - this.label.height) / 2) + 1);
    return this;
  }

  setDisabled(d: boolean): this {
    this._disabled = d;
    this.redraw();
    return this;
  }

  get disabled(): boolean {
    return this._disabled;
  }

  setSelected(s: boolean): this {
    this._selected = s;
    this.redraw();
    return this;
  }

  private redraw(): void {
    this.bg.clear();
    const style: PanelStyle = this._selected && !this._disabled ? (this.style === 'gold' ? 'neon' : 'gold') : this.style;
    drawPanel(this.bg, 0, 0, this.bw, this.bh, style);
    this.label.setColor(this._disabled ? PAL.grey2 : this._selected ? PAL.gold : this.baseColor);
  }
}

/**
 * Lista de botones navegable con teclado (flechas/WASD + Enter/Espacio/E) y ratón/táctil.
 */
export class Menu {
  index = 0;
  private handler: (e: KeyboardEvent) => void;

  constructor(private scene: Phaser.Scene, public items: Btn[], private onBack?: () => void, private horizontal = false) {
    this.handler = (e: KeyboardEvent) => this.onKey(e);
    scene.input.keyboard?.on('keydown', this.handler);
    items.forEach((b, i) => b.on('pointerover', () => this.select(i, false)));
    this.select(this.firstEnabled(), false);
    scene.events.once('shutdown', () => this.destroy());
  }

  private firstEnabled(): number {
    const i = this.items.findIndex((b) => !b.disabled && b.visible);
    return i < 0 ? 0 : i;
  }

  select(i: number, sound = true): void {
    if (!this.items.length) return;
    this.index = (i + this.items.length) % this.items.length;
    this.items.forEach((b, j) => b.setSelected(j === this.index));
    if (sound) sfx('blip');
  }

  private move(dir: number): void {
    let i = this.index;
    for (let n = 0; n < this.items.length; n++) {
      i = (i + dir + this.items.length) % this.items.length;
      if (!this.items[i].disabled && this.items[i].visible) break;
    }
    this.select(i);
  }

  private onKey(e: KeyboardEvent): void {
    if (!this.active) return;
    const prev = this.horizontal ? ['ArrowLeft', 'KeyA'] : ['ArrowUp', 'KeyW'];
    const next = this.horizontal ? ['ArrowRight', 'KeyD'] : ['ArrowDown', 'KeyS'];
    if (prev.includes(e.code)) this.move(-1);
    else if (next.includes(e.code)) this.move(1);
    else if (['Enter', 'Space', 'KeyE'].includes(e.code)) this.items[this.index]?.activate();
    else if (e.code === 'Escape' || e.code === 'Backspace') {
      if (this.onBack) {
        sfx('back');
        this.onBack();
      }
    }
  }

  active = true;

  destroy(): void {
    this.scene.input.keyboard?.off('keydown', this.handler);
  }
}

/** Fondo semitransparente que bloquea clics por debajo. */
export function blocker(scene: Phaser.Scene, alpha = 0.6): Phaser.GameObjects.Rectangle {
  const r = scene.add.rectangle(0, 0, scene.scale.width, scene.scale.height, COL.black, alpha).setOrigin(0);
  r.setInteractive();
  return r;
}

/** Marca la escena como "con ventana modal abierta" (los atajos de la escena se ignoran). */
export function modalOpen(scene: Phaser.Scene): boolean {
  return ((scene.data?.get('modal') as number) ?? 0) > 0;
}
function pushModal(scene: Phaser.Scene): () => void {
  scene.data.set('modal', ((scene.data.get('modal') as number) ?? 0) + 1);
  return () => scene.time.delayedCall(80, () => scene.data.set('modal', Math.max(0, ((scene.data.get('modal') as number) ?? 1) - 1)));
}

/** Pone una ventana modal por encima de todo y fija en pantalla (sin moverse con la cámara). */
function onTop(objs: Phaser.GameObjects.GameObject[], depth: number): void {
  for (const o of objs) {
    (o as unknown as Phaser.GameObjects.Components.Depth).setDepth?.(depth);
    (o as unknown as Phaser.GameObjects.Components.ScrollFactor).setScrollFactor?.(0);
  }
}

/** Diálogo de confirmación modal Sí/No. Devuelve los objetos para destruirlos. */
export function confirmBox(scene: Phaser.Scene, message: string, yes: string, no: string, cb: (ok: boolean) => void): void {
  const objs: Phaser.GameObjects.GameObject[] = [];
  const W = scene.scale.width;
  const H = scene.scale.height;
  objs.push(blocker(scene, 0.7));
  const w = 240;
  const t = txt(scene, W / 2, 0, message, { wrap: w - 20, align: 'center', origin: [0.5, 0] });
  const h = t.height + 44;
  const y = Math.round((H - h) / 2);
  objs.push(panel(scene, (W - w) / 2, y, w, h, 'neon'));
  t.setY(y + 10);
  objs.push(t);
  t.setDepth(1);
  let menu: Menu;
  const pop = pushModal(scene);
  const close = (ok: boolean) => {
    pop();
    menu.destroy();
    objs.forEach((o) => o.destroy());
    cb(ok);
  };
  const by = y + h - 22;
  const bNo = new Btn(scene, W / 2 - 64, by, no, () => close(false), { w: 56 });
  const bYes = new Btn(scene, W / 2 + 8, by, yes, () => close(true), { w: 56 });
  objs.push(bNo, bYes);
  // por encima de todo (HUD, tutorial) y fija en pantalla aunque la cámara se mueva
  onTop(objs, 30000);
  t.setDepth(30001);
  bNo.setDepth(30001);
  bYes.setDepth(30001);
  menu = new Menu(scene, [bNo, bYes], () => close(false), true);
}

/** Cuadro de mensaje simple con botón OK. */
export function messageBox(scene: Phaser.Scene, message: string, ok: string, cb?: () => void): void {
  const objs: Phaser.GameObjects.GameObject[] = [];
  const W = scene.scale.width;
  const H = scene.scale.height;
  objs.push(blocker(scene, 0.7));
  const w = 260;
  const t = txt(scene, W / 2, 0, message, { wrap: w - 20, align: 'center', origin: [0.5, 0] });
  const h = Math.min(H - 8, t.height + 44);
  const y = Math.round((H - h) / 2);
  objs.push(panel(scene, (W - w) / 2, y, w, h, 'gold'));
  t.setY(y + 10);
  objs.push(t);
  let menu: Menu;
  const pop = pushModal(scene);
  const b = new Btn(scene, W / 2 - 28, y + h - 22, ok, () => {
    pop();
    menu.destroy();
    objs.forEach((o) => o.destroy());
    cb?.();
  }, { w: 56 });
  objs.push(b);
  onTop(objs, 30000);
  t.setDepth(30001);
  b.setDepth(30001);
  menu = new Menu(scene, [b], undefined);
}
