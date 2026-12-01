import { hdPortrait } from '../ui/hdOverlay';
import { PORTRAIT_SCALE } from '../gfx/portraitHD';
import { mainCollected } from '../story/collectibleCount';
import Phaser from 'phaser';
import { store } from '../core/store';
import { formatChips, formatPlayTime, type Ending } from '../core/state';
import { txt, mini, Btn, Menu } from '../ui/widgets';
import { PAL } from '../gfx/palette';
import { playMusic } from '../audio/music';
import { setTouchMode } from '../ui/touch';
import type { DialogData } from './DialogScene';

const TITLES: Record<Ending, string> = {
  good: 'FINAL BUENO · LA VERDAD',
  normal: 'FINAL NORMAL · EL CASINO ES TUYO',
  bad: 'FINAL MALO · LA CASA SIEMPRE GANA',
};

/** Escena de final: diálogo del final, créditos con estadísticas y vuelta al juego. */
export class EndingScene extends Phaser.Scene {
  private ending: Ending = 'normal';

  constructor() {
    super('Ending');
  }

  create(data: { ending: Ending }): void {
    this.ending = data.ending;
    setTouchMode('games');
    playMusic(this.ending === 'bad' ? 'sad' : 'ending');
    this.add.image(0, 0, 'title-bg').setOrigin(0).setAlpha(0.35);
    this.cameras.main.fadeIn(800, 0, 0, 0);
    this.time.delayedCall(600, () =>
      this.scene.launch('Dialog', { id: `ending_${this.ending}`, onEnd: () => this.credits() } satisfies DialogData),
    );
  }

  private credits(): void {
    const d = store.d;
    const lines: [string, string][] = [
      ['LAMA MADA', PAL.pink],
      [TITLES[this.ending], PAL.gold],
      ['', PAL.white],
      [`${d.name}`, PAL.cyan],
      [`Tiempo jugado: ${formatPlayTime(d.playTimeMs)}`, PAL.white],
      [`Fichas: ${formatChips(d.chips)}`, PAL.white],
      [`Coleccionables: ${mainCollected(d.collectibles)}/10`, PAL.white],
      [`Logros: ${d.achievements.length}`, PAL.white],
      ['', PAL.white],
      ['REPARTO', PAL.gold],
      ['Don Pollo · Amaia · Josebo', PAL.white],
      ['Inspectora Cristina · Txomin', PAL.white],
      ['Lukeng · Oier · Daniel', PAL.white],
      ['Graciela · Iván · Zurdo · Julio', PAL.white],
      ['', PAL.white],
      ['Fichas ficticias. Sin dinero real.', PAL.lilac],
      ['Gracias por jugar.', PAL.pink],
    ];
    const c = this.add.container(0, 190);
    lines.forEach(([s, col], i) => c.add(txt(this, 160, i * 13, s, { origin: [0.5, 0], color: col })));
    ['oldman', 'crupier', 'barman', 'detective', 'txomin', 'lukeng', 'oier', 'daniel'].forEach((p, i) =>
      c.add(hdPortrait(this.add.image(28 + i * 38, lines.length * 13 + 20, `portrait-${p}`).setScale(PORTRAIT_SCALE))),
    );
    const h = lines.length * 13 + 60;
    this.tweens.add({
      targets: c,
      y: 170 - h,
      duration: h * 45,
      onComplete: () => this.showContinue(),
    });
    this.input.once('pointerup', () => this.showContinue());
    this.input.keyboard?.once('keydown-ENTER', () => this.showContinue());
  }

  private shown = false;

  private showContinue(): void {
    if (this.shown) return;
    this.shown = true;
    mini(this, 160, 150, this.ending === 'bad' ? 'LA NOCHE AUN NO HA TERMINADO...' : 'PUEDES SEGUIR JUGANDO EN EL CASINO', 'cyan').setOrigin(0.5, 0);
    const b = new Btn(this, 120, 160, 'CONTINUAR', () => this.continue(), { w: 80, h: 15, style: 'neon' });
    new Menu(this, [b]);
  }

  private continue(): void {
    void store.flushSave();
    this.scene.start('Lobby', { room: this.ending === 'bad' ? 'basement' : 'vip' });
  }
}
