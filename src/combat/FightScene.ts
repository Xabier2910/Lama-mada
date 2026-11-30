import Phaser from 'phaser';
import { store } from '../core/store';
import { rng } from '../core/rng';
import { txt, mini, drawPanel } from '../ui/widgets';
import { PAL, COL } from '../gfx/palette';
import { sfx } from '../audio/sfx';
import { playMusic } from '../audio/music';
import { setTouchMode } from '../ui/touch';
import { ensureCharAnims } from '../gfx/characters';
import { makeTexture, rect, dot } from '../gfx/pixel';
import {
  MOVES, COMBOS, ENEMIES, ALLIES, PLAYER_DEF, METER_MAX, LANE,
  makeFighter, damageFor, applyHit, gainMeter, canSpecial, inRange, inRadius, aiChoose, alive,
  type Fighter, type MoveId, type ComboDef,
} from './logic';
import { setFightResult, ARENA_NAMES, type FightConfig, type FightResult } from './fights';
import { chance as eggChance, egg } from '../story/easterEggs';
import { yamuPick } from '../story/regulars';
import { fightTaunt, tableChance } from '../story/banter';

/** Lo que dibuja a cada luchador. */
interface View {
  f: Fighter;
  spr: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  stars?: Phaser.GameObjects.Container;
  label?: Phaser.GameObjects.BitmapText;
  frames: boolean;
}

const FLOOR_TOP = 104;
const FLOOR_BOTTOM = 142;
const SCALE = 2;

/**
 * Pelea estilo beat 'em up de los 80, en vista lateral. Nadie muere: K.O. con estrellitas.
 * Controles: joystick (izquierda) y botones grandes PUÑO / PATADA / AGARRE / ESQUIVA / ESPECIAL,
 * o teclado (WASD/flechas, J puño, K patada, L agarre, Espacio esquivar, I especial).
 */
export class FightScene extends Phaser.Scene {
  private cfg!: FightConfig;
  private views: View[] = [];
  private player!: Fighter;
  private ended = false;
  private stats: FightResult['stats'] = { hits: 0, combos: [], specials: 0, events: [] };
  /** Golpes del jugador a Daniel (la paliza de broma). */
  private playerHits = 0;
  private lastPlayerHit = 0;
  private joy = { id: -1, cx: 0, cy: 0, vx: 0, vy: 0 };
  private knob!: Phaser.GameObjects.Arc;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private bars!: Phaser.GameObjects.Graphics;
  private comboText!: Phaser.GameObjects.Text | Phaser.GameObjects.BitmapText;
  private projectiles: { obj: Phaser.GameObjects.GameObject & { x: number; y: number }; vx: number; y: number; from: Fighter; dmg: number; name: string }[] = [];

  constructor() {
    super('Fight');
  }

  init(cfg: FightConfig): void {
    this.cfg = cfg;
    this.views = [];
    this.ended = false;
    this.stats = { hits: 0, combos: [], specials: 0, events: [] };
    this.playerHits = 0;
    this.lastPlayerHit = 0;
    this.projectiles = [];
    this.joy = { id: -1, cx: 0, cy: 0, vx: 0, vy: 0 };
  }

  create(): void {
    setTouchMode('none');
    playMusic(this.cfg.training ? 'day' : 'tension');
    this.input.addPointer(3);
    this.makeTextures();
    this.drawArena();

    // luchadores
    const p = makeFighter('player', PLAYER_DEF, 'player', 70, 126);
    this.player = p;
    this.addView(p);
    this.cfg.allies.forEach((id, i) => {
      const def = ALLIES[id];
      if (def) this.addView(makeFighter(id, def, 'ally', 40 - i * 14, i % 2 ? 136 : 114));
    });
    this.cfg.enemies.forEach((id, i) => {
      const def = ENEMIES[id];
      if (def) this.addView(makeFighter(id, def, 'enemy', 230 + i * 26, i % 2 ? 136 : 118, this.cfg.enemyHp ?? 1));
    });

    this.buildSpectators();
    this.buildHud();
    this.buildControls();
    this.scheduleShoulder();
    this.scheduleBanter();
    if (this.cfg.script === 'beating') this.beatingScript();
    this.cameras.main.fadeIn(250, 0, 0, 0);
    // "¡PELEA!"
    const t = txt(this, 160, 60, this.cfg.training ? '¡A ENTRENAR!' : '¡PELEA!', { size: 16, origin: [0.5, 0.5], color: PAL.gold }).setDepth(900);
    t.setScale(0.3);
    this.tweens.add({ targets: t, scale: 1, duration: 300, ease: 'Back.out' });
    this.tweens.add({ targets: t, alpha: 0, delay: 900, duration: 300, onComplete: () => t.destroy() });
    sfx('alarm');
  }

  // ------------------------------------------------------------------ easter eggs

  /** Gente mirando la pelea desde el fondo (Josebo secando vasos, Yamu contando calorías). */
  private buildSpectators(): void {
    (this.cfg.spectators ?? []).forEach((id, i) => {
      ensureCharAnims(this, id);
      const x = i % 2 ? 288 : 30;
      const spr = this.add.sprite(x, FLOOR_TOP + 2, `char-${id}`, 0).setOrigin(0.5, 1).setScale(SCALE).setDepth(FLOOR_TOP);
      spr.play(`${id}-idle`);
      this.time.addEvent({
        delay: 2600 + i * 900,
        loop: true,
        callback: () => {
          if (this.ended) return;
          const s = id === 'yamu' ? yamuPick({ cal: 1 }).text.split('.')[0] : Phaser.Utils.Array.GetRandom(['...', '*SECA UN VASO*', '¿ALGO MAS?', '*NI SE INMUTA*']);
          this.popText(x, FLOOR_TOP - 40, s.toUpperCase().slice(0, 26), id === 'yamu' ? 'cyan' : 'gold');
        },
      });
    });
  }

