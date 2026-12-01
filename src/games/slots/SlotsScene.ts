import { PORTRAIT_SCALE } from '../../gfx/portraitHD';
import type { PixelText } from '../../gfx/pixelFont';
import Phaser from 'phaser';
import { CasinoScene } from '../GameScene';
import { STRIPS, CURSED_STRIPS, LINES, PAYLINES, JACKPOT_CONTRIBUTION, PAYTABLE, SCATTER_PAY, evaluate, spinGrid, type Grid, type Sym, type SpinResult } from './logic';
import { store } from '../../core/store';
import { formatChips, JACKPOT_SEED } from '../../core/state';
import { Btn, mini, txt, drawPanel } from '../../ui/widgets';
import { PAL, COL } from '../../gfx/palette';
import { sfx } from '../../audio/sfx';
import { playMusic } from '../../audio/music';
import { friendBonus } from '../../story/storyState';
import type { GameId } from '../../config';
import { OPENING } from '../../scenes/OpeningTutorial';

const CELL = 22;
const X0 = 105;
const Y0 = 46;
const BETS = [1, 2, 5, 10, 25, 50, 100, 250];
const SYMS: Sym[] = ['C', 'L', 'B', 'R', 'D', '7', 'W', '$'];
const LINE_COLORS = [COL.gold, COL.cyan, COL.pink, COL.feltLight, COL.orange, COL.lilac, COL.red, COL.white, COL.blue, COL.pinkLight];

/** Tragaperras de 5 rodillos con 10 líneas, comodines, giros gratis y bote progresivo. */
export class SlotsScene extends CasinoScene {
  readonly gameId: GameId = 'slots';
  protected cursed = false;
  private betIdx = 2;
  private spinning = false;
  private freeSpins = 0;
  private reels: Phaser.GameObjects.Image[][] = [];
  private reelOffset: number[] = [];
  private reelSpinning: boolean[] = [];
  private lineGfx!: Phaser.GameObjects.Graphics;
  private jackpotText!: PixelText;
  private betText!: PixelText;
  private winText!: PixelText;
  private freeText!: PixelText;
  private spinBtn!: Btn;
  private betBtns: Btn[] = [];

  constructor(key = 'Slots') {
    super(key);
  }

  protected strips(): Sym[][] {
    return this.cursed && !store.flag('cursed_fixed') ? CURSED_STRIPS : STRIPS;
  }

  get lineBet(): number {
    return BETS[this.betIdx];
  }

