import type { PixelText } from '../../gfx/pixelFont';
import Phaser from 'phaser';
import { CasinoScene } from '../GameScene';
import { makeBet, settle, spinWheel, betKey, isRed, PAYOUT, KIND_NAME, WHEEL_ORDER, type RBet, type BetKind } from './logic';
import { store } from '../../core/store';
import { Btn, mini, txt, drawPanel } from '../../ui/widgets';
import { ChipTray } from '../../ui/chipTray';
import { PAL, COL } from '../../gfx/palette';
import { sfx } from '../../audio/sfx';
import { playMusic } from '../../audio/music';

const CW = 16;
const CH = 14;
const TX = 40;
const TY = 30;
const MAX_TOTAL = 20000;

interface Zone {
  kind: BetKind;
  a: number;
  b?: number;
  x: number;
  y: number;
}

/** Ruleta europea: tapete clicable (plenos, caballos, calles, cuadros y apuestas exteriores) y rueda animada. */
export class RouletteScene extends CasinoScene {
  readonly gameId = 'roulette' as const;
  private chip = 5;
  private bets = new Map<string, RBet & { x: number; y: number }>();
  private lastBets: (RBet & { x: number; y: number })[] = [];
  private chipLayer!: Phaser.GameObjects.Container;
  private hover!: Phaser.GameObjects.Graphics;
  private hoverText!: Phaser.GameObjects.BitmapText;
  private spinning = false;
  private totalText!: PixelText;
  private history: number[] = [];
  private historyLayer!: Phaser.GameObjects.Container;
  private btns: Record<string, Btn> = {};
  private tray!: ChipTray;
  private chipSel!: Phaser.GameObjects.Graphics;

  constructor() {
    super('Roulette');
  }

  create(): void {
    this.createBase('RULETA EUROPEA', 'bg-felt');
    playMusic('tables');
    this.bets = new Map();
    this.spinning = false;
    this.chip = store.d.tray[0] ?? 5;
    this.drawTable();
    this.chipLayer = this.add.container(0, 0).setDepth(20);
    this.hover = this.add.graphics().setDepth(15);
    this.hoverText = mini(this, 160, 125, '', 'gold').setOrigin(0.5, 0).setDepth(30);
    this.historyLayer = this.add.container(0, 0);
    mini(this, 262, 20, 'ULTIMOS', 'cyan');

    this.chipSel = this.add.graphics().setDepth(5);
    this.tray = new ChipTray(this, 4, 160, (v) => {
      this.chip = v;
      this.drawChipSel();
      this.tutEvent('chip');
    });
    this.drawChipSel();
    const bx = Math.max(this.tray.trayWidth + 8, 132);
    this.btns.spin = new Btn(this, bx, 162, 'GIRAR', () => this.spin(), { w: 52, h: 14, style: 'neon' });
    this.btns.clear = new Btn(this, bx + 54, 162, 'BORRAR', () => this.clearBets(), { w: 52, h: 14 });
    this.btns.rebet = new Btn(this, bx + 108, 162, 'REPETIR', () => this.rebet(), { w: 60, h: 14 });
    this.totalText = txt(this, 4, 147, '', { color: PAL.gold });
    this.onKey('SPACE', () => this.spin());
    this.onKey('ENTER', () => this.spin());
    this.onKey('R', () => this.rebet());
    this.onKey('BACKSPACE', () => this.clearBets());

    const zoneHit = this.add.zone(TX - CW, TY, CW * 14 + 4, CH * 3 + 36).setOrigin(0).setInteractive({ useHandCursor: true });
    zoneHit.on('pointermove', (p: Phaser.Input.Pointer) => this.showHover(this.zoneAt(p.x, p.y)));
    zoneHit.on('pointerout', () => this.showHover(null));
    zoneHit.on('pointerup', (p: Phaser.Input.Pointer) => {
      const z = this.zoneAt(p.x, p.y);
      if (z) this.place(z, p.rightButtonReleased());
    });
    this.refresh();
    this.setMsg('Elige ficha y pulsa en el tapete.', PAL.white, 134);
    this.tutTargets = {
      tray: () => ({ x: 12, y: 160 }),
      table: () => ({ x: TX + 5 * CW + 8, y: TY + CH }),
      spin: () => ({ x: bx + 26, y: 162 }),
    };
    this.maybeTutorial();
  }

  private drawChipSel(): void {
    this.chipSel.clear();
    const i = store.d.tray.indexOf(this.chip as never);
    if (i < 0) return;
    this.chipSel.lineStyle(1, COL.gold).strokeCircle(4 + i * 18 + 8, 168, 9);
  }

