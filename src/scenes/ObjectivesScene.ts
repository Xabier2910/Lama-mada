import { mainCollected } from '../story/collectibleCount';
import Phaser from 'phaser';
import { store } from '../core/store';
import { formatChips } from '../core/state';
import { txt, mini, Btn, Menu, drawPanel, blocker } from '../ui/widgets';
import { PAL, COL } from '../gfx/palette';
import { sfx } from '../audio/sfx';
import { chapterDef, chapterProgress } from '../story/progression';
import { QUESTS, questStep } from '../story/storyState';

/** Pantalla de objetivos (tecla O): requisitos del capítulo con barra de progreso y misiones activas. */
export class ObjectivesScene extends Phaser.Scene {
  private from = 'Lobby';

  constructor() {
    super('Objectives');
  }

  create(data: { from?: string }): void {
    this.from = data.from ?? 'Lobby';
    const d = store.d;
    blocker(this, 0.7);
    const g = this.add.graphics();
    drawPanel(g, 8, 6, 304, 168, 'gold');
    if (d.mode === 'free') {
      txt(this, 160, 14, 'MODO LIBRE', { origin: [0.5, 0], color: PAL.gold });
      txt(this, 20, 34, 'Sin historia ni objetivos: juega a lo que quieras.\n\nRecarga diaria gratuita en la caja de la entrada.\n\nSaldo actual: ' + formatChips(d.chips), {
        wrap: 280,
      });
    } else if (d.chapter > 5) {
      txt(this, 160, 14, 'HISTORIA COMPLETADA', { origin: [0.5, 0], color: PAL.gold });
      const end = d.endings.includes('good') ? 'Final bueno: conoces toda la verdad.' : 'Final normal. Encuentra los 10 coleccionables para descubrir toda la verdad.';
      txt(this, 20, 34, `${end}\n\nColeccionables: ${mainCollected(d.collectibles)}/10`, { wrap: 280 });
    } else {
      const ch = chapterDef(d.chapter)!;
      txt(this, 160, 12, `CAPÍTULO ${ch.id}: ${ch.title.toUpperCase()}`, { origin: [0.5, 0], color: PAL.gold });
      mini(this, 160, 23, ch.subtitle.toUpperCase(), 'cyan').setOrigin(0.5, 0);
      const prog = chapterProgress(d);
      prog.forEach((p, i) => {
        const y = 34 + i * 26;
        this.add.image(22, y + 4, p.done ? 'icon-check' : 'icon-star').setAlpha(p.done ? 1 : 0.4);
        txt(this, 32, y, p.label, { color: p.done ? PAL.feltLight : PAL.white, wrap: 270 });
        const bw = 200;
        const frac = p.target ? p.current / p.target : 0;
        this.add.rectangle(32, y + 12, bw, 6, COL.night0).setOrigin(0).setStrokeStyle(1, COL.grey2);
        const bar = this.add.rectangle(33, y + 13, 0, 4, p.done ? COL.feltLight : COL.pink).setOrigin(0);
        this.tweens.add({ targets: bar, width: Math.max(0, (bw - 2) * frac), duration: 400, ease: 'Cubic.out' });
        const label = p.target > 1 ? `${formatChips(p.current)}/${formatChips(p.target)}` : p.done ? 'HECHO' : 'PENDIENTE';
        mini(this, 238, y + 12, label, p.done ? 'gold' : '');
      });
      if (ch.final) mini(this, 20, 112, 'EL TORNEO SE JUEGA EN LA PLANTA VIP', 'pink');
      else mini(this, 20, 112, 'AL CUMPLIR TODO, SE ABRE LA SIGUIENTE SALA', 'pink');
      if (ch.requirements.some((r) => 'since' in r && r.since === 'chapter')) mini(this, 20, 104, 'LOS RETOS DE JUEGO CUENTAN DESDE EL INICIO DEL CAPITULO', 'cyan');
      if (d.loanUsedThisChapter) mini(this, 20, 120, 'YA HAS USADO EL PRESTAMO DE JOSEBO EN ESTE CAPITULO', 'red');
    }
    // misiones activas
    const active = Object.entries(d.quests).filter(([, st]) => st === 'active');
    txt(this, 20, 128, 'Misiones:', { color: PAL.cyan });
    if (!active.length) mini(this, 92, 130, 'NINGUNA ACTIVA', '');
    active.slice(0, 2).forEach(([id], i) => {
      const q = QUESTS[id];
      const st = questStep(id);
      const step = st >= 0 ? q.steps[st].text : 'Completada';
      mini(this, 20, 140 + i * 8, `${q.title.toUpperCase()}: ${step}`.slice(0, 74), 'gold');
    });
    if (active.length > 2) mini(this, 20, 156, `+${active.length - 2} MAS EN EL DIARIO (J)`, '');
    const close = new Btn(this, 244, 156, 'CERRAR', () => this.close(), { w: 60, h: 13 });
    new Menu(this, [close], () => this.close());
    this.input.keyboard?.on('keydown-O', () => this.close());
  }

  private close(): void {
    sfx('back');
    this.scene.stop();
    this.scene.resume(this.from);
  }
}
