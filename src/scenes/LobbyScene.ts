import Phaser from 'phaser';
import { store } from '../core/store';
import { formatChips } from '../core/state';
import { txt } from '../ui/widgets';
import { PAL } from '../gfx/palette';

/** Vestíbulo (provisional en la fase 1: muestra la partida cargada y prueba el autoguardado). */
export class LobbyScene extends Phaser.Scene {
  constructor() {
    super('Lobby');
  }

  create(): void {
    const d = store.d;
    txt(this, 8, 8, `${d.name} · ${d.mode}`, { color: PAL.cyan });
    const chips = txt(this, 8, 24, '', { color: PAL.gold });
    const refresh = () => chips.setText(`${formatChips(store.chips)} fichas`);
    refresh();
    txt(this, 8, 48, '+ / - : cambiar fichas (autoguardado)\nESC : título', { color: PAL.white });
    this.input.keyboard?.on('keydown', async (e: KeyboardEvent) => {
      if (e.key === '+') store.addChips(100);
      if (e.key === '-') store.addChips(-100);
      if (e.key === '+' || e.key === '-') {
        refresh();
        store.requestSave('debug');
      }
      if (e.key === 'Escape') {
        await store.unload();
        this.scene.start('Title', { skipIntro: true });
      }
    });
  }
}
