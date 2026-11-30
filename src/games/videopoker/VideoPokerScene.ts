import Phaser from 'phaser';
import { CasinoScene } from '../GameScene';
import { VPRound, VP_ORDER, VP_NAMES, vpPayPerCoin, classifyVP } from './logic';
import { Shoe, cardFrame, CARD_BACK } from '../cards';
import { store } from '../../core/store';
import { Btn, mini, drawPanel } from '../../ui/widgets';
import { PAL, COL } from '../../gfx/palette';
import { sfx } from '../../audio/sfx';
import { playMusic } from '../../audio/music';

const CARD_Y = 110;
const cardX = (i: number) => 68 + i * 46;

/** Video póker Jacks or Better 9/6. */
export class VideoPokerScene extends CasinoScene {
  readonly gameId = 'videopoker' as const;
  private round?: VPRound;
  private coins = 5;
  private coinValue = 5;
  private cardImgs: Phaser.GameObjects.Image[] = [];
  private heldTags: Phaser.GameObjects.BitmapText[] = [];
  private table!: Phaser.GameObjects.Container;
  private btns: Record<string, Btn> = {};
  private busy = false;

  constructor() {
    super('VideoPoker');
  }

  create(): void {
    this.createBase('VIDEO PÓKER', 'bg-dark');
    playMusic('basement');
    this.round = undefined;
    this.busy = false;
    this.cardImgs = [];
    this.heldTags = [];
    this.coinValue = store.d.tray.find((d) => d >= 5) ?? store.d.tray[0];
    this.table = this.add.container(0, 0);
    for (let i = 0; i < 5; i++) {
      const img = this.add.image(cardX(i), CARD_Y, 'cards', CARD_BACK).setScale(2).setInteractive({ useHandCursor: true });
      img.on('pointerup', () => this.toggle(i));
      this.cardImgs.push(img);
      this.heldTags.push(mini(this, cardX(i), CARD_Y + 33, '', 'gold').setOrigin(0.5));
      this.onKey(['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE'][i], () => this.toggle(i));
    }
    this.btns.coin = new Btn(this, 4, 162, '', () => this.cycleValue(), { w: 70, h: 14 });
    this.btns.one = new Btn(this, 78, 162, 'APOSTAR 1', () => this.betOne(), { w: 72, h: 14 });
    this.btns.max = new Btn(this, 152, 162, 'MAX', () => this.betMax(), { w: 34, h: 14 });
    this.btns.deal = new Btn(this, 190, 162, 'REPARTIR', () => this.dealOrDraw(), { w: 90, h: 14, style: 'neon' });
    this.onKey('SPACE', () => this.dealOrDraw());
    this.onKey('ENTER', () => this.dealOrDraw());
    this.drawTable(null);
    this.refresh();
    this.setMsg('Elige monedas y pulsa REPARTIR.', PAL.white, 150);
    this.tutTargets = {
      deal: () => ({ x: 235, y: 162 }),
      cards: () => ({ x: cardX(2), y: CARD_Y - 30 }),
      draw: () => ({ x: 235, y: 162 }),
    };
    this.maybeTutorial();
  }

  helpPaytable(): [string, string][] {
    return VP_ORDER.map((h) => [VP_NAMES[h], [1, 2, 3, 4, 5].map((c) => vpPayPerCoin(h, c) * c).join(' / ')]);
  }

  /** Tabla de pagos en pantalla (columna resaltada = monedas actuales). */
  private drawTable(win: string | null): void {
    this.table.removeAll(true);
    const g = this.add.graphics();
    drawPanel(g, 4, 17, 312, 60, 'neon');
    this.table.add(g);
    const colX = (c: number) => 150 + c * 33;
    this.table.add(this.add.rectangle(colX(this.coins - 1) - 4, 20, 32, 55, COL.redDark).setOrigin(0));
    VP_ORDER.forEach((h, i) => {
      const y = 21 + i * 6;
      const hit = win === h;
      this.table.add(mini(this, 10, y, VP_NAMES[h].toUpperCase(), hit ? 'gold' : 'cyan'));
      for (let c = 1; c <= 5; c++) this.table.add(mini(this, colX(c - 1), y, String(vpPayPerCoin(h, c) * c), hit && c === this.coins ? 'gold' : ''));
    });
  }