  create(): void {
    this.createBase(this.cursed ? 'LA VIUDA' : 'TRAGAPERRAS NEON 7', this.cursed ? 'bg-felt-red' : 'bg-dark');
    playMusic(this.cursed ? 'basement' : 'lobby');
    this.spinning = false;
    this.freeSpins = 0;
    this.reels = [];
    this.betBtns = [];
    const g = this.add.graphics();
    // mueble
    drawPanel(g, 92, 18, 136, 136, this.cursed ? 'neon' : 'gold');
    g.fillStyle(COL.night0).fillRect(X0 - 4, Y0 - 4, CELL * 5 + 6, CELL * 3 + 6);
    // marquesina del bote
    const jk = this.add.graphics();
    drawPanel(jk, 104, 20, 112, 22, 'neon');
    mini(this, 160, 23, this.cursed ? 'NUNCA PAGA' : 'BOTE PROGRESIVO', 'pink').setOrigin(0.5, 0);
    this.jackpotText = txt(this, 160, 31, '', { origin: [0.5, 0], color: PAL.gold });
    // indicadores de línea
    PAYLINES.forEach((rows, i) => {
      const y = Y0 + rows[0] * CELL + 7 + (i % 3) * 3 - 3;
      this.add.rectangle(X0 - 9, y, 4, 2, LINE_COLORS[i]);
      const ry = Y0 + rows[4] * CELL + 7 + (i % 3) * 3 - 3;
      this.add.rectangle(X0 + CELL * 5 + 5, ry, 4, 2, LINE_COLORS[i]);
    });
    // rodillos con máscara
    const maskShape = this.make.graphics({}, false);
    maskShape.fillStyle(0xffffff).fillRect(X0 - 2, Y0 - 2, CELL * 5 + 2, CELL * 3 + 2);
    const mask = maskShape.createGeometryMask();
    const init = spinGrid(this.strips()).grid;
    for (let r = 0; r < 5; r++) {
      this.add.rectangle(X0 + r * CELL, Y0, CELL - 2, CELL * 3 - 2, COL.white).setOrigin(0);
      const col: Phaser.GameObjects.Image[] = [];
      for (let k = 0; k < 4; k++) {
        const sym = k < 3 ? init[r][k] : 'C';
        const img = this.add.image(X0 + r * CELL + 10, Y0 + (k - 1) * CELL + 10 + CELL, `sym-${sym}`).setMask(mask);
        col.push(img);
      }
      this.reels.push(col);
      this.reelOffset.push(0);
      this.reelSpinning.push(false);
    }
    this.layoutReel(0);
    for (let r = 1; r < 5; r++) this.layoutReel(r);
    this.lineGfx = this.add.graphics().setDepth(50);

    // paneles laterales: tabla resumida
    const side = this.add.graphics();
    drawPanel(side, 4, 18, 84, 136, 'dark');
    mini(this, 46, 22, 'PAGOS X LINEA', 'cyan').setOrigin(0.5, 0);
    (['W', '7', 'D', 'R', 'B', 'C', 'L'] as const).forEach((s, i) => {
      this.add.image(14, 36 + i * 15, `sym-${s}`).setScale(0.75);
      const p = PAYTABLE[s];
      mini(this, 24, 33 + i * 15, `${p[0]}/${p[1]}/${p[2]}`, s === 'W' ? 'pink' : '');
    });
    this.add.image(14, 141, 'sym-$').setScale(0.75);
    mini(this, 24, 138, `3+ = 10 GRATIS`, 'gold');
    const side2 = this.add.graphics();
    drawPanel(side2, 232, 18, 84, 136, 'dark');
    mini(this, 274, 22, 'APUESTA/LINEA', 'cyan').setOrigin(0.5, 0);
    this.betText = txt(this, 274, 34, '', { origin: [0.5, 0], color: PAL.gold });
    this.betBtns.push(new Btn(this, 240, 46, '-', () => this.changeBet(-1), { w: 30, h: 14 }));
    this.betBtns.push(new Btn(this, 278, 46, '+', () => this.changeBet(1), { w: 30, h: 14 }));
    mini(this, 274, 66, 'TOTAL', 'cyan').setOrigin(0.5, 0);
    mini(this, 274, 98, 'PREMIO', 'cyan').setOrigin(0.5, 0);
    this.winText = txt(this, 274, 108, '0', { origin: [0.5, 0], color: PAL.white });
    this.freeText = txt(this, 274, 130, '', { origin: [0.5, 0], color: PAL.pink });
    this.spinBtn = new Btn(this, 94, 158, 'GIRAR (ESPACIO)', () => this.spin(), { w: 132, h: 16, style: 'neon' });
    this.onKey('SPACE', () => this.spin());
    this.onKey('ENTER', () => this.spin());
    this.onKey('UP', () => this.changeBet(1));
    this.onKey('DOWN', () => this.changeBet(-1));
    this.refresh();
    this.setMsg(this.cursed ? 'Una máquina negra con una calavera...' : '10 líneas. Elige apuesta y gira.', PAL.white, 160 - 2);
    this.msgText.setVisible(false);
    this.tutTargets = {
      bet: () => ({ x: 293, y: 46 }),
      spin: () => ({ x: 160, y: 158 }),
    };
    if (this.cursed) this.add.image(160, 150, 'portrait-shadow').setScale(0.5 * PORTRAIT_SCALE).setAlpha(0.4);
    if (this.guided) {
      // primera apuesta del tutorial inicial: apuesta mínima y el portero señala GIRAR
      this.betIdx = 0;
      this.refresh();
      this.startGuide([{ text: OPENING.slotGuide, target: 'spin', wait: 'result' }], 'portrait-doorman', () => {
        store.setFlag('tut_slot_done');
        this.launchDialog({ lines: OPENING.slotDone, onEnd: () => this.time.delayedCall(120, () => this.leave()) });
      });
    } else this.maybeTutorial();
  }

