import Phaser from 'phaser';
import { store } from '../core/store';
import type { Denom } from '../config';
import { DENOMS } from '../config';
import { sfx } from '../audio/sfx';
import { mini, modalOpen } from './widgets';

/** Descompone una cantidad en fichas (de mayor a menor) para dibujar pilas. */
export function breakdown(amount: number, denoms: readonly number[] = DENOMS): { d: number; n: number }[] {
  const out: { d: number; n: number }[] = [];
  let rest = Math.floor(amount);
  for (const d of [...denoms].sort((a, b) => b - a)) {
    const n = Math.floor(rest / d);
    if (n > 0) {
      out.push({ d, n });
      rest -= n * d;
    }
  }
  return out;
}

/** Pila de fichas vista de lado + cantidad (para apuestas en el tapete). */
export class ChipStack extends Phaser.GameObjects.Container {
  private label: Phaser.GameObjects.BitmapText;
  amount = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, private showLabel = true) {
    super(scene, x, y);
    this.label = mini(scene, 0, 2, '', 'gold').setOrigin(0.5, 0);
    this.add(this.label);
    scene.add.existing(this);
  }

  setAmount(a: number): this {
    this.amount = a;
    this.removeAll(true);
    let y = 0;
    let count = 0;
    for (const { d, n } of breakdown(a)) {
      for (let i = 0; i < n && count < 14; i++, count++) {
        this.add(this.scene.add.image(0, y, `chipS-${d}`).setOrigin(0.5, 1));
        y -= 2;
      }
    }
    this.label = mini(this.scene, 0, 2, a > 0 && this.showLabel ? String(a) : '', 'gold').setOrigin(0.5, 0);
    this.add(this.label);
    return this;
  }
}

/**
 * Bandeja de fichas: un botón por denominación elegida en la caja.
 * Pulsar una ficha suma su valor a la apuesta seleccionada (no descuenta hasta repartir).
 */
export class ChipTray extends Phaser.GameObjects.Container {
  private chips: Phaser.GameObjects.Image[] = [];
  enabled = true;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    private onChip: (value: number) => void,
    denoms?: Denom[],
  ) {
    super(scene, x, y);
    const list = denoms ?? store.d.tray;
    list.forEach((dn, i) => {
      const img = scene.add.image(i * 18 + 8, 8, `chip-${dn}`).setInteractive({ useHandCursor: true });
      img.on('pointerover', () => this.enabled && img.setY(6));
      img.on('pointerout', () => img.setY(8));
      img.on('pointerup', () => {
        if (!this.enabled) return;
        sfx('chip');
        this.onChip(dn);
      });
      this.chips.push(img);
      this.add(img);
      // atajos de teclado 1..7
      scene.input.keyboard?.on(`keydown-${['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN'][i]}`, () => {
        if (!this.enabled || !this.visible || modalOpen(scene) || scene.scene.isActive('Dialog')) return;
        sfx('chip');
        this.onChip(dn);
      });
    });
    scene.add.existing(this);
  }

  get trayWidth(): number {
    return this.chips.length * 18;
  }

  setEnabled(e: boolean): this {
    this.enabled = e;
    this.chips.forEach((c) => c.setAlpha(e ? 1 : 0.4));
    return this;
  }
}