  private refresh(): void {
    const phase = this.round?.phase ?? 'done';
    const betting = !this.round || phase === 'done';
    this.btns.coin.setText(`${this.coins}x${this.coinValue}`).setDisabled(!betting || this.busy);
    this.btns.one.setDisabled(!betting || this.busy);
    this.btns.max.setDisabled(!betting || this.busy);
    this.btns.deal.setText(phase === 'draw' ? 'CAMBIAR' : 'REPARTIR').setDisabled(this.busy);
    this.exitBtn.setDisabled(!betting);
  }

  private cycleValue(): void {
    const tray = store.d.tray;
    const i = tray.indexOf(this.coinValue as never);
    this.coinValue = tray[(i + 1) % tray.length];
    sfx('chip');
    this.refresh();
  }

  private betOne(): void {
    this.coins = (this.coins % 5) + 1;
    sfx('coin');
    this.drawTable(null);
    this.refresh();
  }

  private betMax(): void {
    this.coins = 5;
    sfx('coin');
    this.drawTable(null);
    this.refresh();
    this.dealOrDraw();
  }

  private toggle(i: number): void {
    const r = this.round;
    if (!r || r.phase !== 'draw' || this.busy) return;
    r.toggle(i);
    sfx('blip');
    this.heldTags[i].setText(r.held[i] ? 'GUARDADA' : '');
    this.cardImgs[i].setY(r.held[i] ? CARD_Y - 4 : CARD_Y);
    this.tutEvent('hold');
  }

  private flipTo(i: number, frame: number, delay: number): void {
    const img = this.cardImgs[i];
    this.time.delayedCall(delay, () => {
      sfx('card');
      this.tweens.add({ targets: img, scaleX: 0, duration: 70, yoyo: true, onYoyo: () => img.setFrame(frame) });
    });
  }

  private dealOrDraw(): void {
    if (this.busy) return;
    const r = this.round;
    if (r && r.phase === 'draw') return this.draw();
    const bet = this.coins * this.coinValue;
    if (!this.wager(bet)) return;
    this.inRound = true;
    this.busy = true;
    this.round = new VPRound(new Shoe(1), this.coins, this.coinValue);
    this.round.deal();
    this.drawTable(null);
    this.heldTags.forEach((t) => t.setText(''));
    this.cardImgs.forEach((img, i) => {
      img.setFrame(CARD_BACK).setY(CARD_Y);
      this.flipTo(i, cardFrame(this.round!.hand[i]), 80 + i * 110);
    });
    this.time.delayedCall(700, () => {
      this.busy = false;
      const pre = classifyVP(this.round!.hand);
      this.setMsg(pre ? `Tienes ${VP_NAMES[pre]}. Guarda y CAMBIA.` : 'Pulsa las cartas a guardar y CAMBIA.', PAL.white, 150);
      this.refresh();
      this.tutEvent('deal');
      this.hint('hold');
    });
    this.refresh();
  }

  private draw(): void {
    const r = this.round!;
    this.busy = true;
    r.draw();
    let d = 0;
    r.held.forEach((h, i) => {
      if (h) return;
      this.cardImgs[i].setFrame(CARD_BACK);
      this.flipTo(i, cardFrame(r.hand[i]), 60 + d * 110);
      d++;
    });
    this.time.delayedCall(200 + d * 110 + 200, () => this.settle());
    this.refresh();
  }

  private settle(): void {
    const r = this.round!;
    this.busy = false;
    const payout = r.payout;
    this.drawTable(r.result);
    const quadsPlus = r.result === 'quads' || r.result === 'straightFlush' || r.result === 'royal';
    const net = this.finishRound(payout, { hand: r.result, wagered: r.bet });
    if (!this.practice && quadsPlus) store.inc('vp_poker');
    if (!this.practice && r.result === 'royal') store.inc('vp_royal');
    if (r.result) {
      if (quadsPlus) this.bigWin(VP_NAMES[r.result].toUpperCase() + '!');
      else sfx('win');
      this.setMsg(`${VP_NAMES[r.result]}: ganas ${payout}.`, PAL.gold, 150);
    } else {
      sfx('lose');
      this.setMsg('Sin premio. ¿Otra mano?', PAL.lilac, 150);
    }
    void net;
    this.refresh();
  }
}
