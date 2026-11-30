import { audio, noteFreq } from './engine';

export type SfxName =
  | 'blip' | 'select' | 'back' | 'error' | 'coin' | 'chip' | 'card' | 'shuffle' | 'tick' | 'reelStop'
  | 'win' | 'bigwin' | 'jackpot' | 'lose' | 'door' | 'step' | 'save' | 'dice' | 'ball' | 'type'
  | 'pickup' | 'unlock' | 'achievement' | 'alarm' | 'punch' | 'kick' | 'whoosh' | 'ko' | 'clonk';

let lastType = 0;

/** Efectos 8-bit generados al vuelo. */
export function sfx(name: SfxName): void {
  const ctx = audio.ensure();
  if (!ctx || !audio.ready) return;
  const d = audio.sfx;
  const t = ctx.currentTime + 0.001;
  const N = noteFreq;
  switch (name) {
    case 'blip':
      audio.tone(d, 'square', 880, t, 0.04, 0.08);
      break;
    case 'select':
      audio.tone(d, 'square', 660, t, 0.05, 0.1);
      audio.tone(d, 'square', 990, t + 0.05, 0.07, 0.1);
      break;
    case 'back':
      audio.tone(d, 'square', 660, t, 0.05, 0.1);
      audio.tone(d, 'square', 440, t + 0.05, 0.07, 0.1);
      break;
    case 'error':
      audio.tone(d, 'square', 150, t, 0.15, 0.15);
      audio.tone(d, 'square', 110, t + 0.08, 0.2, 0.15);
      break;
    case 'coin':
      audio.tone(d, 'square', N('B5'), t, 0.06, 0.12);
      audio.tone(d, 'square', N('E6'), t + 0.06, 0.2, 0.12);
      break;
    case 'chip':
      audio.noise(d, t, 0.04, 0.25, 3000);
      audio.tone(d, 'triangle', 1800, t, 0.03, 0.08);
      break;
    case 'card':
      audio.noise(d, t, 0.06, 0.2, 2000);
      break;
    case 'shuffle':
      for (let i = 0; i < 8; i++) audio.noise(d, t + i * 0.04, 0.03, 0.15, 2500);
      break;
    case 'tick':
      audio.tone(d, 'square', 1200, t, 0.015, 0.05);
      break;
    case 'reelStop':
      audio.tone(d, 'triangle', 220, t, 0.08, 0.25, 110);
      audio.noise(d, t, 0.05, 0.1, 500);
      break;
    case 'win':
      ['C5', 'E5', 'G5', 'C6'].forEach((n, i) => audio.tone(d, 'square', N(n), t + i * 0.07, 0.1, 0.1));
      break;
    case 'bigwin':
      ['C5', 'E5', 'G5', 'C6', 'G5', 'C6', 'E6', 'G6'].forEach((n, i) => audio.tone(d, 'square', N(n), t + i * 0.08, 0.12, 0.1));
      break;
    case 'jackpot':
      for (let r = 0; r < 3; r++)
        ['C5', 'E5', 'G5', 'C6', 'E6', 'G6'].forEach((n, i) => audio.tone(d, 'square', N(n), t + r * 0.5 + i * 0.07, 0.1, 0.1));
      break;
    case 'lose':
      audio.tone(d, 'triangle', N('E4'), t, 0.15, 0.2);
      audio.tone(d, 'triangle', N('C4'), t + 0.15, 0.3, 0.2, N('A3'));
      break;
    case 'punch':
      audio.noise(d, t, 0.07, 0.25, 900);
      audio.tone(d, 'square', 140, t, 0.08, 0.18, 60);
      break;
    case 'kick':
      audio.noise(d, t, 0.12, 0.3, 600);
      audio.tone(d, 'triangle', 110, t, 0.14, 0.3, 40);
      break;
    case 'whoosh':
      audio.noise(d, t, 0.12, 0.08, 3000);
      break;
    case 'ko':
      // fanfarria arcade de K.O.
      ['G5', 'E5', 'C5'].forEach((n, i) => audio.tone(d, 'square', N(n), t + i * 0.09, 0.12, 0.12));
      ['C5', 'C5', 'G5', 'C6'].forEach((n, i) => audio.tone(d, 'square', N(n), t + 0.4 + i * 0.12, 0.14, 0.12));
      audio.noise(d, t, 0.3, 0.25, 500);
      break;
    case 'clonk':
      audio.tone(d, 'square', 220, t, 0.06, 0.25, 90);
      audio.tone(d, 'triangle', 330, t + 0.05, 0.12, 0.2, 140);
      audio.noise(d, t, 0.05, 0.2, 2500);
      break;
    case 'door':
      audio.noise(d, t, 0.25, 0.2, 400);
      audio.tone(d, 'triangle', 90, t, 0.25, 0.25, 60);
      break;
    case 'step':
      audio.noise(d, t, 0.03, 0.05, 1500);
      break;
    case 'save':
      audio.tone(d, 'square', N('A5'), t, 0.04, 0.05);
      audio.tone(d, 'square', N('E6'), t + 0.05, 0.05, 0.05);
      break;
    case 'dice':
      for (let i = 0; i < 5; i++) audio.noise(d, t + i * 0.05 + Math.random() * 0.02, 0.03, 0.25, 1500);
      break;
    case 'ball':
      audio.tone(d, 'triangle', 2400, t, 0.02, 0.08);
      break;
    case 'type': {
      const now = performance.now();
      if (now - lastType < 45) return;
      lastType = now;
      audio.tone(d, 'square', 520 + Math.random() * 80, t, 0.025, 0.04);
      break;
    }
    case 'pickup':
      ['E5', 'G#5', 'B5', 'E6'].forEach((n, i) => audio.tone(d, 'square', N(n), t + i * 0.05, 0.08, 0.1));
      break;
    case 'unlock':
      audio.noise(d, t, 0.08, 0.2, 3000);
      ['G4', 'C5', 'E5', 'G5', 'C6'].forEach((n, i) => audio.tone(d, 'triangle', N(n), t + 0.1 + i * 0.09, 0.2, 0.2));
      break;
    case 'achievement':
      ['G5', 'A5', 'B5', 'D6', 'G6'].forEach((n, i) => audio.tone(d, 'square', N(n), t + i * 0.06, 0.12, 0.09));
      break;
    case 'alarm':
      for (let i = 0; i < 4; i++) audio.tone(d, 'square', i % 2 ? 600 : 800, t + i * 0.12, 0.1, 0.08);
      break;
  }
}
