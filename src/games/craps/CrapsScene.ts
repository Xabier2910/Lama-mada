import Phaser from 'phaser';
import { CasinoScene } from '../GameScene';
import { CrapsTable, POINTS, type CrapsBetKind, type RollResult } from './logic';
import { store } from '../../core/store';
import { Btn, mini, txt } from '../../ui/widgets';
import { ChipTray } from '../../ui/chipTray';
import { PAL, COL } from '../../gfx/palette';
import { sfx } from '../../audio/sfx';
import { playMusic } from '../../audio/music';
import { rng } from '../../core/rng';
import { friendBonus } from '../../story/storyState';
import { ensureCharAnims } from '../../gfx/characters';

interface ZoneDef {
  kind: CrapsBetKind;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  color: number;
}

const ZONES: ZoneDef[] = [
  { kind: 'come', x: 8, y: 44, w: 150, h: 20, label: 'COME', color: COL.feltDark },
  { kind: 'field', x: 8, y: 66, w: 236, h: 20, label: 'FIELD  2x2 · 3 · 4 · 9 · 10 · 11 · 12x3', color: COL.felt },
  { kind: 'dontPass', x: 8, y: 88, w: 236, h: 14, label: "DON'T PASS · 12 EMPATA", color: COL.night1 },
  { kind: 'pass', x: 8, y: 104, w: 236, h: 22, label: 'PASS LINE', color: COL.redDark },
];

/** Dados: Pass, Don't Pass, Come y Field. Oier juega a tu lado y grita cuando gana. */
export class CrapsScene extends CasinoScene {
  readonly gameId = 'craps' as const;
  private table = new CrapsTable();
  private chip = 5;
  private tray!: ChipTray;
  private chipLayer!: Phaser.GameObjects.Container;
  private puck!: Phaser.GameObjects.Container;
  private dice: Phaser.GameObjects.Image[] = [];
  private rolling = false;
  private rollBtn!: Btn;
  private streak = 0;
  private oier!: Phaser.GameObjects.Sprite;
  private oierBet = 0;

  constructor() {
    super('Craps');
  }

  create(): void {
    this.createBase('DADOS', 'bg-felt');
    playMusic('bar');
    this.table = new CrapsTable();
    this.rolling = false;
    this.streak = 0;
    this.chip = store.d.tray[0] ?? 5;
    const g = this.add.graphics();
    // casillas de punto
    POINTS.forEach((p, i) => {
      const x = 8 + i * 40;
      g.fillStyle(COL.feltDark).fillRect(x, 20, 38, 22);
      g.lineStyle(1, COL.white, 0.8).strokeRect(x + 0.5, 20.5, 38, 22);
      txt(this, x + 19, 24, String(p), { origin: [0.5, 0], color: PAL.white });
    });
    for (const z of ZONES) {
      g.fillStyle(z.color).fillRect(z.x, z.y, z.w, z.h);
      g.lineStyle(1, COL.white, 0.8).strokeRect(z.x + 0.5, z.y + 0.5, z.w, z.h);
      mini(this, z.x + 4, z.y + 3, z.label, z.kind === 'pass' ? 'gold' : '');
      const hit = this.add.zone(z.x, z.y, z.w, z.h).setOrigin(0).setInteractive({ useHandCursor: true });
      hit.on('pointerup', () => this.place(z.kind));
    }
    // mesa de tirada
    g.fillStyle(COL.feltDark).fillRect(250, 20, 66, 106);
    g.lineStyle(1, COL.gold).strokeRect(250.5, 20.5, 66, 106);
    mini(this, 283, 116, 'DADOS', 'gold').setOrigin(0.5, 0);
    this.dice = [this.add.image(272, 70, 'dice', 0).setScale(1.5), this.add.image(296, 74, 'dice', 5).setScale(1.5)];
    this.puck = this.add.container(0, 0);
    this.chipLayer = this.add.container(0, 0);
    // Oier
    ensureCharAnims(this, 'oier');
    this.oier = this.add.sprite(296, 158, 'char-oier', 0).setOrigin(0.5, 1).play('oier-idle');
    mini(this, 296, 136, 'OIER', 'pink').setOrigin(0.5, 0);

    this.tray = new ChipTray(this, 4, 160, (v) => (this.chip = v));
    this.rollBtn = new Btn(this, Math.max(this.tray.trayWidth + 8, 132), 162, 'TIRAR', () => this.roll(), { w: 60, h: 14, style: 'neon' });
    this.onKey('SPACE', () => this.roll());
    this.onKey('ENTER', () => this.roll());
    this.renderTable();
    this.setMsg('Salida. Apuesta en PASS LINE y tira.', PAL.white, 130);
    this.tutTargets = {
      pass: () => ({ x: 120, y: 104 }),
      roll: () => ({ x: this.rollBtn.x + 30, y: 162 }),
    };
    this.maybeTutorial();
  }

  private place(kind: CrapsBetKind): void {
    if (this.rolling) return;
    if (!this.table.canBet(kind)) {
      sfx('error');
      this.setMsg(kind === 'come' ? 'COME solo con el punto puesto.' : 'Pass/Don\'t Pass solo en la salida.', PAL.orange, 130);
      return;
    }
    if (!this.wager(this.chip)) return;
    this.table.place(kind, this.chip);
    sfx('chip');
    this.renderTable();
    this.tutEvent('bet');
    if (kind === 'field') this.hint('field');
  }

