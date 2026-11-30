import Phaser from 'phaser';
import { t } from '../core/i18n';
import { store } from '../core/store';
import { importCode } from '../save/codec';
import { Btn, Menu, txt, panel, messageBox, mini } from '../ui/widgets';
import { promptText, isModalOpen } from '../ui/htmlModal';
import { PAL, COL } from '../gfx/palette';
import { sfx } from '../audio/sfx';
import { playMusic } from '../audio/music';

/** Pantalla de título con el letrero de neón de "El Gran Neón" parpadeando. */
export class TitleScene extends Phaser.Scene {
  private letters: Phaser.GameObjects.Text[] = [];
  private glows: Phaser.GameObjects.Text[] = [];
  private bulbs: Phaser.GameObjects.Rectangle[] = [];
  private press?: Phaser.GameObjects.Text;
  private menuObjs: Phaser.GameObjects.GameObject[] = [];
  private menu?: Menu;
  private chase = 0;
  private accent?: Phaser.GameObjects.Graphics;
  private disclaimer?: Phaser.GameObjects.Text;

  constructor() {
    super('Title');
  }

  create(data: { skipIntro?: boolean } = {}): void {
    this.letters = [];
    this.glows = [];
    this.bulbs = [];
    this.menuObjs = [];
    this.menu = undefined;
    playMusic('title');
    this.add.image(0, 0, 'title-bg').setOrigin(0);
    this.buildSign();
    this.buildBulbs();

    mini(this, 2, 173, 'V' + __APP_VERSION__, 'dark').setAlpha(0.8);

    // Encendido del letrero letra a letra
    const all = [...this.letters];
    all.forEach((l) => l.setAlpha(data.skipIntro ? 1 : 0.08));
    this.glows.forEach((g) => g.setAlpha(data.skipIntro ? 0.5 : 0));
    if (!data.skipIntro) {
      this.accent?.setAlpha(0.08);
      this.time.delayedCall(250 + all.length * 140, () => this.accent?.setAlpha(1));
      all.forEach((l, i) =>
        this.time.delayedCall(250 + i * 140, () => {
          l.setAlpha(1);
          this.glows[i]?.setAlpha(0.5);
          sfx('tick');
        }),
      );
    }

    this.press = txt(this, 160, 152, t('title.press'), { origin: [0.5, 0], color: PAL.gold });
    this.tweens.add({ targets: this.press, alpha: 0, duration: 500, yoyo: true, repeat: -1, hold: 300 });
    this.disclaimer = txt(this, 160, 168, t('title.disclaimer'), { origin: [0.5, 0], color: PAL.lilac });

    const start = () => {
      if (this.menu || isModalOpen()) return;
      sfx('select');
      this.showMenu();
    };
    this.input.keyboard?.once('keydown', start);
    this.input.once('pointerup', start);

    // Parpadeos aleatorios (la Ó está "medio rota")
    this.time.addEvent({
      delay: 90,
      loop: true,
      callback: () => this.flicker(),
    });
    this.time.addEvent({ delay: 120, loop: true, callback: () => this.chaseBulbs() });
    if (data.skipIntro) start();
  }

  private buildSign(): void {
    const top = 'EL GRAN';
    const big = 'NEON';
    const make = (s: string, x: number, y: number, size: number, color: string, glow: string) => {
      const g = txt(this, x + 1, y + 1, s, { size, color: glow });
      g.setAlpha(0.5);
      const l = txt(this, x, y, s, { size, color });
      this.glows.push(g);
      this.letters.push(l);
    };
    const topX = 160 - (top.length * 16) / 2;
    [...top].forEach((c, i) => c !== ' ' && make(c, topX + i * 16, 8, 16, PAL.cyan, PAL.cyanDark));
    const bigX = 160 - (big.length * 32) / 2;
    [...big].forEach((c, i) => make(c, bigX + i * 32, 28, 32, PAL.pink, PAL.pinkDark));
    // tilde de la Ó dibujada a mano (forma parte del tubo "roto")
    const acc = this.add.graphics();
    acc.fillStyle(COL.pink).fillRect(bigX + 2 * 32 + 14, 22, 8, 3).fillRect(bigX + 2 * 32 + 18, 19, 6, 3);
    this.accent = acc;
    txt(this, 160, 66, t('title.subtitle'), { origin: [0.5, 0], color: PAL.gold });
  }

