import Phaser from 'phaser';
import { store } from '../core/store';
import { txt, Btn, Menu, drawPanel, blocker } from '../ui/widgets';
import { PAL } from '../gfx/palette';
import { checkProgress } from '../story/controller';
import { canAdvance } from '../story/progression';
import { COLLECTIBLES } from '../story/storyState';
import { toast } from './UIScene';

/** Panel de depuración (F9, solo en desarrollo): fichas, saltar capítulos, coleccionables... */
export class DebugScene extends Phaser.Scene {
  private from = '';

  constructor() {
    super('Debug');
  }

  create(data: { from: string }): void {
    this.from = data.from;
    blocker(this, 0.6);
    const g = this.add.graphics();
    drawPanel(g, 46, 10, 228, 160, 'neon');
    txt(this, 160, 16, 'DEBUG (F9)', { origin: [0.5, 0], color: PAL.pink });
    const d = store.d;
    const items: [string, () => void][] = [
      ['+1.000 FICHAS', () => store.addChips(1000)],
      ['+10.000 FICHAS', () => store.addChips(10000)],
      ['+100.000 FICHAS', () => store.addChips(100000)],
      ['SALTAR CAPÍTULO', () => this.skipChapter()],
      ['TODOS LOS COLECCIONABLES', () => COLLECTIBLES.forEach((c) => !d.collectibles.includes(c.id) && d.collectibles.push(c.id))],
      ['AMISTAD MÁXIMA', () => ['lukeng', 'oier', 'daniel'].forEach((f) => (d.friendship[f] = 100))],
      ['OLVIDAR TUTORIALES', () => Object.keys(d.flags).filter((k) => k.startsWith('tut:')).forEach((k) => delete d.flags[k])],
      ['CERRAR', () => this.close()],
    ];
    const btns = items.map(([l, fn], i) => new Btn(this, 54, 30 + i * 17, l, () => (fn(), store.requestSave('debug'), i < 7 && toast(l)), { w: 212, h: 15 }));
    new Menu(this, btns, () => this.close());
    this.input.keyboard?.on('keydown-F9', () => this.close());
  }

  /** Cumple a la fuerza los requisitos del capítulo actual. */
  private skipChapter(): void {
    const d = store.d;
    if (d.mode !== 'story' || d.chapter >= 5) return;
    const targets: Record<number, () => void> = {
      1: () => {
        d.chips = Math.max(d.chips, 2500);
        d.flags.talked_oldman = true;
        if (!d.collectibles.includes('c01')) d.collectibles.push('c01');
      },
      2: () => {
        d.chips = Math.max(d.chips, 10000);
        const snap = d.chapterCounterSnapshot;
        d.counters.bj_wins = (snap.bj_wins ?? 0) + 5;
        d.counters.roulette_straight = (snap.roulette_straight ?? 0) + 1;
      },
      3: () => {
        d.chips = Math.max(d.chips, 25000);
        d.counters.clues_bought = Math.max(3, d.counters.clues_bought ?? 0);
        d.counters.craps_best_streak = 3;
        d.counters.craps_streak3 = (d.chapterCounterSnapshot.craps_streak3 ?? 0) + 1;
      },
      4: () => {
        d.chips = Math.max(d.chips, 60000);
        d.counters.vp_poker = (d.chapterCounterSnapshot.vp_poker ?? 0) + 1;
        for (const c of COLLECTIBLES.slice(0, 6)) if (!d.collectibles.includes(c.id)) d.collectibles.push(c.id);
      },
    };
    targets[d.chapter]?.();
    if (canAdvance(d)) checkProgress();
  }

  private close(): void {
    this.scene.stop();
    if (this.from) this.scene.resume(this.from);
  }
}
