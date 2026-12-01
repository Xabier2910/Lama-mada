import { hdPortrait } from '../ui/hdOverlay';
import { PORTRAIT_SCALE } from '../gfx/portraitHD';
import Phaser from 'phaser';
import { store } from '../core/store';
import { rng } from '../core/rng';
import {
  availableItems,
  barberChanged,
  BARBER_PRICE,
  BROWS,
  BUILDS,
  EARS,
  EYES,
  HAIR_COLORS,
  HEIGHTS,
  MOUTHS,
  NOSES,
  OUTFIT_COLORS,
  SKINS,
  cosmetic,
  randomAppearance,
  sanitizeAppearance,
  type Appearance,
  type Slot,
} from '../core/appearance';
import { generateAvatar, applyPlayerLook } from '../gfx/avatar';
import { ensureCharAnims } from '../gfx/characters';
import { txt, mini, Btn, Menu, drawPanel, confirmBox, messageBox, stripAccents } from '../ui/widgets';
import type { PixelText } from '../gfx/pixelFont';
import { PAL, COL } from '../gfx/palette';
import { sfx } from '../audio/sfx';
import { playMusic } from '../audio/music';
import { promptText } from '../ui/htmlModal';
import { setTouchMode } from '../ui/touch';
import { toast } from './UIScene';

type Mode = 'new' | 'mirror';
type Cat = 'name' | 'body' | 'skin' | 'face' | 'hair' | 'facial' | 'outfit' | 'extra';

interface Row {
  label: string;
  value: () => string;
  change: (d: number) => void;
}

const CATS: [Cat, string][] = [
  ['name', 'NOMBRE'],
  ['body', 'CUERPO'],
  ['skin', 'PIEL'],
  ['face', 'CARA'],
  ['hair', 'PELO'],
  ['facial', 'VELLO'],
  ['outfit', 'ROPA'],
  ['extra', 'EXTRA'],
];
/** En el espejo del casino no se cambia ni el nombre, ni el cuerpo, ni la piel. */
const MIRROR_CATS: Cat[] = ['face', 'hair', 'facial', 'outfit', 'extra'];
const FACINGS: { frame: number; flip: boolean; walk: string }[] = [
  { frame: 0, flip: false, walk: 'walk-down' },
  { frame: 6, flip: false, walk: 'walk-side' },
  { frame: 3, flip: false, walk: 'walk-up' },
  { frame: 6, flip: true, walk: 'walk-side' },
];

const cycle = (v: number, d: number, n: number) => (v + d + n) % n;

/**
 * Vestuario de los 80: creador de personaje por capas. El personaje se ve en grande en el espejo
 * con luces de camerino; se puede girar y hacer andar. En modo "mirror" es el espejo del casino.
 */
export class CreatorScene extends Phaser.Scene {
  private mode: Mode = 'new';
  private a!: Appearance;
  private original!: Appearance;
  private name = '';
  private history: string[] = [];
  private cat: Cat = 'name';
  private sprite!: Phaser.GameObjects.Sprite;
  private portrait!: Phaser.GameObjects.Image;
  private facing = 0;
  private walking = false;
  private rowObjs: Phaser.GameObjects.GameObject[] = [];
  private catBtns: Btn[] = [];
  private nameText?: PixelText;
  private room = 'entrance';
  private menu?: Menu;

  constructor() {
    super('Creator');
  }