  /** Los amigos se pican entre ellos en plena pelea ("¡LEVANTA, FAROLA!"). */
  private scheduleBanter(): void {
    const allies = () => this.views.filter((v) => v.f.team === 'ally');
    if (allies().length < 1) return;
    this.time.addEvent({
      delay: 5500,
      loop: true,
      callback: () => {
        if (this.ended || rng.next() > tableChance()) return;
        const live = allies().filter((v) => alive(v.f));
        const from = live[Math.floor(rng.next() * live.length)];
        if (!from) return;
        // en la paliza, todos contra el gafotas; si no, contra otro amigo
        const others = this.views.filter((v) => v !== from && (this.cfg.script === 'beating' ? v.f.team === 'enemy' : v.f.team === 'ally'));
        const to = others[Math.floor(rng.next() * others.length)];
        if (to) this.popText(from.f.x, from.f.y - from.spr.displayHeight - 10, fightTaunt(to.f.def.sprite) || '¡VENGA!', 'pink');
      },
    });
  }

  /** El hombro de Daniel: a veces, en plena pelea, se le sale y lucha un rato con un solo brazo. */
  private scheduleShoulder(): void {
    const dan = this.views.find((v) => v.f.def.sprite === 'daniel');
    if (!dan || this.cfg.script === 'beating' || rng.next() > eggChance('shoulder', 'fight')) return;
    this.time.delayedCall(Phaser.Math.Between(3000, 9000), () => {
      const f = dan.f;
      if (this.ended || !alive(f)) return;
      const ms = egg('shoulder').oneArmMs ?? 8000;
      f.oneArmUntil = this.time.now + ms;
      sfx('clonk');
      this.popText(f.x, f.y - 46, '¡CLONK!', 'gold');
      this.time.delayedCall(350, () => this.popText(f.x, f.y - 46, '¡MI HOMBRO!', 'red'));
      dan.spr.setTexture('char-daniel_arm', 6);
      this.stats.events!.push('shoulder');
      this.time.delayedCall(ms, () => {
        if (!dan.spr.active) return;
        sfx('clonk');
        this.popText(f.x, f.y - 46, '¡CLONK! YA ESTÁ', 'cyan');
        dan.spr.setTexture('char-daniel', 6);
      });
    });
  }

  /** La paliza de broma a Daniel: Oier y Lukeng le zurran y te insisten hasta que tú también le das. */
  private beatingScript(): void {
    const quejas = ['¡AY, MIS GAFAS!', '¡ESTO NO ES ESTADÍSTICAMENTE JUSTO!', '¡MAMÁÁÁ!', '¡QUE ERA UNA GRÁFICA DE BARRAS!', '¡LA PROBABILIDAD ERA BAJÍSIMA!', '¡MI CALCULADORA NO!', '¡AYYY, EL COXIS!', '¡PIDO TIEMPO MUERTO!'];
    this.time.addEvent({
      delay: 1300,
      loop: true,
      callback: () => {
        if (this.ended) return;
        const dan = this.views.find((v) => v.f.team === 'enemy')?.f;
        if (dan && alive(dan)) this.popText(dan.x, dan.y - 48, Phaser.Utils.Array.GetRandom(quejas), 'pink');
      },
    });
    this.time.addEvent({
      delay: 3800,
      loop: true,
      callback: () => {
        if (this.ended || this.time.now - this.lastPlayerHit < 3500) return;
        const ally = Phaser.Utils.Array.GetRandom(this.views.filter((v) => v.f.team === 'ally'));
        if (ally) this.popText(ally.f.x, ally.f.y - 64, '¡VENGA, DALE TÚ!', 'gold');
      },
    });
  }

  // ------------------------------------------------------------------ arte

  private makeTextures(): void {
    if (!this.textures.exists('char-dummy'))
      makeTexture(this, 'char-dummy', 16, 24, (ctx) => {
        rect(ctx, 7, 0, 2, 4, 'grey2');
        rect(ctx, 3, 4, 10, 16, 'brown');
        rect(ctx, 4, 5, 8, 14, 'orange');
        rect(ctx, 3, 9, 10, 1, 'darkBrown');
        rect(ctx, 3, 14, 10, 1, 'darkBrown');
        rect(ctx, 5, 6, 2, 2, 'cream');
        rect(ctx, 4, 20, 8, 4, 'grey2');
      });
    if (!this.textures.exists('ko-star'))
      makeTexture(this, 'ko-star', 5, 5, (ctx) => {
        dot(ctx, 2, 0, 'gold');
        rect(ctx, 0, 2, 5, 1, 'gold');
        rect(ctx, 1, 1, 3, 3, 'gold');
        dot(ctx, 1, 4, 'gold');
        dot(ctx, 3, 4, 'gold');
        dot(ctx, 2, 2, 'white');
      });
    if (!this.textures.exists('fight-item'))
      makeTexture(this, 'fight-item', 6, 6, (ctx) => {
        rect(ctx, 0, 0, 6, 6, 'grey2');
        rect(ctx, 1, 1, 4, 2, 'feltLight');
        dot(ctx, 1, 4, 'white');
        dot(ctx, 3, 4, 'white');
      });
  }

