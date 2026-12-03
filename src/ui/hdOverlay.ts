import Phaser from 'phaser';
import { modalOpen } from './widgets';

/**
 * Retratos en alta resolución por encima del juego. El juego se dibuja a 320x180 y se amplía, así que un
 * retrato detallado se vería pixelado; los retratos marcados con `hdPortrait(img)` se pintan además como
 * <img> encima del lienzo, en la misma posición, tamaño y transparencia, a la resolución real de la pantalla.
 */
const OVERLAYS = ['Menu', 'Settings', 'Help', 'Inventory', 'Objectives', 'DaySummary', 'Fight', 'Pager', 'Chat', 'Clipping'];
const urls = new WeakMap<object, string>();
const tracked = new Set<Phaser.GameObjects.Image>();
/** Imágenes que no se ocultan bajo los avisos (p. ej. el recorte que estás leyendo). */
const alwaysOn = new WeakSet<Phaser.GameObjects.Image>();
const els = new Map<Phaser.GameObjects.Image, HTMLImageElement>();
let layer: HTMLDivElement | null = null;
/** Cosas que se dibujan encima de todo (avisos): los retratos HD que pisen se ocultan mientras estén. */
const occluders = new Set<Phaser.GameObjects.Container>();

export function hdOccluder(c: Phaser.GameObjects.Container): void {
  occluders.add(c);
  c.once('destroy', () => occluders.delete(c));
}

export function hdPortrait<T extends Phaser.GameObjects.Image>(img: T, opts: { ignoreToasts?: boolean } = {}): T {
  tracked.add(img);
  if (opts.ignoreToasts) alwaysOn.add(img);
  img.once('destroy', () => {
    tracked.delete(img);
    els.get(img)?.remove();
    els.delete(img);
  });
  return img;
}

function urlFor(img: Phaser.GameObjects.Image): string | null {
  const src = img.texture?.getSourceImage() as HTMLCanvasElement | HTMLImageElement | undefined;
  if (!src) return null;
  let u = urls.get(src);
  if (!u) {
    u = src instanceof HTMLCanvasElement ? src.toDataURL() : (src as HTMLImageElement).src;
    urls.set(src, u);
  }
  return u;
}

function visible(img: Phaser.GameObjects.Image, game: Phaser.Game): boolean {
  if (!img.active || !img.visible || img.alpha <= 0.01) return false;
  for (let p = img.parentContainer; p; p = p.parentContainer) if (!p.visible || p.alpha <= 0.01) return false;
  const sys = img.scene?.sys;
  if (!sys || !sys.settings.visible || !(sys.isActive() || sys.isPaused())) return false;
  // tapado por un menú o una pantalla que está por encima
  const scenes = game.scene.getScenes(false);
  const idx = scenes.indexOf(img.scene);
  return !scenes.some(
    (s, i) =>
      // un menú encima, o una ventana de confirmación (con fondo oscuro) en esta escena o en una de encima
      (i > idx && OVERLAYS.includes(s.scene.key) && s.sys.isActive()) || (i >= idx && s.sys.isActive() && modalOpen(s)),
  );
}

function sync(game: Phaser.Game): void {
  if (!layer) return;
  const canvas = game.canvas;
  const rect = canvas.getBoundingClientRect();
  const host = layer.getBoundingClientRect();
  const k = rect.width / game.scale.width;
  const occ = [...occluders].filter((c) => c.active && c.visible).map((c) => c.getBounds());
  for (const img of tracked) {
    let el = els.get(img);
    if (!visible(img, game) || (!alwaysOn.has(img) && occ.some((o) => Phaser.Geom.Rectangle.Overlaps(o, img.getBounds())))) {
      if (el) el.style.display = 'none';
      continue;
    }
    if (!el) {
      el = document.createElement('img');
      el.style.cssText = 'position:absolute;pointer-events:none;image-rendering:auto;';
      layer.appendChild(el);
      els.set(img, el);
    }
    const url = urlFor(img);
    if (url && el.getAttribute('src') !== url) el.setAttribute('src', url);
    const cam = img.scene.cameras.main;
    const b = img.getBounds();
    const sf = (img.parentContainer ?? img).scrollFactorX;
    const x = (b.x - cam.scrollX * sf) * cam.zoom + cam.x;
    const y = (b.y - cam.scrollY * sf) * cam.zoom + cam.y;
    let a = img.alpha;
    for (let p = img.parentContainer; p; p = p.parentContainer) a *= p.alpha;
    el.style.display = 'block';
    el.style.left = `${rect.left - host.left + x * k}px`;
    el.style.top = `${rect.top - host.top + y * k}px`;
    el.style.width = `${b.width * cam.zoom * k}px`;
    el.style.height = `${b.height * cam.zoom * k}px`;
    el.style.opacity = String(a);
  }
}

export function installHdOverlay(game: Phaser.Game): void {
  const app = document.getElementById('app');
  if (!app || layer) return;
  layer = document.createElement('div');
  layer.id = 'hd-layer';
  layer.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:4;overflow:hidden;';
  app.appendChild(layer);
  game.events.on(Phaser.Core.Events.POST_RENDER, () => sync(game));
}
