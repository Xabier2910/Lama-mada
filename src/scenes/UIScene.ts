import { hdOccluder } from '../ui/hdOverlay';
import Phaser from 'phaser';
import { bus } from '../core/events';
import { txt, drawPanel } from '../ui/widgets';
import { PAL } from '../gfx/palette';
import { sfx, type SfxName } from '../audio/sfx';
import { IS_DEV } from '../config';
import { store } from '../core/store';
import { settings } from '../core/settings';
import { weekday, hhmm, parseHM, WARN_AT, DAY_END } from '../core/time';
import { dayEnded } from '../core/clock';
import { onShift } from '../world/schedule';
import { GAME_SCENES } from './LobbyScene';
import { dramaticCloseUp } from '../ui/closeup';
import { duckMusic } from '../audio/music';
import { gilliLeaveLine, witnessGilliLeave, lineOf } from '../story/regulars';
import { mini, modalOpen } from '../ui/widgets';

interface ToastMsg {
  text: string;
  color?: string;
  icon?: string;
}

/**
 * Capa superior siempre activa: icono de disquete mientras se guarda y avisos (toasts).
 */
export class UIScene extends Phaser.Scene {
  private floppy!: Phaser.GameObjects.Image;
  private saveShownAt = 0;
  private saving = false;
  private queue: ToastMsg[] = [];
  private toastBusy = false;
  private offs: (() => void)[] = [];
  private clockBox!: Phaser.GameObjects.Container;
  private clockPanel!: Phaser.GameObjects.Graphics;
  private clockDay!: Phaser.GameObjects.BitmapText;
  private clockTime!: Phaser.GameObjects.BitmapText;
  private clockKey = '';
  private vignette!: Phaser.GameObjects.Image;

  constructor() {
    super('UI');
  }

  /** Escena de juego (mesa, máquina o minijuego) que está activa, si la hay. */
  private activeGame(): Phaser.Scene | null {
    for (const key of Object.values(GAME_SCENES)) if (key && key !== 'Cashier' && this.scene.isActive(key)) return this.scene.get(key);
    return null;
  }

  private lobbyUp(): boolean {
    return this.scene.isActive('Lobby') || this.scene.isPaused('Lobby');
  }

  /** Reloj digital de los 80: en el vestíbulo debajo de las fichas; en las mesas, en la cabecera. */
  private buildClock(): void {
    this.clockPanel = this.add.graphics();
    this.clockDay = mini(this, 0, 0, '', 'cyan');
    this.clockTime = mini(this, 0, 0, '', 'red');
    this.clockBox = this.add.container(0, 0, [this.clockPanel, this.clockDay, this.clockTime]).setDepth(85).setVisible(false);
    this.vignette = this.add.image(0, 0, 'vignette').setOrigin(0).setDepth(80).setVisible(false);
  }

  private updateClock(time: number): void {
    const hidden = ['Title', 'SaveSlots', 'Creator', 'Ending', 'DaySummary', 'Menu', 'Inventory', 'Objectives', 'Settings', 'Help', 'Fight', 'Pager', 'Chat', 'Clipping', 'Glitch'].some((k) => this.scene.isActive(k))
      || this.game.scene.getScenes(true).some((sc) => sc !== this && modalOpen(sc));
    const game = this.activeGame();
    const ctx = !store.active || hidden ? '' : game ? 'game' : this.lobbyUp() ? 'lobby' : '';
    this.clockBox.setVisible(!!ctx);
    if (!ctx) {
      this.vignette.setVisible(false);
      return;
    }
    const t = store.d.time;
    const blink = Math.floor(time / 500) % 2 === 0;
    const hm = hhmm(t.minute).replace(':', blink || dayEnded() ? ':' : ' ');
    const key = `${ctx}|${t.day}|${hm}`;
    if (key !== this.clockKey) {
      this.clockKey = key;
      const day = ctx === 'game' ? `${weekday(t.day)} D${t.day}` : `${weekday(t.day)} · DIA ${t.day} ·`;
      this.clockDay.setText(day);
      this.clockTime.setText(hm);
      const w = this.clockDay.width + 4 + this.clockTime.width;
      this.clockPanel.clear();
      if (ctx === 'lobby') {
        drawPanel(this.clockPanel, 0, 0, w + 8, 11, 'dark');
        this.clockDay.setPosition(4, 3);
        this.clockTime.setPosition(4 + this.clockDay.width + 4, 3);
        this.clockBox.setPosition(2, 18);
      } else {
        this.clockDay.setPosition(0, 0);
        this.clockTime.setPosition(this.clockDay.width + 4, 0);
        this.clockBox.setPosition(178 - w, 5);
      }
    }
    // la pantalla se oscurece por los bordes de 3:30 a 4:00
    const sleepy = !settings.relaxed && t.minute >= WARN_AT && !this.scene.isActive('Dialog');
    this.vignette.setVisible(sleepy);
    if (sleepy) {
      const v = Math.min(1, (t.minute - WARN_AT) / (DAY_END - WARN_AT));
      this.vignette.setAlpha(0.3 + 0.65 * v + 0.05 * Math.sin(time / 400));
    }
  }