  private drawArena(): void {
    const a = this.cfg.arena;
    const g = this.add.graphics().setDepth(-100);
    const wall: Record<string, [number, number]> = {
      bar: [COL.darkBrown, COL.brown],
      terrace: [COL.night0, COL.night2],
      entrance: [COL.purple, COL.night3],
      slots: [COL.night2, COL.purple],
      tables: [COL.redDark, COL.night2],
      basement: [COL.night0, COL.grey3],
      vip: [COL.night1, COL.purple],
      street: [COL.night0, COL.night1],
    };
    const [w1, w2] = wall[a] ?? wall.bar;
    g.fillGradientStyle(w1, w1, w2, w2, 1);
    g.fillRect(0, 0, 320, FLOOR_TOP - 6);
    if (a === 'terrace' || a === 'street') {
      // cielo nocturno, mar y skyline de neón
      for (let i = 0; i < 40; i++) g.fillStyle(COL.white, 0.6).fillRect(Math.random() * 320, Math.random() * 50, 1, 1);
      g.fillStyle(COL.cyanDark, 1).fillRect(0, 70, 320, 28);
      for (let x = 0; x < 320; x += 6) g.fillStyle(COL.cyan, 0.4).fillRect(x + (x % 12 ? 2 : 0), 74 + (x % 18) / 3, 3, 1);
      for (let x = 0; x < 320; x += 22) {
        const h = 14 + ((x * 7) % 26);
        g.fillStyle(COL.night1, 1).fillRect(x, 70 - h, 18, h);
        g.fillStyle(x % 44 ? COL.pink : COL.gold, 0.8).fillRect(x + 4, 70 - h + 4, 2, 2);
      }
      // barandilla
      g.fillStyle(COL.grey2, 1).fillRect(0, FLOOR_TOP - 10, 320, 2);
      for (let x = 0; x < 320; x += 10) g.fillRect(x, FLOOR_TOP - 10, 2, 8);
    } else {
      // pared con neones y estanterías
      for (let x = 10; x < 320; x += 64) {
        g.fillStyle(COL.night0, 0.5).fillRect(x, 20, 40, 34);
        g.fillStyle([COL.pink, COL.cyan, COL.gold][(x / 64) % 3 | 0], 1).fillRect(x + 4, 24, 32, 2);
        if (a === 'bar') for (let k = 0; k < 6; k++) g.fillStyle([COL.felt, COL.red, COL.gold][k % 3], 1).fillRect(x + 4 + k * 6, 40, 3, 12);
      }
      g.fillStyle(COL.night0, 1).fillRect(0, FLOOR_TOP - 8, 320, 2);
    }
    // suelo con perspectiva
    const floor: Record<string, number> = { bar: COL.brown, terrace: COL.grey3, basement: COL.grey3, tables: COL.redDark, street: COL.night2 };
    g.fillStyle(floor[a] ?? COL.night3, 1).fillRect(0, FLOOR_TOP - 6, 320, 180 - FLOOR_TOP + 6);
    g.lineStyle(1, COL.night0, 0.35);
    for (let x = -200; x < 520; x += 28) g.lineBetween(x, FLOOR_TOP - 6, 160 + (x - 160) * 1.8, 146);
    for (let y = FLOOR_TOP; y < 146; y += 10) g.lineBetween(0, y, 320, y);
  }

  private addView(f: Fighter): void {
    const key = `char-${f.def.sprite}`;
    if (f.def.sprite !== 'dummy' && f.def.sprite !== 'player') ensureCharAnims(this, f.def.sprite);
    if (f.def.sprite === 'player') ensureCharAnims(this, 'player');
    const frames = this.textures.get(key).frameTotal > 8;
    const spr = this.add.sprite(f.x, f.y, key, frames ? 6 : undefined).setOrigin(0.5, 1).setScale(SCALE);
    const shadow = this.add.ellipse(f.x, f.y, 20, 5, COL.black, 0.35);
    const v: View = { f, spr, shadow, frames };
    if (f.team !== 'player' && f.def.style !== 'dummy') v.label = mini(this, f.x, f.y - spr.displayHeight - 8, f.def.name.toUpperCase(), f.team === 'enemy' ? 'red' : 'cyan').setOrigin(0.5, 1);
    this.views.push(v);
  }

  private view(f: Fighter): View {
    return this.views.find((v) => v.f === f)!;
  }

  // ------------------------------------------------------------------ HUD y controles