  private renderTable(): void {
    this.chipLayer.removeAll(true);
    const chipAt = (amount: number, x: number, y: number) => {
      if (!amount) return;
      const denom = [5000, 1000, 500, 100, 25, 5, 1].find((d) => amount >= d) ?? 1;
      this.chipLayer.add(this.add.image(x, y, `chip-${denom}`).setScale(0.75));
      this.chipLayer.add(mini(this, x + 8, y - 2, String(amount), 'gold'));
    };
    const t = this.table;
    chipAt(t.come, 120, 54);
    chipAt(t.field, 220, 76);
    chipAt(t.dontPass, 200, 95);
    chipAt(t.pass, 200, 115);
    t.comePoints.forEach((cp) => chipAt(cp.amount, 8 + POINTS.indexOf(cp.num) * 40 + 10, 36));
    if (this.oierBet) this.chipLayer.add(this.add.image(60, 118, 'chip-25').setScale(0.6));
    // marcador ON/OFF
    this.puck.removeAll(true);
    const px = t.point ? 8 + POINTS.indexOf(t.point) * 40 + 30 : 236;
    const py = t.point ? 26 : 30;
    this.puck.add(this.add.circle(px, py, 6, t.point ? COL.white : COL.night0).setStrokeStyle(1, COL.night0));
    this.puck.add(mini(this, px, py - 2, t.point ? 'ON' : 'OFF', t.point ? 'dark' : '').setOrigin(0.5, 0));
    this.inRound = t.onTable > 0 || this.rolling;
    this.exitBtn.setDisabled(this.inRound);
    this.rollBtn?.setDisabled(this.rolling || t.onTable === 0);
  }

  private roll(): void {
    if (this.rolling || this.table.onTable === 0) return;
    this.rolling = true;
    // Oier apuesta en la salida
    if (this.table.comeOut && !this.practice) this.oierBet = 25;
    this.renderTable();
    sfx('dice');
    const d1 = rng.int(1, 6);
    const d2 = rng.int(1, 6);
    let n = 0;
    this.time.addEvent({
      delay: 70,
      repeat: 10,
      callback: () => {
        n++;
        this.dice.forEach((d, i) => {
          d.setFrame(rng.int(0, 7));
          d.setPosition(262 + i * 26 + rng.int(-6, 6), 60 + rng.int(-14, 20));
          d.setAngle(rng.int(-30, 30));
        });
        if (n === 11) {
          this.dice[0].setFrame(d1 - 1).setAngle(0);
          this.dice[1].setFrame(d2 - 1).setAngle(0);
          this.resolve(this.table.roll(d1, d2));
        }
      },
    });
  }

  private resolve(r: RollResult): void {
    this.rolling = false;
    let returned = r.returned;
    const bonus = friendBonus('oier');
    if (bonus > 1) returned = Math.floor(r.resolvedStake + (returned - r.resolvedStake) * bonus);
    const net = returned - r.resolvedStake;
    this.finishRound(returned, { total: r.total, wagered: r.resolvedStake });
    if (!this.practice && r.events.length) {
      if (net > 0) this.streak++;
      else if (net < 0) this.streak = 0;
      store.setMax('craps_best_streak', this.streak);
      if (net > 0 && this.streak === 3) store.inc('craps_streak3');
      store.inc('craps_rolls');
    }
    r.events.forEach((e, i) => {
      const label = e.result === 'win' ? `+${e.returned - e.amount}` : e.result === 'push' ? '=' : `-${e.amount}`;
      this.floatText(120 + i * 30, 100, `${e.bet.toUpperCase()} ${label}`, e.result === 'win' ? 'gold' : e.result === 'push' ? 'cyan' : 'red');
    });
    // Oier: gana su Pass Line?
    if (this.oierBet && r.pointBefore === null && (r.total === 7 || r.total === 11)) this.oierCheer();
    else if (this.oierBet && r.pointBefore !== null && r.total === r.pointBefore) this.oierCheer();
    if (r.pointAfter === null && (r.pointBefore !== null || [2, 3, 7, 11, 12].includes(r.total))) this.oierBet = 0;
    const pointMsg = r.pointAfter ? `Punto: ${r.pointAfter}.` : 'Salida.';
    if (net > 0) {
      sfx('win');
      this.setMsg(`Sale ${r.total}. ¡Ganas ${net}! ${pointMsg}${this.streak >= 2 ? ` Racha ${this.streak}` : ''}`, PAL.gold, 130);
    } else if (net < 0) {
      sfx('lose');
      this.setMsg(`Sale ${r.total}. Pierdes ${-net}. ${pointMsg}`, PAL.lilac, 130);
    } else this.setMsg(`Sale ${r.total}. ${pointMsg}`, PAL.white, 130);
    if (r.pointAfter && !r.pointBefore) this.hint('point');
    this.renderTable();
  }

  private oierCheer(): void {
    this.oier.play('oier-cheer');
    this.oier.once('animationcomplete', () => this.oier.play('oier-idle'));
    sfx('bigwin');
    const shouts = ['¡¡TOMAAAA!!', '¡¡SIIIETE!!', '¡¡VAMOOOS!!', '¡¡QUÉ CRACK SOY!!'];
    const t = txt(this, 290, 112, Phaser.Utils.Array.GetRandom(shouts), { color: PAL.gold, origin: [1, 0] }).setDepth(600);
    this.tweens.add({ targets: t, y: 100, alpha: 0, delay: 700, duration: 700, onComplete: () => t.destroy() });
    this.cameras.main.shake(150, 0.004);
  }
}
