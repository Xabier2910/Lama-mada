import type { PixelText } from '../gfx/pixelFont';
import Phaser from 'phaser';
import { store } from '../core/store';
import { bus } from '../core/events';
import { lt } from '../core/i18n';
import { formatChips } from '../core/state';
import { TILE, type RoomId, type GameId } from '../config';
import { ROOMS, SOLID_CHARS, FACE_CHARS, type RoomDef, type DoorDef, type Interaction } from '../world/rooms';
import { isUnlocked, lockMessage } from '../world/locks';
import { Npc, type NpcDef, type NpcSpot, type Facing } from '../world/Npc';
import { Controls } from '../world/controls';
import { T } from '../gfx/tiles';
import { ensureCharAnims } from '../gfx/characters';
import { applyPlayerLook } from '../gfx/avatar';
import { txt, mini, drawPanel } from '../ui/widgets';
import { PAL, COL } from '../gfx/palette';
import { sfx } from '../audio/sfx';
import { playMusic } from '../audio/music';
import { setTouchMode, touch } from '../ui/touch';
import { DIALOGS, COLLECTIBLES, addCollectible, type ActionOutcome } from '../story/storyState';
import { hasNews, pickDialog, type DialogLine } from '../story/dialogEngine';
import npcsJson from '../story/npcs.json';
import { toast } from './UIScene';
import { checkBankruptcy } from '../story/progression';
import { roomBlocked, visitDue, doVisit, debt as betoDebt } from '../story/beto';
import { tpl } from '../story/specialEvents';
import { formatChips as fmtChips } from '../core/state';
import movement from '../data/movement.json';
import { settings } from '../core/settings';
import { findPath, nearestFreeAround, type Tile } from '../world/path';
import { OpeningTutorial, tutorialPending } from './OpeningTutorial';
import { Btn } from '../ui/widgets';
import type { DialogData } from './DialogScene';
import { DayCycle, trackFor } from './lobby/DayCycle';
import { currentSpot, roomOpen, roomHoursMsg } from '../world/schedule';
import { dayEnded } from '../core/clock';
import { Brawls } from './lobby/Brawls';
import { Eggs } from './lobby/Eggs';
import { Banter } from './lobby/Banter';
import { contacts } from '../ai/contacts';

interface Inter {
  x: number;
  y: number;
  w: number;
  h: number;
  run: () => void;
  npc?: Npc;
  hidden?: () => boolean;
  /** No muestra el icono de interactuar (secretos). */
  secret?: boolean;
}

/** Escena de juego para cada juego de casino (se registran en la fase 3/4). */
export const GAME_SCENES: Partial<Record<GameId | 'cashier', string>> = {};

const MOVE = movement;

/** Velocidad del jugador según Ajustes (lenta / normal / rápida). */
function playerSpeed(run: boolean): number {
  const mult = MOVE.speedSetting[settings.moveSpeed] ?? 1;
  return (run ? MOVE.player.run : MOVE.player.walk) * mult;
}

/** Vestíbulo 2D visto desde arriba: salas, NPCs, puertas, objetos y coleccionables. */
export class LobbyScene extends Phaser.Scene {
  room!: RoomDef;
  player!: Phaser.Physics.Arcade.Sprite;
  private playerShadow!: Phaser.GameObjects.Image;
  private facing: Facing = 'down';
  private controls!: Controls;
  npcs: Npc[] = [];
  private inters: Inter[] = [];
  private colLayer!: Phaser.Tilemaps.TilemapLayer;
  visLayer!: Phaser.Tilemaps.TilemapLayer;
  private prompt!: Phaser.GameObjects.Image;
  busy = false;
  private chipsText!: PixelText;
  private dark?: Phaser.GameObjects.RenderTexture;
  private lastPosSave = 0;
  private lastNews = 0;
  offs: (() => void)[] = [];
  private stepT = 0;
  /** Rejilla de tiles sólidos (para tocar y andar). */
  solid: boolean[][] = [];
  private path?: { pts: Tile[]; run: boolean; then?: Inter; lastProgress: number; lastDist: number; goal: Tile; retries: number };
  private lastTap = { t: 0, x: 0, y: 0 };
  private destMark?: Phaser.GameObjects.Image;
  private tutorial?: OpeningTutorial;
  private hudBtns: Record<string, Btn> = {};
  private lastVisitCheck = 0;
  private rebuildAfterDialog = false;
  private day!: DayCycle;
  brawls!: Brawls;
  private eggs!: Eggs;
  private banter!: Banter;

  constructor() {
    super('Lobby');
  }

  create(data: { room?: RoomId; door?: string; wake?: string; lost?: number; passout?: boolean; fight?: boolean } = {}): void {
    const d = store.d;
    // vuelta de una pelea: consecuencias (si te han dejado K.O., despiertas en la entrada)
    const fight = Brawls.prepare(!!data.fight);
    if (fight.room) data = { room: fight.room };
    this.npcs = [];
    this.inters = [];
    this.busy = false;
    this.offs = [];
    const roomId = data.room ?? d.room;
    this.room = ROOMS[roomId];
    d.room = roomId;
    playMusic(trackFor(this.room, d.time.minute));
    setTouchMode('lobby');
    this.controls = new Controls(this);
    applyPlayerLook(this, d.appearance);
    ensureCharAnims(this, 'player');

    this.buildMap();
    this.spawnPlayer(data.door);
    this.spawnNpcs();
    this.spawnCollectibles();
    this.buildHud();
    if (this.room.dark) this.buildDarkness();
    this.day = new DayCycle(this);
    this.brawls = new Brawls(this);
    this.eggs = new Eggs(this, () => this.brawls);
    this.banter = new Banter(this);
    this.offs.push(bus.on('clock', () => (this.brawls.tick(), this.eggs.tick())));

    const W = this.room.map[0].length * TILE;
    const H = this.room.map.length * TILE;
    const cam = this.cameras.main;
    cam.setBounds(Math.min(0, (W - 320) / 2), Math.min(0, (H - 180) / 2), Math.max(W, 320), Math.max(H, 180));
    cam.startFollow(this.player, true, 0.2, 0.2);
    cam.setRoundPixels(true);
    cam.fadeIn(250, 0, 0, 0);

    this.prompt = this.add.image(0, 0, 'icon-e').setDepth(9000).setVisible(false);
    this.path = undefined;
    this.destMark = this.add.image(0, 0, 'icon-dest').setDepth(8999).setVisible(false);
    this.tweens.add({ targets: this.destMark, alpha: 0.3, duration: 250, yoyo: true, repeat: -1 });
    // tocar el suelo para andar hasta ahí (doble toque = correr); tocar un NPC u objeto para ir e interactuar
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onTap(p));
    this.offs.push(bus.on('chips', () => this.refreshHud()));
    this.offs.push(bus.on('beto:cleared', (r: { unblocked: string[] }) => (this.rebuildAfterDialog = r.unblocked.length > 0)));
    this.follow = undefined;
    this.events.once('shutdown', () => {
      this.tutorial?.destroy();
      this.offs.forEach((f) => f());
      this.npcs.forEach((n) => n.destroy());
    });
    this.events.on('resume', () => {
      this.controls.reset();
      this.busy = false;
      this.refreshHud();
      setTouchMode('lobby');
      if (tutorialPending() && !this.tutorial?.active) this.maybeStartTutorial();
      if (dayEnded()) this.time.delayedCall(300, () => this.day.passOut());
    });

