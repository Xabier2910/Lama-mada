import { hdPortrait } from '../../ui/hdOverlay';
import { PORTRAIT_SCALE } from '../../gfx/portraitHD';
import type { PixelText } from '../../gfx/pixelFont';
import Phaser from 'phaser';
import { CasinoScene } from '../GameScene';
import { DoubleOrNothing, duelDraw, PIQUE_MULT } from './ibonardoLogic';
import { withBonus } from './logic';
import { Shoe, cardFrame, CARD_BACK } from '../cards';
import { store } from '../../core/store';
import { Btn, mini, txt } from '../../ui/widgets';
import { ChipTray, ChipStack } from '../../ui/chipTray';
import { PAL } from '../../gfx/palette';
import { sfx } from '../../audio/sfx';
import { playMusic } from '../../audio/music';
import { friendBonus, addFriendship } from '../../story/storyState';
import { ensureCharAnims } from '../../gfx/characters';

const PUSH = [
  '¡Venga, doble o nada! Esta es la buena.',
  '¿Te vas a plantar ahora? ¡Si estás on fire, socio!',
  'Una más. Solo una. Palabra de rey.',
  'Mis orejas dicen que ganas. Y mis orejas no fallan... casi.',
  'Doble o nada. O triple o nada. ¿Existe eso? Debería.',
];

/** "Doble o nada con Ibonardo": siempre quiere apostar un poco más. */
export class IbonardoScene extends CasinoScene {
  readonly gameId = 'ibonardo' as const;
  private bet = 0;
  private lastBet = 0;
  private stack!: ChipStack;
  private don?: DoubleOrNothing;
  private shoe = new Shoe(1);
  private myCard!: Phaser.GameObjects.Image;
  private hisCard!: Phaser.GameObjects.Image;
  private say!: PixelText;
  private potText!: PixelText;
  private ibo!: Phaser.GameObjects.Sprite;
  private btns: Record<string, Btn> = {};
  private busy = false;
  private rescued = false;

  constructor() {
    super('IbonardoGame');
  }

  create(): void {
    this.createBase('DOBLE O NADA', 'bg-felt-red');
    playMusic('lobby');
    this.bet = 0;
    this.don = undefined;
    this.busy = false;
    this.rescued = store.flag('ibo_rescued');
    const who = this.rescued ? 'ibonardo_ok' : 'ibonardo';
    ensureCharAnims(this, who);
    this.ibo = this.add.sprite(276, 128, `char-${who}`, 0).setOrigin(0.5, 1).setScale(3).play(`${who}-idle`);
    hdPortrait(this.add.image(250, 20, `portrait-${who}`).setOrigin(0).setScale(PORTRAIT_SCALE));
    this.say = txt(this, 10, 20, this.rescued ? 'Solo por diversión, ¿eh? Apuestas pequeñitas.' : 'Tú y yo, socio. Carta más alta. ¡Hoy la reviento!', {
      wrap: 232,
      color: PAL.gold,
    });
    mini(this, 70, 46, 'TU', 'pink').setOrigin(0.5, 0);
    mini(this, 140, 46, 'IBONARDO', 'gold').setOrigin(0.5, 0);
    this.myCard = this.add.image(70, 76, 'cards', CARD_BACK).setScale(1.5);
    this.hisCard = this.add.image(140, 76, 'cards', CARD_BACK).setScale(1.5);
    this.potText = txt(this, 105, 104, '', { origin: [0.5, 0], color: PAL.gold });
    this.stack = new ChipStack(this, 30, 140);
    const tray = new ChipTray(this, 4, 160, (v) => this.addChip(v));
    const bx = Math.max(tray.trayWidth + 6, 84);
    this.btns.start = new Btn(this, bx, 162, 'JUGAR', () => this.start(), { w: 50, h: 14, style: 'neon' });
    this.btns.double = new Btn(this, bx + 52, 162, 'DOBLE O NADA', () => this.double(), { w: 102, h: 14, style: 'gold' });
    this.btns.cash = new Btn(this, bx + 156, 162, 'PLANTARSE', () => this.cashOut(), { w: 76, h: 14 });
    this.btns.rematch = new Btn(this, bx + 52, 146, '¡REVANCHA!', () => this.rematch(), { w: 102, h: 14, style: 'neon' });
    this.btns.rematch.setVisible(false);
    this.onKey('SPACE', () => (this.don?.canDouble ? this.double() : this.start()));
    this.onKey('ENTER', () => this.cashOut());
    if (friendBonus('ibonardo') > 1) mini(this, 4, 150, 'AMISTAD MAX: +10%', 'pink');
    // temblor de "crisis" mientras no está rescatado
    if (!this.rescued)
      this.time.addEvent({ delay: 900, loop: true, callback: () => this.tweens.add({ targets: this.ibo, x: 277, duration: 40, yoyo: true, repeat: 2 }) });
    this.refresh();
    this.maybeTutorial();
  }