  private buildBulbs(): void {
    const x0 = 86,
      y0 = 3,
      x1 = 234,
      y1 = 63;
    const add = (x: number, y: number) => this.bulbs.push(this.add.rectangle(x, y, 2, 2, COL.cream).setOrigin(0));
    for (let x = x0; x <= x1; x += 4) add(x, y0);
    for (let y = y0 + 4; y <= y1; y += 4) add(x1, y);
    for (let x = x1 - 4; x >= x0; x -= 4) add(x, y1);
    for (let y = y1 - 4; y > y0; y -= 4) add(x0, y);
  }

  private chaseBulbs(): void {
    this.chase = (this.chase + 1) % 3;
    this.bulbs.forEach((b, i) => b.setFillStyle(i % 3 === this.chase ? COL.cream : COL.goldDark));
  }

  private flicker(): void {
    const o = this.letters.length - 2; // la "Ó"
    const l = this.letters[o];
    if (l && l.alpha > 0.5 && Math.random() < 0.08) {
      l.setAlpha(0.15);
      this.accent?.setAlpha(0.15);
      this.glows[o]?.setAlpha(0);
      this.time.delayedCall(40 + Math.random() * 120, () => {
        l.setAlpha(1);
        this.accent?.setAlpha(1);
        this.glows[o]?.setAlpha(0.5);
      });
    }
    if (Math.random() < 0.01) {
      const i = Math.floor(Math.random() * this.letters.length);
      const x = this.letters[i];
      if (x.alpha > 0.5) {
        x.setAlpha(0.3);
        this.time.delayedCall(60, () => x.setAlpha(1));
      }
    }
  }

  private async showMenu(): Promise<void> {
    this.press?.destroy();
    this.disclaimer?.setVisible(false);
    const sums = await store.saves.summaries();
    const hasSave = sums.some((s) => s);
    const W = 128;
    const items: [string, () => void, boolean?][] = [
      [t('title.continue'), () => this.go('continue'), !hasSave],
      [t('title.new'), () => this.go('new-story')],
      [t('title.free'), () => this.go('new-free')],
      [t('title.import'), () => this.doImport()],
      [t('title.settings'), () => this.openSettings()],
      [t('title.credits'), () => messageBox(this, t('credits.text'), t('common.ok'))],
    ];
    const x = 160 - W / 2;
    const y0 = 80;
    this.menuObjs.push(panel(this, x - 6, y0 - 6, W + 12, items.length * 15 + 9, 'neon'));
    const btns = items.map(([label, fn, dis], i) => new Btn(this, x, y0 + i * 15, label, fn, { w: W, h: 13, disabled: !!dis }));
    this.menuObjs.push(...btns);
    this.menu = new Menu(this, btns);
    if (!hasSave) this.menu.select(1, false);
  }

  private go(purpose: string): void {
    this.scene.start('SaveSlots', { purpose });
  }

  private openSettings(): void {
    if (this.scene.get('Settings')) {
      this.scene.pause();
      this.scene.launch('Settings', { from: 'Title' });
    }
  }

  private async doImport(): Promise<void> {
    if (this.menu) this.menu.active = false;
    const code = await promptText(t('import.prompt'), '', { multiline: true });
    if (this.menu) this.menu.active = true;
    if (!code) return;
    const r = importCode(code);
    if (!r.ok) {
      sfx('error');
      messageBox(this, t('import.error'), t('common.ok'));
      return;
    }
    this.scene.start('SaveSlots', { purpose: 'import', imported: r.data });
  }
}

declare global {
  const __APP_VERSION__: string;
}
