import Phaser from 'phaser';
import { store } from '../../core/store';
import { bus } from '../../core/events';
import { settings } from '../../core/settings';
import { tickClock, endDay, dayEnded } from '../../core/clock';
import { phaseAt, parseHM, passOutPenalty, weekday, DAY_END, type DaySummary } from '../../core/time';
import { formatChips } from '../../core/state';
import { TILE } from '../../config';
import type { RoomDef } from '../../world/rooms';
import type { Npc, NpcDef, NpcSpot } from '../../world/Npc';
import { currentSpot, roomOpen } from '../../world/schedule';
import { findPath, type Tile } from '../../world/path';
import { playMusic, duckMusic, type TrackName } from '../../audio/music';
import { sfx } from '../../audio/sfx';
import { toast } from '../UIScene';
import { PAL } from '../../gfx/palette';
import { dramaticCloseUp } from '../../ui/closeup';
import { mini } from '../../ui/widgets';
import { tutorialPending } from '../OpeningTutorial';
import { tpl } from '../../story/specialEvents';
import { gilliLeaveLine, witnessGilliLeave, yamuTic, heardYamu, yamuContext, textOf } from '../../story/regulars';
import movement from '../../data/movement.json';
import npcsJson from '../../story/npcs.json';
import type { DialogData } from '../DialogScene';
import type { DialogScene } from '../DialogScene';
import type { ActionOutcome } from '../../story/storyState';

/** Lo que el ciclo del día necesita del vestíbulo. */
export interface DayHost extends Phaser.Scene {
  room: RoomDef;
  npcs: Npc[];
  player: Phaser.Physics.Arcade.Sprite;
  busy: boolean;
  solid: boolean[][];
  offs: (() => void)[];
  following: boolean;
  tutorialActive(): boolean;
  cancelPath(): void;
  openDialog(data: DialogData, after?: (out: ActionOutcome) => void): void;
  spawnNpc(def: NpcDef, spot: NpcSpot): Npc;
  removeNpc(npc: Npc): void;
  npc(id: string): Npc | undefined;
}

/** Música según la franja: de día suena el lounge suave, de madrugada la lenta; el sótano y la VIP no cambian. */
export function trackFor(room: RoomDef, minute: number): TrackName {
  const ph = phaseAt(minute);
  if (room.music === 'basement' || room.music === 'vip') return room.music;
  if (ph === 'day') return 'day';
  if (ph === 'late') return 'latenight';
  return room.music;
}

type Key = { at: number; c: number; bright: number; glow: number };
/** Luz a lo largo del día: color que multiplica la escena, brillo extra de día y neones. */
const LIGHT: Key[] = [
  { at: parseHM('07:00'), c: 0xffffff, bright: 0.07, glow: 0 },
  { at: parseHM('17:00'), c: 0xffffff, bright: 0.04, glow: 0 },
  { at: parseHM('19:00'), c: 0xf2c8b4, bright: 0, glow: 0.35 },
  { at: parseHM('21:00'), c: 0xa898d8, bright: 0, glow: 0.55 },
  { at: parseHM('02:00'), c: 0x7a68b0, bright: 0, glow: 0.7 },
  { at: parseHM('04:00'), c: 0x584888, bright: 0, glow: 0.8 },
];

function lerpColor(a: number, b: number, t: number): number {
  const ch = (c: number, s: number) => (c >> s) & 255;
  const mix = (s: number) => Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * t);
  return (mix(16) << 16) | (mix(8) << 8) | mix(0);
}

export function lightAt(minute: number): { c: number; bright: number; glow: number } {
  let k0 = LIGHT[0];
  let k1 = LIGHT[LIGHT.length - 1];
  for (let i = 0; i < LIGHT.length - 1; i++)
    if (minute >= LIGHT[i].at && minute <= LIGHT[i + 1].at) {
      k0 = LIGHT[i];
      k1 = LIGHT[i + 1];
      break;
    }
  if (minute >= k1.at) return k1;
  const t = (minute - k0.at) / Math.max(1, k1.at - k0.at);
  return { c: lerpColor(k0.c, k1.c, t), bright: k0.bright + (k1.bright - k0.bright) * t, glow: k0.glow + (k1.glow - k0.glow) * t };
}

