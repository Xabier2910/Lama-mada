import { hdPortrait } from '../../ui/hdOverlay';
import { PORTRAIT_SCALE } from '../../gfx/portraitHD';
import Phaser from 'phaser';
import { CasinoScene } from '../GameScene';
import { HoldemHand, newSeat, type Action, type Seat } from './engine';
import { decide, type Personality, type BotMemory } from './bots';
import { Shoe, cardFrame, CARD_BACK } from '../cards';
import { store } from '../../core/store';
import { bus } from '../../core/events';
import { Btn, mini, txt, confirmBox } from '../../ui/widgets';
import { PAL, COL } from '../../gfx/palette';
import { sfx } from '../../audio/sfx';
import { playMusic } from '../../audio/music';
import { rng } from '../../core/rng';
import { tournamentResult } from '../../story/progression';
import { BANTER, tableChance, tableTaunt, gloat, reply } from '../../story/banter';

export type HoldemMode = 'cash' | 'tournament';

interface BotDef {
  id: string;
  name: string;
  p: Personality;
}
const FRIENDS: BotDef[] = [
  { id: 'lukeng', name: 'LUKENG', p: 'calm' },
  { id: 'oier', name: 'OIER', p: 'aggressive' },
  { id: 'daniel', name: 'DANIEL', p: 'math' },
];
const TXOMIN: BotDef = { id: 'txomin', name: 'TXOMIN', p: 'txomin' };
const IBONARDO: BotDef = { id: 'ibonardo', name: 'IBONARDO', p: 'allin' };

/** Posición de cada asiento en pantalla (0 = jugador). */
const POS4 = [
  { x: 160, y: 136 },
  { x: 34, y: 78 },
  { x: 160, y: 34 },
  { x: 286, y: 78 },
];
const POS2 = [POS4[0], POS4[2]];
const POS5 = [POS4[0], POS4[1], { x: 104, y: 34 }, { x: 216, y: 34 }, POS4[3]];

const LINES: Record<string, Record<string, string[]>> = {
  lukeng: { win: ['TRANQUILO...', 'LO CALCULE, PRINGAOS'], fold: ['PASO, PEQUE'], raise: ['SUBO. DESDE ARRIBA'] },
  oier: { win: ['¡¡TOMAAA!!', '¡¡LA RUBIA MANDA!!'], fold: ['BAH, VALE, GAFOTAS'], raise: ['¡SUBO! ¡¿QUE PASA, FAROLA?!', '¡ALL-IN MENTAL!'] },
  daniel: { win: ['ESPERABLE, RIZITOS', 'P=0,73'], fold: ['NO SALEN LAS CUENTAS'], raise: ['VALOR ESPERADO+'] },
  txomin: { win: ['LA CASA GANA', 'PREVISIBLE'], fold: ['TE LO REGALO'], raise: ['VEAMOS ESO'] },
  ibonardo: { win: ['¡¡SISTEMA INFALIBLE!!', '¡TOMAAA, SOCIO!'], fold: ['...'], raise: ['¡ALL-IN! ESTA ES LA BUENA', '¡HOY LA REVIENTO!'] },
};

/** Texas Hold'em: mesa de cash (modo libre) o torneo de la historia (fase 1: 3 amigos; fase 2: Txomin). */
export class HoldemScene extends CasinoScene {
  readonly gameId = 'holdem' as const;
  private mode: HoldemMode = 'cash';
  private stage = 1;
  private seats: Seat[] = [];
  private bots: (BotDef | null)[] = [];
  private hand?: HoldemHand;
  private dealer = 0;
  private handNo = 0;
  private sb = 25;
  private bb = 50;
  private buyIn = 0;
  private layer!: Phaser.GameObjects.Container;
  private boardLayer!: Phaser.GameObjects.Container;
  private btns: Record<string, Btn> = {};
  private raiseTo = 0;
  private waiting = false;
  private mem: BotMemory = { humanAggression: 0 };
  private shownBoard = 0;
  private over = false;
  private blindText!: Phaser.GameObjects.BitmapText;
  private iboOut = false;

  constructor() {
    super('Holdem');
  }

  init(data: { room?: never; mode?: HoldemMode; stage?: number } = {}): void {
    super.init(data);
    this.mode = data.mode ?? 'cash';
    this.stage = data.stage ?? 1;
  }

