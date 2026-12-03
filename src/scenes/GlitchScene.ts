import Phaser from 'phaser';
import { store } from '../core/store';
import { formatChips } from '../core/state';
import { txt, mini, Btn, blocker } from '../ui/widgets';
import { PAL } from '../gfx/palette';
import { sfx } from '../audio/sfx';
import { toast } from './UIScene';
import { fake404Texture } from '../gfx/clipping';
import { hdPortrait } from '../ui/hdOverlay';
import { glitchCodeOk, glitchAmount } from '../core/glitch';

/**
 * Teclado del glitch: primero la clave; si es 2910, eliges cuántas fichas meterte.
 * Teclado numérico en pantalla (y teclas 0-9, borrar y Enter).
 */
export class GlitchScene extends Phaser.Scene {
  private from = 'Lobby';
  private step: 'code' | 'amount' = 'code';
  private digits = '';
  private display!: ReturnType<typeof txt>;
  private label!: ReturnType<typeof txt>;
  private keyHandler?: (e: KeyboardEvent) => void;
  /** Mientras sale el falso error 404, el teclado no responde. */
  private locked = true;

  constructor() {
    super('Glitch');
  }

  create(data: { from?: string }): void {
    this.from = data.from ?? 'Lobby';
    this.step = 'code';
    this.digits = '';
    blocker(this, 0.85);
    const g = this.add.graphics();
    g.fillStyle(0x05030a, 1).fillRect(70, 6, 180, 168);
    g.lineStyle(1, 0x3ef0ff, 1).strokeRect(70, 6, 180, 168);
    g.lineStyle(1, 0xff4fa0, 0.8).strokeRect(72, 8, 176, 164);
    // efecto glitch: rayas de colores que parpadean
    const noise = this.add.graphics();
    this.time.addEvent({
      delay: 90,
      loop: true,
      callback: () => {
        noise.clear();
        for (let i = 0; i < 6; i++) {
          noise.fillStyle(Phaser.Utils.Array.GetRandom([0xff4fa0, 0x3ef0ff, 0xffd24a, 0xffffff]), 0.25);
          noise.fillRect(72 + Math.random() * 150, 10 + Math.random() * 160, 10 + Math.random() * 40, 1);
        }
      },
    });
    mini(this, 160, 12, 'SYS.ERR // 0x2A9F // ACCESO RESTRINGIDO', 'cyan').setOrigin(0.5, 0);
    this.label = txt(this, 160, 22, 'CLAVE', { origin: [0.5, 0], color: PAL.pink });
    g.fillStyle(0x0f2a1c, 1).fillRect(84, 34, 152, 18);
    this.display = txt(this, 160, 38, '', { origin: [0.5, 0], color: '#9cff9c' });
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'OK'];
    keys.forEach((k, i) => {
      const x = 92 + (i % 3) * 46;
      const y = 58 + Math.floor(i / 3) * 24;
      new Btn(this, x, y, k, () => this.press(k), { w: 42, h: 20, style: k === 'OK' ? 'gold' : k === 'C' ? 'neon' : 'dark' });
    });
    new Btn(this, 92, 155, 'SALIR', () => this.close(), { w: 134, h: 14 });
    this.keyHandler = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) this.press(e.key);
      else if (e.key === 'Backspace') this.press('<');
      else if (e.key === 'Enter') this.press('OK');
      else if (e.key === 'Escape') this.close();
    };
    window.addEventListener('keydown', this.keyHandler);
    this.events.once('shutdown', () => this.keyHandler && window.removeEventListener('keydown', this.keyHandler));
    this.render();
    this.fake404();
  }

  /** Primero, una pantalla de "Error 404" normal y corriente. A los 5 segundos se rompe y sale el teclado. */
  private fake404(): void {
    this.locked = true;
    const D = 500;
    const bg = this.add.rectangle(0, 0, 320, 180, 0xffffff).setOrigin(0).setDepth(D).setInteractive();
    const img = this.add.image(0, 0, fake404Texture(this)).setOrigin(0).setScale(320 / 1280).setDepth(D + 1);
    hdPortrait(img, { ignoreToasts: true });
    this.time.delayedCall(5000, () => {
      // se rompe: tiembla, rayas de colores y desaparece
      sfx('alarm');
      this.cameras.main.shake(400, 0.02);
      const bars = this.add.graphics().setDepth(D + 2);
      let n = 0;
      this.time.addEvent({
        delay: 50,
        repeat: 9,
        callback: () => {
          n++;
          bars.clear();
          for (let i = 0; i < 14; i++) {
            bars.fillStyle(Phaser.Utils.Array.GetRandom([0xff4fa0, 0x3ef0ff, 0xffd24a, 0x000000, 0xffffff]), 0.9);
            bars.fillRect(0, Math.random() * 180, 320, 1 + Math.random() * 6);
          }
          img.setX((Math.random() - 0.5) * 12).setAlpha(1 - n / 10);
          if (n >= 10) {
            bars.destroy();
            img.destroy();
            bg.destroy();
            this.locked = false;
          }
        },
      });
    });
  }

  private render(): void {
    if (this.step === 'code') this.display.setText(this.digits.padEnd(4, '_').split('').map((c) => (c === '_' ? '_' : '*')).join(' '));
    else this.display.setText(this.digits ? formatChips(glitchAmount(this.digits)) : '0');
  }

  private press(k: string): void {
    if (this.locked) return;
    sfx('blip');
    if (k === 'C') this.digits = '';
    else if (k === '<') this.digits = this.digits.slice(0, -1);
    else if (k === 'OK') return this.ok();
    else if (this.step === 'code' && this.digits.length < 4) this.digits += k;
    else if (this.step === 'amount' && this.digits.length < 9 && !(this.digits === '' && k === '0')) this.digits += k;
    this.render();
  }

  private ok(): void {
    if (this.step === 'code') {
      if (!glitchCodeOk(this.digits)) {
        sfx('error');
        this.cameras.main.shake(150, 0.01);
        this.digits = '';
        this.label.setText('CLAVE INCORRECTA').setColor(PAL.red);
        this.render();
        return;
      }
      sfx('unlock');
      this.step = 'amount';
      this.digits = '';
      this.label.setText('¿CUÁNTAS FICHAS?').setColor(PAL.gold);
      this.render();
      return;
    }
    const n = glitchAmount(this.digits);
    if (!n) return void sfx('error');
    store.addChips(n, 'glitch');
    store.inc('glitch_used');
    store.requestSave('glitch');
    sfx('jackpot');
    toast(`+${formatChips(n)} fichas. El glitch se cierra solo.`, PAL.gold);
    this.close();
  }

  private close(): void {
    sfx('back');
    this.scene.stop();
    this.scene.resume(this.from);
  }
}
