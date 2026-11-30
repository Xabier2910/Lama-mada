import Phaser from 'phaser';
import { t } from '../core/i18n';
import { store } from '../core/store';
import type { SaveData, SaveSummary } from '../core/state';
import { formatChips, formatPlayTime } from '../core/state';
import { exportCode } from '../save/codec';
import { Btn, Menu, txt, panel, confirmBox, messageBox, mini } from '../ui/widgets';
import { promptText, showCode } from '../ui/htmlModal';
import { PAL } from '../gfx/palette';
import { sfx } from '../audio/sfx';
import { SLOT_COUNT } from '../config';
import { toast } from './UIScene';

type Purpose = 'continue' | 'new-story' | 'new-free' | 'import';

/** Selección de ranura: continuar, nueva partida (con confirmación) o importar. */
export class SaveSlotsScene extends Phaser.Scene {
  private purpose: Purpose = 'continue';
  private imported?: SaveData;
  private menu?: Menu;
  private busy = false;

  constructor() {
    super('SaveSlots');
  }

  init(data: { purpose: Purpose; imported?: SaveData }): void {
    this.purpose = data.purpose;
    this.imported = data.imported;
    this.busy = false;
  }

  async create(): Promise<void> {
    this.add.image(0, 0, 'title-bg').setOrigin(0).setAlpha(0.35);
    const title =
      this.purpose === 'continue' ? t('slots.title.continue') : this.purpose === 'import' ? t('import.full') : t('slots.title.new');
    txt(this, 160, 6, title, { origin: [0.5, 0], color: PAL.pink });
    const sums = await store.saves.summaries();
    this.build(sums);
  }

  private build(sums: (SaveSummary | null)[]): void {
    const btns: Btn[] = [];
    for (let i = 0; i < SLOT_COUNT; i++) {
      const s = sums[i];
      const y = 20 + i * 44;
      panel(this, 8, y, 304, 40, s ? 'dark' : 'dark');
      txt(this, 14, y + 5, `${i + 1}`, { size: 16, color: PAL.gold });
      if (s) {
        const mode = s.mode === 'story' ? t('slots.story') : t('slots.free');
        const ch = s.mode === 'story' ? (s.chapter > 5 ? t('slots.finished') : t('slots.chapter', { n: s.chapter })) : '';
        txt(this, 34, y + 5, `${s.name}`, { color: PAL.cyan });
        txt(this, 34, y + 16, `${mode} ${ch}`, { color: PAL.white });
        txt(this, 34, y + 27, `${formatChips(s.chips)} ${t('common.chips')}`, { color: PAL.gold });
        mini(this, 160, y + 28, formatPlayTime(s.playTimeMs), 'cyan');
        mini(this, 196, y + 28, new Date(s.updatedAt).toLocaleDateString(), '');
        if (s.restoredFromBackup) txt(this, 160, y + 16, t('slots.backup'), { color: PAL.orange });
      } else {
        txt(this, 34, y + 16, t('slots.empty'), { color: PAL.grey2 });
      }
      const canPick = this.purpose === 'continue' ? !!s : true;
      const main = new Btn(this, 236, y + 4, this.purpose === 'continue' ? '▶' : '+', () => this.pick(i, s), {
        w: 70,
        h: 14,
        disabled: !canPick,
        style: 'gold',
      });
      main.setText(this.purpose === 'continue' ? 'JUGAR' : this.purpose === 'import' ? 'AQUÍ' : s ? 'NUEVA' : 'CREAR');
      btns.push(main);
      if (s && this.purpose === 'continue') {
        btns.push(new Btn(this, 236, y + 22, 'EXP', () => this.exportSlot(i), { w: 33, h: 13 }));
        btns.push(new Btn(this, 273, y + 22, 'DEL', () => this.deleteSlot(i), { w: 33, h: 13, color: PAL.red }));
      }
    }
    const back = new Btn(this, 124, 158, t('common.back'), () => this.back(), { w: 72 });
    btns.push(back);
    this.menu = new Menu(this, btns, () => this.back());
  }

  private back(): void {
    if (this.busy) return;
    this.scene.start('Title', { skipIntro: true });
  }

  private refresh(): void {
    this.scene.restart({ purpose: this.purpose, imported: this.imported });
  }

  private pick(slot: number, s: SaveSummary | null): void {
    if (this.busy) return;
    if (this.purpose === 'continue') {
      void this.continueSlot(slot);
      return;
    }
    const proceed = () => (this.purpose === 'import' ? this.importInto(slot) : this.newGame(slot));
    if (s) {
      if (this.menu) this.menu.active = false;
      confirmBox(this, t('slots.overwrite', { n: slot + 1 }), t('common.yes'), t('common.no'), (ok) => {
        if (this.menu) this.menu.active = true;
        if (ok) void proceed();
      });
    } else void proceed();
  }

  private async continueSlot(slot: number): Promise<void> {
    this.busy = true;
    const r = await store.load(slot);
    if (!r) {
      this.busy = false;
      sfx('error');
      return;
    }
    if (r.source === 'backup') toast(t('save.backupUsed'), PAL.orange);
    this.startGame();
  }

  private async newGame(slot: number): Promise<void> {
    if (this.menu) this.menu.active = false;
    const name = await promptText(t('name.prompt'), t('name.default'), { maxLength: 12 });
    if (this.menu) this.menu.active = true;
    if (name === null) return;
    this.busy = true;
    await store.saves.delete(slot);
    await store.newGame(slot, this.purpose === 'new-free' ? 'free' : 'story', name.trim() || t('name.default'));
    this.startGame();
  }

  private async importInto(slot: number): Promise<void> {
    if (!this.imported) return;
    this.busy = true;
    const d = this.imported;
    d.slot = slot;
    await store.saves.delete(slot);
    store.setData(d);
    await store.flushSave();
    toast(t('import.slot', { n: slot + 1 }), PAL.cyan);
    this.startGame();
  }

  private async exportSlot(slot: number): Promise<void> {
    const r = await store.saves.load(slot);
    if (!r) return;
    if (this.menu) this.menu.active = false;
    await showCode(t('export.text'), exportCode(r.data));
    if (this.menu) this.menu.active = true;
  }

  private deleteSlot(slot: number): void {
    if (this.menu) this.menu.active = false;
    confirmBox(this, t('slots.overwrite', { n: slot + 1 }), t('common.yes'), t('common.no'), async (ok) => {
      if (this.menu) this.menu.active = true;
      if (!ok) return;
      await store.saves.delete(slot);
      sfx('back');
      this.refresh();
    });
  }

  private startGame(): void {
    sfx('coin');
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Lobby'));
  }
}

export { messageBox };