  /** 4:00 jugando en una mesa: al acabar la ronda te desmayas allí mismo y despiertas en la entrada. */
  private dayEndInGame(): void {
    if (this.scene.isActive('Lobby') || settings.relaxed) return;
    const game = this.activeGame();
    if (!game) return;
    this.time.delayedCall(1500, () => {
      if (!this.scene.isActive(game.scene.key) || !dayEnded()) return;
      if (this.scene.isActive('Dialog')) this.scene.stop('Dialog');
      const room = (game as unknown as { room?: string }).room ?? store.d.room;
      this.enqueue({ text: 'Las 4:00... se te cierran los ojos encima de la mesa.', color: PAL.orange });
      game.cameras.main.fadeOut(800, 0, 0, 0);
      game.cameras.main.once('camerafadeoutcomplete', () => game.scene.start('Lobby', { room, passout: true }));
    });
  }

  /** 19:00 jugando en una mesa de la sala donde está Gilliguayo: se levanta y se va. */
  private gilliInGame(): void {
    if (this.scene.isActive('Lobby')) return;
    const game = this.activeGame();
    if (!game) return;
    const room = (game as unknown as { room?: string }).room ?? '';
    // ¿estaba Gilliguayo en esta sala justo antes de las 19:00?
    if (!onShift('gilliguayo', room, parseHM('19:00') - 1)) return;
    this.time.delayedCall(700, () => {
      if (!this.scene.isActive(game.scene.key)) return;
      duckMusic(true);
      dramaticCloseUp(this, 'portrait-gilliguayo', 'portrait-gilliguayo_serio', 'Gilliguayo', () => {
        witnessGilliLeave();
        this.scene.launch('Dialog', {
          lines: [lineOf('gilli_leave_table'), gilliLeaveLine()],
          pauseClock: true,
          onEnd: () => duckMusic(false),
        });
      });
    });
  }

  create(): void {
    this.buildClock();
    this.offs.push(
      bus.on('clock:dayend', () => this.dayEndInGame()),
      bus.on('clock:at', (at: string) => at === '19:00' && this.gilliInGame()),
    );
    this.floppy = this.add.image(this.scale.width - 10, this.scale.height - 10, 'icon-floppy').setVisible(false).setDepth(100);
    this.offs.push(
      bus.on('save:start', () => {
        this.saving = true;
        this.saveShownAt = this.time.now;
        this.floppy.setVisible(true);
      }),
      bus.on('save:end', () => {
        this.saving = false;
      }),
      bus.on('sfx', (n: SfxName) => sfx(n)),
      bus.on('toast', (m: ToastMsg | string) => this.enqueue(typeof m === 'string' ? { text: m } : m)),
    );
    this.events.once('shutdown', () => this.offs.forEach((f) => f()));
    if (IS_DEV) {
      this.input.keyboard?.on('keydown-F9', () => {
        if (!store.active || this.scene.isActive('Debug')) return;
        const top = this.game.scene.getScenes(true).filter((s) => !['UI', 'Debug', 'Dialog'].includes(s.scene.key)).pop();
        if (!top) return;
        top.scene.pause();
        this.scene.launch('Debug', { from: top.scene.key });
      });
    }
    // avisos de juego responsable
    this.offs.push(
      bus.on('reminder', (min: number) =>
        this.enqueue({ text: `Llevas ${min} minutos jugando. ¿Un descanso? (Ajustes > Aviso de tiempo)`, color: PAL.cyan }),
      ),
    );
  }

  update(time: number): void {
    this.updateClock(time);
    if (!this.floppy.visible) return;
    const elapsed = time - this.saveShownAt;
    // Parpadeo; se mantiene al menos 900 ms para que se vea.
    this.floppy.setAlpha(Math.floor(elapsed / 150) % 2 ? 0.35 : 1);
    if (!this.saving && elapsed > 900) this.floppy.setVisible(false);
  }

  private enqueue(m: ToastMsg): void {
    this.queue.push(m);
    if (!this.toastBusy) this.next();
  }

  private next(): void {
    const m = this.queue.shift();
    if (!m) {
      this.toastBusy = false;
      return;
    }
    this.toastBusy = true;
    const W = this.scale.width;
    const t = txt(this, 0, 0, m.text, { wrap: 240, align: 'center', color: m.color ?? PAL.white });
    const iconW = m.icon ? 10 : 0;
    const w = Math.min(260, t.width + 16 + iconW);
    const h = t.height + 10;
    const g = this.add.graphics();
    drawPanel(g, 0, 0, w, h, 'gold');
    t.setPosition(8 + iconW, 6);
    const parts: Phaser.GameObjects.GameObject[] = [g, t];
    if (m.icon) parts.push(this.add.image(8, h / 2, m.icon).setOrigin(0, 0.5));
    const c = this.add.container(Math.round((W - w) / 2), -h - 2, parts).setDepth(90);
    hdOccluder(c);
    this.tweens.add({
      targets: c,
      y: 4,
      duration: 220,
      ease: 'Back.out',
      onComplete: () => {
        this.time.delayedCall(1800 + m.text.length * 25, () => {
          this.tweens.add({
            targets: c,
            y: -h - 2,
            duration: 180,
            onComplete: () => {
              c.destroy();
              this.next();
            },
          });
        });
      },
    });
  }
}

export function toast(text: string, color?: string, icon?: string): void {
  bus.emit('toast', { text, color, icon });
}
