import Phaser from 'phaser';
import { blocker, mini } from '../ui/widgets';
import { sfx } from '../audio/sfx';
import { hdPortrait } from '../ui/hdOverlay';
import { clippingTexture, CLIP_W, CLIP_H, type Paper, type Ticket } from '../gfx/clipping';
import { COLLECTIBLES } from '../story/storyState';

/** Muestra un recorte de periódico (o el ticket del bote) en grande para leerlo. Toca para cerrar. */
export class ClippingScene extends Phaser.Scene {
  private onClose?: () => void;
  private from = '';
  private closing = false;

  constructor() {
    super('Clipping');
  }

  create(data: { id: string; from?: string; onClose?: () => void }): void {
    this.onClose = data.onClose;
    this.from = data.from ?? '';
    this.closing = false;
    const c = COLLECTIBLES.find((x) => x.id === data.id) as (typeof COLLECTIBLES)[number] & { paper?: Paper; ticket?: Ticket };
    blocker(this, 0.85);
    const key = clippingTexture(this, data.id, c?.paper, c?.ticket);
    // lo más grande posible dentro de la pantalla
    const scale = Math.min(300 / CLIP_W, 168 / CLIP_H);
    const img = this.add.image(160, 86, key).setScale(scale * 0.6).setAngle(-6).setAlpha(0);
    hdPortrait(img, { ignoreToasts: true });
    this.tweens.add({ targets: img, scale, angle: -1.5, alpha: 1, duration: 320, ease: 'Back.out' });
    mini(this, 160, 173, 'TOCA PARA CERRAR', '').setOrigin(0.5, 0).setAlpha(0.7);
    sfx('pickup');
    this.time.delayedCall(350, () => {
      this.input.once('pointerup', () => this.close());
      this.input.keyboard?.once('keydown', () => this.close());
    });
  }

  private close(): void {
    if (this.closing) return;
    this.closing = true;
    sfx('back');
    this.scene.stop();
    if (this.from) this.scene.resume(this.from);
    this.onClose?.();
  }
}
