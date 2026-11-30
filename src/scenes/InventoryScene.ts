import { mainCollected } from '../story/collectibleCount';
import Phaser from 'phaser';
import { store } from '../core/store';
import { formatChips } from '../core/state';
import { txt, mini, Btn, Menu, drawPanel, blocker } from '../ui/widgets';
import { PAL } from '../gfx/palette';
import { sfx } from '../audio/sfx';
import { debt, dueDay, gameDay, minutesLeft, overdue, accrue } from '../story/beto';
import { formatSpan } from '../core/time';

interface Item {
  icon: string;
  name: string;
  desc: string;
  has: () => boolean;
}

const ITEMS: Item[] = [
  { icon: 'icon-chip', name: 'Fichas', desc: '', has: () => true },
  { icon: 'icon-letter', name: 'Carta sin remite', desc: '"La casa siempre gana... hasta esta noche."', has: () => store.flag('has_letter') },
  { icon: 'icon-star', name: 'Coleccionables', desc: 'Recortes, fotos y fichas antiguas. Míralos en el diario (J).', has: () => store.d.collectibles.length > 0 },
  { icon: 'icon-star', name: 'Gafas de flipado', desc: 'Regalo de Ibonardo. Póntelas en el espejo de la entrada.', has: () => store.flag('has_ibo_glasses') },
  { icon: 'icon-star', name: 'Chaqueta larguísima', desc: 'Talla XXL-Larga. Es de Lukeng.', has: () => store.flag('has_jacket') },
  { icon: 'icon-star', name: 'Bocadillo legendario', desc: 'Pan de cristal y tortilla. Para Oier.', has: () => store.flag('has_sandwich') },
  { icon: 'icon-star', name: 'Game Pocket', desc: 'La consola de Daniel. Nivel 99.', has: () => store.flag('has_console') },
  { icon: 'icon-star', name: 'Puros Neon Bay del 82', desc: 'La caja de Txomin. A Beto le encantaría.', has: () => store.flag('has_cigars') },
];

/** Inventario: lo que llevas encima (tecla I o botón de la pantalla). */
export class InventoryScene extends Phaser.Scene {
  private from = 'Lobby';

  constructor() {
    super('Inventory');
  }

  create(data: { from?: string }): void {
    this.from = data.from ?? 'Lobby';
    blocker(this, 0.75);
    const g = this.add.graphics();
    drawPanel(g, 30, 10, 260, 160, 'gold');
    txt(this, 160, 16, 'INVENTARIO', { origin: [0.5, 0], color: PAL.gold });
    const list = ITEMS.filter((i) => i.has());
    list.forEach((it, i) => {
      const y = 32 + i * 20;
      this.add.image(46, y + 5, it.icon);
      const desc = it.name === 'Fichas' ? `${formatChips(store.chips)} fichas ficticias` : it.name === 'Coleccionables' ? `${mainCollected(store.d.collectibles)}/10. ${it.desc}` : it.desc;
      txt(this, 58, y, it.name, { color: PAL.cyan });
      mini(this, 58, y + 9, desc.toUpperCase().slice(0, 56), '');
    });
    if (list.length === 1) mini(this, 58, 54, 'NO LLEVAS NADA MAS... DE MOMENTO', '');
    // pagaré de Beto: cuánto le debes y la fecha límite
    accrue(store.d);
    const owed = debt(store.d);
    const seized = Object.keys(store.d.flags).filter((f) => f.startsWith('beto_seized:') && store.d.flags[f]).length;
    if (owed > 0 || seized) {
      const late = overdue(store.d);
      txt(this, 40, 124, `Deuda con Beto: ${formatChips(owed)}`, { color: late ? PAL.red : PAL.orange });
      mini(
        this,
        40,
        135,
        late
          ? `VENCIO EL DIA ${dueDay(store.d)} (HOY ES EL DIA ${gameDay(store.d)}). SCOOBY TE BUSCA.`
          : `VENCE EL DIA ${dueDay(store.d)} · HOY ES EL DIA ${gameDay(store.d)} · QUEDAN ${formatSpan(minutesLeft(store.d)).toUpperCase()}`,
        late ? 'red' : 'gold',
      );
      if (seized) mini(this, 40, 143, `${seized} OBJETO(S) EN DEPOSITO CON BETO`, 'pink');
    }
    const close = new Btn(this, 220, 152, 'CERRAR', () => this.close(), { w: 62, h: 13 });
    new Menu(this, [close], () => this.close());
    this.input.keyboard?.on('keydown-I', () => this.close());
  }

  private close(): void {
    sfx('back');
    this.scene.stop();
    this.scene.resume(this.from);
  }
}