  private cellPos(n: number): { x: number; y: number } {
    const col = Math.ceil(n / 3) - 1;
    const row = 2 - ((n - 1) % 3);
    return { x: TX + col * CW, y: TY + row * CH };
  }

  private drawTable(): void {
    const g = this.add.graphics();
    // cero
    g.fillStyle(COL.felt).fillRect(TX - CW, TY, CW, CH * 3);
    g.lineStyle(1, COL.white, 0.8).strokeRect(TX - CW + 0.5, TY + 0.5, CW, CH * 3);
    mini(this, TX - CW / 2, TY + CH * 1.5 - 3, '0', '').setOrigin(0.5, 0);
    for (let n = 1; n <= 36; n++) {
      const { x, y } = this.cellPos(n);
      g.fillStyle(isRed(n) ? COL.red : COL.night0).fillRect(x + 1, y + 1, CW - 2, CH - 2);
      g.lineStyle(1, COL.white, 0.8).strokeRect(x + 0.5, y + 0.5, CW, CH);
      mini(this, x + CW / 2, y + 4, String(n), '').setOrigin(0.5, 0);
    }
    // columnas 2:1
    for (let c = 0; c < 3; c++) {
      const y = TY + (2 - c) * CH;
      g.lineStyle(1, COL.white, 0.8).strokeRect(TX + 12 * CW + 0.5, y + 0.5, 20, CH);
      mini(this, TX + 12 * CW + 10, y + 4, '2:1', 'gold').setOrigin(0.5, 0);
    }
    // docenas
    const dy = TY + CH * 3 + 4;
    ['1A 12', '2A 12', '3A 12'].forEach((l, i) => {
      g.lineStyle(1, COL.white, 0.8).strokeRect(TX + i * 64 + 0.5, dy + 0.5, 64, 12);
      mini(this, TX + i * 64 + 32, dy + 3, l, '').setOrigin(0.5, 0);
    });
    // sencillas
    const sy = dy + 14;
    ['1-18', 'PAR', 'ROJO', 'NEGRO', 'IMPAR', '19-36'].forEach((l, i) => {
      const x = TX + i * 32;
      if (l === 'ROJO') g.fillStyle(COL.red).fillRect(x + 1, sy + 1, 31, 11);
      if (l === 'NEGRO') g.fillStyle(COL.night0).fillRect(x + 1, sy + 1, 31, 11);
      g.lineStyle(1, COL.white, 0.8).strokeRect(x + 0.5, sy + 0.5, 32, 12);
      mini(this, x + 16, sy + 3, l, '').setOrigin(0.5, 0);
    });
  }

  /** Traduce un punto del tapete al tipo de apuesta (pleno, caballo, calle, cuadro o exterior). */
  private zoneAt(px: number, py: number): Zone | null {
    const dy = TY + CH * 3 + 4;
    const sy = dy + 14;
    if (py >= dy && py < dy + 12 && px >= TX && px < TX + 192) {
      const d = Math.floor((px - TX) / 64) + 1;
      return { kind: 'dozen', a: d, x: TX + (d - 1) * 64 + 32, y: dy + 6 };
    }
    if (py >= sy && py < sy + 12 && px >= TX && px < TX + 192) {
      const i = Math.floor((px - TX) / 32);
      const kinds: BetKind[] = ['low', 'even', 'red', 'black', 'odd', 'high'];
      return { kind: kinds[i], a: 0, x: TX + i * 32 + 16, y: sy + 6 };
    }
    if (px >= TX + 192 && px < TX + 212 && py >= TY && py < TY + CH * 3) {
      const c = 3 - Math.floor((py - TY) / CH);
      return { kind: 'column', a: c, x: TX + 202, y: TY + (3 - c) * CH + 7 };
    }
    if (px >= TX - CW && px < TX && py >= TY && py < TY + CH * 3) {
      return { kind: 'straight', a: 0, x: TX - CW / 2, y: TY + CH * 1.5 };
    }
    if (px < TX || px >= TX + 192 || py < TY || py > TY + CH * 3 + 3) return null;
    const u = (px - TX) / CW;
    const v = (py - TY) / CH;
    const col = Math.min(11, Math.floor(u));
    const row = Math.min(2, Math.floor(v));
    const fu = u - col;
    const fv = v - row;
    const num = (c: number, r: number) => c * 3 + (3 - r);
    const E = 0.22;
    // borde inferior: calle
    if (v > 2.78) return { kind: 'street', a: col + 1, x: TX + col * CW + CW / 2, y: TY + CH * 3 };
    const nearL = fu < E && col > 0;
    const nearR = fu > 1 - E && col < 11;
    const nearT = fv < E && row > 0;
    const nearB = fv > 1 - E && row < 2;
    if ((nearL || nearR) && (nearT || nearB)) {
      const c0 = nearL ? col - 1 : col;
      const r0 = nearB ? row + 1 : row; // fila inferior del cuadro
      const bl = num(c0, r0);
      return { kind: 'corner', a: bl, x: TX + (c0 + 1) * CW, y: TY + r0 * CH };
    }
    if (nearL || nearR) {
      const c0 = nearL ? col - 1 : col;
      return { kind: 'split', a: num(c0, row), b: num(c0 + 1, row), x: TX + (c0 + 1) * CW, y: TY + row * CH + CH / 2 };
    }
    if (nearT || nearB) {
      const r0 = nearT ? row - 1 : row;
      return { kind: 'split', a: num(col, r0), b: num(col, r0 + 1), x: TX + col * CW + CW / 2, y: TY + (r0 + 1) * CH };
    }
    return { kind: 'straight', a: num(col, row), x: TX + col * CW + CW / 2, y: TY + row * CH + CH / 2 };
  }