  create(data: { mode?: Mode; room?: string } = {}): void {
    this.mode = data.mode ?? 'new';
    this.room = data.room ?? 'entrance';
    this.a = sanitizeAppearance(JSON.parse(JSON.stringify(store.d.appearance)));
    this.original = JSON.parse(JSON.stringify(this.a));
    this.name = store.d.name;
    this.history = [];
    this.facing = 0;
    this.walking = false;
    this.rowObjs = [];
    this.cat = this.mode === 'mirror' ? 'hair' : 'name';
    setTouchMode('games');
    playMusic('lobby');
    this.drawRoom();

    // personaje en grande
    this.sprite = this.add.sprite(56, 142, 'char-player', 0).setOrigin(0.5, 1).setScale(5);
    this.portrait = this.add.image(84, 24, 'portrait-player').setOrigin(0).setDepth(5).setScale(PORTRAIT_SCALE);
    hdPortrait(this.portrait);
    this.add.rectangle(83, 23, 34, 34).setOrigin(0).setStrokeStyle(1, COL.cream).setDepth(5);
    this.refreshLook();

    new Btn(this, 8, 152, '<', () => this.turn(-1), { w: 22, h: 14 });
    const walkBtn = new Btn(this, 32, 152, 'ANDAR', () => this.toggleWalk(walkBtn), { w: 50, h: 14 });
    new Btn(this, 84, 152, '>', () => this.turn(1), { w: 22, h: 14 });

    // categorías
    const cats = CATS.filter(([c]) => this.mode === 'new' || MIRROR_CATS.includes(c));
    this.catBtns = cats.map(([c, label], i) =>
      new Btn(this, 118 + (i % 3) * 66, 18 + Math.floor(i / 3) * 15, label, () => this.setCat(c), { w: 64, h: 13 }),
    );
    // acciones
    const bRand = new Btn(this, 118, 160, 'DADO', () => this.randomize(), { w: 44, h: 15, style: 'gold' });
    const bUndo = new Btn(this, 164, 160, 'DESHACER', () => this.undo(), { w: 74, h: 15 });
    const bOk = new Btn(this, 240, 160, this.mode === 'mirror' ? 'LISTO' : 'LISTO', () => this.done(), { w: 76, h: 15, style: 'neon' });
    if (this.mode === 'mirror') new Btn(this, 240, 2, 'CANCELAR', () => this.cancel(), { w: 76, h: 13 });
    this.menu = new Menu(this, [...this.catBtns, bRand, bUndo, bOk]);
    this.input.keyboard?.on('keydown-LEFT', () => this.turn(-1));
    this.input.keyboard?.on('keydown-RIGHT', () => this.turn(1));
    this.setCat(this.cat);
    this.cameras.main.fadeIn(300, 0, 0, 0);
  }

  // ------------------------------------------------------------ decorado

  private drawRoom(): void {
    const g = this.add.graphics();
    // pared de camerino
    g.fillStyle(COL.night2).fillRect(0, 0, 320, 180);
    for (let x = 0; x < 320; x += 8) g.fillStyle(x % 16 ? COL.night1 : COL.night3, 0.5).fillRect(x, 0, 1, 180);
    g.fillStyle(COL.darkBrown).fillRect(0, 150, 116, 30);
    g.fillStyle(COL.brown).fillRect(0, 150, 116, 2);
    txt(this, 4, 4, this.mode === 'mirror' ? 'ESPEJO · PELUQUERÍA' : 'VESTUARIO', { color: PAL.pink });
    // espejo con marco dorado
    g.fillStyle(COL.goldDark).fillRect(4, 16, 110, 134);
    g.fillStyle(COL.gold).fillRect(6, 18, 106, 130);
    g.fillStyle(COL.teal).fillRect(9, 21, 100, 124);
    for (let y = 21; y < 145; y += 2) g.fillStyle(COL.cyanDark, 0.25).fillRect(9 + ((y * 7) % 60), y, 30, 1);
    g.fillStyle(COL.white, 0.15).fillRect(14, 26, 6, 60);
    // luces de camerino (parpadean en cadena)
    const bulbs: Phaser.GameObjects.Arc[] = [];
    for (let x = 10; x <= 108; x += 14) bulbs.push(this.add.circle(x, 17, 2, COL.cream));
    for (let y = 31; y <= 143; y += 14) {
      bulbs.push(this.add.circle(5, y, 2, COL.cream));
      bulbs.push(this.add.circle(113, y, 2, COL.cream));
    }
    let k = 0;
    this.time.addEvent({
      delay: 260,
      loop: true,
      callback: () => {
        k++;
        bulbs.forEach((b, i) => b.setFillStyle((i + k) % 4 === 0 ? COL.goldDark : COL.cream));
      },
    });
    // panel de opciones
    const p = this.add.graphics();
    drawPanel(p, 116, 64, 202, 92, 'dark');
  }

  // ------------------------------------------------------------ previsualización

