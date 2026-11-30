import Phaser from 'phaser';
import { CasinoScene } from '../GameScene';
import { BlackjackRound, handValue, type BJHand } from './logic';
import { Shoe, cardFrame, CARD_BACK, type Card } from '../cards';
import { store } from '../../core/store';
import { Btn, mini } from '../../ui/widgets';
import { ChipTray, ChipStack } from '../../ui/chipTray';
import { PAL } from '../../gfx/palette';
import { sfx } from '../../audio/sfx';
import { playMusic } from '../../audio/music';

const SHOE_X = 300;
const SHOE_Y = 40;
const DEALER_Y = 48;
const PLAYER_Y = 104;
const MIN_BET = 5;
const MAX_BET = 5000;

type Phase = 'bet' | 'busy' | 'insurance' | 'player' | 'result';

/** Mesa de blackjack con Amaia: zapato de 6 barajas, doblar, dividir y seguro. */
export class BlackjackScene extends CasinoScene {
  readonly gameId = 'blackjack' as const;
  private shoe = new Shoe(6);
  private round?: BlackjackRound;
  private bet = 0;
  private lastBet = 0;
  private phase: Phase = 'bet';
  private tray!: ChipTray;
  private stack!: ChipStack;
  private cardLayer!: Phaser.GameObjects.Container;
  private labels: Phaser.GameObjects.GameObject[] = [];
  private btns: Record<string, Btn> = {};
  private drawnPlayer: number[] = [];
  private drawnDealer = 0;
  private handCount = 0;

  constructor() {
    super('Blackjack');
  }

  create(): void {
    this.createBase('BLACKJACK', 'bg-felt');
    playMusic('tables');
    this.phase = 'bet';
    this.bet = 0;
    this.round = undefined;
    this.labels = [];
    // Decoración del tapete
    mini(this, 160, 76, 'BLACKJACK PAGA 3 A 2', 'gold').setOrigin(0.5);
    mini(this, 160, 83, 'EL CRUPIER SE PLANTA EN 17 · SEGURO PAGA 2 A 1', '').setOrigin(0.5).setAlpha(0.7);
    const g = this.add.graphics();
    g.lineStyle(1, 0x3fbf6a, 0.6).strokeCircle(296, 132, 11);
    mini(this, 296, 116, 'APUESTA', 'gold').setOrigin(0.5).setAlpha(0.8);
    for (let i = 0; i < 4; i++) this.add.image(SHOE_X - i, SHOE_Y - i, 'cards', CARD_BACK);
    this.add.sprite(160, 18, 'char-crupier', 0).setScale(1).setOrigin(0.5, 0);

    this.cardLayer = this.add.container(0, 0);
    this.stack = new ChipStack(this, 296, 136);
    this.tray = new ChipTray(this, 4, 160, (v) => this.addChip(v));

    const B = (key: string, label: string, x: number, fn: () => void, w = 50) => {
      this.btns[key] = new Btn(this, x, 163, label, fn, { w, h: 14 });
    };
    // botones de apuesta
    const bx = Math.max(this.tray.trayWidth + 8, 132);
    B('deal', 'REPARTIR', bx, () => this.deal(), 68);
    B('clear', 'BORRAR', bx + 70, () => this.clearBet(), 52);
    B('rebet', 'REPETIR', bx + 124, () => this.rebet(), 60);
    // botones de juego
    B('hit', 'PEDIR', 4, () => this.act('hit'), 48);
    B('stand', 'PLANTARSE', 54, () => this.act('stand'), 78);
    B('double', 'DOBLAR', 134, () => this.act('double'), 54);
    B('split', 'DIVIDIR', 190, () => this.act('split'), 62);
    B('insYes', 'SEGURO', 76, () => this.insurance(true), 58);
    B('insNo', 'SIN SEGURO', 136, () => this.insurance(false), 86);

    const kb = { on: (ev: string, fn: () => void) => this.onKey(ev.replace('keydown-', ''), fn) };
    kb.on('keydown-SPACE', () => (this.phase === 'bet' || this.phase === 'result' ? this.deal() : this.act('stand')));
    kb.on('keydown-ENTER', () => (this.phase === 'bet' || this.phase === 'result' ? this.deal() : undefined));
    kb.on('keydown-P', () => this.act('hit'));
    kb.on('keydown-S', () => this.act('stand'));
    kb.on('keydown-D', () => this.act('double'));
    kb.on('keydown-V', () => this.act('split'));
    kb.on('keydown-R', () => this.rebet());
    kb.on('keydown-BACKSPACE', () => this.clearBet());

    this.setMsg('Haz tu apuesta.', PAL.white, 140);
    this.refreshButtons();
    const center = (b: Btn) => () => ({ x: b.x + b.bw / 2, y: b.y });
    this.tutTargets = {
      tray: () => ({ x: 12, y: 160 }),
      deal: center(this.btns.deal),
      hit: center(this.btns.hit),
      stand: center(this.btns.stand),
    };
    this.maybeTutorial();
  }

