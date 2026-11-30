import type { PixelText } from '../gfx/pixelFont';
import Phaser from 'phaser';
import { settings, updateSettings, type Settings } from '../core/settings';
import { txt, Btn, Menu, drawPanel, blocker } from '../ui/widgets';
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

/** Ajustes: volumen, texto, CRT, pistas, idioma y juego responsable. */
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
      const y = 26 + i * 16;
      txt(this, 14, y + 3, r.label, { color: PAL.white });
      const left = new Btn(this, 196, y, '<', () => this.cycle(i, -1), { w: 14, h: 13 });
      const vt = txt(this, 252, y + 3, '', { origin: [0.5, 0], color: PAL.gold });
      const right = new Btn(this, 294, y, '>', () => this.cycle(i, 1), { w: 14, h: 13 });
      this.valueTexts.push(vt);
      btns.push(right);
      void left;
    });
    txt(this, 14, 156, 'Juego responsable: el límite cuenta pérdidas netas por sesión.', { color: PAL.lilac, wrap: 220 }).setScale(1);
    const close = new Btn(this, 248, 158, 'VOLVER', () => this.close(), { w: 60, h: 14 });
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

  private close(): void {
    sfx('back');
    this.scene.stop();
    if (this.from === 'Title') this.scene.start('Title', { skipIntro: true });
    else this.scene.resume(this.from);
  }
}
