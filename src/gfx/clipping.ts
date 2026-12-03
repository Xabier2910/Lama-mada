import Phaser from 'phaser';
import { createRng } from '../core/rng';

/**
 * Recortes de periódico y el ticket del bote, dibujados en alta resolución (letra de imprenta de verdad)
 * para que se puedan leer. Se muestran por encima del juego con hdOverlay, como los retratos.
 */
export interface Paper {
  masthead: string;
  date: string;
  price: string;
  section: string;
  headline: string;
  subhead: string;
  body: string[];
  photo?: string;
}

export interface Ticket {
  title: string;
  amount: string;
  winner: string;
  date: string;
  machine: string;
  signature: string;
}

export const CLIP_W = 760;
export const CLIP_H = 940;
const SERIF = 'Georgia, "Times New Roman", Times, serif';
const INK = '#221a12';

/** Parte un texto en líneas que quepan en `w` píxeles. */
function wrap(ctx: CanvasRenderingContext2D, text: string, w: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    const t = cur ? `${cur} ${word}` : word;
    if (ctx.measureText(t).width > w && cur) {
      lines.push(cur);
      cur = word;
    } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Justifica una línea repartiendo el espacio entre palabras. */
function justify(ctx: CanvasRenderingContext2D, line: string, x: number, y: number, w: number): void {
  const words = line.split(' ');
  if (words.length < 2) return void ctx.fillText(line, x, y);
  const total = words.reduce((a, s) => a + ctx.measureText(s).width, 0);
  const gap = (w - total) / (words.length - 1);
  let cx = x;
  for (const s of words) {
    ctx.fillText(s, cx, y);
    cx += ctx.measureText(s).width + gap;
  }
}

/** Borde rasgado de papel. */
function tornPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number): void {
  const r = createRng(seed);
  const j = () => (r.next() - 0.5) * 14;
  ctx.beginPath();
  ctx.moveTo(x + j(), y + j());
  for (let px = x; px <= x + w; px += 18) ctx.lineTo(px, y + j());
  for (let py = y; py <= y + h; py += 18) ctx.lineTo(x + w + j(), py);
  for (let px = x + w; px >= x; px -= 18) ctx.lineTo(px, y + h + j());
  for (let py = y + h; py >= y; py -= 18) ctx.lineTo(x + j(), py);
  ctx.closePath();
}

function paperBase(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number, color = '#efe3c4'): void {
  const r = createRng(seed);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetX = 8;
  ctx.shadowOffsetY = 10;
  tornPath(ctx, 24, 20, w - 48, h - 44, seed);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
  ctx.save();
  tornPath(ctx, 24, 20, w - 48, h - 44, seed);
  ctx.clip();
  // papel amarillento: manchas, grano y un pliegue
  const g = ctx.createRadialGradient(w * 0.4, h * 0.35, 40, w / 2, h / 2, w * 0.8);
  g.addColorStop(0, 'rgba(255,250,230,0.35)');
  g.addColorStop(1, 'rgba(150,110,50,0.35)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = `rgba(80,60,30,${r.next() * 0.08})`;
    ctx.fillRect(r.next() * w, r.next() * h, 1.5, 1.5);
  }
  for (let i = 0; i < 3; i++) {
    const cx = 80 + r.next() * (w - 160);
    const cy = 80 + r.next() * (h - 160);
    const m = ctx.createRadialGradient(cx, cy, 2, cx, cy, 40 + r.next() * 50);
    m.addColorStop(0, 'rgba(140,100,40,0.18)');
    m.addColorStop(1, 'rgba(140,100,40,0)');
    ctx.fillStyle = m;
    ctx.fillRect(cx - 100, cy - 100, 200, 200);
  }
  const fold = h * 0.52;
  const fg = ctx.createLinearGradient(0, fold - 8, 0, fold + 8);
  fg.addColorStop(0, 'rgba(0,0,0,0)');
  fg.addColorStop(0.5, 'rgba(90,60,20,0.18)');
  fg.addColorStop(1, 'rgba(255,255,255,0.12)');
  ctx.fillStyle = fg;
  ctx.fillRect(0, fold - 8, w, 16);
}