const GLOW_TINTS = [0xff4fa0, 0x3ef0ff, 0xffd24a, 0xb06cff];
const GLOW_OBJECTS = new Set(['lucy', 'arcade', 'jukebox', 'cursed', 'tutslot', 'mirror']);

/**
 * Ciclo del día en el vestíbulo: hace andar el reloj, cambia la luz y la música según la hora,
 * mete y saca a los NPCs según sus horarios, la marcha de Gilliguayo a las 19:00, los tics de Yamu,
 * el aviso de las 3:30, dormir y el desmayo de las 4:00.
 */
export class DayCycle {
  private overlay?: Phaser.GameObjects.Rectangle;
  private bright?: Phaser.GameObjects.Rectangle;
  private glows: { img: Phaser.GameObjects.Image; phase: number }[] = [];
  private glowLevel = 0;
  private doorState = '';
  private rebuildPending = false;
  private pendingGilli = false;
  private nextYamu = 0;
  /** Escena de corte en marcha (Gilliguayo, desmayo...): el reloj se para. */
  cinematic = false;
  talkingWith?: string;

  constructor(private s: DayHost) {
    this.buildLighting();
    this.doorState = this.doorSignature();
    this.nextYamu = s.time.now + Phaser.Math.Between(4000, 9000);
    if (!store.flag('hint_clock') && !tutorialPending()) {
      store.setFlag('hint_clock');
      s.time.delayedCall(1200, () =>
        toast('Arriba a la izquierda tienes la hora. El casino abre a las 7:00 y cierra a las 4:00: vete a dormir por la salida antes de esa hora.', PAL.cyan),
      );
    }
    const on = (ev: string, fn: (...a: never[]) => void) => s.offs.push(bus.on(ev, fn as never));
    on('clock', () => {
      this.applyLight();
      this.refreshRoster();
    });
    on('clock:hour', () => {
      playMusic(trackFor(s.room, store.d.time.minute));
      if (this.doorSignature() !== this.doorState) this.rebuildPending = true;
    });
    on('clock:warn', () => {
      sfx('alarm');
      toast(textOf('day_warn'), PAL.orange);
    });
    on('clock:at', (at: string) => {
      if (at === '19:00') this.gilliSeven();
    });
    on('clock:dayend', () => this.passOut());
    on('clock:newday', (sum: DaySummary) => {
      toast(`Amanece: ${weekday(store.d.time.day)} · día ${store.d.time.day}. Ayer: ${sum.net >= 0 ? '+' : ''}${formatChips(sum.net)} fichas.`, PAL.gold);
      this.applyLight();
      this.refreshRoster();
    });
  }

  // ------------------------------------------------------------------ bucle

  update(time: number, delta: number): void {
    if (this.canTick()) tickClock(delta);
    for (const g of this.glows) g.img.setAlpha(this.glowLevel * (0.8 + 0.2 * Math.sin(time / 260 + g.phase)));
    if (this.s.busy) return;
    if (this.pendingGilli) {
      this.pendingGilli = false;
      this.gilliSeven();
      return;
    }
    if (this.rebuildPending) {
      this.rebuildPending = false;
      const p = this.s.player;
      store.d.pos = { x: Math.round(p.x), y: Math.round(p.y) };
      this.s.scene.restart({ room: this.s.room.id });
      return;
    }
    this.updateYamu(time);
  }

  canTick(): boolean {
    if (this.cinematic || this.s.tutorialActive() || !store.active) return false;
    const sm = this.s.scene;
    if (sm.isActive('DaySummary')) return false;
    if (sm.isActive('Dialog') && (sm.get('Dialog') as DialogScene).blocksClock()) return false;
    return true;
  }

  // ------------------------------------------------------------------ luz y neones

