import { hdPortrait } from '../ui/hdOverlay';
import { PORTRAIT_SCALE } from '../gfx/portraitHD';
import Phaser from 'phaser';
import { store } from '../core/store';
import { formatChips } from '../core/state';
import { DENOMS, DAILY_REFILL, type Denom } from '../config';
import { txt, mini, Btn, Menu, panel } from '../ui/widgets';
import { breakdown } from '../ui/chipTray';
import { PAL } from '../gfx/palette';
import { sfx } from '../audio/sfx';
import { setTouchMode } from '../ui/touch';
import { toast } from './UIScene';

/** La recarga gratis del modo libre va por días de juego (del reloj), no por días reales. */
export function todayKey(): string {
  return `day:${store.d.time.day}`;
}

/** Caja: ver tu "rack" de fichas, elegir con qué fichas apostar y recarga diaria (modo libre). */
export class CashierScene extends Phaser.Scene {
  private room = 'entrance';

  constructor() {
    super('Cashier');
  }

  init(data: { room?: string }): void {
    this.room = data.room ?? 'entrance';
  }

  create(): void {
    setTouchMode('games');
    const d = store.d;
    this.add.image(0, 0, 'bg-felt-blue').setOrigin(0);
    panel(this, 4, 4, 312, 172, 'gold');
    hdPortrait(this.add.image(10, 9, 'portrait-cashier').setOrigin(0).setScale(PORTRAIT_SCALE));
    txt(this, 48, 10, 'CAJA DE LAMA MADA', { color: PAL.gold });
    txt(this, 48, 22, 'Fichas ficticias: aquí no entra dinero real.', { color: PAL.cyan, wrap: 260 });

    // rack de fichas
    txt(this, 12, 46, `Tu saldo: ${formatChips(d.chips)}`, { color: PAL.white });
    // el rack se muestra en las fichas que has elegido para jugar
    const rack = breakdown(d.chips, d.tray);
    let x = 14;
    for (const { d: dn, n } of rack) {
      const shown = Math.min(n, 10);
      for (let i = 0; i < shown; i++) this.add.image(x + 6, 76 - i * 2, `chipS-${dn}`).setOrigin(0.5, 1);
      this.add.image(x + 6, 86, `chip-${dn}`);
      mini(this, x + 6, 96, `x${n}`, 'gold').setOrigin(0.5, 0);
      x += 26;
    }

    // denominaciones de la bandeja
    txt(this, 12, 108, 'Cambio: fichas para apostar (verde = activa)', { color: PAL.white });
    const plaquesOk = d.mode === 'free' || d.chapter >= 3;
    const btns: Btn[] = [];
    DENOMS.forEach((dn, i) => {
      const locked = dn >= 1000 && !plaquesOk;
      const on = d.tray.includes(dn);
      const label = dn >= 1000 ? `${dn / 1000}K` : String(dn);
      const b = new Btn(this, 12 + i * 42, 120, label, () => this.toggle(dn, b), { w: 40, h: 16, disabled: locked, style: on ? 'felt' : 'dark', color: on ? PAL.gold : PAL.grey1 });
      b.setData('on', on);
      btns.push(b);
    });
    if (!plaquesOk) mini(this, 12, 139, 'LAS PLACAS DE 1K Y 5K SE DESBLOQUEAN EN EL CAPITULO 3', 'pink');

    // recarga diaria
    if (d.mode === 'free') {
      const can = d.lastDailyRefill !== todayKey();
      const r = new Btn(this, 12, 152, can ? `RECARGA DIARIA +${formatChips(DAILY_REFILL)}` : 'RECARGA YA USADA HOY', () => this.refill(r), {
        w: 196,
        h: 16,
        disabled: !can,
        style: 'neon',
      });
      btns.push(r);
    }
    const back = new Btn(this, 244, 152, 'VOLVER', () => this.close(), { w: 64, h: 16 });
    btns.push(back);
    new Menu(this, btns, () => this.close(), true);
    this.cameras.main.fadeIn(200, 0, 0, 0);
  }

  private toggle(dn: Denom, b: Btn): void {
    const d = store.d;
    const on = d.tray.includes(dn);
    if (on && d.tray.length <= 1) {
      sfx('error');
      return;
    }
    if (on) d.tray = d.tray.filter((x) => x !== dn);
    else d.tray = [...d.tray, dn].sort((a, b2) => a - b2);
    sfx('chip');
    store.requestSave('tray');
    this.scene.restart({ room: this.room });
    void b;
  }

  private refill(b: Btn): void {
    const d = store.d;
    if (d.lastDailyRefill === todayKey()) return;
    d.lastDailyRefill = todayKey();
    store.addChips(DAILY_REFILL, 'refill');
    sfx('coin');
    toast(`+${formatChips(DAILY_REFILL)} fichas. Mañana (día de juego) hay otra.`, PAL.gold);
    store.requestSave('refill');
    b.setDisabled(true);
    this.scene.restart({ room: this.room });
  }

  private close(): void {
    if (store.flag('tut_cashier_pending')) store.setFlag('tut_cashier_seen');
    sfx('back');
    this.scene.start('Lobby', { room: this.room });
  }
}
