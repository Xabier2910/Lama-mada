import { hdPortrait } from '../ui/hdOverlay';
import { PORTRAIT_SCALE } from '../gfx/portraitHD';
import Phaser from 'phaser';
import { store } from '../core/store';
import { bus } from '../core/events';
import { TILE } from '../config';
import { txt, Btn, drawPanel, confirmBox } from '../ui/widgets';
import { PAL, COL } from '../gfx/palette';
import { sfx } from '../audio/sfx';
import tutorialsJson from '../story/tutorials.json';
import type { DialogLine } from '../story/dialogEngine';

export interface OpeningStep {
  id: string;
  text: string;
  target: { tile?: [number, number]; npc?: string; obj?: string; hud?: string };
  tap?: boolean;
  story?: boolean;
}

interface OpeningData {
  skipButton: string;
  skipConfirm: string;
  tapToContinue: string;
  steps: OpeningStep[];
  doormanTalk: DialogLine[];
  letter: DialogLine[];
  slotGuide: string;
  slotDone: DialogLine[];
  daniel: DialogLine[];
}

export const OPENING = (tutorialsJson as unknown as { opening: OpeningData }).opening;

/** Lo que el tutorial necesita del vestíbulo. */
export interface TutorialHost extends Phaser.Scene {
  roomId(): string;
  playerPos(): { x: number; y: number };
  npcPos(id: string): { x: number; y: number } | null;
  objPos(id: string): { x: number; y: number } | null;
  hudPos(id: string): { x: number; y: number } | null;
  openDialog(data: { lines: DialogLine[] }, after?: () => void): void;
  addLetter(onPick: () => void): void;
}

const STEP_KEY = 'tutorial_step';

/** ¿Hay que hacer el tutorial inicial? */
export function tutorialPending(): boolean {
  return !!store.data && !store.flag('tutorial_done');
}

/**
 * Tutorial inicial guiado por Iván, el portero: moverse, hablar, la carta, la caja,
 * los botones de la pantalla, el autoguardado y la primera tirada en la tragaperras.
 * El paso actual se guarda en la partida, así que sobrevive a cambios de escena.
 */
export class OpeningTutorial {
  private objs: Phaser.GameObjects.GameObject[] = [];
  private arrow?: Phaser.GameObjects.Image;
  private mark?: Phaser.GameObjects.Ellipse;
  private waitingDialog = false;
  active = false;

  constructor(private host: TutorialHost) {}

  private get steps(): OpeningStep[] {
    return OPENING.steps.filter((s) => !s.story || store.d.mode === 'story');
  }

  get index(): number {
    return store.counter(STEP_KEY);
  }

  get step(): OpeningStep | undefined {
    return this.steps[this.index];
  }

  start(): void {
    if (this.host.roomId() !== 'entrance') {
      bus.emit('toast', { text: 'El tutorial inicial te espera en la entrada.', color: PAL.cyan });
      return;
    }
    this.active = true;
    // pasos que se completan fuera del vestíbulo (caja, tragaperras)
    if (this.step?.id === 'cashier' && store.flag('tut_cashier_seen')) return this.next();
    if (this.step?.id === 'slot' && store.flag('tut_slot_done')) {
      this.waitingDialog = true;
      this.host.openDialog({ lines: OPENING.daniel }, () => this.finish(true));
      return;
    }
    if (this.step?.id === 'letter') this.host.addLetter(() => this.pickLetter());
    this.show();
  }

  private fmt(s: string): string {
    return s.split('{name}').join(store.d.name);
  }

  private clear(): void {
    this.objs.forEach((o) => o.destroy());
    this.objs = [];
    this.arrow = undefined;
    this.mark = undefined;
  }

  private show(): void {
    this.clear();
    const st = this.step;
    if (!st) return this.finish(true);
    const s = this.host;
    // cuadro del portero abajo, para no tapar a los NPCs ni los botones de arriba
    const g = s.add.graphics().setScrollFactor(0).setDepth(12000);
    const t = txt(s, 40, 0, this.fmt(st.text), { wrap: 246, color: PAL.white }).setScrollFactor(0).setDepth(12001);
    const extra = st.tap ? 11 : 0;
    const h = Math.max(36, t.height + 10 + extra);
    const top = 178 - h;
    t.setY(top + 5);
    drawPanel(g, 3, top, 290, h, 'gold');
    const p = s.add.image(6, top + 2, 'portrait-doorman').setOrigin(0).setScrollFactor(0).setDepth(12001).setScale(PORTRAIT_SCALE);
    hdPortrait(p);
    this.objs.push(g, t, p);
    if (st.tap) {
      const tap = txt(s, 286, top + h - 11, OPENING.tapToContinue, { color: PAL.gold, origin: [1, 0] }).setScrollFactor(0).setDepth(12001);
      s.tweens.add({ targets: tap, alpha: 0.3, duration: 400, yoyo: true, repeat: -1 });
      this.objs.push(tap);
    }
    const skip = new Btn(s, 168, top - 15, OPENING.skipButton, () => this.askSkip(), { w: 124, h: 13, style: 'neon' });
    skip.setScrollFactor(0).setDepth(12002);
    this.objs.push(skip);
    // marca brillante en el suelo
    if (st.target.tile) {
      const [x, y] = st.target.tile;
      this.mark = s.add.ellipse(x * TILE + 8, y * TILE + 11, 16, 8, COL.gold, 0.5).setDepth(5).setStrokeStyle(1, COL.cream);
      s.tweens.add({ targets: this.mark, alpha: 0.2, duration: 350, yoyo: true, repeat: -1 });
      this.objs.push(this.mark);
    }
    const isHud = !!st.target.hud;
    this.arrow = s.add.image(0, 0, 'tut-arrow').setOrigin(0.5, 1).setDepth(12003);
    if (isHud) this.arrow.setScrollFactor(0);
    s.tweens.add({ targets: this.arrow, alpha: 0.35, duration: 180, yoyo: true, repeat: -1 });
    this.objs.push(this.arrow);
    if (st.id === 'save') {
      // enseñar el disquete
      bus.emit('save:start', 'tutorial');
      s.time.delayedCall(1500, () => bus.emit('save:end', 'tutorial'));
      store.requestSave('tutorial');
    }
    sfx('blip');
  }