  private buildLighting(): void {
    const s = this.s;
    if (!s.room.dark) {
      this.overlay = s.add.rectangle(0, 0, 320, 180, 0xffffff).setOrigin(0).setScrollFactor(0).setDepth(8990).setBlendMode(Phaser.BlendModes.MULTIPLY);
      this.bright = s.add.rectangle(0, 0, 320, 180, 0xffffff, 0).setOrigin(0).setScrollFactor(0).setDepth(8991).setBlendMode(Phaser.BlendModes.ADD);
    }
    const add = (x: number, y: number, i: number) => {
      const img = s.add.image(x, y, 'glow').setDepth(8995).setBlendMode(Phaser.BlendModes.ADD).setTint(GLOW_TINTS[i % GLOW_TINTS.length]).setAlpha(0);
      this.glows.push({ img, phase: Math.random() * 10 });
    };
    let n = 0;
    s.room.map.forEach((row, y) =>
      [...row].forEach((ch, x) => {
        if (ch === 'S' || ch === 'V') add(x * TILE + 8, y * TILE + 6, n++);
        else if (ch === 'N') add(x * TILE + 8, y * TILE + 8, 0);
      }),
    );
    for (const o of s.room.objects) if (GLOW_OBJECTS.has(o.id)) add(o.x * TILE + (o.w * TILE) / 2, o.y * TILE + 2, n++);
    this.applyLight();
  }

  private applyLight(): void {
    const L = lightAt(store.d.time.minute);
    this.overlay?.setFillStyle(L.c, 1);
    this.bright?.setFillStyle(0xffffff, L.bright);
    this.glowLevel = this.s.room.dark ? Math.max(0.5, L.glow) : L.glow;
  }

  // ------------------------------------------------------------------ horarios de los NPCs

  private doorSignature(): string {
    return this.s.room.doors.map((d) => (roomOpen(d.to, store.d.time.minute) ? 1 : 0)).join('');
  }

  /** Entrada a la sala por la puerta más cercana a `to` (punto de la puerta y casilla de dentro). */
  private doorFor(to: { x: number; y: number }): { door: { x: number; y: number }; inside: Tile } {
    const doors = this.s.room.doors;
    let best = doors[0];
    let bd = Infinity;
    for (const d of doors) {
      const dist = Math.hypot(d.x * TILE - to.x, d.y * TILE - to.y);
      if (dist < bd) {
        bd = dist;
        best = d;
      }
    }
    const top = best.y <= 1;
    const inside = { x: best.x, y: top ? best.y + 1 : best.y - 1 };
    return { door: { x: best.x * TILE + 8, y: top ? (best.y + 1) * TILE - 2 : (best.y + 1) * TILE - 2 }, inside };
  }

  private tileOf(x: number, y: number): Tile {
    return { x: Math.floor(x / TILE), y: Math.floor((y - 3) / TILE) };
  }

  private route(from: Tile, to: Tile): { x: number; y: number }[] {
    const pts = findPath(this.s.solid, from, to) ?? [];
    return pts.map((t) => ({ x: t.x * TILE + 8, y: (t.y + 1) * TILE - 2 }));
  }

  /** Mete y saca NPCs cuando empieza o acaba su turno (andando por la puerta). */
  refreshRoster(): void {
    const s = this.s;
    if (this.cinematic || !store.active) return;
    const d = store.d;
    for (const def of (npcsJson as { npcs: NpcDef[] }).npcs) {
      const spot = currentSpot(def, d);
      const here = spot && spot.room === s.room.id ? spot : null;
      const cur = s.npc(def.id);
      if (def.id === 'detective' && s.following) continue;
      if (def.id === 'gilliguayo' && this.pendingGilli) continue;
      if (cur) {
        if (cur.leaving || cur.talking || cur.scripted) continue;
        if (!here || here.room !== cur.spot.room) this.depart(cur);
      } else if (here) this.arrive(def, here);
    }
  }