/** Dibuja un recorte de periódico legible. */
export function drawPaper(ctx: CanvasRenderingContext2D, p: Paper, seed: number): void {
  const W = CLIP_W;
  const H = CLIP_H;
  paperBase(ctx, W, H, seed);
  const L = 70;
  const R = W - 70;
  const CW = R - L;
  ctx.fillStyle = INK;
  ctx.textBaseline = 'alphabetic';
  // cabecera
  ctx.textAlign = 'center';
  ctx.font = `bold 52px ${SERIF}`;
  ctx.fillText(p.masthead, W / 2, 104);
  ctx.fillRect(L, 120, CW, 3);
  ctx.font = `italic 19px ${SERIF}`;
  ctx.textAlign = 'left';
  ctx.fillText(p.date, L, 146);
  ctx.textAlign = 'right';
  ctx.fillText(p.price, R, 146);
  ctx.fillRect(L, 156, CW, 1.5);
  // sección, titular y entradilla
  ctx.textAlign = 'left';
  ctx.font = `bold 17px ${SERIF}`;
  ctx.fillStyle = '#7a1f1f';
  ctx.fillText(p.section, L, 190);
  ctx.fillStyle = INK;
  ctx.font = `bold 50px ${SERIF}`;
  let y = 246;
  for (const l of wrap(ctx, p.headline, CW)) {
    ctx.fillText(l, L, y);
    y += 54;
  }
  ctx.font = `italic 23px ${SERIF}`;
  y += 2;
  for (const l of wrap(ctx, p.subhead, CW)) {
    ctx.fillText(l, L, y);
    y += 30;
  }
  y += 10;
  // foto con pie
  if (p.photo) {
    const ph = 150;
    const pw = 260;
    const px = R - pw;
    const r = createRng(seed + 7);
    ctx.fillStyle = '#3a342c';
    ctx.fillRect(px, y, pw, ph);
    for (let i = 0; i < 900; i++) {
      const v = Math.floor(60 + r.next() * 120);
      ctx.fillStyle = `rgba(${v},${v - 6},${v - 14},0.55)`;
      ctx.beginPath();
      ctx.arc(px + r.next() * pw, y + r.next() * ph, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    // siluetas del edificio con su rótulo
    ctx.fillStyle = 'rgba(20,16,12,0.75)';
    ctx.fillRect(px + 30, y + 40, pw - 60, ph - 40);
    ctx.fillStyle = 'rgba(230,220,200,0.6)';
    ctx.font = `bold 22px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.fillText('LAMA MADA', px + pw / 2, y + 30);
    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    ctx.font = `italic 15px ${SERIF}`;
    let cy = y + ph + 20;
    for (const l of wrap(ctx, p.photo, pw)) {
      ctx.fillText(l, px, cy);
      cy += 18;
    }
    // el texto va en la columna de la izquierda junto a la foto y luego a todo el ancho
    var photoBottom = cy + 4;
    var photoLeft = px - 22;
  } else {
    photoBottom = 0;
    photoLeft = R;
  }
  ctx.font = `20px ${SERIF}`;
  const lh = 27;
  for (const para of p.body) {
    let first = true;
    const words = para.split(/\s+/);
    let cur = '';
    const flush = (last: boolean) => {
      const w = (y < photoBottom ? photoLeft : R) - L - (first ? 22 : 0);
      const x = L + (first ? 22 : 0);
      if (last) ctx.fillText(cur, x, y);
      else justify(ctx, cur, x, y, w);
      y += lh;
      first = false;
      cur = '';
    };
    for (const word of words) {
      const w = (y < photoBottom ? photoLeft : R) - L - (first ? 22 : 0);
      const t = cur ? `${cur} ${word}` : word;
      if (ctx.measureText(t).width > w && cur) {
        flush(false);
        cur = word;
      } else cur = t;
      if (y > H - 70) break;
    }
    if (cur) flush(true);
    y += 6;
    if (y > H - 70) break;
  }
  ctx.restore();
}

/** Dibuja el ticket del bote (papel térmico con la firma). */
export function drawTicket(ctx: CanvasRenderingContext2D, t: Ticket, seed: number): void {
  const W = CLIP_W;
  const H = CLIP_H;
  ctx.save();
  ctx.translate(110, 60);
  paperBase(ctx, W - 220, H - 120, seed, '#f4f0e6');
  const w = W - 220;
  const MONO = '"Courier New", Courier, monospace';
  ctx.fillStyle = '#2a2a3a';
  ctx.textAlign = 'center';
  ctx.font = `bold 30px ${MONO}`;
  ctx.fillText('★ LAMA MADA ★', w / 2, 110);
  ctx.font = `18px ${MONO}`;
  ctx.fillText('CASINO · NEON BAY', w / 2, 140);
  ctx.fillText('- - - - - - - - - - - - - - - -', w / 2, 175);
  ctx.font = `bold 34px ${MONO}`;
  ctx.fillText(t.title, w / 2, 240);
  ctx.font = `bold 72px ${MONO}`;
  ctx.fillStyle = '#7a1f1f';
  ctx.fillText(t.amount, w / 2, 340);
  ctx.fillStyle = '#2a2a3a';
  ctx.font = `22px ${MONO}`;
  ctx.fillText('FICHAS', w / 2, 375);
  ctx.fillText('- - - - - - - - - - - - - - - -', w / 2, 420);
  ctx.textAlign = 'left';
  ctx.font = `24px ${MONO}`;
  const rows: [string, string][] = [
    ['GANADOR:', t.winner],
    ['FECHA:', t.date],
  ];
  rows.forEach(([k, v], i) => {
    ctx.fillText(k, 60, 480 + i * 44);
    ctx.font = `bold 24px ${MONO}`;
    ctx.fillText(v, 230, 480 + i * 44);
    ctx.font = `24px ${MONO}`;
  });
  ctx.font = `18px ${MONO}`;
  ctx.fillText(t.machine, 60, 590);
  ctx.textAlign = 'center';
  ctx.fillText('- - - - - - - - - - - - - - - -', w / 2, 630);
  ctx.font = `18px ${MONO}`;
  ctx.fillText('PAGAR AL PORTADOR EN CAJA', w / 2, 670);
  // firma a mano
  ctx.font = `italic 44px ${SERIF}`;
  ctx.fillStyle = '#1b2f7a';
  ctx.fillText(t.signature, w / 2, 740);
  ctx.strokeStyle = '#1b2f7a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 110, 752);
  ctx.bezierCurveTo(w / 2 - 40, 770, w / 2 + 40, 738, w / 2 + 120, 756);
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

/** Crea (una vez) la textura del recorte o del ticket. */
export function clippingTexture(scene: Phaser.Scene, id: string, paper?: Paper, ticket?: Ticket): string {
  const key = `clip-${id}`;
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, CLIP_W, CLIP_H)!;
  const ctx = tex.getContext();
  const seed = [...id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7);
  if (paper) drawPaper(ctx, paper, seed);
  else if (ticket) drawTicket(ctx, ticket, seed);
  tex.refresh();
  tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
  return key;
}

/** Pantalla de error 404 de navegador (estilo clásico: fondo blanco, Arial y un robot roto). Sin logos de marcas. */
export function fake404Texture(scene: Phaser.Scene): string {
  const key = 'fake-404';
  if (scene.textures.exists(key)) return key;
  const W = 1280;
  const H = 720;
  const tex = scene.textures.createCanvas(key, W, H)!;
  const ctx = tex.getContext();
  const F = 'Arial, Helvetica, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  // barra del navegador
  ctx.fillStyle = '#f1f3f4';
  ctx.fillRect(0, 0, W, 56);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(150, 12, 820, 32, 16);
  ctx.fill();
  ctx.fillStyle = '#5f6368';
  ctx.font = `16px ${F}`;
  ctx.fillText('lama-mada.casino/recepcion/esquina', 176, 34);
  ctx.fillStyle = '#9aa0a6';
  for (const [x, ch] of [[30, '←'], [70, '→'], [110, '↻']] as [number, string][]) {
    ctx.font = `22px ${F}`;
    ctx.fillText(ch, x, 36);
  }
  // texto del error
  const L = 150;
  ctx.fillStyle = '#222222';
  ctx.font = `bold 30px ${F}`;
  ctx.fillText('404.', L, 190);
  const w404 = ctx.measureText('404. ').width;
  ctx.fillStyle = '#777777';
  ctx.font = `30px ${F}`;
  ctx.fillText('Ha habido un error.', L + w404, 190);
  ctx.fillStyle = '#222222';
  ctx.font = `21px ${F}`;
  ctx.fillText('No se ha encontrado la URL solicitada', L, 250);
  ctx.fillText('/recepcion/esquina en este servidor.', L, 280);
  ctx.fillStyle = '#777777';
  ctx.fillText('Eso es todo lo que sabemos.', L, 315);
  // robot roto
  const rx = 900;
  const ry = 210;
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#9aa0a6';
  ctx.fillStyle = '#e8eaed';
  ctx.save();
  ctx.translate(rx, ry);
  ctx.rotate(-0.18);
  ctx.beginPath();
  ctx.roundRect(0, 60, 150, 170, 18); // cuerpo
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(15, 0, 120, 70, 14); // cabeza
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#5f6368';
  ctx.font = `bold 34px ${F}`;
  ctx.fillText('x', 38, 48);
  ctx.fillText('x', 92, 48);
  ctx.beginPath();
  ctx.moveTo(75, 0);
  ctx.lineTo(75, -28);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(75, -34, 7, 0, Math.PI * 2);
  ctx.fill();
  // brazo suelto
  ctx.beginPath();
  ctx.roundRect(160, 120, 90, 26, 12);
  ctx.fillStyle = '#e8eaed';
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  // tornillos y piezas por el suelo
  ctx.fillStyle = '#9aa0a6';
  for (const [x, y] of [[870, 500], [1100, 515], [1150, 470], [960, 530]]) {
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillRect(1010, 505, 40, 10);
  tex.refresh();
  tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
  return key;
}