    store.requestSave('room');
    const bk = checkBankruptcy(d);
    if (bk !== 'none') {
      if (bk === 'loan') store.setFlag('loan_taken');
      bus.emit('chips', d.chips);
      this.time.delayedCall(500, () => this.openDialog({ id: bk === 'loan' ? 'tito_loan' : 'chapter_restart' }));
    }
    this.tutorial = new OpeningTutorial(this as never);
    this.events.on('open-objectives', () => this.openOverlay('Objectives'));
    if (d.pendingCutscene) {
      const id = d.pendingCutscene;
      this.time.delayedCall(400, () => this.playCutscene(id, () => this.maybeStartTutorial()));
    } else this.time.delayedCall(450, () => this.maybeStartTutorial());
    // días: al despertar, o desmayo pendiente (4:00 en una mesa o al recargar)
    this.brawls.report(fight);
    if (data.wake) this.day.wake(data.wake, data.lost ?? 0);
    else if (data.passout || dayEnded()) this.time.delayedCall(600, () => this.day.passOut());
  }

  get following(): boolean {
    return !!this.follow;
  }

  tutorialActive(): boolean {
    return !!this.tutorial?.active;
  }

  // ------------------------------------------------------------------ mapa

  private isWallish(ch: string | undefined): boolean {
    return ch === undefined || ch === '#' || FACE_CHARS[ch] !== undefined;
  }

  private buildMap(): void {
    const m = this.room.map;
    const H = m.length;
    const W = m[0].length;
    const vis: number[][] = [];
    const col: number[][] = [];
    for (let y = 0; y < H; y++) {
      vis.push([]);
      col.push([]);
      for (let x = 0; x < W; x++) {
        const ch = m[y][x];
        let tile: number = this.room.floor;
        if (ch === '#') tile = this.isWallish(m[y + 1]?.[x]) || y === H - 1 ? T.wallTop : T.wallFace;
        else if (FACE_CHARS[ch] !== undefined) tile = FACE_CHARS[ch];
        else if (ch === '=') tile = T.rug;
        const door = this.room.doors.find((dd) => dd.x === x && dd.y === y);
        let solid = SOLID_CHARS.has(ch);
        if (door) {
          // las salas cerradas por Scooby (el guardaespaldas de Beto) también se bloquean
          const open = isUnlocked(door.lock, store.d) && !roomBlocked(store.d, door.to) && roomOpen(door.to, store.d.time.minute);
          solid = !open;
          if (!open) tile = ch === 'E' ? T.elevatorLocked : ch === 'v' ? T.stairsLocked : T.doorLocked;
        }
        vis[y].push(tile);
        col[y].push(solid ? 1 : 0);
      }
    }
    // huellas de los objetos
    for (const o of this.room.objects.filter((x) => !x.secret))
      for (let j = 0; j < o.h; j++) for (let i = 0; i < o.w; i++) if (col[o.y + j]) col[o.y + j][o.x + i] = 1;

    const vmap = this.make.tilemap({ data: vis, tileWidth: TILE, tileHeight: TILE });
    const vts = vmap.addTilesetImage('tiles', 'tiles', TILE, TILE, 0, 0)!;
    this.visLayer = vmap.createLayer(0, vts, 0, 0)!.setDepth(-10);
    const cmap = this.make.tilemap({ data: col, tileWidth: TILE, tileHeight: TILE });
    const cts = cmap.addTilesetImage('coltiles', 'coltiles', TILE, TILE, 0, 0)!;
    this.colLayer = cmap.createLayer(0, cts, 0, 0)!.setVisible(false);
    this.solid = col.map((r) => r.map((v) => v === 1));
    this.colLayer.setCollision(1);

    // muebles por carácter
    let slotN = 0;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const ch = m[y][x];
        const bx = x * TILE + 8;
        const by = (y + 1) * TILE;
        const place = (key: string, frame?: number) => this.add.image(bx, by, key, frame).setOrigin(0.5, 1).setDepth(by);
        switch (ch) {
          case 'p':
            place('obj-plant');
            break;
          case 'c':
            place('obj-column');
            break;
          case 's':
            place('obj-stool');
            break;
          case 'x':
            place('obj-crate');
            break;
          case 'b':
            this.add.image(bx, by + 2, 'obj-counter').setOrigin(0.5, 1).setDepth(by - 20);
            break;
          case 'S': {
            const key = `obj-slot-${slotN % 3}`;
            const img = this.add.sprite(bx, by, key, 0).setOrigin(0.5, 1).setDepth(by);
            this.time.addEvent({ delay: 400 + (slotN % 5) * 90, loop: true, callback: () => img.setFrame(img.frame.name === '0' ? 1 : 0) });
            const machine = slotN++;
            this.addInter(x * TILE, y * TILE, TILE, TILE, () => this.openGame('slots', String(machine)));
            break;
          }
          case 'V': {
            const img = this.add.sprite(bx, by, 'obj-vp', 0).setOrigin(0.5, 1).setDepth(by);
            this.time.addEvent({ delay: 700, loop: true, callback: () => img.setFrame(img.frame.name === '0' ? 1 : 0) });
            this.addInter(x * TILE, y * TILE, TILE, TILE, () => this.openGame('videopoker'));
            break;
          }
        }
      }
    // objetos de la sala
    for (const o of this.room.objects) {
      const bx = o.x * TILE + (o.w * TILE) / 2;
      const by = (o.y + o.h) * TILE;
      if (o.tex) {
        if (o.animated) {
          const sp = this.add.sprite(bx, by, o.tex, 0).setOrigin(0.5, 1).setDepth(by);
          this.time.addEvent({ delay: 500, loop: true, callback: () => sp.setFrame(sp.frame.name === '0' ? 1 : 0) });
        } else this.add.image(bx, by, o.tex).setOrigin(0.5, 1).setDepth(by);
      }
      if (o.interact) {
        const it = o.interact;
        this.addInter(o.x * TILE, o.y * TILE, o.w * TILE, o.h * TILE, () => this.runInteraction(it), { secret: o.secret });
      }
    }
    // puertas cerradas (mensaje)
    for (const door of this.room.doors) {
      const blocked = roomBlocked(store.d, door.to);
      const closed = !roomOpen(door.to, store.d.time.minute);
      if (isUnlocked(door.lock, store.d) && !blocked && !closed) continue;
      if (blocked) {
        // Scooby vigila la puerta
        const top = door.y <= 1;
        const gy = (top ? door.y + 2 : door.y) * TILE - 2;
        this.add.image(door.x * TILE + 8, gy, 'char-scooby', top ? 0 : 3).setOrigin(0.5, 1).setDepth(gy);
      }
      this.addInter(door.x * TILE, door.y * TILE, TILE, TILE, () => {
        sfx('error');
        if (blocked) this.openDialog({ id: 'scooby_block' });
        else if (closed && isUnlocked(door.lock, store.d)) toast(roomHoursMsg(door.to), PAL.orange);
        else if (door.lock === 'vip' && store.d.chapter >= 5) this.talkTo('doorman');
        else toast(lockMessage(door.lock!), PAL.orange);
      });
    }
  }

  private addInter(x: number, y: number, w: number, h: number, run: () => void, extra: Partial<Inter> = {}): Inter {
    const it: Inter = { x, y, w, h, run, ...extra };
    this.inters.push(it);
    return it;
  }

  // ------------------------------------------------------------------ jugador

  private spawnPlayer(doorId?: string): void {
    const d = store.d;
    let px: number;
    let py: number;
    const door = doorId ? this.room.doors.find((x) => x.id === doorId) : undefined;
    if (door) {
      const top = door.y <= 1;
      px = door.x * TILE + 8;
      py = (top ? door.y + 2 : door.y) * TILE - 2;
      this.facing = top ? 'down' : 'up';
    } else if (d.pos.x >= 0 && d.pos.y >= 0) {
      px = d.pos.x;
      py = d.pos.y;
    } else {
      px = this.room.spawn.x * TILE + 8;
      py = (this.room.spawn.y + 1) * TILE - 2;
    }
    this.playerShadow = this.add.image(px, py, 'shadow').setAlpha(0.35);
    this.player = this.physics.add.sprite(px, py, 'char-player', 0).setOrigin(0.5, 1);
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    body.setSize(10, 6).setOffset(3, this.player.height - 6);
    this.physics.add.collider(this.player, this.colLayer);
    this.setFacingFrame();
  }

  private setFacingFrame(): void {
    const f = this.facing;
    this.player.anims.stop();
    this.player.setFrame(f === 'down' ? 0 : f === 'up' ? 3 : 6);
    this.player.setFlipX(f === 'left');
  }

  // ------------------------------------------------------------------ NPCs

  private spawnNpcs(): void {
    const defs = (npcsJson as { npcs: NpcDef[] }).npcs;
    for (const def of defs) {
      // dónde está a esta hora (npcs.json + horarios de src/data/schedules.json)
      const spot = currentSpot(def, store.d);
      if (!spot || spot.room !== this.room.id) continue;
      this.spawnNpc(def, spot);
    }
  }

  removeNpc(npc: Npc): void {
    npc.hidden = true;
    this.npcs = this.npcs.filter((n) => n !== npc);
    this.inters = this.inters.filter((i) => i.npc !== npc);
    npc.destroy();
  }

  spawnNpc(def: NpcDef, spot: NpcSpot): Npc {
    {
      const npc = new Npc(this, def, spot);
      this.npcs.push(npc);
      npc.colliders.push(this.physics.add.collider(this.player, npc.sprite), this.physics.add.collider(npc.sprite, this.colLayer));
      const r = this.addInter(0, 0, 16, 16, () => this.talkTo(def.id, npc), { npc, hidden: () => npc.hidden });
      // la caja de interacción sigue al NPC
      const iw = Math.max(18, npc.sprite.width - 4);
      Object.defineProperty(r, 'x', { get: () => npc.sprite.x - iw / 2 });
      Object.defineProperty(r, 'y', { get: () => npc.sprite.y - Math.min(npc.sprite.height, 24) });
      Object.defineProperty(r, 'h', { get: () => Math.min(npc.sprite.height, 24) + 2 });
      r.w = iw;
      return npc;
    }
  }

  npc(id: string): Npc | undefined {
    return this.npcs.find((n) => n.id === id);
  }

  // ------------------------------------------------------------------ coleccionables

  private spawnCollectibles(): void {
    if (!this.anims.exists('sparkle')) {
      this.anims.create({
        key: 'sparkle',
        frames: [0, 1, 2, 3, 2, 1].map((f) => ({ key: 'obj-sparkle', frame: f })),
        frameRate: 8,
        repeat: -1,
        repeatDelay: 600,
      });
    }
    const d = store.d;
    if (d.mode !== 'story') return;
    for (const c of COLLECTIBLES) {
      if (!c.at || c.at.room !== this.room.id || d.collectibles.includes(c.id)) continue;
      const x = c.at.x * TILE + 8;
      const y = c.at.y * TILE + (c.at.high ? -2 : 10);
      // los recortes en el suelo se ven como un periódico tirado (con un brillito de vez en cuando para encontrarlo)
      const paper = c.kind === 'clipping' && !c.at.high;
      const sp: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image = paper
        ? this.add.image(x, y - 2, 'obj-newspaper').setDepth(y - 6).setAngle(-8)
        : this.add.sprite(x, y, 'obj-sparkle').play('sparkle').setDepth(c.at.high ? 8000 : y);
      if (paper) {
        // se mueve un poco, como si le diera la corriente del aire acondicionado
        this.tweens.add({ targets: sp, angle: -4, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        const glint = this.add.sprite(x + 5, y - 3, 'obj-sparkle').setScale(0.6).setDepth(y - 5).setAlpha(0);
        glint.play('sparkle');
        this.tweens.add({ targets: glint, alpha: 0.8, duration: 300, yoyo: true, repeat: -1, repeatDelay: 2600 });
        sp.once('destroy', () => glint.destroy());
      }
      const it = this.addInter(c.at.x * TILE, c.at.y * TILE + (c.at.high ? 16 : 0), TILE, TILE, () => {
        if (c.at!.high) {
          store.setFlag(`high_seen:${c.id}`);
          this.openDialog({ id: 'high_item' });
          return;
        }
        sp.destroy();
        this.inters = this.inters.filter((i) => i !== it);
        addCollectible(c.id);
        const lines: DialogLine[] = [
          { s: 'narrator', t: `Has encontrado: ${c.title}` },
          { s: 'narrator', t: c.text },
        ];
        // los recortes de periódico se ven en grande para leerlos enteros
        if ((c as { paper?: unknown }).paper) {
          this.busy = true;
          this.cancelPath();
          this.player.setVelocity(0, 0);
          this.scene.pause();
          this.scene.launch('Clipping', { id: c.id, from: 'Lobby', onClose: () => this.openDialog({ lines: lines.slice(0, 1) }) });
          return;
        }
        this.openDialog({ lines });
      });
    }
  }

  // ------------------------------------------------------------------ HUD

  private buildHud(): void {
    const g = this.add.graphics().setScrollFactor(0).setDepth(10000);
    drawPanel(g, 2, 2, 86, 14, 'dark');
    this.add.image(10, 9, 'icon-chip').setScrollFactor(0).setDepth(10001);
    this.chipsText = txt(this, 18, 5, '', { color: PAL.gold }).setScrollFactor(0).setDepth(10001);
    const name = lt(this.room.name);
    const d = store.d;
    const label = d.mode === 'story' ? (d.chapter <= 5 ? `CAP.${d.chapter}` : 'FIN') : 'LIBRE';
    const nt = mini(this, 318, 4, name.toUpperCase(), 'cyan').setOrigin(1, 0).setScrollFactor(0).setDepth(10001);
    mini(this, 318, 11, label, 'pink').setOrigin(1, 0).setScrollFactor(0).setDepth(10001);
    const g2 = this.add.graphics().setScrollFactor(0).setDepth(10000);
    drawPanel(g2, 318 - nt.width - 6, 1, nt.width + 8, 17, 'dark');
    // botones de pantalla: objetivos, ayuda, inventario y menú
    const hb = (id: string, icon: string, y: number, fn: () => void) => {
      const b = new Btn(this, 298, y, '', fn, { w: 20, h: 17 });
      b.add(this.add.image(10, 9, icon));
      b.setScrollFactor(0).setDepth(10002);
      this.hudBtns[id] = b;
    };
    this.hudBtns = {};
    hb('objectives', 'hud-objectives', 21, () => !this.busy && this.openOverlay('Objectives'));
    hb('help', 'hud-help', 40, () => !this.busy && this.openOverlay('Menu', { tab: 'help' }));
    hb('inventory', 'hud-inventory', 59, () => !this.busy && this.openOverlay('Inventory'));
    hb('menu', 'hud-menu', 78, () => !this.busy && this.openOverlay('Menu'));
    hb('pager', 'hud-pager', 97, () => !this.busy && this.openOverlay('Pager'));
    if (!store.flag('hint_controls') && !tutorialPending()) {
      const hint = txt(this, 150, 168, touch.enabled ? 'Toca el suelo para andar' : 'Toca o usa WASD · E: hablar', {
        origin: [0.5, 0],
        color: PAL.white,
      })
        .setScrollFactor(0)
        .setDepth(10001)
        .setScale(1);
      this.time.delayedCall(7000, () => this.tweens.add({ targets: hint, alpha: 0, duration: 800, onComplete: () => hint.destroy() }));
      store.setFlag('hint_controls');
    }
    this.refreshHud();
  }

  private refreshHud(): void {
    this.chipsText?.setText(formatChips(store.chips));
  }

  private buildDarkness(): void {
    this.dark = this.add.renderTexture(0, 0, 320, 180).setOrigin(0).setScrollFactor(0).setDepth(9500);
  }

  // ------------------------------------------------------------------ bucle

  update(time: number, delta: number): void {
    if (!this.player) return;
    this.npcs.forEach((n) => n.update(time));
    this.day.update(time, delta);
    this.eggs.update(time);
    this.banter.update(time);
    this.player.setDepth(this.player.y);
    this.playerShadow.setPosition(this.player.x, this.player.y - 1).setDepth(this.player.y - 1);

    if (this.dark) {
      const cam = this.cameras.main;
      this.dark.clear();
      this.dark.fill(COL.black, 0.82);
      this.dark.erase('light', Math.round(this.player.x - cam.scrollX - 56), Math.round(this.player.y - 8 - cam.scrollY - 56));
    }

    if (time - this.lastNews > 500) {
      this.lastNews = time;
      for (const n of this.npcs) n.setNews(hasNews(DIALOGS, n.id, store.d));
    }

    if (this.follow) this.updateFollow(time);
    this.tutorial?.update(time);
    if (time - this.lastVisitCheck > 2000) {
      this.lastVisitCheck = time;
      if (!this.busy && !this.follow && !this.tutorial?.active && this.room.id !== 'bar' && visitDue(store.d)) this.betoVisit();
    }

    if (this.busy) {
      this.player.setVelocity(0, 0);
      this.prompt.setVisible(false);
      return;
    }

    let v = this.controls.vector();
    let run = this.controls.running(MOVE.joystickRunThreshold);
    if (v.x || v.y) {
      this.cancelPath();
    } else if (this.path) {
      const step = this.followPath(time);
      v = step.v;
      run = step.run;
    }
    const speed = playerSpeed(run);
    this.player.setVelocity(v.x * speed, v.y * speed);
    if (v.x || v.y) {
      if (Math.abs(v.x) > Math.abs(v.y)) this.facing = v.x > 0 ? 'right' : 'left';
      else this.facing = v.y > 0 ? 'down' : 'up';
      const anim = this.facing === 'down' ? 'player-walk-down' : this.facing === 'up' ? 'player-walk-up' : 'player-walk-side';
      this.player.play(anim, true);
      // la animación de pasos va acorde con la velocidad (sin patinar)
      this.player.anims.timeScale = (speed * MOVE.animFpsPerSpeed) / 8;
      this.player.setFlipX(this.facing === 'left');
      this.stepT += delta;
      if (this.stepT > 18000 / speed) {
        this.stepT = 0;
        sfx('step');
      }
    } else if (this.player.anims.isPlaying) this.setFacingFrame();

    // puertas
    const tx = Math.floor(this.player.x / TILE);
    const ty = Math.floor((this.player.y - 3) / TILE);
    const door = this.room.doors.find((dd) => dd.x === tx && dd.y === ty);
    if (door && isUnlocked(door.lock, store.d) && !roomBlocked(store.d, door.to) && roomOpen(door.to, store.d.time.minute)) {
      this.changeRoom(door);
      return;
    }

    // objetivo de interacción
    const target = this.findTarget();
    // nombre sobre la cabeza del NPC que tienes delante
    target?.npc?.showName(200);
    if (target && !target.secret) {
      this.prompt.setVisible(true);
      const top = target.npc ? target.npc.sprite.y - target.npc.sprite.height - 16 : target.y - 8;
      this.prompt.setPosition(Math.round(target.x + target.w / 2), Math.round(top + Math.sin(time / 150)));
    } else this.prompt.setVisible(false);

    if (this.controls.interact() && target) {
      target.run();
    }
    if (this.controls.objectives()) this.openOverlay('Objectives');
    if (this.controls.journal()) this.openOverlay('Menu', { tab: 'journal' });
    if (this.controls.menu()) this.openOverlay('Menu');
    if (this.controls.inventory()) this.openOverlay('Inventory');

    if (time - this.lastPosSave > 500) {
      this.lastPosSave = time;
      store.d.pos = { x: Math.round(this.player.x), y: Math.round(this.player.y) };
    }
  }

  // ------------------------------------------------------------------ tocar para andar

  private playerTile(): Tile {
    return { x: Math.floor(this.player.x / TILE), y: Math.floor((this.player.y - 3) / TILE) };
  }

  private onTap(p: Phaser.Input.Pointer): void {
    if (this.busy || this.scene.isActive('Dialog') || p.getDistance() > 12) return;
    if (this.tutorial?.consumeTap()) return;
    const wx = p.worldX;
    const wy = p.worldY;
    const now = this.time.now;
    const dbl = now - this.lastTap.t < MOVE.doubleTapMs && Math.hypot(wx - this.lastTap.x, wy - this.lastTap.y) < MOVE.doubleTapRadius;
    this.lastTap = { t: now, x: wx, y: wy };
    const from = this.playerTile();
    // ¿has tocado un NPC u objeto?
    const hit = this.inters.find((it) => !it.hidden?.() && wx >= it.x - 4 && wx <= it.x + it.w + 4 && wy >= it.y - 10 && wy <= it.y + it.h + 4);
    let goal: Tile | null;
    if (hit) {
      const rect = { x: Math.floor(hit.x / TILE), y: Math.floor(hit.y / TILE), w: Math.max(1, Math.round(hit.w / TILE)), h: Math.max(1, Math.round(hit.h / TILE)) };
      if (hit.npc) {
        hit.npc.showName(3000);
        rect.x = Math.floor(hit.npc.sprite.x / TILE);
        rect.y = Math.floor((hit.npc.sprite.y - 3) / TILE);
        rect.w = 1;
        rect.h = 1;
      }
      // si ya estás al lado, interactúa directamente
      if (this.findTarget() === hit) {
        this.cancelPath();
        hit.run();
        return;
      }
      goal = nearestFreeAround(this.solid, rect, from);
    } else {
      goal = { x: Math.floor(wx / TILE), y: Math.floor(wy / TILE) };
      if (this.solid[goal.y]?.[goal.x] !== false) goal = nearestFreeAround(this.solid, { ...goal, w: 1, h: 1 }, from);
    }
    if (!goal) return;
    const pts = findPath(this.solid, from, goal);
    if (!pts) return;
    if (!pts.length && hit) {
      this.faceTowards(hit.x + hit.w / 2, hit.y + hit.h / 2);
      hit.run();
      return;
    }
    // el primer paso: centrarse en la casilla actual si hace falta
    this.path = { pts, run: dbl, then: hit, lastProgress: this.time.now, lastDist: Infinity, goal, retries: 0 };
    this.destMark?.setPosition(goal.x * TILE + 8, goal.y * TILE + 8).setVisible(!hit);
    this.events.emit('tap-move', goal);
  }

  /** Ruta nueva hasta `goal` tratando como obstáculo las casillas ocupadas por NPCs. */
  private repath(goal: Tile): Tile[] | null {
    const grid = this.solid.map((r) => [...r]);
    for (const n of this.npcs) {
      if (n.hidden) continue;
      const nx = Math.floor(n.sprite.x / TILE);
      const ny = Math.floor((n.sprite.y - 3) / TILE);
      if (grid[ny]?.[nx] !== undefined && !(nx === goal.x && ny === goal.y)) grid[ny][nx] = true;
    }
    return findPath(grid, this.playerTile(), goal);
  }

  cancelPath(): void {
    this.path = undefined;
    this.destMark?.setVisible(false);
  }

  private faceTowards(x: number, y: number): void {
    const dx = x - this.player.x;
    const dy = y - (this.player.y - 6);
    this.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
    this.setFacingFrame();
  }

  /** Avanza por el camino marcado; devuelve la dirección a seguir. */
  private followPath(time: number): { v: { x: number; y: number }; run: boolean } {
    const path = this.path!;
    const t = path.pts[0];
    if (!t) {
      const then = path.then;
      this.cancelPath();
      if (then) {
        this.faceTowards(then.x + then.w / 2, then.y + then.h / 2);
        then.run();
      }
      return { v: { x: 0, y: 0 }, run: false };
    }
    const tx = t.x * TILE + 8;
    const ty = t.y * TILE + 12;
    const dx = tx - this.player.x;
    const dy = ty - this.player.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 2) {
      path.pts.shift();
      path.lastProgress = time;
      path.lastDist = Infinity;
      return this.followPath(time);
    }
    if (dist < path.lastDist - 0.5) {
      path.lastDist = dist;
      path.lastProgress = time;
    } else if (time - path.lastProgress > 600) {
      // atascado (un NPC en medio): se busca otra ruta esquivando a los NPCs
      const pts = path.retries < 3 ? this.repath(path.goal) : null;
      if (!pts) {
        this.cancelPath();
        return { v: { x: 0, y: 0 }, run: false };
      }
      path.pts = pts;
      path.retries++;
      path.lastProgress = time;
      path.lastDist = Infinity;
      return this.followPath(time);
    }
    return { v: { x: dx / dist, y: dy / dist }, run: path.run };
  }

  private findTarget(): Inter | null {
    const fx = this.facing === 'left' ? -1 : this.facing === 'right' ? 1 : 0;
    const fy = this.facing === 'up' ? -1 : this.facing === 'down' ? 1 : 0;
    const rx = this.player.x + fx * 10;
    const ry = this.player.y - 4 + fy * 10;
    let best: Inter | null = null;
    let bestD = 9;
    for (const it of this.inters) {
      if (it.hidden?.()) continue;
      const cx = Phaser.Math.Clamp(rx, it.x, it.x + it.w);
      const cy = Phaser.Math.Clamp(ry, it.y, it.y + it.h);
      const dist = Math.hypot(rx - cx, ry - cy);
      if (dist < bestD) {
        bestD = dist;
        best = it;
      }
    }
    return best;
  }

  // ------------------------------------------------------------------ acciones

  private changeRoom(door: DoorDef): void {
    if (this.busy) return;
    this.cancelPath();
    this.busy = true;
    sfx('door');
    this.player.setVelocity(0, 0);
    const d = store.d;
    d.room = door.to;
    d.pos = { x: -1, y: -1 };
    this.cameras.main.fadeOut(200, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      store.requestSave('room');
      this.scene.restart({ room: door.to, door: door.toDoor });
    });
  }

  openDialog(data: DialogData, after?: (out: ActionOutcome) => void): void {
    this.cancelPath();
    this.busy = true;
    this.prompt.setVisible(false);
    this.scene.launch('Dialog', {
      ...data,
      onEnd: (out: ActionOutcome) => {
        this.controls.reset();
        this.busy = false;
        if (this.rebuildAfterDialog) {
          this.rebuildAfterDialog = false;
          store.d.pos = { x: Math.round(this.player.x), y: Math.round(this.player.y) };
          this.time.delayedCall(50, () => this.scene.restart({ room: this.room.id }));
        }
        this.npcs.forEach((n) => (n.talking = false));
        this.day.talkingWith = undefined;
        this.refreshHud();
        this.handleOutcome(out);
        after?.(out);
      },
    } satisfies DialogData);
  }

  talkTo(id: string, npc?: Npc): void {
    if (this.tutorial?.handleTalk(id)) return;
    if (id === 'cashier' && this.tutorial?.active && this.tutorial.step?.id === 'cashier') {
      this.openGame('cashier');
      return;
    }
    const n = npc ?? this.npc(id);
    const dialog = pickDialog(DIALOGS, id, store.d);
    if (!dialog) return;
    // a Daniel, a veces, se le sale el hombro justo cuando vas a hablarle
    if (this.eggs.beforeTalk(id, n, () => this.talkNow(id, n, dialog))) return;
    // a veces te cuentan algo de los otros (y puedes meter cizaña o calmar)
    if (this.banter.beforeTalk(id, () => this.talkNow(id, n, dialog))) return;
    this.talkNow(id, n, dialog);
  }

  private talkNow(id: string, n: Npc | undefined, dialog: string): void {
    this.day.prepareTalk(id);
    if (n) {
      n.talking = true;
      n.sprite.setVelocity(0, 0);
      n.faceTowards(this.player.x, this.player.y);
      n.talkAnim();
      n.showName(3000);
      const dx = n.sprite.x - this.player.x;
      const dy = n.sprite.y - this.player.y;
      this.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
      this.setFacingFrame();
    }
    sfx('blip');
    // "Hablar libremente" con IA (si está activado y es uno de los contactos del busca)
    const chatWith = settings.aiChat && store.d.mode !== undefined && contacts(store.d).includes(id) && !this.tutorial?.active ? id : undefined;
    this.openDialog({ id: dialog, chatWith });
  }

  private runInteraction(it: Interaction): void {
    switch (it.type) {
      case 'game':
        if (it.variant === 'tutorial') {
          const guided = !!this.tutorial?.active && this.tutorial.step?.id === 'slot';
          this.openGame('slots', 'tutorial', { guided });
          break;
        }
        // la mesa grande de la planta VIP es la del torneo de Txomin; el resto de mesas de Hold'em son normales, contra bots
        if (it.game === 'holdem' && it.variant === 'tournament' && store.d.mode === 'story' && store.d.chapter <= 5) {
          this.talkTo('txomin');
          break;
        }
        this.openGame(it.game, it.variant === 'tournament' ? undefined : it.variant);
        break;
      case 'cashier':
        this.talkTo('cashier');
        break;
      case 'arcade':
        this.openGame('arcade');
        break;
      case 'inspect':
        this.inspect(it.id);
        break;
    }
  }

  /** Objetos inspeccionables: el diálogo depende del estado de la historia. */
  private inspect(id: string): void {
    const d = store.d;
    const q = (k: string) => d.quests[k];
    let dialog = `${id}_inspect`;
    switch (id) {
      case 'trash':
        dialog = q('marked_cards') === 'active' && store.counter('bj_hands') >= 3 && !store.flag('found_marked_deck') ? 'trash_found' : 'trash_nothing';
        break;
      case 'cloakroom':
        dialog = q('jacket') === 'active' && !store.flag('has_jacket') ? 'cloakroom_jacket' : 'cloakroom_inspect';
        break;
      case 'fusebox':
        if (store.flag('cursed_fixed')) dialog = 'fusebox_done';
        else if (!d.collectibles.includes('c09')) dialog = 'fusebox_locked';
        else if (store.counter('cursed_spins') < 10) dialog = 'fusebox_spins';
        else dialog = 'fusebox_open';
        break;
      case 'lucy':
        dialog = 'lucy_inspect';
        break;
      case 'piano':
        // la caja de puros de Txomin, si Beto te ha hablado de ella
        if (store.flag('beto_wants_cigars') && !store.flag('has_cigars') && !store.flag('ibo_debt_paid')) dialog = 'piano_cigars';
        break;
      case 'mirror':
        store.d.pos = { x: Math.round(this.player.x), y: Math.round(this.player.y) };
        store.requestSave('mirror');
        this.scene.start('Creator', { mode: 'mirror', room: this.room.id });
        return;
      case 'glitch':
        sfx('alarm');
        this.cameras.main.shake(120, 0.004);
        this.openOverlay('Glitch');
        return;
      case 'reservado':
        // el reservado de Beto solo funciona de 22:00 a 4:00
        if (this.npc('beto')) return this.talkTo('beto');
        dialog = 'beto_closed';
        break;
      case 'exit':
        if (q('rescue') === 'active' && store.flag('ibo_debt_paid') && !store.flag('ibo_fresh_air')) dialog = 'ibo_fresh_air';
        break;
    }
    if (DIALOGS.dialogs[dialog]) this.openDialog({ id: dialog });
  }

  openGame(game: string, variant?: string, extra: Record<string, unknown> = {}): void {
    const key = GAME_SCENES[game as GameId];
    if (!key || !this.scene.get(key)) {
      toast('Próximamente...', PAL.cyan);
      return;
    }
    store.d.pos = { x: Math.round(this.player.x), y: Math.round(this.player.y) };
    store.requestSave('game');
    this.busy = true;
    sfx('select');
    this.cameras.main.fadeOut(180, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start(key, { variant, room: this.room.id, ...extra }));
  }

  private openOverlay(key: string, data: Record<string, unknown> = {}): void {
    this.busy = true;
    this.player.setVelocity(0, 0);
    this.scene.pause();
    this.scene.launch(key, { ...data, from: 'Lobby' });
  }

  private handleOutcome(out: ActionOutcome): void {
    for (const o of out.opens) {
      if (o.what === 'game' && o.id) this.openGame(o.id);
      else if (o.what === 'minigame' && o.id) this.openGame(o.id);
      else if (o.what === 'cashier') this.openGame('cashier');
    }
    for (const ev of out.events) {
      bus.emit('story:event', ev, this);
      if (this.brawls.handleEvent(ev, out) || this.eggs.handleEvent(ev)) continue;
      if (ev.startsWith('free_talk:')) {
        const who = ev.slice('free_talk:'.length);
        this.time.delayedCall(60, () => this.openOverlay('Chat', { id: who, inPerson: true }));
        continue;
      }
      switch (ev) {
        case 'oier_cheer':
          this.npc('oier')?.cheer('¡¡EL LEGENDARIOOO!!');
          break;
        case 'tournament':
          this.openGame('holdem', undefined, { mode: 'tournament', stage: store.flag('tournament_stage1') ? 2 : 1 });
          break;
        case 'vip_open':
          sfx('unlock');
          toast('¡El ascensor VIP está abierto!', PAL.gold);
          store.d.pos = { x: Math.round(this.player.x), y: Math.round(this.player.y) };
          this.time.delayedCall(300, () => this.scene.restart({ room: this.room.id }));
          break;
        case 'follow_start':
          this.startFollow();
          break;
        case 'sleep':
          this.day.sleep();
          break;
      }
    }
  }

  /**
   * Beto y Scooby, su guardaespaldas, vienen a cobrar: entran por una puerta, se acercan despacio,
   * se quedan un objeto o cierran una sala, y se van. Sin violencia: son negocios.
   */
  private betoVisit(): void {
    const d = store.d;
    this.busy = true;
    this.cancelPath();
    this.player.setVelocity(0, 0);
    const door = this.room.doors[0];
    const sx = door.x * TILE + 8;
    const sy = (door.y <= 1 ? door.y + 2 : door.y) * TILE - 2;
    ensureCharAnims(this, 'beto');
    ensureCharAnims(this, 'scooby');
    const beto = this.add.sprite(sx, sy, 'char-beto', 0).setOrigin(0.5, 1);
    const scooby = this.add.sprite(sx, sy, 'char-scooby', 0).setOrigin(0.5, 1);
    const tx = this.player.x + (this.player.x > sx ? -30 : 30);
    const ty = this.player.y;
    const slow = movement.npc.wander * 0.8; // Beto anda despacio
    const walk = (s: Phaser.GameObjects.Sprite, who: string, toX: number, toY: number, delay: number, done?: () => void) => {
      const dx = toX - s.x;
      const dy = toY - s.y;
      s.play(Math.abs(dx) > Math.abs(dy) ? `${who}-walk-side` : dy > 0 ? `${who}-walk-down` : `${who}-walk-up`);
      s.setFlipX(dx < 0 && Math.abs(dx) > Math.abs(dy));
      s.anims.timeScale = 0.6;
      this.tweens.add({
        targets: s,
        x: toX,
        y: toY,
        delay,
        duration: (Math.hypot(dx, dy) / slow) * 1000,
        onUpdate: () => s.setDepth(s.y),
        onComplete: () => {
          s.anims.stop();
          s.setFrame(0);
          done?.();
        },
      });
    };
    sfx('door');
    walk(scooby, 'scooby', tx + (tx < this.player.x ? -16 : 16), ty - 4, 900);
    walk(beto, 'beto', tx, ty, 0, () => {
      beto.play('beto-special');
      const leave = (after?: () => void) => {
        this.busy = true;
        walk(beto, 'beto', sx, sy, 0, () => beto.destroy());
        walk(scooby, 'scooby', sx, sy, 200, () => {
          scooby.destroy();
          this.busy = false;
          after?.();
        });
      };
      // Scooby viene a cobrar: pelear, pagar o rendirse
      this.openDialog({ lines: tpl('beto_visit_fight', { debt: fmtChips(betoDebt(d)) }) }, () =>
        this.openDialog({ id: 'beto_visit_choose' }, (out) => {
          if (out.events.includes('fight_scooby')) return this.brawls.scoobyFight();
          if (out.events.includes('beto_surrender')) {
            // te rindes: se lleva un objeto o te cierra una sala
            const unlocked = ['slots', 'tables', 'basement'].filter((r) => r === 'slots' || isUnlocked(r as never, d));
            const v = doVisit(d, this.room.id, unlocked);
            const ITEM: Record<string, string> = {
              has_ibo_glasses: 'las gafas de flipado',
              has_console: 'la Game Pocket de Daniel',
              has_sandwich: 'el bocadillo legendario',
              has_jacket: 'la chaqueta de Lukeng',
              has_cigars: 'la caja de puros del 82',
              has_letter: 'tu carta sin remite',
            };
            const ROOM: Record<string, string> = { slots: 'el salón de tragaperras', tables: 'las mesas', basement: 'el sótano' };
            const tk = { debt: fmtChips(betoDebt(d)), item: v.kind === 'seize' ? ITEM[v.item] ?? v.item : '', room: v.kind === 'block' ? ROOM[v.room] : '' };
            const id = v.kind === 'seize' ? 'beto_visit_seize' : v.kind === 'block' ? 'beto_visit_block' : 'beto_visit_warn';
            store.requestSave('beto-visit');
            this.openDialog({ lines: tpl(id, tk).slice(1) }, () =>
              leave(() => {
                if (v.kind === 'block') {
                  store.d.pos = { x: Math.round(this.player.x), y: Math.round(this.player.y) };
                  this.scene.restart({ room: this.room.id });
                }
              }),
            );
            return;
          }
          // ha pagado: si lo ha saldado todo se van; si no, Scooby
          if (betoDebt(d) === 0) return leave();
          this.openDialog({ id: 'beto_visit_short' }, () => this.brawls.scoobyFight());
        }),
      );
    });
  }

  private maybeStartTutorial(): void {
    if (tutorialPending() && !this.tutorial?.active && !this.busy) this.tutorial?.start();
  }

  // ---- lo que necesita el tutorial inicial ----
  roomId(): string {
    return this.room.id;
  }
  playerPos(): { x: number; y: number } {
    return { x: this.player.x, y: this.player.y };
  }
  npcPos(id: string): { x: number; y: number } | null {
    const n = this.npc(id);
    return n ? { x: n.sprite.x, y: n.sprite.y - n.sprite.height + 18 } : null;
  }
  objPos(id: string): { x: number; y: number } | null {
    const o = this.room.objects.find((x) => x.id === id);
    return o ? { x: o.x * TILE + (o.w * TILE) / 2, y: o.y * TILE - 12 } : null;
  }
  hudPos(id: string): { x: number; y: number } | null {
    if (id === 'floppy') return { x: 310, y: 162 };
    const b = this.hudBtns[id];
    return b ? { x: b.x + b.bw / 2, y: b.y } : null;
  }
  addLetter(onPick: () => void): void {
    if (store.flag('has_letter')) return onPick();
    const x = 8 * TILE + 8;
    const y = 9 * TILE + 10;
    const img = this.add.image(x, y, 'icon-letter').setDepth(y);
    this.tweens.add({ targets: img, y: y - 2, duration: 500, yoyo: true, repeat: -1 });
    const it = this.addInter(8 * TILE, 9 * TILE, TILE, TILE, () => {
      img.destroy();
      this.inters = this.inters.filter((i) => i !== it);
      onPick();
    });
  }

  private playCutscene(id: string, then?: () => void): void {
    const d = store.d;
    d.pendingCutscene = null;
    store.requestSave('cutscene');
    if (!DIALOGS.dialogs[id]) return then?.();
    this.openDialog({ id, pauseClock: true }, () => {
      then?.();
      if (!/^ch\d_end$/.test(id)) return;
      // efecto de puerta que se abre en la sala actual (si está aquí)
      sfx('unlock');
      this.cameras.main.flash(300, 255, 210, 74);
      const door = this.room.doors.find((dd) => dd.lock);
      if (door) {
        const fx = this.add.rectangle(door.x * TILE + 8, door.y * TILE + 8, 16, 16, COL.gold, 0.6).setDepth(9000);
        this.tweens.add({ targets: fx, alpha: 0, scale: 2, duration: 600, repeat: 2, onComplete: () => fx.destroy() });
      }
    });
  }

  // ------------------------------------------------------------------ misión: seguir a la turista

  private follow?: {
    npc: Npc;
    path: { x: number; y: number }[];
    idx: number;
    looking: boolean;
    lookUntil: number;
    nextLook: number;
    hud: PixelText;
    eye: Phaser.GameObjects.Image;
  };

  private startFollow(): void {
    const npc = this.npc('detective');
    if (this.room.id !== 'bar' || !npc) {
      toast('La turista está en el bar (de 18:00 a 4:00).', PAL.cyan);
      return;
    }
    const P = (x: number, y: number) => ({ x: x * TILE + 8, y: (y + 1) * TILE - 2 });
    npc.resetHome();
    npc.spot = { ...npc.spot, behavior: 'static' };
    this.openDialog({ id: 'follow_start_info' }, () => {
      const hud = txt(this, 160, 22, '', { origin: [0.5, 0], color: PAL.gold }).setScrollFactor(0).setDepth(10002);
      const eye = this.add.image(0, 0, 'bubble-quest').setDepth(9001).setVisible(false);
      this.follow = {
        npc,
        path: [P(20, 6), P(19, 9), P(12, 10), P(11, 6), P(12, 3), P(19, 3), P(23, 2)],
        idx: 0,
        looking: false,
        lookUntil: 0,
        nextLook: this.time.now + 3500,
        hud,
        eye,
      };
    });
  }

  private updateFollow(time: number): void {
    const f = this.follow;
    if (!f || this.busy) return;
    const s = f.npc.sprite;
    const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, s.x, s.y);
    const moving = this.player.body!.velocity.length() > 1;
    if (f.looking) {
      s.setVelocity(0, 0);
      f.npc.faceTowards(this.player.x, this.player.y);
      f.eye.setVisible(true).setPosition(s.x, s.y - 30);
      if ((moving && dist < 96) || dist < 56) return this.endFollow('cruz_follow_caught');
      if (time > f.lookUntil) {
        f.looking = false;
        f.eye.setVisible(false);
        f.nextLook = time + Phaser.Math.Between(3000, 5500);
      }
    } else {
      const t = f.path[f.idx];
      if (f.npc.walkTo(t.x, t.y, movement.npc.follow)) {
        f.idx++;
        if (f.idx >= f.path.length) return this.endFollow('cruz_reveal');
      }
      if (time > f.nextLook) {
        f.looking = true;
        f.lookUntil = time + 1500;
        sfx('alarm');
      }
    }
    if (dist < 22) return this.endFollow('cruz_follow_caught');
    if (dist > 128) return this.endFollow('cruz_follow_lost');
    const state = f.looking ? '¡SE GIRA! QUIETO' : dist < 40 ? 'DEMASIADO CERCA' : dist > 100 ? 'LA PIERDES...' : 'DISTANCIA OK';
    f.hud.setText(state).setColor(f.looking ? PAL.red : dist < 40 || dist > 100 ? PAL.orange : PAL.feltLight);
  }

  private endFollow(dialog: string): void {
    const f = this.follow!;
    this.follow = undefined;
    f.hud.destroy();
    f.eye.destroy();
    f.npc.sprite.setVelocity(0, 0);
    f.npc.stop();
    this.openDialog({ id: dialog }, () => {
      if (dialog !== 'cruz_reveal') {
        f.npc.resetHome();
        f.npc.spot = { ...f.npc.spot, behavior: 'wander' };
      } else this.scene.restart({ room: this.room.id });
    });
  }
}