  private arrive(def: NpcDef, spot: NpcSpot): void {
    const s = this.s;
    const npc = s.spawnNpc(def, spot);
    const { door, inside } = this.doorFor(npc.home);
    const pts = [...this.route(inside, this.tileOf(npc.home.x, npc.home.y)), npc.home];
    npc.sprite.setPosition(door.x, door.y).setAlpha(0);
    npc.colliders.forEach((c) => (c.active = false));
    s.tweens.add({ targets: npc.sprite, alpha: 1, duration: 300 });
    npc.walkPath([{ x: inside.x * TILE + 8, y: (inside.y + 1) * TILE - 2 }, ...pts], movement.npc.wander * 1.3, () => {
      npc.colliders.forEach((c) => (c.active = true));
      npc.face(spot.facing ?? 'down');
      npc.idleAnim();
    });
  }

  depart(npc: Npc, speed = movement.npc.wander * 1.3, done?: () => void): void {
    const s = this.s;
    npc.leaving = true;
    npc.talking = false;
    npc.colliders.forEach((c) => (c.active = false));
    const { door, inside } = this.doorFor({ x: npc.sprite.x, y: npc.sprite.y });
    const pts = [...this.route(this.tileOf(npc.sprite.x, npc.sprite.y), inside), door];
    npc.walkPath(pts, speed, () => {
      s.tweens.add({
        targets: npc.sprite,
        alpha: 0,
        duration: 250,
        onComplete: () => {
          s.removeNpc(npc);
          done?.();
        },
      });
    });
  }

  // ------------------------------------------------------------------ Gilliguayo: las 19:00

  private gilliSeven(): void {
    const s = this.s;
    const g = s.npc('gilliguayo');
    if (!g || g.hidden || g.leaving) return;
    const sm = s.scene;
    if (sm.isActive('Dialog')) {
      // si hablas con él, corta la conversación a medias; si no, espera a que acabe el diálogo
      this.pendingGilli = true;
      if (this.talkingWith === 'gilliguayo') (sm.get('Dialog') as DialogScene).cut();
      return;
    }
    if (s.busy || this.cinematic) {
      this.pendingGilli = true;
      return;
    }
    this.cinematic = true;
    s.busy = true;
    s.cancelPath();
    s.player.setVelocity(0, 0);
    g.talking = true;
    g.sprite.setVelocity(0, 0);
    // se pone serio: el bigote también (quieto y recto)
    g.setLook('gilliguayo_serio');
    g.faceTowards(s.player.x, s.player.y);
    duckMusic(true);
    const cam = s.cameras.main;
    cam.stopFollow();
    cam.pan(g.sprite.x, g.sprite.y - 12, 500, 'Sine.easeInOut');
    dramaticCloseUp(s, 'portrait-gilliguayo', 'portrait-gilliguayo_serio', 'Gilliguayo', () => {
      witnessGilliLeave();
      s.openDialog({ lines: [gilliLeaveLine()], pauseClock: true }, () => {
        s.busy = true;
        g.talking = false;
        this.depart(g, movement.npc.wander * 1.6, () => {
          duckMusic(false);
          cam.startFollow(s.player, true, 0.2, 0.2);
          this.cinematic = false;
          s.busy = false;
        });
      });
    });
  }

  // ------------------------------------------------------------------ Yamu: calorías y la policía

  private updateYamu(time: number): void {
    const s = this.s;
    if (time < this.nextYamu) return;
    this.nextYamu = time + Phaser.Math.Between(11000, 20000);
    const y = s.npc('yamu');
    if (!y || y.hidden || y.talking || y.leaving || y.scripted) return;
    const tic = yamuTic();
    // los gestos, en el bocadillo, son solo "..." (y asiente)
    y.say(tic.kind === 'gesture' ? '...' : tic.text, tic.kind === 'gesture' ? 2500 : 5000);
    if (tic.kind === 'gesture') y.talkAnim();
    const near = Phaser.Math.Distance.Between(s.player.x, s.player.y, y.sprite.x, y.sprite.y) < 170;
    if (near) heardYamu(tic);
    if (tic.kind === 'police') {
      const c = s.npc('detective');
      if (c && !c.hidden && Phaser.Math.Distance.Between(c.sprite.x, c.sprite.y, y.sprite.x, y.sprite.y) < 220)
        s.time.delayedCall(900, () => c.sprite.active && c.glance(y.sprite.x, y.sprite.y));
    }
  }