  helpPaytable(): [string, string][] {
    const names: Record<string, string> = { W: 'Comodín (estrella)', '7': 'Siete', D: 'Diamante', R: 'BAR', B: 'Campana', C: 'Cereza', L: 'Limón' };
    const rows: [string, string][] = (['W', '7', 'D', 'R', 'B', 'C', 'L'] as const).map((s) => [
      `${names[s]} 3/4/5`,
      PAYTABLE[s].map((m) => `x${m}`).join(' / '),
    ]);
    rows.push(['5 comodines en línea', 'BOTE']);
    rows.push(['Monedas 3/4/5 (x apuesta total)', `x${SCATTER_PAY[3]} / x${SCATTER_PAY[4]} / x${SCATTER_PAY[5]}`]);
    rows.push(['3+ monedas', '10 giros gratis']);
    return rows;
  }

  private layoutReel(r: number): void {
    const off = this.reelOffset[r];
    this.reels[r].forEach((img, k) => img.setY(Y0 + (k - 1) * CELL + 10 + off));
  }

  private refresh(): void {
    this.jackpotText.setText(this.cursed ? '- - -' : formatChips(store.d.progressiveJackpot));
    this.betText.setText(String(this.lineBet));
    this.children.list
      .filter((o) => o.name === 'total')
      .forEach((o) => o.destroy());
    txt(this, 274, 76, String(this.lineBet * LINES), { origin: [0.5, 0], color: PAL.gold }).setName('total');
    this.freeText.setText(this.freeSpins ? `GRATIS: ${this.freeSpins}` : '');
    this.spinBtn.setDisabled(this.spinning);
    this.betBtns.forEach((b) => b.setDisabled(this.spinning || this.freeSpins > 0));
  }

  private changeBet(d: number): void {
    if (this.spinning || this.freeSpins > 0) return;
    this.betIdx = Phaser.Math.Clamp(this.betIdx + d, 0, BETS.length - 1);
    sfx('blip');
    this.refresh();
    this.tutEvent('betchange');
  }

  private spin(): void {
    if (this.spinning) return;
    const free = this.freeSpins > 0;
    const total = this.lineBet * LINES;
    if (!free && !this.wager(total)) return;
    if (free) this.freeSpins--;
    else if (!this.practice && !this.cursed) store.d.progressiveJackpot += Math.max(1, Math.round(total * JACKPOT_CONTRIBUTION));
    this.inRound = true;
    this.spinning = true;
    this.lineGfx.clear();
    this.winText.setText('0').setColor(PAL.white);
    this.refresh();
    sfx('coin');
    const { grid } = spinGrid(this.strips());
    const res = evaluate(grid, this.lineBet);
    for (let r = 0; r < 5; r++) this.reelSpinning[r] = true;
    const stopAt = (r: number) => 500 + r * 260 + (res.scatterCount >= 2 && r >= 3 ? 400 : 0);
    for (let r = 0; r < 5; r++) this.time.delayedCall(stopAt(r), () => this.stopReel(r, grid));
    this.time.delayedCall(stopAt(4) + 300, () => this.resolve(grid, res, free));
  }

  update(_t: number, dt: number): void {
    for (let r = 0; r < this.reels.length; r++) {
      if (!this.reelSpinning[r]) continue;
      this.reelOffset[r] += dt * 0.55;
      while (this.reelOffset[r] >= CELL) {
        this.reelOffset[r] -= CELL;
        // desplaza símbolos hacia abajo
        const col = this.reels[r];
        for (let k = col.length - 1; k > 0; k--) col[k].setTexture(col[k - 1].texture.key);
        col[0].setTexture(`sym-${Phaser.Utils.Array.GetRandom(SYMS)}`);
        if (r === 0) sfx('tick');
      }
      this.layoutReel(r);
    }
  }

