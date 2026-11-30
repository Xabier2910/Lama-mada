import Phaser from 'phaser';
import { store } from '../../core/store';
import { rng } from '../../core/rng';
import { TILE } from '../../config';
import { sfx } from '../../audio/sfx';
import { ensureCharAnims } from '../../gfx/characters';
import { tpl } from '../../story/specialEvents';
import { pickFrom } from '../../story/regulars';
import { beatingDue, chance, discoverEgg, egg, fatherRevealDue, shoulderPopped } from '../../story/easterEggs';
import type { Npc } from '../../world/Npc';
import type { DayHost } from './DayCycle';
import type { Brawls } from './Brawls';
import movement from '../../data/movement.json';

/** Contra qué se recoloca Daniel el hombro, según la sala. */
const THING: Record<string, string> = {
  slots: 'la tragaperras más cercana',
  tables: 'una columna',
  bar: 'la barra',
  vip: 'una columna dorada',
  basement: 'la caja de fusibles',
  entrance: 'la pared',
  terrace: 'la barandilla',
};

/**
 * Easter eggs en el vestíbulo (src/story/easter-eggs.json): el hombro de Daniel, la paliza de broma
 * a Daniel en el bar (capítulo 3) y la revelación de que Beto es su padre (capítulo 4-5).
 */
export class Eggs {
  private nextCheer = 0;
  private refusals = 0;
  private running = false;
  private danSpr?: Phaser.GameObjects.Sprite;

  constructor(
    private s: DayHost,
    private brawls: () => Brawls,
  ) {
    this.nextCheer = s.time.now + Phaser.Math.Between(12000, 25000);
  }

  // ------------------------------------------------------------------ el hombro de Daniel

  /** Animación: CLONK, brazo colgando, grito, golpe contra la pared y CLONK otra vez. */
  private pop(n: Npc, withDialog: boolean, then?: () => void): void {
    const s = this.s;
    shoulderPopped();
    sfx('clonk');
    n.setLook('daniel_arm');
    n.shout('¡CLONK!');
    s.cameras.main.shake(120, 0.003);
    s.time.delayedCall(450, () => n.shout('¡AAAAY!'));
    const fix = () => {
      if (!n.sprite.active) return then?.();
      const dir = n.sprite.x < s.player.x ? -1 : 1;
      s.tweens.add({
        targets: n.sprite,
        x: n.sprite.x + dir * 6,
        duration: 140,
        yoyo: true,
        onYoyo: () => {
          sfx('clonk');
          n.setLook('daniel');
          n.shout('¡CLONK!');
        },
        onComplete: () => {
          n.idleAnim();
          if (!withDialog) n.say('No pasa nada, me pasa siempre.', 3000);
          then?.();
        },
      });
    };
    if (withDialog) {
      s.time.delayedCall(900, () => {
        const lines = tpl(pickFrom('daniel_shoulder'), { thing: THING[s.room.id] ?? 'la pared' });
        // el golpe contra la pared llega en mitad del diálogo
        s.openDialog({ lines: lines.slice(0, 1) }, () => fix());
        const rest = lines.slice(1);
        then = ((after) => () => s.openDialog({ lines: rest }, () => after?.()))(then);
      });
    } else s.time.delayedCall(1100, fix);
  }

  /** Antes de hablar con Daniel: a veces se le sale el hombro. Devuelve true si se encarga él. */
  beforeTalk(id: string, n: Npc | undefined, talk: () => void): boolean {
    if (id !== 'daniel' || !n || this.s.tutorialActive() || this.running) return false;
    if (rng.next() > chance('shoulder', 'dialog')) return false;
    this.s.busy = true;
    this.pop(n, true, talk);
    return true;
  }

  // ------------------------------------------------------------------ bucle