  private refreshLook(): void {
    generateAvatar(this, this.a, 'creator');
    ensureCharAnims(this, 'creator');
    this.sprite.setTexture('char-creator', FACINGS[this.facing].frame);
    this.portrait.setTexture('portrait-creator');
    this.applyPose();
  }

  private applyPose(): void {
    const f = FACINGS[this.facing];
    this.sprite.setFlipX(f.flip);
    if (this.walking) this.sprite.play(`creator-${f.walk}`, true);
    else if (this.facing === 0) this.sprite.play('creator-idle', true);
    else {
      this.sprite.anims.stop();
      this.sprite.setFrame(f.frame);
    }
  }

  private turn(d: number): void {
    this.facing = cycle(this.facing, d, FACINGS.length);
    sfx('blip');
    this.applyPose();
  }

  private toggleWalk(b: Btn): void {
    this.walking = !this.walking;
    b.setText(this.walking ? 'QUIETO' : 'ANDAR');
    this.applyPose();
  }

  // ------------------------------------------------------------ opciones

  private push(): void {
    this.history.push(JSON.stringify({ a: this.a, name: this.name }));
    if (this.history.length > 50) this.history.shift();
  }

  private set(fn: () => void): void {
    this.push();
    fn();
    sfx('chip');
    this.refreshLook();
    this.renderRows();
  }

  private slotRow(slot: Slot, label: string): Row {
    const items = () => availableItems(slot, store.d.flags);
    return {
      label,
      value: () => cosmetic(this.a.slots[slot])?.name ?? '-',
      change: (d) =>
        this.set(() => {
          const list = items();
          const i = list.findIndex((x) => x.id === this.a.slots[slot]);
          this.a.slots[slot] = list[cycle(Math.max(0, i), d, list.length)].id;
        }),
    };
  }

  private numRow(label: string, key: 'skin' | 'eyes' | 'brows' | 'nose' | 'mouth' | 'ears' | 'hairColor' | 'outfitColor', names: string[]): Row {
    return {
      label,
      value: () => names[this.a[key]],
      change: (d) => this.set(() => (this.a[key] = cycle(this.a[key], d, names.length))),
    };
  }

  private rows(): Row[] {
    switch (this.cat) {
      case 'name':
        return [];
      case 'body':
        return [
          {
            label: 'Altura',
            value: () => HEIGHTS.find(([h]) => h === this.a.height)![1],
            change: (d) => this.set(() => (this.a.height = HEIGHTS[cycle(HEIGHTS.findIndex(([h]) => h === this.a.height), d, HEIGHTS.length)][0])),
          },
          {
            label: 'Complexión',
            value: () => BUILDS.find(([b]) => b === this.a.build)![1],
            change: (d) => this.set(() => (this.a.build = BUILDS[cycle(BUILDS.findIndex(([b]) => b === this.a.build), d, BUILDS.length)][0])),
          },
        ];
      case 'skin':
        return [this.numRow('Tono', 'skin', SKINS.map((s) => s[2]))];
      case 'face':
        return [
          this.numRow('Ojos', 'eyes', EYES),
          this.numRow('Cejas', 'brows', BROWS),
          this.numRow('Nariz', 'nose', NOSES),
          this.numRow('Boca', 'mouth', MOUTHS),
          this.numRow('Orejas', 'ears', EARS.map((e) => e.replace(' (estilo Ibonardo)', ' (Ibonardo)'))),
        ];
      case 'hair':
        return [this.slotRow('hair', 'Peinado'), this.numRow('Color', 'hairColor', HAIR_COLORS.map((h) => h[2]))];
      case 'facial':
        return [this.slotRow('facial', 'Vello')];
      case 'outfit':
        return [this.slotRow('outfit', 'Conjunto'), this.numRow('Color', 'outfitColor', OUTFIT_COLORS.map((c) => c[1]))];
      case 'extra':
        return [this.slotRow('accessory', 'Accesorio')];
    }
  }

  private setCat(c: Cat): void {
    this.cat = c;
    const cats = CATS.filter(([x]) => this.mode === 'new' || MIRROR_CATS.includes(x));
    this.catBtns.forEach((b, i) => b.setSelected(cats[i][0] === c));
    this.renderRows();
  }