  /** Pistas de estrategia básica. */
  private strategyHints(): void {
    const r = this.round;
    if (!r || this.phase !== 'player') return;
    const v = handValue(r.hand.cards);
    const up = Math.min(10, r.upcard.rank === 14 ? 11 : r.upcard.rank);
    if (r.canSplit() && (r.hand.cards[0].rank === 8 || r.hand.cards[0].rank === 14)) this.hint('split88');
    else if (r.canDouble() && v.total === 11) this.hint('double11');
    else if (r.canDouble() && v.total === 10 && up <= 9) this.hint('double10');
    else if (v.total <= 11) this.hint('hitlow');
    else if (v.total >= 17 && !v.soft) this.hint('stand17');
  }

  // ------------------------------------------------------------ apuestas

  private addChip(v: number): void {
    if (this.phase === 'result') this.resetTable();
    if (this.phase !== 'bet') return;
    const next = Math.min(MAX_BET, this.bet + v);
    if (next > this.available()) {
      sfx('error');
      this.setMsg('No tienes fichas suficientes.', PAL.red, 140);
      return;
    }
    this.bet = next;
    this.stack.setAmount(this.bet);
    this.refreshButtons();
    this.tutEvent('bet');
  }

  private clearBet(): void {
    if (this.phase === 'result') this.resetTable();
    if (this.phase !== 'bet') return;
    this.bet = 0;
    this.stack.setAmount(0);
    this.refreshButtons();
  }

  private rebet(): void {
    if (this.phase === 'result') this.resetTable();
    if (this.phase !== 'bet' || !this.lastBet) return;
    this.bet = Math.min(this.lastBet, this.available(), MAX_BET);
    this.stack.setAmount(this.bet);
    this.refreshButtons();
  }

  private refreshButtons(): void {
    const p = this.phase;
    const betting = p === 'bet' || p === 'result';
    const r = this.round;
    const show = (k: string, v: boolean, enabled = true) => this.btns[k]?.setVisible(v).setDisabled(!enabled);
    show('deal', betting, this.bet >= MIN_BET || (p === 'result' && this.lastBet > 0));
    show('clear', betting, this.bet > 0);
    show('rebet', betting, this.lastBet > 0);
    this.tray.setVisible(betting);
    const playing = p === 'player' && !!r;
    show('hit', playing, playing && r!.canHit());
    show('stand', playing, playing);
    show('double', playing, playing && r!.canDouble() && this.available() >= r!.hand.bet);
    show('split', playing, playing && r!.canSplit() && this.available() >= r!.hand.bet);
    show('insYes', p === 'insurance', !!r && this.available() >= r.insuranceCost);
    show('insNo', p === 'insurance', true);
    this.exitBtn.setDisabled(!betting);
  }

  // ------------------------------------------------------------ reparto

  private resetTable(): void {
    this.cardLayer.removeAll(true);
    this.labels.forEach((l) => l.destroy());
    this.labels = [];
    this.round = undefined;
    this.drawnPlayer = [];
    this.drawnDealer = 0;
    this.handCount = 0;
    this.phase = 'bet';
    this.bet = 0;
    this.stack.setAmount(0);
    this.setMsg('Haz tu apuesta.', PAL.white, 140);
  }

  private deal(): void {
    if (this.phase === 'result') {
      // Repartir de nuevo con la misma apuesta
      const again = this.lastBet;
      this.resetTable();
      this.bet = Math.min(again, this.available(), MAX_BET);
      this.stack.setAmount(this.bet);
    }
    if (this.phase !== 'bet') return;
    if (this.bet < MIN_BET) {
      sfx('error');
      this.setMsg(`Apuesta mínima: ${MIN_BET}`, PAL.orange, 140);
      return;
    }
    if (!this.wager(this.bet)) return;
    this.tutEvent('deal');
    this.inRound = true;
    this.lastBet = this.bet;
    this.phase = 'busy';
    this.refreshButtons();
    this.setMsg('', PAL.white, 140);
    const start = () => {
      this.round = new BlackjackRound(this.shoe, this.bet);
      this.round.deal();
      this.drawnPlayer = [0];
      this.handCount = 1;
      // reparto alterno con retardo
      const r = this.round;
      const seq: (() => void)[] = [
        () => this.dealCard(r.hands[0].cards[0], this.handCardPos(0, 0, 1), true),
        () => this.dealCard(r.dealer[0], this.dealerCardPos(0), true),
        () => this.dealCard(r.hands[0].cards[1], this.handCardPos(0, 1, 1), true),
        () => this.dealCard(r.dealer[1], this.dealerCardPos(1), false, 'hole'),
      ];
      seq.forEach((f, i) => this.time.delayedCall(i * 260, f));
      this.time.delayedCall(seq.length * 260 + 150, () => {
        this.drawnPlayer = [2];
        this.drawnDealer = 2;
        this.afterAction();
      });
    };
    if (this.shoe.needsShuffle) {
      this.setMsg('Amaia baraja el zapato...', PAL.cyan, 140);
      sfx('shuffle');
      this.shoe.shuffle();
      this.time.delayedCall(900, start);
    } else start();
  }