  /** Antes de hablar con Yamu: ¿está Cristina cerca? */
  prepareTalk(id: string): void {
    this.talkingWith = id;
    if (id !== 'yamu') return;
    const s = this.s;
    const y = s.npc('yamu');
    const c = s.npc('detective');
    yamuContext.cristinaNear = !!(y && c && !c.hidden && Phaser.Math.Distance.Between(c.sprite.x, c.sprite.y, y.sprite.x, y.sprite.y) < 220);
    if (yamuContext.cristinaNear && c && y) s.time.delayedCall(400, () => c.sprite.active && c.glance(y.sprite.x, y.sprite.y, 4000));
  }

  // ------------------------------------------------------------------ fin del día

  /** 4:00: te desmayas donde estés (sin modo relajado). */
  passOut(): void {
    const s = this.s;
    if (this.cinematic || !dayEnded() || settings.relaxed) return;
    this.cinematic = true;
    const sm = s.scene;
    if (sm.isActive('Dialog')) (sm.get('Dialog') as DialogScene).cut();
    s.time.delayedCall(80, () => {
      s.busy = true;
      s.cancelPath();
      s.player.setVelocity(0, 0);
      s.openDialog({ id: 'day_passout', pauseClock: true }, () => {
        s.busy = true;
        const p = s.player;
        p.anims.stop();
        sfx('lose');
        s.tweens.add({ targets: p, angle: { from: -8, to: 8 }, duration: 120, yoyo: true, repeat: 2 });
        s.time.delayedCall(800, () => {
          s.tweens.add({ targets: p, angle: 90, y: p.y + 3, duration: 260, ease: 'Bounce.out' });
          s.cameras.main.shake(150, 0.004);
          const z = mini(s, p.x + 8, p.y - 20, 'Z Z', 'cyan').setDepth(9700);
          s.tweens.add({ targets: z, y: z.y - 14, alpha: 0, duration: 900, repeat: 1 });
          s.time.delayedCall(1300, () => {
            s.cameras.main.fadeOut(900, 0, 0, 0);
            s.cameras.main.once('camerafadeoutcomplete', () => this.finishDay(true));
          });
        });
      });
    });
  }

  /** Te vas a dormir (en la salida): sin penalización. */
  sleep(): void {
    const s = this.s;
    if (this.cinematic) return;
    this.cinematic = true;
    s.busy = true;
    const early = store.d.time.minute < parseHM('22:00');
    const go = () => {
      s.busy = true;
      sfx('door');
      s.cameras.main.fadeOut(700, 0, 0, 0);
      s.cameras.main.once('camerafadeoutcomplete', () => this.finishDay(false));
    };
    if (early) s.openDialog({ id: 'day_sleep_early', pauseClock: true }, go);
    else go();
  }

  private finishDay(passedOut: boolean): void {
    const s = this.s;
    const d = store.d;
    if (d.time.minute < DAY_END && passedOut) passedOut = false;
    const penalty = passedOut ? passOutPenalty(d.chips) : 0;
    const summary = endDay(passedOut, penalty);
    d.room = 'entrance';
    d.pos = { x: -1, y: -1 };
    store.requestSave('day');
    s.scene.launch('DaySummary', {
      summary,
      onClose: () => s.scene.restart({ room: 'entrance', wake: passedOut ? 'passout' : 'sleep', lost: penalty }),
    });
  }

  /** Al empezar el día nuevo en la entrada. */
  wake(kind: string, lost: number): void {
    const s = this.s;
    s.time.delayedCall(500, () => {
      if (kind === 'passout') s.openDialog({ lines: tpl(lost > 0 ? 'day_wake' : 'day_wake_clean', { lost: formatChips(lost) }) });
      else toast(`Buenos días. ${weekday(store.d.time.day)} · día ${store.d.time.day}. Son las 7:00.`, PAL.gold);
    });
  }
}