  private buildHud(): void {
    const g = this.add.graphics().setDepth(800);
    drawPanel(g, 0, 0, 320, 32, 'dark');
    this.bars = this.add.graphics().setDepth(801);
    mini(this, 4, 3, (store.data?.name ?? 'TU').toUpperCase(), 'gold').setDepth(802);
    mini(this, 4, 19, 'ESPECIAL', 'cyan').setDepth(802);
    const foes = this.views.filter((v) => v.f.team === 'enemy');
    foes.forEach((v, i) => mini(this, 316, 3 + i * 10, v.f.def.name.toUpperCase(), 'red').setOrigin(1, 0).setDepth(802));
    this.comboText = txt(this, 160, 40, '', { origin: [0.5, 0], color: PAL.pink }).setDepth(850);
    if (!this.cfg.training) mini(this, 160, 22, ARENA_NAMES[this.cfg.arena] ?? '', 'pink').setOrigin(0.5, 0).setDepth(802);
    if (this.cfg.training) {
      const list = COMBOS.map((c) => `${c.name.toUpperCase()}: ${c.seq.map((s) => ({ punch: 'P', kick: 'K', grab: 'A', dodge: 'E', special: 'S' })[s]).join('-')}`);
      mini(this, 160, 36, 'P PUÑO · K PATADA · A AGARRE', 'gold').setOrigin(0.5, 0).setDepth(802);
      list.forEach((l, i) => mini(this, 160, 44 + i * 7, l, 'cyan').setOrigin(0.5, 0).setDepth(802));
    }
    // salir (solo entrenamiento)
    if (this.cfg.training) {
      const b = this.add.rectangle(160, 22, 50, 12, COL.night0).setStrokeStyle(1, COL.pink).setDepth(803).setInteractive();
      mini(this, 160, 20, 'SALIR', 'pink').setOrigin(0.5, 0).setDepth(804);
      b.on('pointerdown', () => this.finish(true));
    }
  }

  private drawBars(): void {
    const g = this.bars;
    g.clear();
    const bar = (x: number, y: number, w: number, frac: number, color: number) => {
      g.fillStyle(COL.night0, 1).fillRect(x, y, w, 6);
      g.fillStyle(color, 1).fillRect(x + 1, y + 1, Math.max(0, (w - 2) * frac), 4);
      g.lineStyle(1, COL.grey2, 1).strokeRect(x, y, w, 6);
    };
    const p = this.player;
    bar(4, 10, 110, p.hp / p.maxHp, p.hp / p.maxHp > 0.3 ? COL.feltLight : COL.red);
    const full = canSpecial(p);
    bar(40, 18, 74, p.meter / METER_MAX, full && Math.floor(this.time.now / 200) % 2 ? COL.white : COL.cyan);
    // aliados
    this.views
      .filter((v) => v.f.team === 'ally')
      .forEach((v, i) => bar(120 + i * 30, 10, 26, v.f.hp / v.f.maxHp, alive(v.f) ? COL.cyan : COL.grey3));
    this.views
      .filter((v) => v.f.team === 'enemy')
      .forEach((v, i) => bar(196, 3 + i * 10, 60, v.f.def.style === 'dummy' ? 1 : v.f.hp / v.f.maxHp, COL.red));
  }

