import Phaser from 'phaser';
import { TILE } from '../config';
import { ensureCharAnims } from '../gfx/characters';
import { mini } from '../ui/widgets';

export type Facing = 'down' | 'up' | 'left' | 'right';

export interface NpcSpot {
  room: string;
  x: number;
  y: number;
  facing?: Facing;
  behavior?: 'static' | 'wander' | 'doorwalk';
  area?: [number, number, number, number];
  door?: [number, number];
  when?: unknown;
}

export interface NpcDef {
  id: string;
  sprite: string;
  spots: NpcSpot[];
}

const SHOUTS: Record<string, string[]> = {
  oier: ['SIIIETE!', 'TOMAAA!', 'ÑAM!', 'VAMOOOS!'],
  daniel: ['P=1/36', 'ERGO...', 'NIVEL 99'],
  lukeng: ['...', 'AY, LA PUERTA'],
};

/** NPC del vestíbulo: quieto, paseando o (Lukeng) entrando y saliendo por una puerta agachándose. */
export class Npc {
  sprite: Phaser.Physics.Arcade.Sprite;
  shadow: Phaser.GameObjects.Image;
  bubble: Phaser.GameObjects.Image;
  facing: Facing;
  talking = false;
  hidden = false;
  private target: { x: number; y: number } | null = null;
  private waitUntil = 0;
  private stuckSince = 0;
  private lastPos = { x: 0, y: 0 };
  home: { x: number; y: number };
  private phase: 'idle' | 'toDoor' | 'crouchOut' | 'away' | 'crouchIn' | 'back' = 'idle';
  private phaseUntil = 0;
  private nextShout = 0;

  constructor(
    private scene: Phaser.Scene,
    public def: NpcDef,
    public spot: NpcSpot,
  ) {
    ensureCharAnims(scene, def.sprite);
    const x = spot.x * TILE + TILE / 2;
    const y = (spot.y + 1) * TILE - 2;
    this.home = { x, y };
    this.shadow = scene.add.image(x, y, 'shadow').setAlpha(0.35);
    this.sprite = scene.physics.add.sprite(x, y, `char-${def.sprite}`, 0);
    this.sprite.setOrigin(0.5, 1);
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    body.setSize(10, 6).setOffset(3, this.sprite.height - 6);
    body.setImmovable(true);
    this.facing = spot.facing ?? 'down';
    this.face(this.facing);
    this.bubble = scene.add.image(x, y - this.sprite.height - 6, 'bubble-alert').setVisible(false);
    this.waitUntil = scene.time.now + Phaser.Math.Between(500, 3000);
    this.phaseUntil = scene.time.now + Phaser.Math.Between(8000, 14000);
    this.nextShout = scene.time.now + Phaser.Math.Between(4000, 12000);
    this.idleAnim();
  }

  get id(): string {
    return this.def.id;
  }

  face(f: Facing): void {
    this.facing = f;
    const frame = f === 'down' ? 0 : f === 'up' ? 3 : 6;
    this.sprite.anims.stop();
    this.sprite.setFrame(frame);
    this.sprite.setFlipX(f === 'left');
  }

  faceTowards(x: number, y: number): void {
    const dx = x - this.sprite.x;
    const dy = y - this.sprite.y;
    if (Math.abs(dx) > Math.abs(dy)) this.face(dx > 0 ? 'right' : 'left');
    else this.face(dy > 0 ? 'down' : 'up');
  }

  idleAnim(): void {
    if (this.facing !== 'down') return;
    const who = this.def.sprite;
    this.sprite.play(who === 'daniel' ? `${who}-shine` : `${who}-idle`, true);
  }

  setNews(news: boolean, quest = false): void {
    this.bubble.setTexture(quest ? 'bubble-quest' : 'bubble-alert');
    this.bubble.setVisible(news && !this.hidden);
  }

  /** Salto de alegría (Oier). */
  cheer(text = '¡¡TOMAAA!!'): void {
    const who = this.def.sprite;
    if (this.scene.anims.exists(`${who}-cheer`)) {
      this.sprite.play(`${who}-cheer`);
      this.sprite.once('animationcomplete', () => this.idleAnim());
    }
    this.shout(text);
  }

  shout(text: string): void {
    const t = mini(this.scene, this.sprite.x, this.sprite.y - this.sprite.height - 10, text, 'gold').setOrigin(0.5, 1).setDepth(5000);
    this.scene.tweens.add({ targets: t, y: t.y - 10, alpha: 0, duration: 1400, onComplete: () => t.destroy() });
  }