  private handX(i: number, n: number): number {
    return Math.round(160 + (i - (n - 1) / 2) * 76);
  }

  private handCardPos(h: number, k: number, n: number): { x: number; y: number } {
    return { x: this.handX(h, n) - 14 + k * 10, y: PLAYER_Y + (k % 2) };
  }

  private dealerCardPos(k: number): { x: number; y: number } {
    return { x: 146 + k * 12, y: DEALER_Y };
  }

  private dealCard(c: Card, pos: { x: number; y: number }, faceUp: boolean, tag?: string): Phaser.GameObjects.Image {
    const img = this.add.image(SHOE_X, SHOE_Y, 'cards', CARD_BACK).setOrigin(0.5);
    if (tag) img.setName(tag);
    this.cardLayer.add(img);
    sfx('card');
    this.tweens.add({
      targets: img,
      x: pos.x,
      y: pos.y,
      duration: 220,
      ease: 'Cubic.out',
      onComplete: () => {
        if (faceUp) this.flip(img, c);
      },
    });
    return img;
  }

  private flip(img: Phaser.GameObjects.Image, c: Card): void {
    this.tweens.add({
      targets: img,
      scaleX: 0,
      duration: 80,
      yoyo: true,
      onYoyo: () => img.setFrame(cardFrame(c)),
    });
  }

  /** Redibuja las manos del jugador (tras dividir) y anima las cartas nuevas. */
  private syncPlayer(): number {
    const r = this.round!;
    const n = r.hands.length;
    let delay = 0;
    if (n !== this.handCount) {
      // reestructurar: quitar cartas del jugador y redibujar sin animación
      this.cardLayer.getAll().filter((o) => o.name.startsWith('p')).forEach((o) => o.destroy());
      r.hands.forEach((h, hi) => {
        const keep = hi < this.handCount ? Math.min(this.drawnPlayer[hi] ?? 0, h.cards.length) : 1;
        for (let k = 0; k < keep; k++) {
          const p = this.handCardPos(hi, k, n);
          this.cardLayer.add(this.add.image(p.x, p.y, 'cards', cardFrame(h.cards[k])).setName(`p${hi}`));
        }
        this.drawnPlayer[hi] = keep;
      });
      this.handCount = n;
    }
    r.hands.forEach((h, hi) => {
      for (let k = this.drawnPlayer[hi]; k < h.cards.length; k++) {
        const c = h.cards[k];
        const p = this.handCardPos(hi, k, n);
        this.time.delayedCall(delay, () => this.dealCard(c, p, true, `p${hi}`));
        delay += 240;
      }
      this.drawnPlayer[hi] = h.cards.length;
    });
    return delay;
  }

  private drawLabels(): void {
    this.labels.forEach((l) => l.destroy());
    this.labels = [];
    const r = this.round!;
    const n = r.hands.length;
    r.hands.forEach((h, hi) => {
      const x = this.handX(hi, n);
      const v = handValue(h.cards);
      const label = v.soft && v.total < 21 ? `${v.total - 10}/${v.total}` : String(v.total);
      this.labels.push(mini(this, x, PLAYER_Y + 18, label, v.total > 21 ? 'red' : '').setOrigin(0.5));
      this.labels.push(mini(this, x, PLAYER_Y + 26, `${h.bet}${h.doubled ? ' X2' : ''}`, 'gold').setOrigin(0.5));
      if (this.phase === 'player' && hi === r.active && n > 1)
        this.labels.push(this.add.image(x, PLAYER_Y - 20, 'icon-down'));
    });
    if (r.dealerRevealed || r.phase === 'done') {
      const dv = handValue(r.dealer).total;
      this.labels.push(mini(this, 160, DEALER_Y + 18, String(dv), dv > 21 ? 'red' : '').setOrigin(0.5));
    } else {
      this.labels.push(mini(this, 160, DEALER_Y + 18, String(Math.min(11, Math.min(10, r.upcard.rank === 14 ? 11 : r.upcard.rank))), '').setOrigin(0.5));
    }
  }