  private buildControls(): void {
    const g = this.add.graphics().setDepth(700);
    g.fillStyle(COL.night0, 0.85).fillRect(0, 144, 320, 36);
    g.lineStyle(1, COL.lilac, 1).lineBetween(0, 144, 320, 144);
    // joystick
    this.add.circle(30, 162, 15, COL.night2, 0.9).setStrokeStyle(1, COL.lilac).setDepth(701);
    this.knob = this.add.circle(30, 162, 7, COL.lilac, 1).setDepth(702);
    const btns: [MoveId, string, number, number, number][] = [
      ['punch', 'PUÑO', 66, 0xd83a5a, 46],
      ['kick', 'PATADA', 114, 0x3a5ad8, 46],
      ['grab', 'AGARRE', 162, 0x3fbf6a, 46],
      ['dodge', 'ESQUIVA', 210, 0x8a6bc1, 50],
      ['special', 'ESPECIAL', 262, 0xffb020, 56],
    ];
    for (const [id, label, x, color, w] of btns) {
      const r = this.add.rectangle(x, 148, w, 28, color, 0.9).setOrigin(0).setStrokeStyle(2, 0xffffff, 0.6).setDepth(701).setInteractive();
      mini(this, x + w / 2, 159, label, 'dark').setOrigin(0.5, 0).setDepth(702);
      r.on('pointerdown', () => {
        r.setFillStyle(0xffffff, 1);
        this.press(id);
      });
      const up = () => r.setFillStyle(color, 0.9);
      r.on('pointerup', up);
      r.on('pointerout', up);
    }
    // joystick táctil: cualquier toque en la esquina inferior izquierda
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (p.x < 60 && p.y > 140 && this.joy.id < 0) {
        this.joy.id = p.id;
        this.updateJoy(p);
      }
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => p.id === this.joy.id && this.updateJoy(p));
    const release = (p: Phaser.Input.Pointer) => {
      if (p.id !== this.joy.id) return;
      this.joy = { id: -1, cx: 0, cy: 0, vx: 0, vy: 0 };
      this.knob.setPosition(30, 162);
    };
    this.input.on('pointerup', release);
    this.input.on('pointerupoutside', release);
    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT') as Record<string, Phaser.Input.Keyboard.Key>;
    const map: Record<string, MoveId> = { J: 'punch', Z: 'punch', K: 'kick', X: 'kick', L: 'grab', C: 'grab', SPACE: 'dodge', V: 'dodge', I: 'special', B: 'special' };
    for (const [k, m] of Object.entries(map)) kb.on(`keydown-${k}`, () => this.press(m));
    kb.on('keydown-ESC', () => this.cfg.training && this.finish(true));
  }

  private updateJoy(p: Phaser.Input.Pointer): void {
    let dx = p.x - 30;
    let dy = p.y - 162;
    const len = Math.hypot(dx, dy);
    if (len > 15) {
      dx = (dx / len) * 15;
      dy = (dy / len) * 15;
    }
    this.knob.setPosition(30 + dx, 162 + dy);
    this.joy.vx = Math.abs(dx) > 4 ? dx / 15 : 0;
    this.joy.vy = Math.abs(dy) > 4 ? dy / 15 : 0;
  }

  // ------------------------------------------------------------------ acciones

  private busy(f: Fighter, now: number): boolean {
    return f.state === 'ko' || f.state === 'grabbed' || ((f.state === 'hit' || f.state === 'down' || f.state === 'attack' || f.state === 'dodge') && now < f.stateUntil);
  }

  /** Botón pulsado por el jugador. */
  press(m: MoveId): void {
    const p = this.player;
    const now = this.time.now;
    if (this.ended || this.busy(p, now) || now < p.cooldownUntil) return;
    if (m === 'dodge') return this.dodge(p, now);
    if (m === 'special') {
      if (!canSpecial(p)) {
        this.popText(p.x, p.y - 44, 'FALTA ESPECIAL', 'cyan');
        return;
      }
      return this.special(p, now);
    }
    const combo = p.combo.push(m, now);
    if (combo) this.showCombo(combo);
    this.attack(p, m, now, combo);
  }

  private showCombo(c: ComboDef): void {
    if (!this.stats.combos.includes(c.id)) this.stats.combos.push(c.id);
    this.comboText.setText(`¡${c.name.toUpperCase()}!`).setAlpha(1).setScale(0.6);
    this.tweens.killTweensOf(this.comboText);
    this.tweens.add({ targets: this.comboText, scale: 1, duration: 200, ease: 'Back.out' });
    this.tweens.add({ targets: this.comboText, alpha: 0, delay: 900, duration: 300 });
  }

  private foes(f: Fighter): Fighter[] {
    return this.views.map((v) => v.f).filter((o) => alive(o) && (f.team === 'enemy' ? o.team !== 'enemy' : o.team === 'enemy'));
  }

  attack(f: Fighter, m: MoveId, now: number, combo: ComboDef | null = null): void {
    const move = MOVES[m];
    const v = this.view(f);
    f.state = 'attack';
    f.stateUntil = now + 160;
    f.cooldownUntil = now + move.cooldown * (f.def.style === 'flurry' ? 0.5 : 1);
    sfx('whoosh');
    // animación: puño o patada hacia delante
    const range = move.range * f.def.reach;
    const armY = f.y - (m === 'kick' ? 10 : 22);
    const oneArm = f.oneArmUntil > now;
    const limb = this.add.rectangle(f.x + f.facing * 6, armY, 4, m === 'kick' ? 4 : 3, m === 'kick' ? COL.night3 : COL.white).setOrigin(f.facing > 0 ? 0 : 1, 0.5).setDepth(f.y + 1);
    this.tweens.add({ targets: limb, width: Math.max(6, range - 4), duration: 70, yoyo: true, onComplete: () => limb.destroy() });
    this.tweens.add({ targets: v.spr, x: v.spr.x + f.facing * 3, angle: m === 'kick' ? -14 * f.facing : 0, duration: 80, yoyo: true });
    if (m === 'grab') return this.grab(f, now, combo);
    this.time.delayedCall(70, () => {
      for (const t of this.foes(f)) {
        if (!inRange(f, t, range)) continue;
        const mult = combo?.mult ?? 1;
        const dmg = damageFor(move, f, t, mult, now) * (oneArm ? 1 : 1);
        this.hit(f, t, dmg, move.knockback * (combo ? 1.6 : 1), !!(combo?.knockdown || move.knockdown), Phaser.Utils.Array.GetRandom(move.fx));
        gainMeter(f, move.meter);
        if (f.def.style !== 'longreach') break; // Lukeng alcanza a varios a la vez
      }
    });
  }

  private grab(f: Fighter, now: number, combo: ComboDef | null): void {
    const t = this.foes(f).find((o) => inRange(f, o, MOVES.grab.range + 6) && o.def.style !== 'dummy');
    if (!t) {
      if (this.cfg.training) {
        const d = this.foes(f).find((o) => inRange(f, o, MOVES.grab.range + 6));
        if (d) this.hit(f, d, damageFor(MOVES.grab, f, d, combo?.mult ?? 1, now), 0, false, '¡SUPLEX!');
      }
      return;
    }
    t.state = 'grabbed';
    const tv = this.view(t);
    const toX = Phaser.Math.Clamp(f.x - f.facing * 34, 16, 304);
    this.tweens.add({
      targets: tv.spr,
      x: toX,
      y: { from: t.y, to: t.y - 26 },
      angle: 180 * f.facing,
      duration: 260,
      yoyo: false,
      onComplete: () => {
        t.x = toX;
        tv.spr.setAngle(0);
        t.state = 'idle';
        this.cameras.main.shake(120, 0.008);
        this.hit(f, t, damageFor(MOVES.grab, f, t, combo?.mult ?? 1, this.time.now), 0, true, Phaser.Utils.Array.GetRandom(MOVES.grab.fx));
        gainMeter(f, MOVES.grab.meter);
      },
    });
  }

  private dodge(f: Fighter, now: number): void {
    const mv = MOVES.dodge;
    f.state = 'dodge';
    f.stateUntil = now + (mv.iframes ?? 350);
    f.invulnUntil = now + (mv.iframes ?? 350);
    f.cooldownUntil = now + mv.cooldown;
    f.x = Phaser.Math.Clamp(f.x - f.facing * (mv.distance ?? 24), 12, 308);
    sfx('whoosh');
    const v = this.view(f);
    this.tweens.add({ targets: v.spr, alpha: 0.35, duration: 60, yoyo: true, repeat: 2, onComplete: () => v.spr.setAlpha(1) });
  }

  private special(f: Fighter, now: number): void {
    const mv = MOVES.special;
    f.meter = 0;
    f.state = 'attack';
    f.stateUntil = now + 500;
    f.cooldownUntil = now + mv.cooldown;
    f.invulnUntil = now + 500;
    this.stats.specials++;
    const v = this.view(f);
    this.tweens.add({ targets: v.spr, angle: 360 * f.facing, duration: 420, onComplete: () => v.spr.setAngle(0) });
    const ring = this.add.circle(f.x, f.y - 14, 6, COL.pink, 0).setStrokeStyle(3, COL.cyan).setDepth(f.y + 2);
    this.tweens.add({ targets: ring, radius: mv.radius ?? 44, alpha: 0, duration: 420, onComplete: () => ring.destroy() });
    sfx('kick');
    this.cameras.main.flash(120, 255, 80, 200);
    this.time.delayedCall(180, () => {
      for (const t of this.foes(f)) if (inRadius(f, t, mv.radius ?? 44)) this.hit(f, t, damageFor(mv, f, t, 1, now), mv.knockback, true, Phaser.Utils.Array.GetRandom(mv.fx));
    });
  }

  /** Impacto: daño, efecto "POW!", retroceso y, si llega a 0, K.O. */
  hit(from: Fighter, to: Fighter, dmg: number, knockback: number, knockdown: boolean, fx: string): void {
    const now = this.time.now;
    if (to.def.style === 'dummy') {
      // el saco no se cae: solo se balancea
      this.stats.hits++;
      this.popText(to.x, to.y - 40, fx, 'gold');
      this.popText(to.x + 12, to.y - 30, String(dmg), 'cyan');
      const tv = this.view(to);
      this.tweens.add({ targets: tv.spr, angle: 18 * from.facing, duration: 90, yoyo: true, repeat: 1 });
      sfx(knockdown ? 'kick' : 'punch');
      gainMeter(from, 2);
      return;
    }
    if (this.cfg.script === 'beating' && to.team === 'enemy') {
      // slapstick: golpes exagerados; y no cae K.O. hasta que tú también le hayas dado
      knockback *= 2;
      if (from === this.player) {
        this.playerHits++;
        this.lastPlayerHit = now;
      }
      const need = egg('beating').playerHitsNeeded ?? 3;
      if (this.playerHits < need && to.hp - dmg <= 0) dmg = Math.max(0, to.hp - 1);
      this.tweens.add({ targets: this.view(to).spr, angle: 360 * from.facing, duration: 300 });
    }
    const r = applyHit(to, dmg, now, knockdown);
    if (r.blocked) {
      this.popText(to.x, to.y - 40, '¡FALLO!', 'cyan');
      return;
    }
    if (from.team !== 'enemy') this.stats.hits++;
    sfx(knockdown ? 'kick' : 'punch');
    this.popText(to.x, to.y - 40 - Math.random() * 8, fx, from.team === 'enemy' ? 'red' : 'gold');
    const tv = this.view(to);
    tv.spr.setTintFill(0xffffff);
    this.time.delayedCall(70, () => tv.spr.active && tv.spr.clearTint());
    to.x = Phaser.Math.Clamp(to.x + from.facing * knockback, 12, 308);
    this.cameras.main.shake(60, knockdown ? 0.006 : 0.003);
    if (r.ko) this.knockOut(to);
  }

  private knockOut(f: Fighter): void {
    const v = this.view(f);
    v.spr.anims.stop();
    this.tweens.add({ targets: v.spr, angle: -90 * f.facing, y: f.y + 2, duration: 220, ease: 'Bounce.out' });
    // estrellitas dando vueltas sobre la cabeza
    const stars = this.add.container(f.x, f.y - 20).setDepth(f.y + 5);
    for (let i = 0; i < 3; i++) stars.add(this.add.image(0, 0, 'ko-star').setData('a', (i * Math.PI * 2) / 3));
    v.stars = stars;
    this.popText(f.x, f.y - 50, 'K.O.', f.team === 'enemy' ? 'gold' : 'red');
    if (f.team === 'ally') {
      const mate = this.views.find((v) => v.f.team === 'ally' && v.f !== f && alive(v.f));
      const t = fightTaunt(f.def.sprite);
      if (mate && t) this.time.delayedCall(600, () => this.popText(mate.f.x, mate.f.y - mate.spr.displayHeight - 10, t, 'pink'));
    }
    if (f.team === 'enemy' && this.foes(this.player).length === 0) this.win();
    if (f === this.player) this.lose();
  }

  private popText(x: number, y: number, s: string, variant: 'gold' | 'red' | 'cyan' | 'pink'): void {
    const t = mini(this, x, y, s, variant).setOrigin(0.5, 1).setDepth(900).setScale(2);
    this.tweens.add({ targets: t, y: y - 14, scale: 1.4, alpha: 0, duration: 650, onComplete: () => t.destroy() });
  }

  // ------------------------------------------------------------------ estilos de los amigos

  private throwItem(f: Fighter): void {
    const items = ['¡CALCULADORA!', '¡LIBRO!', '¡MANDO!', '¡DADO!'];
    const obj = this.add.image(f.x + f.facing * 8, f.y - 20, 'fight-item').setScale(2).setDepth(f.y + 3);
    this.tweens.add({ targets: obj, angle: 360 * f.facing, duration: 400, repeat: -1 });
    this.projectiles.push({ obj, vx: 170 * f.facing, y: f.y, from: f, dmg: damageFor(MOVES.punch, f, f, 1.1), name: Phaser.Utils.Array.GetRandom(items) });
    sfx('whoosh');
  }

  private charge(f: Fighter, now: number): void {
    // Oier: embiste con la barriga
    f.state = 'attack';
    f.stateUntil = now + 450;
    f.cooldownUntil = now + 1200;
    const v = this.view(f);
    const toX = Phaser.Math.Clamp(f.x + f.facing * 80, 12, 308);
    this.popText(f.x, f.y - 50, '¡BARRIGAZO!', 'pink');
    const hitSet = new Set<Fighter>();
    this.tweens.add({
      targets: f,
      x: toX,
      duration: 380,
      ease: 'Quad.in',
      onUpdate: () => {
        for (const t of this.foes(f))
          if (!hitSet.has(t) && Math.abs(t.x - f.x) < 14 && Math.abs(t.y - f.y) <= LANE) {
            hitSet.add(t);
            this.hit(f, t, Math.round(12 * f.def.power), 28, true, 'BOING!');
          }
      },
    });
    this.tweens.add({ targets: v.spr, angle: 12 * f.facing, duration: 190, yoyo: true });
  }

  // ------------------------------------------------------------------ bucle

  update(time: number, delta: number): void {
    const dt = delta / 1000;
    if (!this.ended) {
      this.controlPlayer(time, dt);
      for (const v of this.views) if (v.f !== this.player) this.think(v.f, time, dt);
      this.updateProjectiles(dt);
    }
    for (const v of this.views) this.render(v, time);
    this.drawBars();
  }

  private controlPlayer(now: number, dt: number): void {
    const p = this.player;
    if (this.busy(p, now)) return;
    if (p.state === 'hit' || p.state === 'down' || p.state === 'attack' || p.state === 'dodge') p.state = 'idle';
    const k = this.keys;
    let vx = this.joy.vx + ((k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0));
    let vy = this.joy.vy + ((k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0));
    vx = Phaser.Math.Clamp(vx, -1, 1);
    vy = Phaser.Math.Clamp(vy, -1, 1);
    this.move(p, vx, vy, dt);
  }

  private move(f: Fighter, vx: number, vy: number, dt: number): void {
    const sp = f.def.speed;
    f.x = Phaser.Math.Clamp(f.x + vx * sp * dt, 12, 308);
    f.y = Phaser.Math.Clamp(f.y + vy * sp * 0.6 * dt, FLOOR_TOP + 4, FLOOR_BOTTOM);
    if (Math.abs(vx) > 0.1) f.facing = vx > 0 ? 1 : -1;
    f.state = Math.abs(vx) + Math.abs(vy) > 0.1 ? 'walk' : 'idle';
  }

  private think(f: Fighter, now: number, dt: number): void {
    if (this.busy(f, now)) return;
    if (f.state === 'hit' || f.state === 'down' || f.state === 'attack' || f.state === 'dodge') f.state = 'idle';
    const foes = this.foes(f);
    const t = foes.length ? foes.reduce((a, b) => (Math.abs(b.x - f.x) < Math.abs(a.x - f.x) ? b : a)) : null;
    if (t && f.def.style !== 'dummy') f.facing = t.x >= f.x ? 1 : -1;
    if (now < f.nextThink) {
      // sigue con lo que estaba haciendo (andar)
      if (f.state === 'walk') this.move(f, (f as Fighter & { mx?: number }).mx ?? 0, (f as Fighter & { my?: number }).my ?? 0, dt);
      return;
    }
    f.nextThink = now + f.def.think * (0.7 + rng.next() * 0.6);
    const act = aiChoose(f, foes, () => rng.next());
    const ff = f as Fighter & { mx?: number; my?: number };
    ff.mx = 0;
    ff.my = 0;
    if (now < f.cooldownUntil && act.kind !== 'move') return;
    switch (act.kind) {
      case 'move':
        ff.mx = act.dx;
        ff.my = act.dy;
        this.move(f, act.dx, act.dy, dt);
        f.nextThink = now + 250;
        break;
      case 'attack':
        this.attack(f, act.move, now);
        break;
      case 'throwItem':
        f.cooldownUntil = now + 1100;
        this.throwItem(f);
        break;
      case 'charge':
        this.charge(f, now);
        break;
    }
  }

  private updateProjectiles(dt: number): void {
    for (const pr of [...this.projectiles]) {
      pr.obj.x += pr.vx * dt;
      const t = this.foes(pr.from).find((o) => Math.abs(o.x - pr.obj.x) < 10 && Math.abs(o.y - pr.y) <= LANE);
      if (t || pr.obj.x < -10 || pr.obj.x > 330) {
        if (t) this.hit(pr.from, t, pr.dmg, 10, false, pr.name);
        pr.obj.destroy();
        this.projectiles = this.projectiles.filter((x) => x !== pr);
      }
    }
  }

  private render(v: View, time: number): void {
    const f = v.f;
    const s = v.spr;
    if (f.state !== 'grabbed') s.setPosition(Math.round(f.x), Math.round(f.y));
    s.setDepth(f.y);
    v.shadow.setPosition(f.x, f.y).setDepth(f.y - 1);
    if (v.frames && f.state !== 'ko') {
      s.setFlipX(f.facing < 0);
      if (f.state === 'walk') {
        const fr = 6 + (Math.floor(time / 120) % 3);
        s.setFrame(fr);
      } else if (f.state !== 'attack') s.setFrame(6);
    } else if (!v.frames) s.setFlipX(false);
    if (f.state === 'down' && time < f.stateUntil) s.setAngle(-90 * f.facing);
    else if (f.state !== 'ko' && f.state !== 'attack' && f.state !== 'grabbed' && Math.abs(s.angle) === 90) s.setAngle(0);
    if (f.def.style === 'drunk' && f.state === 'idle') s.setAngle(Math.sin(time / 300) * 8);
    v.label?.setPosition(Math.round(f.x), Math.round(f.y - s.displayHeight - 4)).setDepth(f.y + 2);
    if (v.stars) {
      v.stars.setPosition(f.x - 6 * f.facing, f.y - 14);
      v.stars.list.forEach((o) => {
        const img = o as Phaser.GameObjects.Image;
        const a = (img.getData('a') as number) + time / 220;
        img.setPosition(Math.cos(a) * 9, Math.sin(a) * 3);
      });
    }
  }

  // ------------------------------------------------------------------ final

  private win(): void {
    if (this.ended) return;
    this.ended = true;
    sfx('ko');
    const t = txt(this, 160, 70, 'K.O.!', { size: 16, origin: [0.5, 0.5], color: PAL.gold }).setDepth(950).setScale(3);
    this.tweens.add({ targets: t, scale: 2, duration: 300, ease: 'Back.out' });
    this.tweens.add({ targets: t, alpha: 0.4, duration: 150, yoyo: true, repeat: 6, delay: 300 });
    if (this.cfg.script === 'beating') {
      this.time.delayedCall(1500, () => {
        const v = this.views.find((x) => x.f.team === 'enemy')!;
        v.stars?.destroy();
        v.stars = undefined;
        this.tweens.add({ targets: v.spr, angle: 0, duration: 300 });
        this.popText(v.f.x, v.f.y - 48, '¡JA, JA, JA!', 'gold');
        this.time.delayedCall(900, () => {
          sfx('clonk');
          v.spr.setTexture('char-daniel_arm', 6);
          this.popText(v.f.x, v.f.y - 48, '¡CLONK!', 'red');
        });
      });
      this.time.delayedCall(4200, () => this.finish(true));
      return;
    }
    this.time.delayedCall(1700, () => {
      // los rivales se van: se levantan mareados o se los llevan a rastras
      for (const v of this.views.filter((x) => x.f.team === 'enemy')) this.exitKo(v);
      for (const v of this.views.filter((x) => x.f.team !== 'enemy' && x.f.state === 'ko')) this.getUp(v);
      txt(this, 160, 96, '¡HAS GANADO!', { origin: [0.5, 0.5], color: PAL.feltLight }).setDepth(950);
    });
    this.time.delayedCall(4200, () => this.finish(true));
  }

  private lose(): void {
    if (this.ended) return;
    this.ended = true;
    sfx('lose');
    const t = txt(this, 160, 70, 'K.O.', { size: 16, origin: [0.5, 0.5], color: PAL.red }).setDepth(950).setScale(2);
    this.tweens.add({ targets: t, alpha: 0.3, duration: 200, yoyo: true, repeat: 5 });
    this.time.delayedCall(2400, () => this.finish(false));
  }

  private getUp(v: View): void {
    v.stars?.destroy();
    v.stars = undefined;
    v.f.state = 'idle';
    v.f.hp = Math.max(1, Math.round(v.f.maxHp * 0.2));
    this.tweens.add({ targets: v.spr, angle: 0, y: v.f.y, duration: 300 });
  }

  private exitKo(v: View): void {
    const f = v.f;
    if (f.def.koExit === 'dragged') {
      // Iván, el portero, entra y se lo lleva a rastras por los pies
      ensureCharAnims(this, 'doorman');
      const iv = this.add.sprite(330, f.y, 'char-doorman', 6).setOrigin(0.5, 1).setScale(SCALE).setFlipX(true).setDepth(f.y + 1);
      this.tweens.add({
        targets: iv,
        x: f.x + 14,
        duration: 600,
        onComplete: () => {
          iv.setFlipX(false);
          this.popText(iv.x, f.y - 44, '¡FUERA!', 'cyan');
          this.tweens.add({ targets: [iv, v.spr, v.shadow], x: '+=180', duration: 1300, ease: 'Quad.in' });
          v.stars && this.tweens.add({ targets: v.stars, x: '+=180', duration: 1300, ease: 'Quad.in' });
          v.label?.setVisible(false);
        },
      });
    } else {
      // se levanta mareado y se va tambaleándose
      this.time.delayedCall(500, () => {
        v.stars?.destroy();
        v.stars = undefined;
        this.tweens.add({ targets: v.spr, angle: 0, duration: 250 });
        v.label?.setVisible(false);
        this.tweens.add({ targets: [v.spr, v.shadow], x: 360, duration: 1800, delay: 300 });
        this.tweens.add({ targets: v.spr, angle: { from: -10, to: 10 }, duration: 200, yoyo: true, repeat: 8, delay: 300 });
      });
    }
  }

  private finish(won: boolean): void {
    if (this.registry.get('fight-finishing')) return;
    this.registry.set('fight-finishing', true);
    this.ended = true;
    setFightResult({ config: this.cfg, won, stats: this.stats });
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.registry.set('fight-finishing', false);
      this.scene.start('Lobby', { room: this.cfg.room, fight: true });
    });
  }
}