  create(): void {
    const tour = this.mode === 'tournament';
    this.createBase(tour ? (this.stage === 1 ? 'TORNEO VIP · RONDA 1' : 'FINAL · TXOMIN') : "TEXAS HOLD'EM", 'bg-felt-red');
    playMusic(tour ? (this.stage === 2 ? 'tension' : 'vip') : 'vip');
    this.over = false;
    this.handNo = 0;
    this.mem = { humanAggression: 0 };
    const t = this.add.graphics();
    t.fillStyle(COL.darkBrown).fillEllipse(160, 82, 262, 112);
    t.fillStyle(COL.brown).fillEllipse(160, 80, 256, 106);
    t.fillStyle(COL.feltDark).fillEllipse(160, 82, 236, 90);
    t.fillStyle(COL.felt).fillEllipse(160, 80, 230, 84);
    t.lineStyle(1, COL.feltLight, 0.5).strokeEllipse(160, 80, 200, 66);
    this.layer = this.add.container(0, 0);
    this.boardLayer = this.add.container(0, 0);
    this.blindText = mini(this, 4, 18, '', 'gold');
    const me = store.d.name.toUpperCase().slice(0, 10);
    if (tour) {
      if (this.stage === 1) {
        const rivals = [...FRIENDS.slice(0, 2), IBONARDO, FRIENDS[2]];
        this.bots = [null, ...rivals];
        this.seats = [newSeat('me', me, 5000, true), ...rivals.map((b) => newSeat(b.id, b.name, 5000))];
        this.iboOut = false;
        this.sb = 50;
        this.bb = 100;
      } else {
        this.bots = [null, TXOMIN];
        this.seats = [newSeat('me', me, 10000, true), newSeat('txomin', TXOMIN.name, 10000)];
        this.sb = 100;
        this.bb = 200;
      }
    } else {
      this.bots = [null, ...FRIENDS];
      this.buyIn = Math.min(store.chips, 5000);
      this.seats = [newSeat('me', me, 0, true), ...FRIENDS.map((b) => newSeat(b.id, b.name, 5000))];
      this.sb = 25;
      this.bb = 50;
    }
    this.dealer = rng.int(0, this.seats.length - 1);
    this.buildButtons();
    this.onKey('F', () => this.human({ type: 'fold' }));
    this.onKey('C', () => this.callOrCheck());
    this.onKey('R', () => this.doRaise());
    this.onKey('A', () => this.human({ type: 'allin' }));
    this.onKey('UP', () => this.adjustRaise(1));
    this.onKey('DOWN', () => this.adjustRaise(-1));
    this.maybeTutorial();
    if (!tour) {
      if (this.buyIn < this.bb * 10) {
        this.setMsg('Necesitas al menos 500 fichas para sentarte.', PAL.red, 109);
        this.time.delayedCall(1800, () => this.leave());
        return;
      }
      this.wager(this.buyIn);
      this.seats[0].stack = this.buyIn;
      this.tweenChips();
      this.setMsg(`Te sientas con ${this.buyIn} fichas.`, PAL.gold, 109);
    } else if (this.stage === 1) this.setMsg('Gana a Lukeng, Oier, Daniel e Ibonardo.', PAL.gold, 109);
    else this.setMsg('Mano a mano contra Txomin.', PAL.pink, 109);
    this.time.delayedCall(1200, () => this.startHand());
  }

  private pos(i: number): { x: number; y: number } {
    return (this.seats.length === 2 ? POS2 : this.seats.length === 5 ? POS5 : POS4)[i];
  }

  private buildButtons(): void {
    // dos columnas a los lados del asiento del jugador
    this.btns.fold = new Btn(this, 4, 146, 'RETIRARSE', () => this.human({ type: 'fold' }), { w: 112, h: 14 });
    this.btns.call = new Btn(this, 4, 162, 'PASAR', () => this.callOrCheck(), { w: 112, h: 14 });
    this.btns.allin = new Btn(this, 204, 146, 'ALL-IN', () => this.human({ type: 'allin' }), { w: 112, h: 14 });
    this.btns.minus = new Btn(this, 204, 162, '-', () => this.adjustRaise(-1), { w: 14, h: 14 });
    this.btns.raise = new Btn(this, 219, 162, 'SUBE', () => this.doRaise(), { w: 82, h: 14, style: 'neon' });
    this.btns.plus = new Btn(this, 302, 162, '+', () => this.adjustRaise(1), { w: 14, h: 14 });
    this.showButtons(false);
  }

