import Phaser from 'phaser';
import { touch, consume } from '../ui/touch';

/** Entrada combinada: teclado (WASD/flechas, E, O, Esc) + controles táctiles. */
export class Controls {
  private keys: Record<string, Phaser.Input.Keyboard.Key>;

  constructor(scene: Phaser.Scene) {
    const kb = scene.input.keyboard!;
    this.keys = kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,E,SPACE,ENTER,O,ESC,J,TAB,SHIFT,I') as Record<string, Phaser.Input.Keyboard.Key>;
  }

  vector(): { x: number; y: number } {
    const k = this.keys;
    let x = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0);
    let y = (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0);
    if (!x && !y && touch.enabled) {
      x = touch.vx;
      y = touch.vy;
    }
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  /** Correr: Mayúsculas en el teclado o el joystick al máximo. */
  running(threshold: number): boolean {
    if (this.keys.SHIFT.isDown) return true;
    return touch.enabled && Math.hypot(touch.vx, touch.vy) >= threshold;
  }

  inventory(): boolean {
    return Phaser.Input.Keyboard.JustDown(this.keys.I);
  }

  interact(): boolean {
    const k = this.keys;
    return (
      Phaser.Input.Keyboard.JustDown(k.E) || Phaser.Input.Keyboard.JustDown(k.SPACE) || Phaser.Input.Keyboard.JustDown(k.ENTER) || consume('e')
    );
  }

  objectives(): boolean {
    return Phaser.Input.Keyboard.JustDown(this.keys.O) || consume('o');
  }

  journal(): boolean {
    return Phaser.Input.Keyboard.JustDown(this.keys.J);
  }

  menu(): boolean {
    return Phaser.Input.Keyboard.JustDown(this.keys.ESC) || consume('menu');
  }

  reset(): void {
    Object.values(this.keys).forEach((k) => k.reset());
    consume('e');
    consume('o');
    consume('menu');
  }
}
