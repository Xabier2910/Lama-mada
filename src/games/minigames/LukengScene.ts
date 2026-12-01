import { hdPortrait } from '../../ui/hdOverlay';
import { PORTRAIT_SCALE } from '../../gfx/portraitHD';
import type { PixelText } from '../../gfx/pixelFont';
import Phaser from 'phaser';
import { CasinoScene } from '../GameScene';
import { coinFlip, hiLoResult, withBonus } from './logic';
import { Shoe, cardFrame, CARD_BACK, type Card } from '../cards';
import { store } from '../../core/store';
import { Btn, mini, txt } from '../../ui/widgets';
import { ChipTray, ChipStack } from '../../ui/chipTray';
import { PAL } from '../../gfx/palette';
import { sfx } from '../../audio/sfx';
import { playMusic } from '../../audio/music';
import { rng } from '../../core/rng';
import { friendBonus, addFriendship } from '../../story/storyState';
import { ensureCharAnims } from '../../gfx/characters';

/** Lukeng: cara o cruz, o adivinar si la siguiente carta es mayor o menor. */
export class LukengScene extends CasinoScene {
  readonly gameId = 'lukeng' as const;
  private bet = 0;
  private stack!: ChipStack;
  private busy = false;
  private coin!: Phaser.GameObjects.Container;
  private coinFace!: PixelText;
  private shoe = new Shoe(1);
  private current!: Card;
  private cardImg!: Phaser.GameObjects.Image;
  private nextImg!: Phaser.GameObjects.Image;
  private btns: Btn[] = [];
  private say!: PixelText;

  constructor() {
    super('LukengGame');
  }

  create(): void {
    this.createBase('RETO DE LUKENG', 'bg-felt-blue');
    playMusic('bar');
    this.bet = 0;
    this.busy = false;
    ensureCharAnims(this, 'lukeng');
    this.add.sprite(290, 150, 'char-lukeng', 0).setOrigin(0.5, 1).setScale(2).play('lukeng-idle');
    hdPortrait(this.add.image(254, 24, 'portrait-lukeng').setOrigin(0).setScale(PORTRAIT_SCALE));
    this.say = txt(this, 10, 20, 'Cara o cruz, o mayor/menor. Tú eliges, peque.', { wrap: 236, color: PAL.cyan });
    // moneda
    const g = this.add.circle(0, 0, 14, 0xffd24a).setStrokeStyle(2, 0xc8901e);
    this.coinFace = txt(this, 0, 0, 'C', { size: 16, color: PAL.goldDark ?? PAL.gold, origin: [0.5, 0.5] });
    this.coin = this.add.container(70, 80, [g, this.coinFace]);
    mini(this, 70, 100, 'CARA O CRUZ 1:1', 'gold').setOrigin(0.5, 0);
    // cartas
    this.shoe.shuffle();
    this.current = this.shoe.draw();
    this.cardImg = this.add.image(160, 78, 'cards', cardFrame(this.current)).setScale(1.5);
    this.nextImg = this.add.image(196, 78, 'cards', CARD_BACK).setScale(1.5);
    mini(this, 178, 100, 'MAYOR/MENOR 1:1', 'gold').setOrigin(0.5, 0);
    mini(this, 178, 107, 'IGUAL = GANA LUKENG', '').setOrigin(0.5, 0);
    this.stack = new ChipStack(this, 120, 128);
    const tray = new ChipTray(this, 4, 160, (v) => this.addChip(v));
    const bx = Math.max(tray.trayWidth + 8, 92);
    this.btns = [
      new Btn(this, bx, 146, 'CARA', () => this.flip('cara'), { w: 50, h: 14 }),
      new Btn(this, bx + 52, 146, 'CRUZ', () => this.flip('cruz'), { w: 50, h: 14 }),
      new Btn(this, bx, 162, 'MAYOR', () => this.hilo('mayor'), { w: 50, h: 14, style: 'gold' }),
      new Btn(this, bx + 52, 162, 'MENOR', () => this.hilo('menor'), { w: 50, h: 14, style: 'gold' }),
      new Btn(this, bx + 104, 162, 'BORRAR', () => this.clear(), { w: 52, h: 14 }),
    ];
    if (friendBonus('lukeng') > 1) mini(this, 4, 150, 'AMISTAD MAX: +10%', 'pink');
    this.refresh();
    this.maybeTutorial();
  }

  private addChip(v: number): void {
    if (this.busy) return;
    if (this.bet + v > this.available() || this.bet + v > 5000) return void sfx('error');
    this.bet += v;
    this.stack.setAmount(this.bet);
    this.refresh();
  }

  private clear(): void {
    if (this.busy) return;
    this.bet = 0;
    this.stack.setAmount(0);
    this.refresh();
  }

  private refresh(): void {
    this.btns.slice(0, 4).forEach((b) => b.setDisabled(this.busy || this.bet <= 0));
    this.btns[4].setDisabled(this.busy || this.bet <= 0);
    this.exitBtn.setDisabled(this.busy);
  }

  private flip(choice: 'cara' | 'cruz'): void {
    if (this.busy || !this.bet || !this.wager(this.bet)) return;
    this.busy = true;
    this.inRound = true;
    this.refresh();
    const res = coinFlip(rng);
    sfx('coin');
    this.tweens.add({
      targets: this.coin,
      scaleY: { from: 1, to: -1 },
      y: { from: 80, to: 50 },
      duration: 150,
      yoyo: true,
      repeat: 4,
      onYoyo: () => this.coinFace.setText(Math.random() < 0.5 ? 'C' : 'X'),
      onComplete: () => {
        this.coin.setScale(1).setY(80);
        this.coinFace.setText(res === 'cara' ? 'C' : 'X');
        this.settle(res === choice, `Sale ${res.toUpperCase()}.`);
      },
    });
  }

  private hilo(guess: 'mayor' | 'menor'): void {
    if (this.busy || !this.bet || !this.wager(this.bet)) return;
    this.busy = true;
    this.inRound = true;
    this.refresh();
    if (this.shoe.remaining < 5) this.shoe.shuffle();
    const next = this.shoe.draw();
    sfx('card');
    this.tweens.add({
      targets: this.nextImg,
      scaleX: 0,
      duration: 120,
      yoyo: true,
      onYoyo: () => this.nextImg.setFrame(cardFrame(next)),
      onComplete: () => {
        const ok = hiLoResult(this.current.rank, next.rank, guess);
        this.time.delayedCall(500, () => {
          this.current = next;
          this.cardImg.setFrame(cardFrame(next));
          this.nextImg.setFrame(CARD_BACK);
        });
        this.settle(ok, next.rank === this.current.rank ? 'Igual: gana Lukeng.' : '');
      },
    });
  }

  private settle(won: boolean, prefix: string): void {
    const stake = this.bet;
    const returned = withBonus(stake, won ? stake * 2 : 0, friendBonus('lukeng'));
    this.finishRound(returned, { wagered: stake });
    this.busy = false;
    if (won) {
      sfx('win');
      this.say.setText(`${prefix} ${Phaser.Utils.Array.GetRandom(['Vaya. Desde aquí arriba no te vi venir.', 'Bien jugado, peque.', 'La suerte también es bajita, por lo visto.'])}`);
      if (!this.practice) addFriendship('lukeng', 2);
    } else {
      sfx('lose');
      this.say.setText(`${prefix} ${Phaser.Utils.Array.GetRandom(['Perder contra alguien alto duele menos.', 'Tranquilo. La próxima.', 'Las farolas siempre ganan.'])}`);
    }
    if (!this.practice) store.inc('lukeng_games');
    this.refresh();
  }
}