  private showButtons(on: boolean): void {
    Object.values(this.btns).forEach((b) => b.setVisible(on));
    if (!on || !this.hand) return;
    const L = this.hand.legal(0);
    this.btns.call.setText(L.canCheck ? 'PASAR' : `IGUALAR ${L.callAmount}`);
    this.btns.raise.setDisabled(!L.canRaise);
    this.btns.minus.setDisabled(!L.canRaise);
    this.btns.plus.setDisabled(!L.canRaise);
    this.btns.allin.setDisabled(this.seats[0].stack <= 0);
    this.raiseTo = L.minRaiseTo;
    this.updateRaiseLabel();
  }

  private updateRaiseLabel(): void {
    if (!this.hand) return;
    const L = this.hand.legal(0);
    this.btns.raise.setText(this.raiseTo >= L.maxRaiseTo ? 'ALL-IN' : `SUBE ${this.raiseTo}`);
  }

  private adjustRaise(d: number): void {
    if (!this.waiting || !this.hand) return;
    const L = this.hand.legal(0);
    const pot = this.hand.pot;
    const steps = [...new Set([L.minRaiseTo, this.hand.currentBet + Math.round(pot / 2), this.hand.currentBet + pot, this.hand.currentBet + pot * 2, L.maxRaiseTo])]
      .filter((v) => v >= L.minRaiseTo && v <= L.maxRaiseTo)
      .sort((a, b) => a - b);
    let i = steps.findIndex((v) => v >= this.raiseTo);
    if (i < 0) i = 0;
    i = Phaser.Math.Clamp(i + d, 0, steps.length - 1);
    this.raiseTo = steps[i];
    sfx('blip');
    this.updateRaiseLabel();
  }

  private callOrCheck(): void {
    if (!this.waiting || !this.hand) return;
    const L = this.hand.legal(0);
    this.human(L.canCheck ? { type: 'check' } : { type: 'call' });
  }

  private doRaise(): void {
    if (!this.waiting || !this.hand) return;
    const L = this.hand.legal(0);
    if (!L.canRaise) return;
    this.human(this.raiseTo >= L.maxRaiseTo ? { type: 'allin' } : { type: 'raise', to: this.raiseTo });
  }

  // ---------------------------------------------------------------- manos

  /** Fichas de cada asiento al empezar la mano (para picarse al ganar o perder). */
  private before: number[] = [];

  private startHand(): void {
    if (this.over) return;
    this.before = this.seats.map((x) => x.stack);
    const alive = this.seats.filter((s) => s.stack > 0);
    if (this.mode === 'cash') {
      // los bots arruinados recompran
      this.seats.forEach((s, i) => i > 0 && s.stack <= 0 && (s.stack = 5000));
      if (this.seats[0].stack <= 0) {
        this.setMsg('Te has quedado sin fichas en la mesa.', PAL.red, 109);
        this.time.delayedCall(1500, () => this.cashOutAndLeave());
        return;
      }
    } else if (this.seats[0].stack <= 0) return this.endTournament(false);
    else if (alive.length === 1) return this.endTournament(true);
    this.handNo++;
    if (this.mode === 'tournament') {
      const every = this.stage === 1 ? 6 : 5;
      if (this.handNo > 1 && (this.handNo - 1) % every === 0) {
        this.sb = Math.round((this.sb * 1.5) / 25) * 25;
        this.bb = this.sb * 2;
        this.floatText(160, 60, `CIEGAS ${this.sb}/${this.bb}`, 'pink');
      }
    }
    this.blindText.setText(`CIEGAS ${this.sb}/${this.bb} · MANO ${this.handNo}`);
    this.dealer = (this.dealer + 1) % this.seats.length;
    while (this.seats[this.dealer].stack <= 0) this.dealer = (this.dealer + 1) % this.seats.length;
    this.hand = new HoldemHand(this.seats, this.dealer, this.sb, this.bb, new Shoe(1));
    this.hand.start();
    this.shownBoard = 0;
    this.boardLayer.removeAll(true);
    this.inRound = true;
    sfx('shuffle');
    this.setMsg('', PAL.white, 109);
    this.render();
    this.time.delayedCall(500, () => this.step());
  }

