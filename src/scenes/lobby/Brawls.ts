import Phaser from 'phaser';
import { store } from '../../core/store';
import { rng } from '../../core/rng';
import { addMinutes } from '../../core/clock';
import { parseHM } from '../../core/time';
import { formatChips } from '../../core/state';
import type { RoomId } from '../../config';
import { TILE } from '../../config';
import { ensureCharAnims } from '../../gfx/characters';
import { sfx } from '../../audio/sfx';
import { tpl } from '../../story/specialEvents';
import { friendship } from '../../story/storyState';
import { isUnlocked } from '../../world/locks';
import type { DialogLine } from '../../story/dialogEngine';
import type { ActionOutcome } from '../../story/storyState';
import { applyFight, type FightAftermath } from '../../combat/outcomes';
import { discoverEgg, shoulderPopped } from '../../story/easterEggs';
import { consumeFightResult, type FightConfig, type Arena, type FightResult } from '../../combat/fights';
import type { DayHost } from './DayCycle';
import movement from '../../data/movement.json';

const ITEM: Record<string, string> = {
  has_ibo_glasses: 'las gafas de flipado',
  has_console: 'la Game Pocket de Daniel',
  has_sandwich: 'el bocadillo legendario',
  has_jacket: 'la chaqueta de Lukeng',
  has_cigars: 'la caja de puros del 82',
  has_letter: 'tu carta sin remite',
};
const ROOM: Record<string, string> = { slots: 'el salón de tragaperras', tables: 'las mesas', basement: 'el sótano' };
const FRIEND_NAMES: Record<string, string> = { lukeng: 'Lukeng', oier: 'Oier', daniel: 'Daniel', ibonardo: 'Ibonardo' };
export const FIGHT_FRIENDS = ['lukeng', 'oier', 'daniel', 'ibonardo'];

/**
 * Peleas desde el vestíbulo: Scooby viene a cobrar, broncas en el bar (más por la noche),
 * entrenamiento en la terraza y lo que pasa al volver (ganar, K.O., despertar en la entrada).
 */
export class Brawls {
  private nextTrouble = 0;

  constructor(private s: DayHost) {}

  /** Antes de montar la sala: si vienes de perder una pelea, despiertas en la entrada. */
  static prepare(fromFight: boolean): { result: FightResult | null; room?: RoomId; after?: FightAftermath } {
    if (!fromFight) return { result: null };
    const result = consumeFightResult();
    if (!result) return { result: null };
    const d = store.d;
    const unlocked = ['slots', 'tables', 'basement'].filter((r) => r === 'slots' || isUnlocked(r as never, d));
    const after = applyFight(d, result, () => rng.next(), unlocked);
    if (result.stats.events?.includes('shoulder')) shoulderPopped();
    if (result.config.kind === 'beating') {
      discoverEgg('beating');
      shoulderPopped();
    }
    store.requestSave('fight');
    if (result.won || result.config.training) return { result, after };
    // K.O.: despiertas en la entrada y ha pasado una hora
    d.room = 'entrance';
    d.pos = { x: -1, y: -1 };
    addMinutes(60);
    return { result, after, room: 'entrance' };
  }

  /** Al volver de una pelea, ya en la sala. */
  report(p: { result: FightResult | null; after?: FightAftermath }): void {
    const { result: r, after } = p;
    if (!r || !after) return;
    const s = this.s;
    const lines: DialogLine[] = [];
    if (r.config.training) return;
    if (r.won) {
      if (r.config.kind === 'scooby') lines.push(...tpl('fight_scooby_won', {}));
      if (r.config.kind === 'bar') lines.push(...tpl('bar_fight_won', { reward: formatChips(after.reward) }));
      if (r.config.kind === 'beating') {
        s.time.delayedCall(450, () => s.openDialog({ id: 'beating_after' }));
        return;
      }
    } else {
      lines.push(...tpl('fight_lost_wake', { lost: formatChips(after.lost) }));
      const v = after.visit;
      if (v?.kind === 'seize') lines.push(...tpl('fight_lost_seize', { item: ITEM[v.item] ?? v.item }));
      if (v?.kind === 'block') lines.push(...tpl('fight_lost_block', { room: ROOM[v.room] ?? v.room }));
    }
    if (lines.length) s.time.delayedCall(450, () => s.openDialog({ lines }));
  }

  /** Abre la escena de pelea. */
  start(cfg: Omit<FightConfig, 'room' | 'arena'> & { arena?: Arena }): void {
    const s = this.s;
    const d = store.d;
    d.pos = { x: Math.round(s.player.x), y: Math.round(s.player.y) };
    store.requestSave('fight');
    s.busy = true;
    s.cancelPath();
    s.player.setVelocity(0, 0);
    sfx('alarm');
    s.cameras.main.flash(200, 255, 255, 255);
    s.cameras.main.fadeOut(350, 0, 0, 0);
    s.cameras.main.once('camerafadeoutcomplete', () =>
      s.scene.start('Fight', { ...cfg, arena: cfg.arena ?? (s.room.id as Arena), room: s.room.id } satisfies FightConfig),
    );
  }

