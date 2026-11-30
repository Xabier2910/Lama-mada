import Phaser from 'phaser';
import { CasinoScene } from '../GameScene';
import { playBaccarat, bacReturn, bacTotal, type BacSide } from './logic';
import { Shoe, cardFrame, CARD_BACK } from '../cards';
import { store } from '../../core/store';
import { Btn, mini } from '../../ui/widgets';
import { ChipTray, ChipStack } from '../../ui/chipTray';
import { PAL, COL } from '../../gfx/palette';
import { sfx } from '../../audio/sfx';
import { playMusic } from '../../audio/music';
import { toast } from '../../scenes/UIScene';

const SIDES: { side: BacSide; x: number; label: string; color: number; pay: string }[] = [
  { side: 'player', x: 20, label: 'JUGADOR', color: COL.blue, pay: '1:1' },
  { side: 'tie', x: 116, label: 'EMPATE', color: COL.goldDark, pay: '8:1' },
  { side: 'banker', x: 212, label: 'BANCA', color: COL.redDark, pay: '0,95:1' },
];
export const SANDWICH_GOAL = 5000;

/** Baccarat punto banco: Jugador, Banca o Empate; la tercera carta se reparte sola. */
export class BaccaratScene extends CasinoScene {
  readonly gameId = 'baccarat' as const;
  private shoe = new Shoe(8);
  private chip = 5;
  private bets: Record<BacSide, number> = { player: 0, banker: 0, tie: 0 };
  private lastBets: Record<BacSide, number> | null = null;
  private stacks: Record<string, ChipStack> = {};
  private cardLayer!: Phaser.GameObjects.Container;
  private dealing = false;
  private btns: Record<string, Btn> = {};
  private road: BacSide[] = [];
  private roadLayer!: Phaser.GameObjects.Container;

  constructor() {
    super('Baccarat');
  }

  create(): void {
    this.createBase('BACCARAT', 'bg-felt-blue');
    playMusic('bar');
    this.bets = { player: 0, banker: 0, tie: 0 };
    this.dealing = false;
    this.chip = store.d.tray[0] ?? 5;
    this.cardLayer = this.add.container(0, 0);
    this.roadLayer = this.add.container(0, 0);
    mini(this, 80, 20, 'JUGADOR', 'cyan').setOrigin(0.5, 0);
    mini(this, 240, 20, 'BANCA', 'red').setOrigin(0.5, 0);
    const g = this.add.graphics();
    for (const s of SIDES) {
      g.fillStyle(s.color, 0.85).fillRoundedRect(s.x, 92, 88, 40, 4);
      g.lineStyle(1, COL.gold).strokeRoundedRect(s.x + 0.5, 92.5, 88, 40, 4);
      mini(this, s.x + 44, 96, s.label, '').setOrigin(0.5, 0);
      mini(this, s.x + 44, 104, s.pay, 'gold').setOrigin(0.5, 0);
      this.stacks[s.side] = new ChipStack(this, s.x + 44, 126);
      const z = this.add.zone(s.x, 92, 88, 40).setOrigin(0).setInteractive({ useHandCursor: true });
      z.on('pointerup', () => this.place(s.side));
    }
    const tray = new ChipTray(this, 4, 160, (v) => (this.chip = v));
    const bx = Math.max(tray.trayWidth + 8, 132);
    this.btns.deal = new Btn(this, bx, 162, 'REPARTIR', () => this.deal(), { w: 68, h: 14, style: 'neon' });
    this.btns.clear = new Btn(this, bx + 70, 162, 'BORRAR', () => this.clear(), { w: 52, h: 14 });
    this.btns.rebet = new Btn(this, bx + 124, 162, 'REPETIR', () => this.rebet(), { w: 60, h: 14 });
    this.onKey('SPACE', () => this.deal());
    this.onKey('ENTER', () => this.deal());
    this.onKey('R', () => this.rebet());
    this.refresh();
    this.setMsg('Apuesta a Jugador, Banca o Empate.', PAL.white, 138);
    this.tutTargets = {
      banker: () => ({ x: 256, y: 92 }),
      deal: () => ({ x: bx + 34, y: 162 }),
    };
    this.maybeTutorial();
  }

  private total(): number {
    return this.bets.player + this.bets.banker + this.bets.tie;
  }

  private place(side: BacSide): void {
    if (this.dealing) return;
    if (!this.wager(this.chip)) return;
    if (this.cardLayer.length) this.cardLayer.removeAll(true);
    this.bets[side] += this.chip;
    sfx('chip');
    this.refresh();
    this.tutEvent('bet');
    if (side === 'tie') this.hint('tie');
  }

