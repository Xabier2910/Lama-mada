import Phaser from 'phaser';
import { bus } from '../core/events';
import { txt, drawPanel } from '../ui/widgets';
import { PAL } from '../gfx/palette';
import { sfx, type SfxName } from '../audio/sfx';
import { IS_DEV } from '../config';
import { store } from '../core/store';

interface ToastMsg {
  text: string;
  color?: string;
  icon?: string;
}

/**
 * Capa superior siempre activa: icono de disquete mientras se guarda y avisos (toasts).
 */
export class UIScene extends Phaser.Scene {
  private floppy!: Phaser.GameObjects.Image;
  private saveShownAt = 0;
  private saving = false;
  private queue: ToastMsg[] = [];
  private toastBusy = false;
  private offs: (() => void)[] = [];

  constructor() {
    super('UI');
  }

  create(): void {
    this.floppy = this.add.image(this.scale.width - 10, this.scale.height - 10, 'icon-floppy').setVisible(false).setDepth(100);
    this.offs.push(
      bus.on('save:start', () => {
        this.saving = true;
        this.saveShownAt = this.time.now;
        this.floppy.setVisible(true);
      }),
      bus.on('save:end', () => {
        this.saving = false;
      }),
      bus.on('sfx', (n: SfxName) => sfx(n)),
      bus.on('toast', (m: ToastMsg | string) => this.enqueue(typeof m === 'string' ? { text: m } : m)),
    );
    this.events.once('shutdown', () => this.offs.forEach((f) => f()));
    if (IS_DEV) {
      this.input.keyboard?.on('keydown-F9', () => {
        if (!store.active || this.scene.isActive('Debug')) return;
        const top = this.game.scene.getScenes(true).filter((s) => !['UI', 'Debug', 'Dialog'].includes(s.scene.key)).pop();
        if (!top) return;
        top.scene.pause();
        this.scene.launch('Debug', { from: top.scene.key });
      });
    }
    // avisos de juego responsable
    this.offs.push(
      bus.on('reminder', (min: number) =>
        this.enqueue({ text: `Llevas ${min} minutos jugando. ¿Un descanso? (Ajustes > Aviso de tiempo)`, color: PAL.cyan }),
      ),
    );
  }

  update(time: number): void {
    if (!this.floppy.visible) return;
    const elapsed = time - this.saveShownAt;
    // Parpadeo; se mantiene al menos 900 ms para que se vea.
    this.floppy.setAlpha(Math.floor(elapsed / 150) % 2 ? 0.35 : 1);
    if (!this.saving && elapsed > 900) this.floppy.setVisible(false);
  }

  private enqueue(m: ToastMsg): void {
    this.queue.push(m);
    if (!this.toastBusy) this.next();
  }

  private next(): void {
    const m = this.queue.shift();
    if (!m) {
      this.toastBusy = false;
      return;
    }
    this.toastBusy = true;
    const W = this.scale.width;
    const t = txt(this, 0, 0, m.text, { wrap: 240, align: 'center', color: m.color ?? PAL.white });
    const iconW = m.icon ? 10 : 0;
    const w = Math.min(260, t.width + 16 + iconW);
    const h = t.height + 10;
    const g = this.add.graphics();
    drawPanel(g, 0, 0, w, h, 'gold');
    t.setPosition(8 + iconW, 6);
    const parts: Phaser.GameObjects.GameObject[] = [g, t];
    if (m.icon) parts.push(this.add.image(8, h / 2, m.icon).setOrigin(0, 0.5));
    const c = this.add.container(Math.round((W - w) / 2), -h - 2, parts).setDepth(90);
    this.tweens.add({
      targets: c,
      y: 4,
      duration: 220,
      ease: 'Back.out',
      onComplete: () => {
        this.time.delayedCall(1800 + m.text.length * 25, () => {
          this.tweens.add({
            targets: c,
            y: -h - 2,
            duration: 180,
            onComplete: () => {
              c.destroy();
              this.next();
            },
          });
        });
      },
    });
  }
}

export function toast(text: string, color?: string, icon?: string): void {
  bus.emit('toast', { text, color, icon });
}
