import { hdPortrait } from '../../ui/hdOverlay';
import { PORTRAIT_SCALE } from '../../gfx/portraitHD';
import type { PixelText } from '../../gfx/pixelFont';
import Phaser from 'phaser';
import { CasinoScene } from '../GameScene';
import { duelWinner } from '../craps/logic';
import { withBonus } from './logic';
import { store } from '../../core/store';
import { Btn, mini, txt } from '../../ui/widgets';
import { ChipTray, ChipStack } from '../../ui/chipTray';
import { PAL } from '../../gfx/palette';
import { sfx } from '../../audio/sfx';
import { playMusic } from '../../audio/music';
import { rng } from '../../core/rng';
import { friendBonus, addFriendship } from '../../story/storyState';
import { ensureCharAnims } from '../../gfx/characters';

/** Duelo de dados contra Oier: 5 tiradas cada uno; gana la suma mayor. */
export class OierScene extends CasinoScene {
  readonly gameId = 'oier' as const;
  private bet = 0;
  private stack!: ChipStack;
  private mine: number[] = [];
  private his: number[] = [];
  private playing = false;
  private rolling = false;
  private oier!: Phaser.GameObjects.Sprite;
  private rows!: Phaser.GameObjects.Container;
  private rollBtn!: Btn;
  private startBtn!: Btn;
  private say!: PixelText;
  private dice: Phaser.GameObjects.Image[] = [];

  constructor() {
    super('OierGame');
  }

  create(): void {
    this.createBase('DUELO CON OIER', 'bg-felt');
    playMusic('bar');
    this.bet = 0;
    this.mine = [];
    this.his = [];
    this.playing = false;
    this.rolling = false;
    ensureCharAnims(this, 'oier');
    this.oier = this.add.sprite(280, 120, 'char-oier', 0).setOrigin(0.5, 1).setScale(2).play('oier-idle');
    hdPortrait(this.add.image(250, 20, 'portrait-oier').setOrigin(0).setScale(PORTRAIT_SCALE));
    this.say = txt(this, 10, 20, '¡Cinco tiradas! ¡El que más sume gana! *ñam*', { wrap: 230, color: PAL.gold });
    this.rows = this.add.container(0, 0);
    this.dice = [this.add.image(140, 70, 'dice', 0).setScale(2), this.add.image(170, 70, 'dice', 5).setScale(2)];
    this.stack = new ChipStack(this, 60, 140);
    const tray = new ChipTray(this, 4, 160, (v) => this.addChip(v));
    const bx = Math.max(tray.trayWidth + 8, 92);
    this.startBtn = new Btn(this, bx, 162, 'EMPEZAR DUELO', () => this.start(), { w: 108, h: 14, style: 'neon' });
    this.rollBtn = new Btn(this, bx + 110, 162, 'TIRAR', () => this.rollPlayer(), { w: 56, h: 14, style: 'gold' });
    this.onKey('SPACE', () => (this.playing ? this.rollPlayer() : this.start()));
    if (friendBonus('oier') > 1) mini(this, 4, 150, 'AMISTAD MAX: +10%', 'pink');
    this.refresh();
    this.maybeTutorial();
  }

  private addChip(v: number): void {
    if (this.playing) return;
    if (this.bet + v > this.available() || this.bet + v > 5000) return void sfx('error');
    this.bet += v;
    this.stack.setAmount(this.bet);
    this.refresh();
  }

  private refresh(): void {
    this.startBtn.setDisabled(this.playing || this.bet <= 0);
    this.rollBtn.setDisabled(!this.playing || this.rolling);
    this.exitBtn.setDisabled(this.playing);
    this.rows.removeAll(true);
    const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
    this.rows.add(mini(this, 100, 96, 'TIRADA', 'cyan'));
    this.rows.add(mini(this, 140, 96, 'TU', 'pink'));
    this.rows.add(mini(this, 172, 96, 'OIER', 'gold'));
    for (let i = 0; i < 5; i++) {
      this.rows.add(mini(this, 108, 104 + i * 7, String(i + 1), ''));
      if (this.mine[i] !== undefined) this.rows.add(mini(this, 142, 104 + i * 7, String(this.mine[i]), ''));
      if (this.his[i] !== undefined) this.rows.add(mini(this, 176, 104 + i * 7, String(this.his[i]), ''));
    }
    this.rows.add(mini(this, 100, 142, 'TOTAL', 'cyan'));
    this.rows.add(mini(this, 142, 142, String(sum(this.mine)), 'pink'));
    this.rows.add(mini(this, 176, 142, String(sum(this.his)), 'gold'));
  }

  private start(): void {
    if (this.playing || !this.bet || !this.wager(this.bet)) return;
    this.playing = true;
    this.inRound = true;
    this.mine = [];
    this.his = [];
    this.say.setText('¡Venga, tira tú primero! ¡Que te veo nervioso!');
    this.refresh();
  }

  private rollAnim(done: (a: number, b: number) => void): void {
    this.rolling = true;
    sfx('dice');
    let n = 0;
    this.time.addEvent({
      delay: 60,
      repeat: 8,
      callback: () => {
        n++;
        this.dice.forEach((d) => d.setFrame(rng.int(0, 7)).setAngle(rng.int(-20, 20)));
        if (n === 9) {
          const a = rng.int(1, 6);
          const b = rng.int(1, 6);
          this.dice[0].setFrame(a - 1).setAngle(0);
          this.dice[1].setFrame(b - 1).setAngle(0);
          done(a, b);
        }
      },
    });
  }

  private rollPlayer(): void {
    if (!this.playing || this.rolling) return;
    this.rollAnim((a, b) => {
      this.mine.push(a + b);
      this.refresh();
      this.time.delayedCall(500, () =>
        this.rollAnim((c, d) => {
          this.his.push(c + d);
          this.rolling = false;
          if (c + d > a + b) this.cheer(c + d >= 10 ? '¡¡TOMAAAA!!' : '¡JA!');
          this.refresh();
          if (this.mine.length >= 5) this.finish();
        }),
      );
    });
  }

  private cheer(t: string): void {
    this.oier.play('oier-cheer');
    this.oier.once('animationcomplete', () => this.oier.play('oier-idle'));
    const s = txt(this, 280, 60, t, { color: PAL.gold, origin: [0.5, 0] }).setDepth(600);
    this.tweens.add({ targets: s, y: 40, alpha: 0, delay: 600, duration: 600, onComplete: () => s.destroy() });
  }

  private finish(): void {
    this.playing = false;
    const w = duelWinner(this.mine, this.his);
    const stake = this.bet;
    const returned = w === 'player' ? withBonus(stake, stake * 2, friendBonus('oier')) : w === 'tie' ? stake : 0;
    this.finishRound(returned, { wagered: stake, duel: w });
    if (w === 'player') {
      sfx('win');
      this.say.setText('¿Me has ganado? ¿A MÍ? ...Vale. Disfrútalo. Que dure poco.');
      if (!this.practice) {
        addFriendship('oier', 3);
        store.inc('oier_wins');
      }
    } else if (w === 'oier') {
      sfx('lose');
      this.cheer('¡¡EL REY DE LOS DADOS!!');
      this.cameras.main.shake(200, 0.006);
      this.say.setText('¡¡TOMAAA!! Revancha cuando quieras, figura.');
    } else this.say.setText('¿Empate? Esto no ha pasado. Te devuelvo lo tuyo.');
    if (!this.practice) store.inc('oier_duels');
    this.mine = [];
    this.his = [];
    this.time.delayedCall(10, () => this.refresh());
  }
}