  private target(): { x: number; y: number } | null {
    const st = this.step;
    if (!st) return null;
    const tg = st.target;
    if (tg.tile) return { x: tg.tile[0] * TILE + 8, y: tg.tile[1] * TILE + 4 };
    if (tg.npc) {
      const p = this.host.npcPos(tg.npc);
      return p ? { x: p.x, y: p.y - 20 } : null;
    }
    if (tg.obj) return this.host.objPos(tg.obj);
    if (tg.hud) return this.host.hudPos(tg.hud);
    return null;
  }

  update(time: number): void {
    if (!this.active) return;
    // el cuadro del portero se oculta mientras hay un diálogo o un menú encima
    const covered = this.waitingDialog || this.host.scene.isActive('Dialog');
    for (const o of this.objs) (o as unknown as Phaser.GameObjects.Components.Visible).setVisible?.(!covered);
    if (this.waitingDialog) return;
    const p = this.target();
    if (this.arrow && p) {
      const bob = Math.round(Math.sin(time / 130) * 2);
      if (this.step?.target.hud === 'floppy' || this.step?.target.hud) this.arrow.setPosition(p.x, p.y - 2 + bob);
      else this.arrow.setPosition(p.x, p.y + bob);
    }
    const st = this.step;
    if (st?.id === 'move' && st.target.tile) {
      const pl = this.host.playerPos();
      const [tx, ty] = st.target.tile;
      if (Math.abs(pl.x - (tx * TILE + 8)) < 10 && Math.abs(pl.y - (ty * TILE + 12)) < 10) {
        sfx('coin');
        this.next();
      }
    }
  }

  /** Toques en pasos de "toca para seguir". Devuelve true si el tutorial se ha quedado el toque. */
  consumeTap(): boolean {
    if (!this.active || this.waitingDialog || !this.step?.tap) return false;
    this.next();
    return true;
  }

  /** Hablar con un NPC durante el tutorial. Devuelve true si el tutorial se encarga. */
  handleTalk(id: string): boolean {
    if (!this.active || this.waitingDialog) return false;
    const st = this.step;
    if (st?.id === 'talk' && id === 'doorman') {
      this.waitingDialog = true;
      this.host.openDialog({ lines: OPENING.doormanTalk }, () => {
        this.waitingDialog = false;
        this.next();
      });
      return true;
    }
    if (st?.id === 'cashier' && id === 'cashier') {
      store.setFlag('tut_cashier_pending');
      return false; // el vestíbulo abre la caja
    }
    return false;
  }

  private pickLetter(): void {
    store.setFlag('has_letter');
    sfx('pickup');
    this.waitingDialog = true;
    this.host.openDialog({ lines: OPENING.letter }, () => {
      this.waitingDialog = false;
      this.next();
    });
  }

  next(): void {
    store.setCounter(STEP_KEY, this.index + 1);
    store.requestSave('tutorial');
    if (this.step?.id === 'letter') this.host.addLetter(() => this.pickLetter());
    if (this.index >= this.steps.length) this.finish(true);
    else this.show();
  }

  private askSkip(): void {
    confirmBox(this.host, OPENING.skipConfirm, 'SÍ', 'NO', (ok) => ok && this.finish(false));
  }

  finish(completed: boolean): void {
    this.clear();
    this.active = false;
    this.waitingDialog = false;
    const d = store.d;
    store.setFlag('tutorial_done');
    store.setFlag('has_letter');
    store.setCounter(STEP_KEY, 0);
    for (const f of ['tut_cashier_seen', 'tut_cashier_pending', 'tut_slot_done']) delete d.flags[f];
    if (completed) store.setFlag('tutorial_completed');
    store.requestSave('tutorial');
    if (d.mode === 'story' && d.chapter === 1) {
      bus.emit('toast', { text: 'Capítulo 1: La entrada', color: PAL.gold, icon: 'icon-star' });
      this.host.time.delayedCall(700, () => this.host.events.emit('open-objectives'));
    }
  }

  destroy(): void {
    this.clear();
    this.active = false;
  }
}