  private step(): void {
    const h = this.hand!;
    this.syncBoard();
    this.render();
    if (h.street === 'done') return this.handOver();
    const i = h.toAct;
    if (i === 0) {
      this.waiting = true;
      this.showButtons(true);
      this.setMsg('Tu turno.', PAL.white, 109);
      return;
    }
    this.waiting = false;
    this.showButtons(false);
    this.time.delayedCall(550 + rng.int(0, 450), () => {
      if (this.over || !this.hand) return;
      const bot = this.bots[i]!;
      const a = decide(h, i, bot.p, rng, this.mem);
      this.applyAction(i, a);
    });
  }

  private human(a: Action): void {
    if (!this.waiting || !this.hand) return;
    this.waiting = false;
    this.showButtons(false);
    if (a.type === 'raise' || a.type === 'allin') this.mem.humanAggression = Math.min(3, this.mem.humanAggression + 0.5);
    else this.mem.humanAggression = Math.max(0, this.mem.humanAggression - 0.1);
    this.applyAction(0, a);
  }

  private applyAction(i: number, a: Action): void {
    const h = this.hand!;
    const before = h.seats[i].total;
    h.act(a);
    const put = h.seats[i].total - before;
    const last = h.log[h.log.length - 1];
    const label =
      last.action === 'fold'
        ? 'SE RETIRA'
        : last.action === 'check'
          ? 'PASA'
          : last.action === 'call'
            ? `IGUALA ${put}`
            : last.action === 'allin'
              ? 'ALL-IN!'
              : `SUBE A ${last.amount}`;
    if (put > 0) sfx('chip');
    else sfx('blip');
    this.bubble(i, label);
    const bot = this.bots[i];
    if (bot && (last.action === 'raise' || last.action === 'allin') && rng.chance(0.4)) this.say(i, 'raise');
    this.time.delayedCall(250, () => this.step());
  }

  private syncBoard(): void {
    const h = this.hand!;
    for (let k = this.shownBoard; k < h.board.length; k++) {
      const c = h.board[k];
      const x = 112 + k * 24;
      const img = this.add.image(x, 80, 'cards', CARD_BACK);
      this.boardLayer.add(img);
      this.time.delayedCall((k - this.shownBoard) * 160, () => {
        sfx('card');
        this.tweens.add({ targets: img, scaleX: 0, duration: 70, yoyo: true, onYoyo: () => img.setFrame(cardFrame(c)) });
      });
    }
    this.shownBoard = h.board.length;
  }

  private render(reveal = false): void {
    this.layer.removeAll(true);
    const h = this.hand;
    this.seats.forEach((s, i) => {
      const p = this.pos(i);
      const bot = this.bots[i];
      const dim = s.folded || s.stack + s.total <= 0;
      if (bot) {
        const img = hdPortrait(this.add.image(p.x, p.y - 4, `portrait-${bot.id}`).setAlpha(dim ? 0.4 : 1).setScale(PORTRAIT_SCALE));
        this.layer.add(img);
        if (h && h.toAct === i) this.layer.add(this.add.rectangle(p.x, p.y - 4, 34, 34).setStrokeStyle(1, COL.gold));
      }
      const nameY = bot ? p.y + 14 : p.y + 16;
      this.layer.add(mini(this, p.x, nameY, s.name, bot ? 'cyan' : 'pink').setOrigin(0.5, 0));
      this.layer.add(mini(this, p.x, nameY + 7, String(s.stack), 'gold').setOrigin(0.5, 0));
      // cartas
      if (h && s.hole.length && !s.out) {
        const showFace = i === 0 || (reveal && !s.folded);
        const cx = i === 0 ? p.x - 11 : p.x + (p.x < 80 ? 22 : p.x > 240 ? -38 : 24);
        const cy = i === 0 ? p.y - 2 : p.y - 4;
        s.hole.forEach((c, k) => {
          const img = this.add.image(cx + k * (i === 0 ? 22 : 9), cy, 'cards', showFace ? cardFrame(c) : CARD_BACK);
          if (i !== 0 && !showFace) img.setScale(0.75);
          if (s.folded) img.setAlpha(0.35);
          this.layer.add(img);
        });
      }
      // apuesta en la calle
      if (s.bet > 0) {
        // el asiento de arriba pone la apuesta a su izquierda (si no, pisa sus fichas y las cartas)
        const top = i !== 0 && p.y < 50;
        const bx = top ? p.x - 40 : p.x + (160 - p.x) * 0.45;
        const by = i === 0 ? p.y - 24 : top ? p.y + 12 : p.y + (82 - p.y) * 0.5;
        this.layer.add(this.add.image(bx, by, 'chip-100').setScale(0.6));
        this.layer.add(mini(this, bx + 6, by - 2, String(s.bet), 'gold'));
      }
      if (h && i === h.dealer) {
        const dx = p.x + (i === 0 ? 30 : 18);
        this.layer.add(this.add.circle(dx, p.y + 6, 4, COL.white).setStrokeStyle(1, COL.night0));
        this.layer.add(mini(this, dx - 1, p.y + 4, 'D', 'dark'));
      }
    });
    if (h) this.layer.add(txt(this, 160, 98, `BOTE ${h.pot}`, { origin: [0.5, 0], color: PAL.gold }));
  }