  private clear(): void {
    if (this.dealing) return;
    this.refund(this.total());
    this.bets = { player: 0, banker: 0, tie: 0 };
    this.refresh();
  }

  private rebet(): void {
    if (this.dealing || !this.lastBets) return;
    this.clear();
    const t = this.lastBets.player + this.lastBets.banker + this.lastBets.tie;
    if (!this.wager(t)) return;
    this.bets = { ...this.lastBets };
    sfx('chip');
    this.refresh();
  }

  private refresh(): void {
    for (const s of SIDES) this.stacks[s.side].setAmount(this.bets[s.side]);
    const t = this.total();
    this.btns.deal.setDisabled(this.dealing || t === 0);
    this.btns.clear.setDisabled(this.dealing || t === 0);
    this.btns.rebet.setDisabled(this.dealing || !this.lastBets);
    this.inRound = this.dealing || t > 0;
    this.exitBtn.setDisabled(this.inRound);
  }

  private deal(): void {
    if (this.dealing || this.total() === 0) return;
    this.dealing = true;
    this.lastBets = { ...this.bets };
    this.cardLayer.removeAll(true);
    this.refresh();
    if (this.shoe.needsShuffle) this.shoe.shuffle();
    const r = playBaccarat(this.shoe);
    const order: [('p' | 'b'), number][] = [
      ['p', 0],
      ['b', 0],
      ['p', 1],
      ['b', 1],
    ];
    if (r.player[2]) order.push(['p', 2]);
    if (r.banker[2]) order.push(['b', 2]);
    order.forEach(([who, i], k) => {
      this.time.delayedCall(k * 450, () => {
        const c = who === 'p' ? r.player[i] : r.banker[i];
        const x = (who === 'p' ? 56 : 216) + i * 24;
        const img = this.add.image(160, 18, 'cards', CARD_BACK).setAngle(i === 2 ? 90 : 0);
        this.cardLayer.add(img);
        sfx('card');
        this.tweens.add({
          targets: img,
          x,
          y: 56,
          duration: 200,
          onComplete: () => {
            this.tweens.add({ targets: img, scaleX: 0, duration: 70, yoyo: true, onYoyo: () => img.setFrame(cardFrame(c)) });
            const cards = (who === 'p' ? r.player : r.banker).slice(0, i + 1);
            const lbl = mini(this, who === 'p' ? 80 : 240, 76, String(bacTotal(cards)), '').setOrigin(0.5, 0).setName(`t${who}`);
            this.cardLayer.getAll().filter((o) => o.name === `t${who}`).forEach((o) => o.destroy());
            this.cardLayer.add(lbl);
          },
        });
      });
    });
    this.time.delayedCall(order.length * 450 + 500, () => this.settle(r.winner, r.playerTotal, r.bankerTotal));
  }

  private settle(winner: BacSide, pt: number, bt: number): void {
    const wagered = this.total();
    const returned = (['player', 'banker', 'tie'] as BacSide[]).reduce((a, s) => a + (this.bets[s] ? bacReturn(s, this.bets[s], winner) : 0), 0);
    this.dealing = false;
    const net = this.finishRound(returned, { winner, wagered });
    if (!this.practice && winner === 'tie' && this.bets.tie > 0) store.inc('bac_ties');
    if (!this.practice && net > 0) {
      store.inc('baccarat_won', net);
      if (store.counter('baccarat_won') >= SANDWICH_GOAL && !store.flag('sandwich_unlocked')) {
        store.setFlag('sandwich_unlocked');
        toast('Josebo ya puede prepararte el bocadillo legendario...', PAL.gold);
      }
    }
    const name = winner === 'player' ? 'JUGADOR' : winner === 'banker' ? 'BANCA' : 'EMPATE';
    if (net > 0) sfx('win');
    else if (net < 0) sfx('lose');
    this.setMsg(`${name} gana (${pt} a ${bt}). ${net > 0 ? `+${net}` : net < 0 ? `${net}` : 'Sin cambios'}`, net > 0 ? PAL.gold : PAL.white, 138);
    this.road.unshift(winner);
    this.road = this.road.slice(0, 14);
    this.roadLayer.removeAll(true);
    this.road.forEach((w, i) => {
      const c = w === 'player' ? COL.blue : w === 'banker' ? COL.red : COL.gold;
      this.roadLayer.add(this.add.circle(14 + i * 9, 146, 3, c).setStrokeStyle(1, COL.white));
    });
    this.bets = { player: 0, banker: 0, tie: 0 };
    this.refresh();
  }
}