  private showHover(z: Zone | null): void {
    this.hover.clear();
    if (!z || this.spinning) {
      this.hoverText.setText('');
      return;
    }
    const bet = makeBet(z.kind, 0, z.a, z.b);
    this.hover.fillStyle(COL.gold, 0.35);
    for (const n of bet.numbers) {
      if (n === 0) this.hover.fillRect(TX - CW, TY, CW, CH * 3);
      else {
        const p = this.cellPos(n);
        this.hover.fillRect(p.x, p.y, CW, CH);
      }
    }
    const label = bet.numbers.length <= 4 ? `${KIND_NAME[z.kind]} ${bet.numbers.join('-')}` : KIND_NAME[z.kind];
    this.hoverText.setText(`${label} · PAGA ${PAYOUT[z.kind]} A 1`.toUpperCase());
    const hk = z.kind === 'straight' ? 'straight' : z.kind === 'split' ? 'split' : z.kind === 'street' ? 'street' : z.kind === 'corner' ? 'corner' : z.kind === 'dozen' ? 'dozen' : z.kind === 'column' ? 'column' : 'even';
    this.hint(hk);
  }

  private totalBet(): number {
    let t = 0;
    this.bets.forEach((b) => (t += b.amount));
    return t;
  }

  private place(z: Zone, remove = false): void {
    if (this.spinning) return;
    const proto = makeBet(z.kind, 0, z.a, z.b);
    const key = betKey(proto);
    const cur = this.bets.get(key);
    if (remove) {
      if (!cur) return;
      this.refund(cur.amount);
      this.bets.delete(key);
      sfx('chip');
      this.renderChips();
      return;
    }
    if (this.totalBet() + this.chip > MAX_TOTAL) {
      sfx('error');
      this.setMsg(`Apuesta máxima en mesa: ${MAX_TOTAL}`, PAL.orange, 134);
      return;
    }
    if (!this.wager(this.chip)) return;
    if (cur) cur.amount += this.chip;
    else this.bets.set(key, { ...proto, amount: this.chip, x: z.x, y: z.y });
    sfx('chip');
    this.renderChips();
    this.tutEvent('bet');
  }

  private renderChips(): void {
    this.chipLayer.removeAll(true);
    this.bets.forEach((b) => {
      const denom = [5000, 1000, 500, 100, 25, 5, 1].find((d) => b.amount >= d) ?? 1;
      const img = this.add.image(b.x, b.y, `chip-${denom}`).setScale(0.7);
      const t = mini(this, b.x, b.y + 5, String(b.amount), 'gold').setOrigin(0.5, 0);
      this.chipLayer.add([img, t]);
    });
    this.refresh();
  }

  private refresh(): void {
    const t = this.totalBet();
    this.totalText.setText(t ? `En mesa: ${t}` : '');
    this.btns.spin?.setDisabled(this.spinning || t === 0);
    this.btns.clear?.setDisabled(this.spinning || t === 0);
    this.btns.rebet?.setDisabled(this.spinning || !this.lastBets.length);
    this.exitBtn.setDisabled(this.spinning || t > 0);
    this.inRound = this.spinning || t > 0;
  }

  private clearBets(): void {
    if (this.spinning) return;
    this.refund(this.totalBet());
    this.bets.clear();
    this.renderChips();
  }

  private rebet(): void {
    if (this.spinning || !this.lastBets.length) return;
    this.clearBets();
    const total = this.lastBets.reduce((a, b) => a + b.amount, 0);
    if (total > this.available()) {
      sfx('error');
      this.setMsg('No tienes fichas para repetir.', PAL.red, 134);
      return;
    }
    if (!this.wager(total)) return;
    for (const b of this.lastBets) this.bets.set(betKey(b), { ...b });
    sfx('chip');
    this.renderChips();
  }