  /** Amigos que se unen: los que estén en la sala (bar) o el de más amistad (Scooby). */
  private alliesHere(max: number): string[] {
    return FIGHT_FRIENDS.filter((id) => this.s.npc(id) && !this.s.npc(id)!.hidden).slice(0, max);
  }

  private bestFriend(min = 30): string[] {
    const best = FIGHT_FRIENDS.map((id) => ({ id, f: friendship(id) })).sort((a, b) => b.f - a.f)[0];
    return best && best.f >= min ? [best.id] : [];
  }

  /** Eventos de diálogo de las peleas. Devuelve true si lo ha atendido. */
  handleEvent(ev: string, out: ActionOutcome): boolean {
    const s = this.s;
    if (ev.startsWith('train_')) {
      const who = ev.slice('train_'.length);
      this.start({ kind: 'training', training: true, enemies: ['dummy'], allies: FIGHT_FRIENDS.includes(who) ? [who] : [], title: 'Entrenamiento' });
      return true;
    }
    if (ev === 'fight_bar') {
      this.troubleFight();
      return true;
    }
    if (ev === 'bar_josebo') {
      if (rng.next() < 0.5) s.openDialog({ id: 'bar_josebo_ok' }, () => this.troubleLeaves());
      else s.openDialog({ id: 'bar_josebo_no' }, () => this.troubleFight());
      return true;
    }
    if (ev === 'bar_calm') {
      s.openDialog({ id: 'bar_calm' }, () => this.troubleLeaves());
      return true;
    }
    void out;
    return false;
  }

  // ------------------------------------------------------------------ Scooby viene a cobrar

  /** Lo llama la visita de Beto cuando ya están delante de ti. Devuelve lo que hay que hacer después. */
  scoobyFight(): void {
    const friends = this.bestFriend();
    const go = () =>
      this.start({ kind: 'scooby', enemies: ['scooby'], allies: friends, title: 'Scooby', enemyHp: friends.length ? 1.25 : 1 });
    if (friends.length) this.s.openDialog({ lines: tpl('fight_friend_joins', { friend: FRIEND_NAMES[friends[0]] }) }, go);
    else go();
  }

  // ------------------------------------------------------------------ broncas en el bar

  private trouble?: { spr: Phaser.GameObjects.Sprite; kind: 'cheater' | 'drunk'; sx: number; sy: number };

  /** Cada minuto de juego en el bar puede montarse una bronca (más a menudo de noche). */
  tick(): void {
    const s = this.s;
    const d = store.d;
    if (s.room.id !== 'bar' || s.busy || this.trouble || s.following || s.tutorialActive()) return;
    if (s.time.now < this.nextTrouble) return;
    const night = d.time.minute >= parseHM('21:00');
    const p = night ? 0.012 : 0.004;
    if (rng.next() > p) return;
    this.nextTrouble = s.time.now + 90_000;
    this.troubleStart(rng.next() < 0.5 ? 'cheater' : 'drunk');
  }

  troubleStart(kind: 'cheater' | 'drunk'): void {
    const s = this.s;
    const door = s.room.doors.find((x) => x.y > 1) ?? s.room.doors[0];
    const sx = door.x * TILE + 8;
    const sy = (door.y <= 1 ? door.y + 2 : door.y) * TILE - 2;
    const sprite = kind === 'cheater' ? 'patron5' : 'patron2';
    ensureCharAnims(s, sprite);
    s.busy = true;
    s.cancelPath();
    s.player.setVelocity(0, 0);
    const spr = s.add.sprite(sx, sy, `char-${sprite}`, 0).setOrigin(0.5, 1);
    this.trouble = { spr, kind, sx, sy };
    const tx = s.player.x + (s.player.x > sx ? -22 : 22);
    const ty = s.player.y;
    spr.play(`${sprite}-walk-${Math.abs(tx - sx) > Math.abs(ty - sy) ? 'side' : ty < sy ? 'up' : 'down'}`);
    spr.setFlipX(tx < sx);
    s.tweens.add({
      targets: spr,
      x: tx,
      y: ty,
      duration: (Math.hypot(tx - sx, ty - sy) / (movement.npc.wander * 1.4)) * 1000,
      onUpdate: () => spr.setDepth(spr.y),
      onComplete: () => {
        spr.anims.stop();
        spr.setFrame(0);
        if (kind === 'drunk') s.tweens.add({ targets: spr, angle: { from: -6, to: 6 }, duration: 400, yoyo: true, repeat: -1 });
        s.openDialog({ id: `bar_trouble_${kind}` });
      },
    });
  }

  private troubleFight(): void {
    const t = this.trouble;
    const kind = t?.kind ?? 'drunk';
    t?.spr.destroy();
    this.trouble = undefined;
    this.start({ kind: 'bar', enemies: [kind], allies: this.alliesHere(2), title: kind === 'cheater' ? 'Tramposo' : 'Borracho', data: { kind } });
  }

  private troubleLeaves(): void {
    const s = this.s;
    const t = this.trouble;
    if (!t) return;
    s.busy = true;
    s.tweens.killTweensOf(t.spr);
    t.spr.setAngle(0);
    s.tweens.add({
      targets: t.spr,
      x: t.sx,
      y: t.sy,
      duration: 1400,
      onComplete: () => {
        t.spr.destroy();
        this.trouble = undefined;
        s.busy = false;
      },
    });
  }
}