  private stopReel(r: number, grid: Grid): void {
    this.reelSpinning[r] = false;
    this.reelOffset[r] = -6;
    const col = this.reels[r];
    col[0].setTexture(`sym-${Phaser.Utils.Array.GetRandom(SYMS)}`);
    for (let k = 0; k < 3; k++) col[k + 1].setTexture(`sym-${grid[r][k]}`);
    this.tweens.addCounter({
      from: -6,
      to: 0,
      duration: 160,
      ease: 'Back.out',
      onUpdate: (tw) => {
        const off = tw.getValue() ?? 0;
        col.forEach((img, k) => img.setY(Y0 + (k - 1) * CELL + 10 + off));
      },
    });
    sfx('reelStop');
  }

  private resolve(_grid: Grid, res: SpinResult, wasFree: boolean): void {
    this.spinning = false;
    let win = res.total;
    const bonus = friendBonus('daniel');
    if (bonus > 1) win = Math.floor(win * bonus);
    let jackpotWon = 0;
    if (res.jackpot && !this.practice) {
      jackpotWon = store.d.progressiveJackpot;
      store.d.progressiveJackpot = JACKPOT_SEED;
      win += jackpotWon;
    }
    // dibujar líneas ganadoras
    res.lineWins.forEach((w) => {
      const rows = PAYLINES[w.line];
      this.lineGfx.lineStyle(2, LINE_COLORS[w.line], 0.9);
      this.lineGfx.beginPath();
      for (let r = 0; r < w.count; r++) {
        const x = X0 + r * CELL + 10;
        const y = Y0 + rows[r] * CELL + 10;
        if (r === 0) this.lineGfx.moveTo(x, y);
        else this.lineGfx.lineTo(x, y);
      }
      this.lineGfx.strokePath();
      for (let r = 0; r < w.count; r++) {
        const img = this.reels[r][rows[r] + 1];
        this.tweens.add({ targets: img, scale: 1.2, duration: 150, yoyo: true, repeat: 2 });
      }
    });
    if (res.freeSpins) {
      this.freeSpins += res.freeSpins;
      sfx('jackpot');
      this.floatText(160, 100, `+${res.freeSpins} GIROS GRATIS`, 'pink');
    }
    const wagered = wasFree ? 0 : this.lineBet * LINES;
    const net = this.finishRound(win, { wagered, jackpot: res.jackpot, lines: res.lineWins.length, scatter: res.scatterCount });
    if (!this.practice) store.inc(this.cursed ? 'cursed_spins' : 'slots_spins');
    if (!this.practice && jackpotWon) store.inc('slots_jackpots');
    this.winText.setText(String(win)).setColor(win > 0 ? PAL.gold : PAL.white);
    if (jackpotWon) {
      sfx('jackpot');
      this.bigWin('¡¡BOTE!!');
      this.cameras.main.shake(400, 0.01);
    } else if (win >= this.lineBet * LINES * 10) this.bigWin('¡GRAN PREMIO!');
    else if (win > 0) sfx('win');
    else if (res.scatterCount < 3) {
      if (this.cursed && !store.flag('cursed_fixed')) {
        const n = store.counter('cursed_spins');
        if (n === 10) this.floatText(160, 100, '¿NUNCA COINCIDEN?', 'red');
      }
    }
    void net;
    this.refresh();
    if (this.freeSpins > 0) {
      this.inRound = true;
      this.time.delayedCall(900, () => this.spin());
    } else if (!wasFree || this.freeSpins === 0) this.inRound = false;
    if (!this.cursed) this.hint(res.lineWins.length ? 'lines' : res.freeSpins ? 'free' : '');
  }
}

/** La Viuda: la máquina maldita del sótano. */
export class CursedScene extends SlotsScene {
  readonly gameId: GameId = 'cursed';

  constructor() {
    super('Cursed');
    this.cursed = true;
  }
}
