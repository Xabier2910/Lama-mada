import { audio, noteFreq } from './engine';
import { settings } from '../core/settings';

/**
 * Música chiptune generada con Web Audio: un secuenciador de 16 pasos por compás con
 * bajo (triangular), arpegio (cuadrada), melodía (cuadrada) y batería de ruido.
 * Todas las piezas se construyen a partir de progresiones de acordes (sin archivos ni samples).
 */
export type TrackName = 'title' | 'lobby' | 'tables' | 'bar' | 'basement' | 'vip' | 'tension' | 'ending' | 'sad' | 'day' | 'latenight';

interface Track {
  bpm: number;
  bass: (string | null)[];
  arp: (string | null)[];
  lead: (string | null)[];
  drums: string;
  arpVol: number;
  leadVol: number;
  swing?: number;
}

/** Transpone una nota ("A2") n octavas. */
function oct(n: string, o: number): string {
  const m = /^([A-G][#b]?)(-?\d)$/.exec(n)!;
  return m[1] + (parseInt(m[2], 10) + o);
}

type Style = { bass: string; arp: string; drums: string };

/**
 * Construye una pista. Cada acorde ocupa un compás de 16 pasos.
 *  bass: patrón con r (raíz), o (octava), f (quinta), - (silencio), . (mantener)
 *  arp: patrón con índices 0-3 del acorde, - y .
 */
function build(bpm: number, chords: string[][], style: Style, melody: string, arpVol = 0.035, leadVol = 0.05, swing = 0): Track {
  const bass: (string | null)[] = [];
  const arp: (string | null)[] = [];
  for (const ch of chords) {
    for (let s = 0; s < 16; s++) {
      const b = style.bass[s % style.bass.length];
      bass.push(b === 'r' ? ch[0] : b === 'o' ? oct(ch[0], 1) : b === 'f' ? ch[2] ?? ch[0] : b === '.' ? '.' : null);
      const a = style.arp[s % style.arp.length];
      arp.push(/\d/.test(a) ? oct(ch[1 + (parseInt(a, 10) % (ch.length - 1))] ?? ch[1], 1) : a === '.' ? '.' : null);
    }
  }
  const lead = melody
    .trim()
    .split(/\s+/)
    .map((t) => (t === '-' ? null : t));
  let drums = '';
  for (let i = 0; i < chords.length; i++) drums += style.drums;
  return { bpm, bass, arp, lead, drums, arpVol, leadVol, swing };
}

const C = (s: string) => s.split(' ');

const STYLES: Record<string, Style> = {
  synth: { bass: 'r.rorrorr.rorror', arp: '0123012301230123', drums: 'k-h-s-h-k-hks-hh' },
  lounge: { bass: 'r..-f..-r..-o..-', arp: '-0-1-2-3-0-1-2-3', drums: 'k---h-s-k-h-h-s-' },
  walk: { bass: 'r...f...o...f...', arp: '----0-1-----2---', drums: 'h--hs-h-h--hs-hh' },
  creep: { bass: 'r.......-.......', arp: '0---------2-----', drums: 'k---------------' },
  drive: { bass: 'rrorrrorrrorrror', arp: '0-1-2-3-0-1-2-3-', drums: 'k-hhs-hhk-hhs-hk' },
  slow: { bass: 'r.......f.......', arp: '0...1...2...3...', drums: '----------------' },
};

const TRACKS: Record<TrackName, Track> = {
  title: build(
    112,
    [C('A2 A3 C4 E4'), C('F2 F3 A3 C4'), C('C3 C4 E4 G4'), C('G2 G3 B3 D4')],
    STYLES.synth,
    'A4 . . . E5 . . . D5 . C5 . B4 . C5 . A4 . . . C5 . . . F5 . E5 . C5 . . . E5 . . . G5 . . . E5 . D5 . C5 . . . D5 . . . B4 . . . G4 . . . - . . .',
  ),
  lobby: build(
    96,
    [C('D2 F3 A3 C4'), C('G2 F3 B3 D4'), C('C2 E3 G3 B3'), C('A2 G3 C#4 E4')],
    STYLES.lounge,
    'F4 . . A4 . . C5 . . . A4 . G4 . . . F4 . . G4 . . B4 . . . D5 . C5 . . . E4 . . G4 . . B4 . . . C5 . . . . . A4 . . C#5 . . E5 . . . D5 . C#5 . . .',
    0.03,
    0.045,
    0.12,
  ),
  tables: build(
    100,
    [C('E2 G3 B3 E4'), C('C2 G3 C4 E4'), C('D2 F#3 A3 D4'), C('B1 F#3 A3 D#4')],
    STYLES.lounge,
    'B4 . . . G4 . . . E4 . . . G4 . B4 . C5 . . . B4 . . . G4 . . . E4 . . . A4 . . . F#4 . . . D4 . . . F#4 . A4 . B4 . . . A4 . . . F#4 . . . D#4 . . .',
  ),
  bar: build(
    120,
    [C('F2 A3 C4 Eb4'), C('Bb2 D4 F4 Ab4'), C('F2 A3 C4 Eb4'), C('C3 E4 G4 Bb4')],
    STYLES.walk,
    'C5 . A4 . F4 . - . Eb5 . . C5 . - . . D5 . Bb4 . F4 . - . Ab4 . . F4 . - . . C5 . A4 . C5 . Eb5 . F5 . . . - . . . G4 . Bb4 . C5 . E5 . . . G5 . . . - . . .',
    0.03,
    0.04,
    0.18,
  ),
  basement: build(
    68,
    [C('A1 E3 A3 C4'), C('Bb1 F3 Bb3 D4'), C('A1 E3 A3 C4'), C('G#1 E3 B3 D4')],
    STYLES.creep,
    'E4 . . . . . . . F4 . . . E4 . . . - . . . . . . . D4 . . . . . . . E4 . . . . . . . F4 . . . A4 . . . G#4 . . . . . . . - . . . . . . .',
    0.03,
    0.03,
  ),
  vip: build(
    116,
    [C('C2 Eb3 G3 C4'), C('Ab1 Eb3 Ab3 C4'), C('Bb1 D3 F3 Bb3'), C('G1 D3 G3 B3')],
    STYLES.synth,
    'G4 . . . C5 . . . Eb5 . . . D5 . C5 . Eb5 . . . C5 . . . Ab4 . . . G4 . . . F4 . . . Bb4 . . . D5 . . . C5 . Bb4 . B4 . . . D5 . . . G4 . . . - . . .',
  ),
  tension: build(
    140,
    [C('E2 G3 B3 E4'), C('E2 G3 B3 E4'), C('C2 E3 G3 C4'), C('D2 F#3 A3 D4')],
    STYLES.drive,
    'E5 . . . B4 . . . G4 . . . B4 . E5 . F#5 . . . E5 . . . D5 . . . B4 . . . G4 . . . E5 . . . C5 . . . G4 . . . A4 . . . D5 . . . F#5 . . . - . . .',
  ),
  ending: build(
    100,
    [C('C2 E3 G3 C4'), C('G2 D3 G3 B3'), C('A2 E3 A3 C4'), C('F2 F3 A3 C4')],
    STYLES.synth,
    'E5 . . . D5 . C5 . G4 . . . C5 . . . D5 . . . B4 . . . G4 . . . - . . . C5 . . . E5 . . . A5 . . . G5 . E5 . F5 . . . E5 . . . C5 . . . - . . .',
  ),
  // De día (7:00-18:00): lounge suave y luminoso.
  day: build(
    88,
    [C('F2 A3 C4 E4'), C('D2 F3 A3 C4'), C('G2 B3 D4 F4'), C('C2 E3 G3 B3')],
    STYLES.walk,
    'A4 . . . C5 . . . E5 . . . C5 . . . F4 . . . A4 . . . C5 . . . A4 . . . B4 . . . D5 . . . F5 . . . D5 . . . E5 . . . C5 . . . G4 . . . - . . .',
    0.025,
    0.035,
    0.1,
  ),
  // De madrugada (2:00-4:00): lento, con eco de neón cansado.
  latenight: build(
    64,
    [C('D2 F3 A3 C4'), C('Bb1 F3 A3 D4'), C('G1 F3 Bb3 D4'), C('A1 E3 G3 C#4')],
    STYLES.slow,
    'A4 . . . . . . . F4 . . . D4 . . . D5 . . . . . . . C5 . . . A4 . . . Bb4 . . . . . . . A4 . . . F4 . . . E4 . . . . . . . - . . . . . . .',
    0.025,
    0.035,
  ),
  sad: build(
    70,
    [C('A1 E3 A3 C4'), C('F1 F3 A3 C4'), C('D2 F3 A3 D4'), C('E2 E3 G#3 B3')],
    STYLES.slow,
    'C5 . . . . . . . B4 . . . A4 . . . A4 . . . . . . . - . . . . . . . F4 . . . . . . . A4 . . . D5 . . . B4 . . . . . . . G#4 . . . . . . .',
  ),
};

let current: TrackName | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let step = 0;
let nextTime = 0;

function sustain(arr: (string | null)[], i: number): number {
  let n = 1;
  while (arr[(i + n) % arr.length] === '.' && n < arr.length) n++;
  return n;
}

function scheduleStep(tr: Track, i: number, t: number, sd: number): void {
  const dest = audio.music;
  const b = tr.bass[i % tr.bass.length];
  if (b && b !== '.') audio.tone(dest, 'triangle', noteFreq(b), t, sd * sustain(tr.bass, i % tr.bass.length) * 0.95, 0.12);
  const a = tr.arp[i % tr.arp.length];
  if (a && a !== '.') audio.tone(dest, 'square', noteFreq(a), t, sd * Math.min(2, sustain(tr.arp, i % tr.arp.length)) * 0.8, tr.arpVol);
  if (tr.lead.length) {
    const li = i % tr.lead.length;
    const l = tr.lead[li];
    if (l && l !== '.') audio.tone(dest, 'square', noteFreq(l), t, sd * sustain(tr.lead, li) * 0.9, tr.leadVol, undefined, 0.01);
  }
  const d = tr.drums[i % tr.drums.length];
  if (d === 'k') audio.tone(dest, 'sine', 150, t, 0.12, 0.25, 45);
  else if (d === 's') audio.noise(dest, t, 0.1, 0.12, 1200);
  else if (d === 'h') audio.noise(dest, t, 0.03, 0.05, 7000);
}

function tick(): void {
  const ctx = audio.ctx;
  if (!ctx || !current || !audio.ready) return;
  const tr = TRACKS[current];
  const sd = 60 / tr.bpm / 4;
  if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + 0.05;
  while (nextTime < ctx.currentTime + 0.15) {
    const swing = tr.swing && step % 2 === 1 ? sd * tr.swing : 0;
    scheduleStep(tr, step, nextTime + swing, sd);
    step++;
    nextTime += sd;
  }
}

/** Cambia la música (null = silencio). Si ya suena esa pista, no la reinicia. */
export function playMusic(name: TrackName | null): void {
  if (name === current) return;
  current = name;
  step = 0;
  nextTime = 0;
  if (!timer && typeof window !== 'undefined') timer = setInterval(tick, 30);
}

/** Baja la música un rato (momentos dramáticos). */
export function duckMusic(on: boolean): void {
  const ctx = audio.ctx;
  if (!ctx || !audio.ready) return;
  const g = audio.music.gain;
  const base = g.value > 0 ? g.value : 0;
  g.cancelScheduledValues(ctx.currentTime);
  g.setValueAtTime(base, ctx.currentTime);
  g.linearRampToValueAtTime(on ? base * 0.15 : musicBase(), ctx.currentTime + (on ? 0.4 : 1.2));
}

function musicBase(): number {
  return settings.musicVolume * 0.5;
}

export function currentTrack(): TrackName | null {
  return current;
}