  private renderRows(): void {
    this.rowObjs.forEach((o) => o.destroy());
    this.rowObjs = [];
    this.nameText = undefined;
    if (this.cat === 'name') {
      this.rowObjs.push(txt(this, 124, 72, 'Nombre (máx. 12):', { color: PAL.cyan }));
      this.nameText = txt(this, 124, 88, this.name, { color: PAL.gold, size: 16 });
      this.rowObjs.push(this.nameText);
      this.rowObjs.push(new Btn(this, 124, 112, 'ESCRIBIR', () => void this.editName(), { w: 72, h: 15, style: 'gold' }));
      this.rowObjs.push(mini(this, 124, 134, 'LOS NPCS TE LLAMARAN ASI', ''));
      return;
    }
    if (this.mode === 'mirror' && ['hair', 'face', 'facial'].includes(this.cat))
      this.rowObjs.push(mini(this, 124, 68, `PELUQUERIA: ${BARBER_PRICE} FICHAS (PELO, CARA, VELLO)`, 'pink'));
    this.rows().forEach((r, i) => {
      const y = 76 + i * 15;
      this.rowObjs.push(txt(this, 122, y + 3, r.label, { color: PAL.white }));
      this.rowObjs.push(new Btn(this, 202, y, '<', () => r.change(-1), { w: 14, h: 13 }));
      const v = stripAccents(r.value()).toUpperCase();
      this.rowObjs.push(mini(this, 259, y + 4, v.length > 18 ? v.slice(0, 18) : v, 'gold').setOrigin(0.5, 0));
      this.rowObjs.push(new Btn(this, 302, y, '>', () => r.change(1), { w: 14, h: 13 }));
    });
  }

  private async editName(): Promise<void> {
    if (this.menu) this.menu.active = false;
    const v = await promptText('¿Cómo te llamas?', this.name, { maxLength: 12 });
    if (this.menu) this.menu.active = true;
    if (v === null) return;
    const clean = v.trim().slice(0, 12);
    if (!clean) return;
    this.push();
    this.name = clean;
    this.nameText?.setText(clean);
    sfx('select');
  }

  private randomize(): void {
    this.push();
    const r = randomAppearance(rng);
    if (this.mode === 'mirror') {
      // en el espejo no cambia el cuerpo ni la piel
      r.height = this.a.height;
      r.build = this.a.build;
      r.skin = this.a.skin;
    }
    this.a = r;
    sfx('dice');
    this.refreshLook();
    this.renderRows();
  }

  private undo(): void {
    const prev = this.history.pop();
    if (!prev) return void sfx('error');
    const s = JSON.parse(prev) as { a: Appearance; name: string };
    this.a = s.a;
    this.name = s.name;
    sfx('back');
    this.refreshLook();
    this.renderRows();
  }

  private done(): void {
    const d = store.d;
    if (this.mode === 'mirror' && barberChanged(this.original, this.a)) {
      if (store.chips < BARBER_PRICE) {
        sfx('error');
        messageBox(this, `La peluquería cuesta ${BARBER_PRICE} fichas y no te llega.`, 'OK');
        return;
      }
      confirmBox(this, `Peluquería: ${BARBER_PRICE} fichas por el nuevo peinado y la cara. ¿Pagar?`, 'SÍ', 'NO', (ok) => {
        if (!ok) return;
        store.addChips(-BARBER_PRICE, 'barber');
        this.finish();
      });
      return;
    }
    void d;
    this.finish();
  }

  private finish(): void {
    const d = store.d;
    d.appearance = sanitizeAppearance(this.a);
    d.name = this.name;
    store.setFlag('creator_done');
    applyPlayerLook(this, d.appearance);
    store.requestSave('appearance');
    sfx('coin');
    if (this.mode === 'mirror') toast('¡Nuevo look!', PAL.gold);
    this.cameras.main.fadeOut(250, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Lobby', this.mode === 'mirror' ? { room: this.room } : {}));
  }

  private cancel(): void {
    sfx('back');
    this.scene.start('Lobby', { room: this.room });
  }
}