  private spin(): void {
    if (this.spinning || !this.bets.size) return;
    this.spinning = true;
    this.lastBets = [...this.bets.values()].map((b) => ({ ...b }));
    this.refresh();
    this.showHover(null);
    const result = spinWheel();
    this.animateWheel(result, () => this.resolve(result));
  }

  private animateWheel(result: number, done: () => void): void {
    const objs: Phaser.GameObjects.GameObject[] = [];
    const g = this.add.graphics().setDepth(450);
    g.fillStyle(COL.black, 0.55).fillRect(0, 15, 320, 165);
    drawPanel(g, 104, 26, 112, 112, 'gold');
    const cx = 160;
    const cy = 82;
    const wheel = this.add.image(cx, cy, 'wheel').setDepth(451);
    const ball = this.add.image(cx, cy, 'ball').setDepth(452);
    objs.push(g, wheel, ball);
    const step = (Math.PI * 2) / 37;
    const idx = WHEEL_ORDER.indexOf(result);
    const w0 = Math.random() * Math.PI * 2;
    const wf = w0 + Math.PI * 3;
    const bf = wf + (idx + 0.5) * step;
    const b0 = bf + Math.PI * 2 * 5;
    let lastTick = 0;
    sfx('ball');
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 4200,
      onUpdate: (tw) => {
        const t = tw.getValue() ?? 0;
        const e = 1 - Math.pow(1 - t, 3);
        const wa = w0 + (wf - w0) * e;
        wheel.setRotation(wa);
        const ba = b0 + (bf - b0) * (1 - Math.pow(1 - t, 2.2));
        const r = t < 0.7 ? 43 : 43 - ((t - 0.7) / 0.3) * 8 + (t < 0.92 ? Math.abs(Math.sin(t * 60)) * 2 : 0);
        ball.setPosition(Math.round(cx + Math.cos(ba) * r), Math.round(cy + Math.sin(ba) * r));
        const tickEvery = 40 + t * 260;
        if (this.time.now - lastTick > tickEvery && t > 0.5) {
          lastTick = this.time.now;
          sfx('ball');
        }
      },
      onComplete: () => {
        const label = txt(this, cx, cy + 58, `${result} ${result === 0 ? 'VERDE' : isRed(result) ? 'ROJO' : 'NEGRO'}`, {
          origin: [0.5, 0],
          color: result === 0 ? PAL.feltLight : isRed(result) ? PAL.red : PAL.white,
          size: 8,
        }).setDepth(453);
        objs.push(label);
        this.time.delayedCall(1300, () => {
          objs.forEach((o) => o.destroy());
          done();
        });
      },
    });
  }

  private resolve(result: number): void {
    const bets = [...this.bets.values()];
    const wagered = bets.reduce((a, b) => a + b.amount, 0);
    const returned = settle(bets, result);
    this.spinning = false;
    const straightHit = bets.some((b) => b.kind === 'straight' && b.numbers[0] === result);
    const net = this.finishRound(returned, { result, straightHit, wagered });
    if (!this.practice && straightHit) store.inc('roulette_straight');
    // historial
    this.history.unshift(result);
    this.history = this.history.slice(0, 8);
    this.historyLayer.removeAll(true);
    this.history.forEach((n, i) => {
      const c = n === 0 ? COL.felt : isRed(n) ? COL.red : COL.night0;
      const r = this.add.rectangle(270, 30 + i * 12, 20, 10, c).setStrokeStyle(1, COL.white);
      this.historyLayer.add([r, mini(this, 270, 28 + i * 12, String(n), '').setOrigin(0.5, 0)]);
    });
    // marca el número ganador
    const p = result === 0 ? { x: TX - CW, y: TY } : this.cellPos(result);
    const mark = this.add.rectangle(p.x, p.y, CW, result === 0 ? CH * 3 : CH).setOrigin(0).setStrokeStyle(2, COL.gold).setDepth(25);
    this.tweens.add({ targets: mark, alpha: 0, duration: 300, yoyo: true, repeat: 4, onComplete: () => mark.destroy() });
    if (net > 0) {
      if (straightHit) this.bigWin('¡PLENO!');
      else sfx('win');
      this.setMsg(`Sale el ${result}. ¡Ganas ${net}!`, PAL.gold, 134);
    } else {
      if (returned === 0) sfx('lose');
      this.setMsg(`Sale el ${result}. ${net === 0 ? 'Recuperas tu apuesta.' : `Pierdes ${-net}.`}`, PAL.white, 134);
    }
    this.bets.clear();
    this.renderChips();
  }
}