  walkTo(tx: number, ty: number, speed: number): boolean {
    const dx = tx - this.sprite.x;
    const dy = ty - this.sprite.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 2) {
      this.sprite.setVelocity(0, 0);
      return true;
    }
    this.sprite.setVelocity((dx / dist) * speed, (dy / dist) * speed);
    const f: Facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
    this.facing = f;
    this.sprite.setFlipX(f === 'left');
    const who = this.def.sprite;
    this.sprite.play(f === 'down' ? `${who}-walk-down` : f === 'up' ? `${who}-walk-up` : `${who}-walk-side`, true);
    return false;
  }

  stop(): void {
    this.sprite.setVelocity(0, 0);
    this.face(this.facing === 'up' ? 'up' : this.facing);
    this.idleAnim();
  }

  update(time: number): void {
    const s = this.sprite;
    this.shadow.setPosition(s.x, s.y - 1).setVisible(!this.hidden);
    this.bubble.x = s.x;
    this.bubble.y = s.y - s.height - 6 + Math.round(Math.sin(time / 180));
    this.bubble.setDepth(s.y + 1);
    s.setDepth(s.y);
    if (this.talking) {
      s.setVelocity(0, 0);
      return;
    }
    // gritos ambientales
    if (time > this.nextShout && !this.hidden && SHOUTS[this.def.sprite]) {
      this.nextShout = time + Phaser.Math.Between(9000, 18000);
      if (this.def.sprite === 'oier') this.cheer(Phaser.Utils.Array.GetRandom(SHOUTS.oier));
      else this.shout(Phaser.Utils.Array.GetRandom(SHOUTS[this.def.sprite]));
    }
    const behavior = this.spot.behavior ?? 'static';
    if (behavior === 'wander') this.updateWander(time);
    else if (behavior === 'doorwalk') this.updateDoorwalk(time);
  }

  private updateWander(time: number): void {
    const s = this.sprite;
    if (!this.target) {
      if (time < this.waitUntil) return;
      const [x1, y1, x2, y2] = this.spot.area ?? [this.spot.x - 2, this.spot.y - 1, this.spot.x + 2, this.spot.y + 1];
      this.target = {
        x: Phaser.Math.Between(x1 * TILE + 8, x2 * TILE + 8),
        y: Phaser.Math.Between((y1 + 1) * TILE - 2, (y2 + 1) * TILE - 2),
      };
      this.stuckSince = time;
      this.lastPos = { x: s.x, y: s.y };
    }
    const arrived = this.walkTo(this.target.x, this.target.y, 28);
    if (Math.hypot(s.x - this.lastPos.x, s.y - this.lastPos.y) > 3) {
      this.lastPos = { x: s.x, y: s.y };
      this.stuckSince = time;
    }
    if (arrived || time - this.stuckSince > 1200) {
      this.target = null;
      this.waitUntil = time + Phaser.Math.Between(1200, 4000);
      this.stop();
    }
  }

  /** Lukeng: va hasta la puerta, se agacha para pasar, desaparece un rato y vuelve agachado. */
  private updateDoorwalk(time: number): void {
    const s = this.sprite;
    const door = this.spot.door;
    if (!door) return;
    const dx = door[0] * TILE + 8;
    const dy = door[1] * TILE;
    switch (this.phase) {
      case 'idle':
        if (time > this.phaseUntil) this.phase = 'toDoor';
        break;
      case 'toDoor':
        if (this.walkTo(dx, dy - 6, 34)) {
          this.phase = 'crouchOut';
          this.phaseUntil = time + 700;
          s.anims.stop();
          s.setFrame(10);
          this.shout('AY, LA PUERTA');
        }
        break;
      case 'crouchOut':
        s.y = Math.min(dy + 4, s.y + 0.15);
        if (time > this.phaseUntil) {
          this.phase = 'away';
          this.hidden = true;
          s.setVisible(false);
          (s.body as Phaser.Physics.Arcade.Body).enable = false;
          this.bubble.setVisible(false);
          this.phaseUntil = time + Phaser.Math.Between(5000, 9000);
        }
        break;
      case 'away':
        if (time > this.phaseUntil) {
          this.phase = 'crouchIn';
          this.hidden = false;
          s.setVisible(true);
          s.setPosition(dx, dy + 2);
          s.setFrame(10);
          this.phaseUntil = time + 700;
        }
        break;
      case 'crouchIn':
        if (time > this.phaseUntil) {
          (s.body as Phaser.Physics.Arcade.Body).enable = true;
          s.setPosition(dx, dy - 8);
          this.phase = 'back';
        }
        break;
      case 'back':
        if (this.walkTo(this.home.x, this.home.y, 34)) {
          this.phase = 'idle';
          this.phaseUntil = time + Phaser.Math.Between(14000, 22000);
          this.face('down');
          this.idleAnim();
        }
        break;
    }
  }

  /** Vuelve a su sitio de inicio. */
  resetHome(): void {
    this.sprite.setPosition(this.home.x, this.home.y);
    this.sprite.setVelocity(0, 0);
    this.face(this.spot.facing ?? 'down');
  }

  destroy(): void {
    this.sprite.destroy();
    this.shadow.destroy();
    this.bubble.destroy();
  }
}
