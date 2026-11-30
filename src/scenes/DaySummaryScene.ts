import Phaser from 'phaser';
import { formatChips } from '../core/state';
import { weekday, type DaySummary } from '../core/time';
import { txt, mini, Btn, drawPanel, blocker } from '../ui/widgets';
import { PAL } from '../gfx/palette';
import { sfx } from '../audio/sfx';
import { playMusic } from '../audio/music';

/** Resumen del día al dormir (o al desmayarte a las 4:00). */
export class DaySummaryScene extends Phaser.Scene {
  constructor() {
    super('DaySummary');
  }

  create(data: { summary: DaySummary; onClose: () => void }): void {
    const s = data.summary;
    playMusic('sad');
    blocker(this, 1);
    const g = this.add.graphics();
    drawPanel(g, 30, 12, 260, 156, 'gold');
    txt(this, 160, 20, `FIN DEL DÍA ${s.day}`, { origin: [0.5, 0], color: PAL.gold });
    mini(this, 160, 31, `${weekday(s.day)} · ${s.passedOut ? 'TE HAS DESMAYADO A LAS 4:00' : 'TE HAS IDO A DORMIR'}`, s.passedOut ? 'red' : 'cyan').setOrigin(0.5, 0);
    const net = s.net + s.penalty;
    const rows: [string, string, string][] = [
      ['Fichas del día', `${net >= 0 ? '+' : ''}${formatChips(net)}`, net >= 0 ? PAL.feltLight : PAL.red],
      ['Partidas jugadas', String(s.rounds), PAL.white],
      ['Misiones hechas', String(s.quests), PAL.white],
    ];
    // la Fiebre solo aparece cuando exista ese sistema (fever !== null)
    if (s.fever !== null) rows.push(['Nivel de Fiebre', String(s.fever), PAL.pink]);
    rows.forEach(([k, v, c], i) => {
      const y = 46 + i * 16;
      txt(this, 44, y, k, { color: PAL.cyan });
      txt(this, 276, y, v, { origin: [1, 0], color: c });
    });
    if (s.penalty > 0) {
      txt(this, 160, 110, `Al despertar: -${formatChips(s.penalty)} fichas.\nAlguien te ha registrado los bolsillos.`, {
        origin: [0.5, 0],
        color: PAL.orange,
        wrap: 240,
        align: 'center',
      });
    } else mini(this, 160, 118, 'MAÑANA, A LAS 7:00, EL LAMA MADA VUELVE A ABRIR', 'gold').setOrigin(0.5, 0);
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      sfx('select');
      this.scene.stop();
      data.onClose();
    };
    new Btn(this, 110, 146, 'NUEVO DÍA', close, { w: 100, h: 16, style: 'gold' });
    this.input.keyboard?.once('keydown-ENTER', close);
    this.input.keyboard?.once('keydown-SPACE', close);
    sfx('save');
  }
}