  private afterAction(): void {
    const r = this.round!;
    if (r.phase === 'insurance') {
      this.phase = 'insurance';
      this.setMsg(`El crupier enseña un as. ¿Seguro por ${r.insuranceCost}?`, PAL.cyan, 140);
      this.hint('insurance');
      this.drawLabels();
      this.refreshButtons();
      return;
    }
    if (r.phase === 'player') {
      this.phase = 'player';
      this.drawLabels();
      this.setMsg(r.hands.length > 1 ? `Mano ${r.active + 1} de ${r.hands.length}` : 'Tu turno.', PAL.white, 140);
      this.refreshButtons();
      this.strategyHints();
      return;
    }
    // ronda terminada: el crupier descubre y roba
    this.phase = 'busy';
    this.refreshButtons();
    this.revealDealer(() => this.settle());
  }

  private revealDealer(done: () => void): void {
    const r = this.round!;
    const hole = this.cardLayer.getByName('hole') as Phaser.GameObjects.Image | null;
    if (hole) {
      this.flip(hole, r.dealer[1]);
      hole.setName('d');
    }
    let delay = 350;
    for (let k = this.drawnDealer; k < r.dealer.length; k++) {
      const c = r.dealer[k];
      const p = this.dealerCardPos(k);
      this.time.delayedCall(delay, () => this.dealCard(c, p, true));
      delay += 420;
    }
    this.drawnDealer = r.dealer.length;
    this.time.delayedCall(delay + 250, done);
  }

  private act(a: 'hit' | 'stand' | 'double' | 'split'): void {
    const r = this.round;
    if (this.phase !== 'player' || !r) return;
    if (a === 'hit' && r.canHit()) r.hit();
    else if (a === 'stand') r.stand();
    else if (a === 'double' && r.canDouble()) {
      if (!this.wager(r.hand.bet)) return;
      r.double();
    } else if (a === 'split' && r.canSplit()) {
      if (!this.wager(r.hand.bet)) return;
      r.split();
    } else return;
    sfx('blip');
    this.tutEvent('action');
    this.phase = 'busy';
    this.refreshButtons();
    const delay = this.syncPlayer();
    this.time.delayedCall(delay + 260, () => this.afterAction());
  }

  private insurance(take: boolean): void {
    const r = this.round;
    if (this.phase !== 'insurance' || !r) return;
    if (take) {
      if (!this.wager(r.insuranceCost)) return;
    }
    r.insurance(take);
    this.afterAction();
  }

  private settle(): void {
    const r = this.round!;
    this.phase = 'result';
    this.drawLabels();
    const n = r.hands.length;
    let wins = 0;
    r.hands.forEach((h: BJHand, hi) => {
      const x = this.handX(hi, n);
      const map = {
        blackjack: ['¡BLACKJACK!', 'gold'],
        win: [`GANA +${h.payout! - h.bet}`, 'gold'],
        push: ['EMPATE', 'cyan'],
        lose: ['PIERDE', 'red'],
        bust: ['SE PASA', 'red'],
      } as const;
      const [label, col] = map[h.result!];
      this.labels.push(mini(this, x, PLAYER_Y - 22, label, col).setOrigin(0.5));
      if (h.result === 'win' || h.result === 'blackjack') wins++;
    });
    const returned = r.totalReturned;
    const wasPractice = this.practice;
    const net = this.finishRound(returned, { bjWins: wins, blackjack: r.hands.some((h) => h.result === 'blackjack'), wagered: r.totalWagered });
    if (!wasPractice) {
      store.inc('bj_hands');
      if (wins) store.inc('bj_wins', wins);
      if (r.hands.some((h) => h.result === 'blackjack')) store.inc('bj_naturals');
    }
    if (r.insuranceBet) this.labels.push(mini(this, 160, DEALER_Y + 26, r.insurancePayout ? `SEGURO +${r.insuranceBet * 2}` : 'SEGURO PERDIDO', r.insurancePayout ? 'gold' : 'red').setOrigin(0.5));
    if (net > 0) {
      sfx(r.hands.some((h) => h.result === 'blackjack') ? 'bigwin' : 'win');
      this.setMsg(`¡Ganas ${net} fichas!`, PAL.gold, 140);
    } else if (net === 0) {
      this.setMsg('Recuperas tu apuesta.', PAL.cyan, 140);
    } else {
      sfx('lose');
      this.setMsg(`Pierdes ${-net}.`, PAL.lilac, 140);
    }
    this.stack.setAmount(0);
    this.refreshButtons();
  }
}

