import Phaser from 'phaser';
import { TILE } from '../config';
import { ensureCharAnims } from '../gfx/characters';
import { mini } from '../ui/widgets';
import movement from '../data/movement.json';

export type Facing = 'down' | 'up' | 'left' | 'right';

export interface NpcSpot {
  room: string;
  x: number;
  y: number;
  facing?: Facing;
  behavior?: 'static' | 'wander' | 'doorwalk' | 'hop';
  /** Puntos (tiles) por los que va de máquina en máquina (behavior hop). */
  points?: [number, number][];
  /** Sustituye al sprite por defecto en este sitio. */
  sprite?: string;
  area?: [number, number, number, number];
  door?: [number, number];
  when?: unknown;
}

export interface NpcDef {
  id: string;
  sprite: string;
  /** Nombre que se muestra sobre la cabeza al tocarlo. */
  label?: string;
  spots: NpcSpot[];
}

const SHOUTS: Record<string, string[]> = {
  oier: ['SIIIETE!', 'TOMAAA!', 'ÑAM!', 'VAMOOOS!'],
  daniel: ['P=1/36', 'ERGO...', 'NIVEL 99'],
  lukeng: ['...', 'AY, LA PUERTA'],
  gilliguayo: ['¡OYE, OYE!', 'TE CUENTO UNA', '¡JA, JA, JA!', 'Y ENTONCES...', '¡QUE TE LO DIGO YO!'],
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
  private hopIdx = 0;
  private aura?: Phaser.Time.TimerEvent;
  private nameTag?: Phaser.GameObjects.Container;
  private nameUntil = 0;
  private speech?: Phaser.GameObjects.Container;
  private speechUntil = 0;
  /** Paseo guiado (llegar o irse por una puerta): mientras dura, no hace su rutina. */
  private script?: { pts: { x: number; y: number }[]; speed: number; done?: () => void; since: number };
  /** Se está yendo (fin de su turno o Gilliguayo a las 19:00). */
  leaving = false;
  /** Colisiones del vestíbulo (se quitan al destruirlo). */
  colliders: Phaser.Physics.Arcade.Collider[] = [];

  constructor(
    private scene: Phaser.Scene,
    public def: NpcDef,
    public spot: NpcSpot,
  ) {
    if (spot.sprite) this.def = { ...def, sprite: spot.sprite };
    def = this.def;
    ensureCharAnims(scene, def.sprite);
    const x = spot.x * TILE + TILE / 2;
    const y = (spot.y + 1) * TILE - 2;
    this.home = { x, y };
    this.shadow = scene.add.image(x, y, 'shadow').setAlpha(0.35);
    this.sprite = scene.physics.add.sprite(x, y, `char-${def.sprite}`, 0);
    this.sprite.setOrigin(0.5, 1);
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    // los personajes anchos (Beto) tienen un cuerpo más ancho
    const bw = this.sprite.width > 16 ? 24 : 10;
    body.setSize(bw, 6).setOffset((this.sprite.width - bw) / 2, this.sprite.height - 6);
    body.setImmovable(true);
    this.facing = spot.facing ?? 'down';
    this.face(this.facing);
    this.bubble = scene.add.image(x, y - this.sprite.height - 6, 'bubble-alert').setVisible(false);
    this.waitUntil = scene.time.now + Phaser.Math.Between(500, 3000);
    this.phaseUntil = scene.time.now + Phaser.Math.Between(8000, 14000);
    this.nextShout = scene.time.now + Phaser.Math.Between(4000, 12000);
    this.idleAnim();
    // Ibonardo: aire de "crisis" a su alrededor (temblor y fichas fantasma)
    if (def.sprite === 'ibonardo') {
      this.aura = scene.time.addEvent({
        delay: 700,
        loop: true,
        callback: () => {
          if (this.hidden || !this.sprite.active) return;
          if (Math.random() < 0.5) {
            const g = scene.add
              .image(this.sprite.x + Phaser.Math.Between(-10, 10), this.sprite.y - Phaser.Math.Between(4, 16), 'chip-5')
              .setScale(0.4)
              .setAlpha(0.5)
              .setTint(0xb8b0d0)
              .setDepth(this.sprite.depth + 1);
            scene.tweens.add({ targets: g, y: g.y - 12, alpha: 0, duration: 900, onComplete: () => g.destroy() });
          }
          scene.tweens.add({ targets: this.sprite, x: this.sprite.x + 1, duration: 40, yoyo: true, repeat: 2 });
        },
      });
    }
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

  /** Etiqueta con su nombre sobre la cabeza (al tocarlo o al tenerlo delante). */
  showName(ms = 2500): void {
    if (!this.def.label) return;
    if (!this.nameTag) {
      const t = mini(this.scene, 0, 0, this.def.label.toUpperCase(), 'gold').setOrigin(0.5, 1);
      const bg = this.scene.add.rectangle(0, 1, t.width + 6, 9, 0x0b0618, 0.85).setOrigin(0.5, 1).setStrokeStyle(1, 0xc8901e);
      this.nameTag = this.scene.add.container(0, 0, [bg, t]).setDepth(9500);
    }
    this.nameUntil = Math.max(this.nameUntil, this.scene.time.now + ms);
  }

  /** Bocadillo con texto encima de la cabeza (Yamu y sus calorías). */
  say(text: string, ms = 4500): void {
    this.speech?.destroy();
    const words = text.toUpperCase().split(/\s+/);
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      if (cur && (cur + ' ' + w).length > 24) {
        lines.push(cur);
        cur = w;
      } else cur = cur ? `${cur} ${w}` : w;
    }
    if (cur) lines.push(cur);
    const t = mini(this.scene, 0, 0, lines.join('\n'), 'dark').setOrigin(0.5, 1);
    (t as Phaser.GameObjects.BitmapText).setLineSpacing?.(1);
    const w = t.width + 6;
    const h = t.height + 5;
    const bg = this.scene.add.rectangle(0, 2, w, h, 0xf4ecd8, 1).setOrigin(0.5, 1).setStrokeStyle(1, 0x0b0618);
    const tail = this.scene.add.triangle(0, 5, -2, 0, 2, 0, 0, 3, 0xf4ecd8).setOrigin(0.5, 0);
    t.setY(-1);
    this.speech = this.scene.add.container(0, 0, [bg, tail, t]).setDepth(9600);
    this.speechUntil = this.scene.time.now + ms;
    this.positionSpeech();
  }

  private positionSpeech(): void {
    if (!this.speech) return;
    const s = this.sprite;
    this.speech.setPosition(Math.round(s.x), Math.round(s.y - s.height - 8));
  }

  /** Mira a alguien de reojo (Cristina cuando Yamu habla de la policía). */
  glance(x: number, y: number, ms = 2200): void {
    this.faceTowards(x, y);
    this.talking = true;
    this.shout('...');
    this.scene.time.delayedCall(ms, () => {
      if (!this.sprite.active) return;
      this.talking = false;
      this.idleAnim();
    });
  }

  /** Anda por una lista de puntos (en píxeles) y avisa al llegar. */
  walkPath(pts: { x: number; y: number }[], speed: number, done?: () => void): void {
    this.script = { pts: [...pts], speed, done, since: this.scene.time.now };
  }

  get scripted(): boolean {
    return !!this.script;
  }

  private updateScript(time: number): void {
    const sc = this.script!;
    const t = sc.pts[0];
    if (!t) {
      this.script = undefined;
      this.sprite.setVelocity(0, 0);
      this.stop();
      sc.done?.();
      return;
    }
    if (this.walkTo(t.x, t.y, sc.speed) || time - sc.since > 2500) {
      // llegado (o atascado mucho rato: se recoloca en el punto)
      if (time - sc.since > 2500) this.sprite.setPosition(t.x, t.y);
      sc.pts.shift();
      sc.since = time;
    }
  }

  /** Animación al hablar (a Ibonardo se le mueven las orejas). */
  talkAnim(): void {
    const who = this.def.sprite;
    // Ibonardo mueve las orejas; Gilliguayo, el bigote; Yamu solo asiente
    const anim = ['ears', 'talk', 'nod'].map((k) => `${who}-${k}`).find((k) => this.scene.anims.exists(k));
    if (anim) {
      this.sprite.play(anim);
      this.sprite.once('animationcomplete', () => this.idleAnim());
    }
  }

  /** Cambia de sprite sobre la marcha (Gilliguayo serio a las 19:00). */
  setLook(sprite: string): void {
    ensureCharAnims(this.scene, sprite);
    this.def = { ...this.def, sprite };
    this.sprite.anims.stop();
    this.sprite.setTexture(`char-${sprite}`, 0);
  }

  idleAnim(): void {
    if (this.facing !== 'down') return;
    const who = this.def.sprite;
    if (who === 'gilliguayo_serio') {
      // serio: ni respira el bigote
      this.sprite.anims.stop();
      this.sprite.setFrame(0);
      return;
    }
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
    this.sprite.anims.timeScale = (speed * movement.animFpsPerSpeed) / 8;
    const f: Facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
    this.facing = f;
    this.sprite.setFlipX(f === 'left');
    const who = this.def.sprite;
    this.sprite.play(f === 'down' ? `${who}-walk-down` : f === 'up' ? `${who}-walk-up` : `${who}-walk-side`, true);
    return false;
  }

  stop(): void {
    this.sprite.setVelocity(0, 0);
    this.sprite.anims.timeScale = 1;
    this.face(this.facing === 'up' ? 'up' : this.facing);
    this.idleAnim();
  }

  update(time: number): void {
    const s = this.sprite;
    this.shadow.setPosition(s.x, s.y - 1).setVisible(!this.hidden);
    this.bubble.x = s.x;
    this.bubble.y = s.y - s.height - 6 + Math.round(Math.sin(time / 180));
    if (this.nameTag) {
      const on = time < this.nameUntil && !this.hidden;
      this.nameTag.setVisible(on).setPosition(Math.round(s.x), Math.round(s.y - s.height - (this.bubble.visible ? 15 : 3)));
    }
    this.bubble.setDepth(s.y + 1);
    s.setDepth(s.y);
    if (this.speech) {
      if (time > this.speechUntil || this.hidden) {
        this.speech.destroy();
        this.speech = undefined;
      } else this.positionSpeech();
    }
    if (this.script && !this.talking) {
      this.updateScript(time);
      return;
    }
    if (this.talking) {
      s.setVelocity(0, 0);
      return;
    }
    // gritos ambientales
    if (time > this.nextShout && !this.hidden && SHOUTS[this.def.sprite]) {
      this.nextShout = time + Phaser.Math.Between(9000, 18000);
      if (this.def.sprite === 'oier') this.cheer(Phaser.Utils.Array.GetRandom(SHOUTS.oier));
      else {
        this.shout(Phaser.Utils.Array.GetRandom(SHOUTS[this.def.sprite]));
        // Gilliguayo no calla: el bigote se le mueve
        if (this.def.sprite === 'gilliguayo' && !this.scripted) this.talkAnim();
      }
    }
    const behavior = this.spot.behavior ?? 'static';
    if (behavior === 'wander') this.updateWander(time);
    else if (behavior === 'doorwalk') this.updateDoorwalk(time);
    else if (behavior === 'hop') this.updateHop(time);
  }

  /** Ibonardo: de máquina en máquina, se queda mirando cada una ("esta es la buena"). */
  private updateHop(time: number): void {
    const pts = this.spot.points;
    if (!pts?.length) return;
    if (time < this.waitUntil) return;
    const [tx, ty] = pts[this.hopIdx % pts.length];
    const x = tx * TILE + 8;
    const y = (ty + 1) * TILE - 2;
    if (Math.hypot(this.sprite.x - x, this.sprite.y - y) > 3 && time - this.stuckSince < 4000) {
      this.walkTo(x, y, movement.npc.hop);
      return;
    }
    this.sprite.setVelocity(0, 0);
    this.face('up');
    this.hopIdx = (this.hopIdx + Phaser.Math.Between(1, pts.length - 1)) % pts.length;
    this.waitUntil = time + Phaser.Math.Between(2500, 5000);
    this.stuckSince = this.waitUntil;
    if (Math.random() < 0.5) this.shout(Phaser.Utils.Array.GetRandom(['HOY LA REVIENTO', 'ESTA ES LA BUENA', 'SISTEMA INFALIBLE', '¿ME DEJAS 5?']));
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
    const arrived = this.walkTo(this.target.x, this.target.y, movement.npc.wander);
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
        if (this.walkTo(dx, dy - 6, movement.npc.doorwalk)) {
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
        if (this.walkTo(this.home.x, this.home.y, movement.npc.doorwalk)) {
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
    this.colliders.forEach((c) => c.destroy());
    this.colliders = [];
    this.speech?.destroy();
    this.aura?.remove();
    this.nameTag?.destroy();
    this.sprite.destroy();
    this.shadow.destroy();
    this.bubble.destroy();
  }
}
