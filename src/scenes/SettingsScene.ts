import type { PixelText } from '../gfx/pixelFont';
import Phaser from 'phaser';
import { settings, updateSettings, type Settings } from '../core/settings';
import { txt, Btn, Menu, drawPanel, blocker } from '../ui/widgets';
import { store } from '../core/store';
import { toast } from './UIScene';
import { PAL } from '../gfx/palette';
import { sfx } from '../audio/sfx';

interface Row {
  label: string;
  values: { v: unknown; label: string }[];
  key: keyof Settings;
}

const vol = Array.from({ length: 11 }, (_, i) => ({ v: i / 10, label: i === 0 ? 'NO' : `${i * 10}%` }));

const ROWS: Row[] = [
  { label: 'Música', key: 'musicVolume', values: vol },
  { label: 'Efectos', key: 'sfxVolume', values: vol },
  {
    label: 'Velocidad del texto',
    key: 'textSpeed',
    values: [
      { v: 'slow', label: 'LENTA' },
      { v: 'normal', label: 'NORMAL' },
      { v: 'fast', label: 'RÁPIDA' },
      { v: 'instant', label: 'INSTANT.' },
    ],
  },
  { label: 'Filtro CRT', key: 'crt', values: [{ v: true, label: 'SÍ' }, { v: false, label: 'NO' }] },
  { label: 'Pistas de Daniel', key: 'hints', values: [{ v: true, label: 'SÍ' }, { v: false, label: 'NO' }] },
  { label: 'Idioma', key: 'lang', values: [{ v: 'es', label: 'ESPAÑOL' }, { v: 'en', label: 'ENGLISH' }] },
  {
    label: 'Velocidad al andar',
    key: 'moveSpeed',
    values: [
      { v: 'slow', label: 'LENTA' },
      { v: 'normal', label: 'NORMAL' },
      { v: 'fast', label: 'RÁPIDA' },
    ],
  },
  { label: 'Joystick táctil', key: 'joystick', values: [{ v: false, label: 'NO' }, { v: true, label: 'SÍ' }] },
  {
    label: 'Velocidad del tiempo',
    key: 'timeSpeed',
    values: [
      { v: 'slow', label: 'LENTA' },
      { v: 'normal', label: 'NORMAL' },
      { v: 'fast', label: 'RÁPIDA' },
    ],
  },
  { label: 'Modo relajado (4:00)', key: 'relaxed', values: [{ v: false, label: 'NO' }, { v: true, label: 'SÍ' }] },
  {
    label: 'Nivel de pique',
    key: 'banterLevel',
    values: [
      { v: 'low', label: 'BAJO' },
      { v: 'normal', label: 'NORMAL' },
      { v: 'high', label: 'ALTO' },
    ],
  },
  {
    label: 'Límite de pérdidas',
    key: 'lossLimit',
    values: [0, 1000, 5000, 10000, 25000, 50000].map((v) => ({ v, label: v ? String(v) : 'SIN' })),
  },
  {
    label: 'Aviso de tiempo',
    key: 'timeReminderMin',
    values: [0, 15, 30, 60, 90].map((v) => ({ v, label: v ? `${v} MIN` : 'NO' })),
  },
];

/** Ajustes: volumen, texto, CRT, pistas, idioma, movimiento, reloj del juego y juego responsable. */
export class SettingsScene extends Phaser.Scene {
  private from = 'Title';
  private valueTexts: PixelText[] = [];

  constructor() {
    super('Settings');
  }

  create(data: { from?: string }): void {
    this.from = data.from ?? 'Title';
    this.valueTexts = [];
    blocker(this, 0.8);
    const g = this.add.graphics();
    drawPanel(g, 6, 4, 308, 172, 'neon');
    txt(this, 160, 10, 'AJUSTES', { origin: [0.5, 0], color: PAL.pink });
    const btns: Btn[] = [];
    ROWS.forEach((r, i) => {
      const y = 18 + i * 11;
      txt(this, 14, y + 2, r.label, { color: PAL.white });
      const left = new Btn(this, 196, y, '<', () => this.cycle(i, -1), { w: 14, h: 11 });
      const vt = txt(this, 252, y + 2, '', { origin: [0.5, 0], color: PAL.gold });
      const right = new Btn(this, 294, y, '>', () => this.cycle(i, 1), { w: 14, h: 11 });
      this.valueTexts.push(vt);
      btns.push(right);
      void left;
    });
    if (store.active) {
      const rep = new Btn(this, 14, 161, 'REPETIR TUTORIAL', () => this.repeatTutorial(rep), { w: 136, h: 13, style: 'gold' });
      btns.push(rep);
    }
    const close = new Btn(this, 248, 161, 'VOLVER', () => this.close(), { w: 60, h: 13 });
    btns.push(close);
    const menu = new Menu(this, btns, () => this.close());
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
      if (['ArrowLeft', 'KeyA'].includes(e.code) && menu.index < ROWS.length) this.cycle(menu.index, -1);
      if (['ArrowRight', 'KeyD'].includes(e.code) && menu.index < ROWS.length) this.cycle(menu.index, 1);
    });
    this.refresh();
  }

  private refresh(): void {
    ROWS.forEach((r, i) => {
      const cur = settings[r.key];
      const v = r.values.find((x) => x.v === cur) ?? r.values.reduce((a, b) => (Math.abs((b.v as number) - (cur as number)) < Math.abs((a.v as number) - (cur as number)) ? b : a));
      this.valueTexts[i].setText(v.label);
    });
  }

  private cycle(i: number, d: number): void {
    const r = ROWS[i];
    const cur = settings[r.key];
    let idx = r.values.findIndex((x) => x.v === cur);
    if (idx < 0) idx = 0;
    idx = (idx + d + r.values.length) % r.values.length;
    updateSettings({ [r.key]: r.values[idx].v } as Partial<Settings>);
    sfx('blip');
    this.refresh();
  }

  /** El tutorial inicial vuelve a empezar la próxima vez que estés en la entrada. */
  private repeatTutorial(b: Btn): void {
    const d = store.d;
    d.flags.tutorial_done = false;
    d.counters.tutorial_step = 0;
    for (const f of ['tut_cashier_seen', 'tut_cashier_pending', 'tut_slot_done']) delete d.flags[f];
    store.requestSave('tutorial');
    sfx('select');
    b.setText('¡HECHO!').setDisabled(true);
    toast('El tutorial empezará en la entrada del casino.', PAL.cyan);
  }

  private close(): void {
    sfx('back');
    this.scene.stop();
    if (this.from === 'Title') this.scene.start('Title', { skipIntro: true });
    else this.scene.resume(this.from);
  }
}