  private ears(excited = false): void {
    const who = this.rescued ? 'ibonardo_ok' : 'ibonardo';
    this.ibo.play(`${who}-${excited ? 'excited' : 'ears'}`);
    this.ibo.once('animationcomplete', () => this.ibo.play(`${who}-idle`));
  }

  private addChip(v: number): void {
    if (this.don && !this.don.over) return;
    const max = this.rescued ? 500 : 5000;
    if (this.bet + v > this.available() || this.bet + v > max) return void sfx('error');
    this.bet += v;
    this.stack.setAmount(this.bet);
    this.refresh();
  }

  private refresh(): void {
    const g = this.don;
    const playing = !!g && !g.over;
    this.btns.start.setDisabled(this.busy || playing || this.bet <= 0);
    this.btns.double.setDisabled(this.busy || !g?.canDouble);
    this.btns.cash.setDisabled(this.busy || !playing || g!.pot <= 0);
    this.potText.setText(g && g.pot > 0 ? `BOTE: ${g.pot}` : '');
    this.inRound = playing || this.busy;
    this.exitBtn.setDisabled(this.inRound);
  }

  private start(): void {
    if (this.busy || (this.don && !this.don.over) || this.bet <= 0) return;
    if (!this.wager(this.bet)) return;
    this.lastBet = this.bet;
    this.don = new DoubleOrNothing(this.bet);
    this.btns.rematch.setVisible(false);
    this.draw();
  }

  private rematch(): void {
    this.btns.rematch.setVisible(false);
    this.bet = Math.min(this.lastBet, this.available());
    this.stack.setAmount(this.bet);
    this.start();
  }

  private double(): void {
    if (this.busy || !this.don?.canDouble) return;
    this.draw();
  }

  private draw(): void {
    this.busy = true;
    this.refresh();
    const d = duelDraw(this.shoe);
    this.myCard.setFrame(CARD_BACK);
    this.hisCard.setFrame(CARD_BACK);
    sfx('card');
    const flip = (img: Phaser.GameObjects.Image, f: number, delay: number) =>
      this.time.delayedCall(delay, () => this.tweens.add({ targets: img, scaleX: 0, duration: 80, yoyo: true, onYoyo: () => img.setFrame(f) }));
    flip(this.myCard, cardFrame(d.mine), 150);
    flip(this.hisCard, cardFrame(d.his), 450);
    this.time.delayedCall(800, () => {
      this.busy = false;
      const g = this.don!;
      g.play(d.win);
      if (d.ties) this.floatText(105, 60, `EMPATE x${d.ties}: SE REPITE`, 'cyan');
      if (!d.win) {
        sfx('lose');
        this.ears(true);
        this.say.setText(this.rescued ? '¡Gané! Pero tranqui, que esto es por jugar.' : '¡¡TOMAAA!! ¿Ves? Sistema infalible. ¿Otra? Me pillas en racha.');
        this.finishRound(0, { wagered: g.stake });
        this.stack.setAmount(0);
        this.bet = 0;
      } else if (g.over) {
        this.cashOut();
        return;
      } else {
        sfx('win');
        this.ears();
        this.say.setText(this.rescued ? 'Bien jugado. ¿Te plantas? Plantarse está muy bien, te lo digo yo.' : Phaser.Utils.Array.GetRandom(PUSH));
      }
      this.refresh();
    });
  }

  private cashOut(): void {
    const g = this.don;
    if (!g || (g.over && g.pot === 0) || this.busy) return;
    const { returned, pique } = g.cashOut();
    const paid = withBonus(g.stake, returned, friendBonus('ibonardo'));
    this.finishRound(paid, { wagered: g.stake });
    sfx(returned >= g.stake * PIQUE_MULT ? 'bigwin' : 'coin');
    if (!this.practice) {
      addFriendship('ibonardo', 2);
      store.inc('ibo_duels_won');
    }
    this.stack.setAmount(0);
    this.bet = 0;
    if (pique && !this.rescued) {
      this.ears(true);
      this.cameras.main.shake(150, 0.004);
      this.say.setText(`¿${paid} fichas? ¿A MÍ? Eso ha sido suerte de principiante. ¡Revancha! ¡Ahora mismo!`);
      this.btns.rematch.setVisible(true);
    } else this.say.setText(this.rescued ? '¡Bien plantado, socio! Así se hace.' : 'Vale, vale... te plantas. Cobarde. Digo, listo. Digo, cobarde.');
    this.refresh();
  }
}