  private bubble(i: number, text: string): void {
    const p = this.pos(i);
    const y = i === 0 ? p.y - 24 : p.y - 26;
    const t = mini(this, p.x, y, text, 'dark').setOrigin(0.5).setDepth(700);
    const bg = this.add.rectangle(p.x, y + 2, t.width + 6, 9, COL.cream).setStrokeStyle(1, COL.night0).setDepth(699);
    this.tweens.add({ targets: [t, bg], alpha: 0, delay: 1100, duration: 300, onComplete: () => (t.destroy(), bg.destroy()) });
  }

  private say(i: number, kind: 'win' | 'fold' | 'raise'): void {
    const bot = this.bots[i];
    if (!bot) return;
    const opts = LINES[bot.id]?.[kind];
    if (!opts) return;
    const p = this.pos(i);
    const t = mini(this, p.x, p.y - 40, Phaser.Utils.Array.GetRandom(opts), 'gold').setOrigin(0.5).setDepth(710);
    this.tweens.add({ targets: t, y: t.y - 8, alpha: 0, delay: 900, duration: 600, onComplete: () => t.destroy() });
  }

  /** Globo de texto de varias líneas sobre un asiento (sin salirse de la pantalla). */
  private talk(i: number, text: string, variant: 'gold' | 'cyan' | 'pink' = 'gold'): void {
    const words = text.toUpperCase().split(/\s+/);
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      if (cur && (cur + ' ' + w).length > 26) {
        lines.push(cur);
        cur = w;
      } else cur = cur ? `${cur} ${w}` : w;
    }
    if (cur) lines.push(cur);
    const p = this.pos(i);
    // los de arriba hablan a un lado (encima se saldría de la pantalla)
    const top = p.y < 50;
    const t = mini(this, top ? p.x + 46 : p.x, top ? p.y - 8 : p.y - 34, lines.join('\n'), variant).setOrigin(top ? 0 : 0.5, top ? 0 : 1).setDepth(720);
    if (!top) t.setX(Phaser.Math.Clamp(p.x, t.width / 2 + 3, 317 - t.width / 2));
    else if (t.x + t.width > 317) t.setX(Math.max(3, p.x - 46 - t.width));
    const bg = this.add
      .rectangle(t.x + (top ? t.width / 2 : 0), t.y + (top ? t.height + 2 : 1), t.width + 6, t.height + 4, COL.night0, 0.85)
      .setOrigin(0.5, 1)
      .setDepth(719);
    this.tweens.add({ targets: [t, bg], alpha: 0, delay: 2200, duration: 400, onComplete: () => (t.destroy(), bg.destroy()) });
  }

  /** Piques en la mesa: el que gana vacila al que pierde y este contesta a su manera. */
  private banterAfterHand(): void {
    if (rng.next() > tableChance()) return;
    const bots = this.seats.map((x, i) => ({ x, i })).filter((b) => b.i > 0 && (BANTER.who.includes(b.x.id) || b.x.id === 'txomin'));
    const losers = bots.filter((b) => this.before[b.i] !== undefined && b.x.stack < this.before[b.i] && BANTER.table[b.x.id]);
    if (!losers.length) return;
    const l = losers[Math.floor(rng.next() * losers.length)];
    const winners = bots.filter((b) => b.i !== l.i && b.x.stack > (this.before[b.i] ?? Infinity));
    const w = winners[0] ?? bots.filter((b) => b.i !== l.i)[0];
    if (!w) return;
    this.time.delayedCall(600, () => this.talk(w.i, rng.next() < 0.5 ? tableTaunt(l.x.id) : `${gloat(w.x.id)} ${tableTaunt(l.x.id)}`, 'gold'));
    if (BANTER.replies[l.x.id]) this.time.delayedCall(2300, () => this.talk(l.i, reply(l.x.id), 'cyan'));
  }

  /** Arriba se ven tus fichas totales: las de fuera más las que tienes en la mesa. */
  protected shownChips(): number {
    const me = this.mode === 'cash' && this.buyIn > 0 ? this.seats?.[0] : undefined;
    return store.chips + (me ? me.stack + (this.hand ? me.total : 0) : 0);
  }

  private handOver(): void {
    const h = this.hand!;
    const showdown = h.awards.some((a) => a.hand);
    this.render(showdown);
    this.inRound = this.mode === 'tournament';
    const parts = h.awards.map((a) => `${this.seats[a.seat].name} +${a.amount}${a.hand ? ` (${a.hand.name})` : ''}`);
    this.setMsg(parts.join(' · ').slice(0, 44), PAL.gold, 109);
    const heroWon = h.awards.some((a) => a.seat === 0);
    if (heroWon) sfx('win');
    h.awards.forEach((a) => a.seat !== 0 && this.say(a.seat, 'win'));
    this.banterAfterHand();
    this.time.delayedCall(50, () => this.tweenChips());
    if (!this.practice && heroWon && showdown) store.inc('holdem_pots');
    // eliminaciones
    this.seats.forEach((s, i) => {
      if (i > 0 && s.stack <= 0 && !s.out && this.mode === 'tournament') this.floatText(this.pos(i).x, this.pos(i).y, 'ELIMINADO', 'red');
    });
    this.hand = undefined;
    // Ibonardo suele caer el primero: escena graciosa
    const ibo = this.seats.findIndex((s) => s.id === 'ibonardo');
    if (ibo > 0 && !this.iboOut && this.seats[ibo].stack <= 0 && this.mode === 'tournament') {
      this.iboOut = true;
      this.say(ibo, 'win');
      this.time.delayedCall(1400, () =>
        this.launchDialog({ id: 'ibo_tournament_out', onEnd: () => this.time.delayedCall(300, () => this.startHand()) }),
      );
      return;
    }
    this.time.delayedCall(showdown ? 2600 : 1500, () => this.startHand());
  }

  private endTournament(won: boolean): void {
    this.over = true;
    this.inRound = false;
    this.showButtons(false);
    if (won) {
      this.bigWin(this.stage === 1 ? '¡RONDA 1 GANADA!' : '¡HAS GANADO!');
      store.inc(this.stage === 1 ? 'tournament_stage1' : 'tournament_won_count');
    } else {
      sfx('lose');
      this.setMsg('Te has quedado sin fichas...', PAL.red, 109);
    }
    const ending = tournamentResult(store.d, this.stage, won);
    void store.flushSave();
    bus.emit('tournament', { stage: this.stage, won, ending });
    this.time.delayedCall(2600, () => {
      if (!ending) {
        this.launchDialog({
          id: 'tournament_semis_won',
          onEnd: () => this.scene.restart({ mode: 'tournament', stage: 2, room: 'vip' }),
        });
      } else this.scene.start('Ending', { ending });
    });
  }

  private cashOutAndLeave(): void {
    if (this.mode === 'cash' && this.buyIn > 0) {
      const stack = this.seats[0].stack;
      this.finishRound(stack, { wagered: this.buyIn });
      this.buyIn = 0;
    }
    this.inRound = false;
    super.leave();
  }

  leave(): void {
    if (this.mode === 'tournament') {
      if (this.over) return;
      confirmBox(this, 'Si te levantas, pierdes el torneo. ¿Seguro?', 'SÍ', 'NO', (ok) => ok && this.endTournament(false));
      return;
    }
    if (this.hand && this.hand.street !== 'done') {
      sfx('error');
      this.setMsg('Termina la mano antes de levantarte.', PAL.orange, 109);
      return;
    }
    this.cashOutAndLeave();
  }
}