  update(time: number): void {
    const s = this.s;
    if (s.busy || this.running) return;
    // celebración de Daniel con hombro salido
    if (time > this.nextCheer) {
      this.nextCheer = time + Phaser.Math.Between(15000, 30000);
      const n = s.npc('daniel');
      if (n && !n.hidden && !n.talking && !n.scripted && Phaser.Math.Distance.Between(n.sprite.x, n.sprite.y, s.player.x, s.player.y) < 170) {
        n.shout(Phaser.Utils.Array.GetRandom(['¡NIVEL 99!', '¡P=1/36!', '¡TOMA YA!', '¡RÉCORD!']));
        if (rng.next() < chance('shoulder', 'cheer')) s.time.delayedCall(700, () => n.sprite.active && this.pop(n, false));
      }
    }
  }

  /** Cada minuto de juego: ¿toca la paliza o la revelación? */
  tick(): void {
    const s = this.s;
    const d = store.d;
    if (s.busy || this.running || s.tutorialActive() || s.room.id !== 'bar') return;
    if (beatingDue(d) && (egg('beating').needs ?? []).every((id) => s.npc(id) && !s.npc(id)!.hidden)) return this.beatingStart();
    if (fatherRevealDue(d) && s.npc('beto') && !s.npc('beto')!.hidden) return this.fatherReveal();
  }

  /** Daniel entra en el bar andando hasta donde está la gente. */
  private walkIn(to: { x: number; y: number }, then: (spr: Phaser.GameObjects.Sprite) => void): void {
    const s = this.s;
    const door = s.room.doors.find((x) => x.y > 1) ?? s.room.doors[0];
    const sx = door.x * TILE + 8;
    const sy = (door.y <= 1 ? door.y + 2 : door.y) * TILE - 2;
    ensureCharAnims(s, 'daniel');
    const spr = s.add.sprite(sx, sy, 'char-daniel', 0).setOrigin(0.5, 1);
    spr.play('daniel-walk-up');
    s.tweens.add({
      targets: spr,
      x: to.x,
      y: to.y,
      duration: (Math.hypot(to.x - sx, to.y - sy) / (movement.npc.wander * 1.5)) * 1000,
      onUpdate: () => spr.setDepth(spr.y),
      onComplete: () => {
        spr.anims.stop();
        spr.setFrame(0);
        then(spr);
      },
    });
  }

  // ------------------------------------------------------------------ la paliza a Daniel

  private beatingStart(): void {
    const s = this.s;
    this.running = true;
    s.busy = true;
    s.cancelPath();
    s.player.setVelocity(0, 0);
    const o = s.npc('oier')!;
    this.walkIn({ x: o.sprite.x + 18, y: o.sprite.y }, (spr) => {
      this.danSpr = spr;
      s.openDialog({ id: 'beating_start' });
    });
  }

  // ------------------------------------------------------------------ Beto es el padre de Daniel

  private fatherReveal(): void {
    const s = this.s;
    this.running = true;
    s.busy = true;
    s.cancelPath();
    s.player.setVelocity(0, 0);
    const b = s.npc('beto')!;
    this.walkIn({ x: b.sprite.x - 40, y: b.sprite.y + 4 }, (spr) => {
      b.cheer?.('¡HIJO!');
      s.openDialog({ id: 'father_reveal' }, () => {
        spr.destroy();
        this.running = false;
      });
    });
  }

  /** Eventos de diálogo de los secretos. */
  handleEvent(ev: string): boolean {
    const s = this.s;
    switch (ev) {
      case 'beating_refuse': {
        // te insisten hasta que le das tú también
        this.refusals++;
        const n = Math.min(this.refusals, 5);
        s.time.delayedCall(80, () => s.openDialog({ id: `beating_insist_${n}` }));
        return true;
      }
      case 'beating_fight':
        this.running = false;
        this.danSpr?.destroy();
        this.refusals = 0;
        this.brawls().start({
          kind: 'beating',
          arena: 'bar',
          enemies: ['daniel_victim'],
          allies: ['oier', 'lukeng'],
          title: 'Daniel',
          script: 'beating',
          spectators: ['barman', 'yamu'],
        });
        return true;
      case 'egg_father':
        discoverEgg('father');
        return true;
    }
    return false;
  }
}
