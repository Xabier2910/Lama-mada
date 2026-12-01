import { hdPortrait } from '../ui/hdOverlay';
import { PORTRAIT_SCALE } from '../gfx/portraitHD';
import { tpl } from '../story/specialEvents';
import type { PixelText } from '../gfx/pixelFont';
import Phaser from 'phaser';
import type { GameId, RoomId } from '../config';
import { store } from '../core/store';
import { bus } from '../core/events';
import { formatChips } from '../core/state';
import { txt, mini, Btn, drawPanel, confirmBox, modalOpen } from '../ui/widgets';
import { PAL } from '../gfx/palette';
import { sfx } from '../audio/sfx';
import { setTouchMode } from '../ui/touch';
import { settings } from '../core/settings';
import { tutorial, tutorialFlag, type PracticeStep } from '../story/tutorials';
import type { DialogData } from '../scenes/DialogScene';
import { checkBankruptcy } from '../story/progression';

/** Fichas de mentira para la ronda de práctica. */
const PRACTICE_CHIPS = 1000;

/**
 * Base de todas las mesas: fondo, cabecera con fichas, botón de salir, línea de mensajes
 * y liquidación de rondas a través del store (estadísticas + autoguardado).
 */
export abstract class CasinoScene extends Phaser.Scene {
  abstract readonly gameId: GameId;
  protected room: RoomId = 'entrance';
  protected variant?: string;
  /** Mientras es true no se puede salir de la mesa. */
  protected inRound = false;
  protected chipsText!: PixelText;
  protected msgText!: PixelText;
  protected exitBtn!: Btn;
  private offs: (() => void)[] = [];
  private displayedChips = 0;

  // ---- tutorial / práctica ----
  /** Ronda de práctica: las apuestas usan fichas de mentira. */
  protected practice = false;
  protected practiceChips = PRACTICE_CHIPS;
  private practiceSteps: PracticeStep[] = [];
  /** Guía con fichas reales (tutorial inicial del portero). */
  protected guiding = false;
  /** La escena se abrió desde el tutorial inicial. */
  protected guided = false;
  private guidePortrait = 'portrait-daniel';
  private onGuideEnd?: () => void;
  private practiceIdx = 0;
  private tutObjs: Phaser.GameObjects.GameObject[] = [];
  private tutArrow?: Phaser.GameObjects.Image;
  private practiceTag?: PixelText;
  /** Posiciones a las que puede señalar la flecha de Daniel (las registra cada juego). */
  protected tutTargets: Record<string, () => { x: number; y: number }> = {};
  private lastHint = 0;
  private hintsShown = new Set<string>();
  private hintObjs: Phaser.GameObjects.GameObject[] = [];
  /** Clave de tutorial (por defecto el id del juego). */
  protected tutorialId(): string {
    return this.gameId;
  }

  init(data: { room?: RoomId; variant?: string; guided?: boolean } = {}): void {
    this.room = data.room ?? store.d.room;
    this.variant = data.variant;
    this.guided = !!data.guided;
    this.guiding = false;
    this.guidePortrait = 'portrait-daniel';
    this.inRound = false;
    this.offs = [];
    this.practice = false;
    this.practiceChips = PRACTICE_CHIPS;
    this.practiceIdx = 0;
    this.tutObjs = [];
    this.tutTargets = {};
    this.hintsShown = new Set();
    this.hintObjs = [];
  }

  protected createBase(title: string, bg = 'bg-felt'): void {
    setTouchMode('games');
    this.add.image(0, 0, bg).setOrigin(0).setDepth(-100);
    const g = this.add.graphics().setDepth(500);
    drawPanel(g, 0, 0, 320, 15, 'dark');
    txt(this, 5, 4, title, { color: PAL.pink }).setDepth(501);
    this.add.image(184, 7, 'icon-chip').setDepth(501);
    this.displayedChips = this.shownChips();
    this.chipsText = txt(this, 192, 4, formatChips(this.displayedChips), { color: PAL.gold }).setDepth(501);
    this.exitBtn = new Btn(this, 272, 1, 'SALIR', () => this.leave(), { w: 46, h: 13, size: 8 });
    this.exitBtn.setDepth(502);
    if (tutorial(this.tutorialId())?.help) {
      new Btn(this, 254, 1, '?', () => this.openHelp(), { w: 16, h: 13, style: 'gold' }).setDepth(502);
      this.onKey('H', () => this.openHelp());
    }
    this.msgText = txt(this, 160, 0, '', { origin: [0.5, 0], color: PAL.white }).setDepth(400);
    this.onKey('ESC', () => this.leave());
    const onTouch = (e: Event) => {
      if ((e as CustomEvent).detail === 'menu') this.leave();
    };
    window.addEventListener('touchbutton', onTouch);
    this.offs.push(bus.on('chips', () => this.tweenChips()));
    this.events.once('shutdown', () => {
      this.offs.forEach((f) => f());
      window.removeEventListener('touchbutton', onTouch);
    });
    this.cameras.main.fadeIn(200, 0, 0, 0);
  }

  /** Atajo de teclado que se ignora si hay una ventana modal o diálogo abierto. */
  protected onKey(key: string, fn: () => void): void {
    this.input.keyboard?.on(`keydown-${key}`, () => {
      if (modalOpen(this) || this.scene.isActive('Dialog') || this.scene.isActive('Help')) return;
      fn();
    });
  }

  /** Llamar al final de create(): primera visita = tutorial de Daniel + práctica opcional. */
  protected maybeTutorial(): void {
    const id = this.tutorialId();
    const tut = tutorial(id);
    if (!tut || store.flag(tutorialFlag(id))) return;
    store.setFlag(tutorialFlag(id));
    this.time.delayedCall(350, () => this.playTutorial(true));
  }

  /** Muestra la explicación de Daniel (y ofrece la práctica). */
  playTutorial(offerPractice: boolean): void {
    const tut = tutorial(this.tutorialId());
    if (!tut) return;
    // después de la paliza del bar, Daniel te la "cobra" en su siguiente tutorial
    const bill = store.flag('beating_done') && !store.flag('beating_billed') ? tpl('daniel_bill_beating', {}) : [];
    if (bill.length) store.setFlag('beating_billed');
    const data: DialogData = {
      lines: [...bill, ...tut.intro.map((t) => ({ s: 'daniel', t }))],
      skippable: true,
      onEnd: () => {
        this.time.delayedCall(60, () => this.setInputEnabled(true));
        if (offerPractice && tut.practice.length) {
          confirmBox(this, '¿Una ronda de práctica con fichas de mentira?', 'SÍ', 'NO', (ok) => ok && this.startPractice());
        }
      },
    };
    this.setInputEnabled(false);
    this.scene.launch('Dialog', data);
  }

  /** Bloquea la entrada de la mesa mientras hay un diálogo encima. */
  protected setInputEnabled(on: boolean): void {
    this.input.enabled = on;
    if (this.input.keyboard) this.input.keyboard.enabled = on;
  }

  /** Abre un diálogo sobre la mesa (bloqueando la mesa mientras dura). */
  protected launchDialog(data: DialogData): void {
    this.setInputEnabled(false);
    const end = data.onEnd;
    this.scene.launch('Dialog', {
      ...data,
      onEnd: (out) => {
        this.time.delayedCall(60, () => this.setInputEnabled(true));
        end?.(out);
      },
    } satisfies DialogData);
  }

  /** Guía paso a paso con fichas de verdad (la usa el tutorial inicial). */
  protected startGuide(steps: PracticeStep[], portrait: string, onEnd: () => void): void {
    this.guiding = true;
    this.practiceSteps = steps;
    this.practiceIdx = 0;
    this.guidePortrait = portrait;
    this.onGuideEnd = onEnd;
    this.showPracticeStep();
  }

  protected startPractice(): void {
    const tut = tutorial(this.tutorialId());
    if (!tut?.practice.length) return;
    this.practice = true;
    this.practiceChips = PRACTICE_CHIPS;
    this.practiceSteps = tut.practice;
    this.practiceIdx = 0;
    this.practiceTag = txt(this, 184, 16, 'PRÁCTICA', { color: PAL.cyan }).setDepth(501);
    this.chipsText.setText(formatChips(this.practiceChips)).setColor(PAL.cyan);
    this.showPracticeStep();
  }

  private clearTut(): void {
    this.tutObjs.forEach((o) => o.destroy());
    this.tutObjs = [];
    this.tutArrow = undefined;
  }

  private showPracticeStep(): void {
    this.clearTut();
    const step = this.practiceSteps[this.practiceIdx];
    if (!step) return;
    const g = this.add.graphics().setDepth(950);
    const t = txt(this, 40, 22, step.text, { wrap: 236, color: PAL.white }).setDepth(951);
    const h = Math.max(30, t.height + 10);
    drawPanel(g, 2, 17, 280, h, 'gold');
    const p = this.add.image(5, 18, this.practice ? 'portrait-daniel' : this.guidePortrait).setOrigin(0).setDepth(951).setScale(PORTRAIT_SCALE);
    hdPortrait(p);
    p.setCrop(0, 0, 32, Math.min(32, h - 2));
    this.tutObjs.push(g, t, p);
    const target = this.tutTargets[step.target]?.();
    if (target) {
      this.tutArrow = this.add.image(target.x, target.y - 10, 'tut-arrow').setOrigin(0.5, 1).setDepth(960);
      this.tutObjs.push(this.tutArrow);
      this.tweens.add({ targets: this.tutArrow, y: target.y - 4, duration: 260, yoyo: true, repeat: -1 });
      this.tweens.add({ targets: this.tutArrow, alpha: 0.3, duration: 180, yoyo: true, repeat: -1 });
    }
  }

  /** Los juegos avisan de lo que hace el jugador; la práctica avanza si coincide. */
  protected tutEvent(name: string): void {
    if (!this.practice && !this.guiding) return;
    const step = this.practiceSteps[this.practiceIdx];
    if (!step || step.wait !== name) return;
    this.practiceIdx++;
    if (this.practiceIdx < this.practiceSteps.length) return this.showPracticeStep();
    if (this.guiding) {
      this.clearTut();
      this.guiding = false;
      this.onGuideEnd?.();
    } else this.endPractice();
  }

  protected endPractice(): void {
    this.clearTut();
    this.practice = false;
    this.practiceTag?.destroy();
    this.chipsText.setText(formatChips(this.shownChips())).setColor(PAL.gold);
    this.displayedChips = this.shownChips();
    this.launchDialog({
      lines: [{ s: 'daniel', t: '¡Práctica terminada! Ya sabes jugar. A partir de ahora, fichas de verdad. Pulsa ? o H si necesitas ayuda.' }],
    });
  }

  /** Bancarrota en modo historia: préstamo de Josebo o reinicio del capítulo. */
  protected bankruptcyCheck(): void {
    if (this.practice || this.inRound) return;
    const out = checkBankruptcy(store.d);
    if (out === 'none') return;
    store.requestSave('bankrupt');
    bus.emit('chips', store.chips);
    if (out === 'loan') {
      store.setFlag('loan_taken');
      this.launchDialog({ id: 'tito_loan' });
    }
    else
      this.launchDialog({
        id: 'chapter_restart',
        onEnd: () => {
          this.inRound = false;
          this.leave();
        },
      });
  }

  /** Pista contextual (si están activadas en Ajustes). */
  protected hint(key: string): void {
    if (!settings.hints) return;
    const text = tutorial(this.tutorialId())?.hints[key];
    if (!text || this.hintsShown.has(key) || this.time.now - this.lastHint < 4000) return;
    this.hintsShown.add(key);
    this.lastHint = this.time.now;
    this.hintObjs.forEach((o) => o.destroy());
    const t = mini(this, 0, 0, text.toUpperCase(), 'dark');
    t.setMaxWidth(150);
    const w = Math.min(156, t.width + 8);
    const h = t.height + 6;
    const x = 4;
    const y = 114 - h;
    const g = this.add.graphics().setDepth(940);
    g.fillStyle(0xfff3a8, 1).fillRect(x, y, w, h).fillRect(x + 6, y + h, 4, 3);
    g.lineStyle(1, 0x0b0618, 1).strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    t.setPosition(x + 4, y + 3).setDepth(941);
    const icon = this.add.image(x + 8, y + h + 10, 'portrait-daniel').setScale(0.5 * PORTRAIT_SCALE).setDepth(941);
    this.hintObjs = [g, t, icon];
    this.time.delayedCall(4500, () => {
      if (this.hintObjs[0] === g) {
        this.hintObjs.forEach((o) => o.destroy());
        this.hintObjs = [];
      }
    });
  }

  /** Tabla de pagos para la ayuda (los juegos con tabla propia la sobrescriben). */
  helpPaytable(): [string, string][] {
    return [];
  }

  openHelp(): void {
    if (this.scene.isActive('Help') || this.scene.isActive('Dialog')) return;
    sfx('select');
    this.scene.pause();
    this.scene.launch('Help', { game: this.tutorialId(), from: this.scene.key });
  }

  // ---- fichas (reales o de práctica) ----

  /** Fichas disponibles (de mentira durante la práctica). */
  protected available(): number {
    return this.practice ? this.practiceChips : store.chips;
  }

  /** Devuelve fichas apostadas que no se han jugado (retirar del tapete). */
  protected refund(amount: number): void {
    if (amount <= 0) return;
    if (this.practice) {
      this.practiceChips += amount;
      this.chipsText.setText(formatChips(this.practiceChips));
    } else store.refundBet(this.gameId, amount);
  }

  /** Descuenta una apuesta: de la práctica o del saldo real. */
  protected wager(amount: number): boolean {
    if (this.practice) {
      if (amount > this.practiceChips) {
        sfx('error');
        this.setMsg('No tienes fichas de práctica suficientes.', PAL.red);
        return false;
      }
      this.practiceChips -= amount;
      this.chipsText.setText(formatChips(this.practiceChips));
      return true;
    }
    if (!this.canBet(amount)) return false;
    return store.placeBet(this.gameId, amount);
  }

  /** Animación de contador de fichas. */
  /** Fichas que se muestran arriba (en el Hold'em, también las que tienes en la mesa). */
  protected shownChips(): number {
    return store.chips;
  }

  protected tweenChips(): void {
    if (this.practice) return;
    const target = this.shownChips();
    const from = this.displayedChips;
    // una sola animación a la vez (si no, una antigua puede dejar el contador en un valor viejo)
    this.chipTween?.stop();
    if (from === target) {
      this.chipsText.setText(formatChips(target));
      return;
    }
    this.chipTween = this.tweens.addCounter({
      from,
      to: target,
      duration: Math.min(800, Math.abs(target - from) * 2 + 150),
      onUpdate: (tw) => {
        this.displayedChips = Math.round(tw.getValue() ?? target);
        this.chipsText.setText(formatChips(this.displayedChips));
      },
    });
  }

  private chipTween?: Phaser.Tweens.Tween;

  protected setMsg(s: string, color: string = PAL.white, y = 150): void {
    this.msgText.setText(s).setColor(color).setY(y);
  }

  /** Comprueba si se puede apostar; muestra el motivo si no. */
  protected canBet(amount: number): boolean {
    const b = store.betBlock(amount);
    if (b === 'chips') {
      sfx('error');
      this.setMsg('No tienes fichas suficientes.', PAL.red);
      return false;
    }
    if (b === 'limit') {
      sfx('error');
      this.setMsg('Límite de pérdidas alcanzado (Ajustes).', PAL.orange);
      return false;
    }
    return true;
  }

  /** Cierra la ronda: abona y registra estadísticas. */
  protected finishRound(returned: number, extra: Record<string, unknown> = {}): number {
    if (this.practice) {
      this.practiceChips += Math.floor(returned);
      this.chipsText.setText(formatChips(this.practiceChips));
      this.inRound = false;
      const net = Math.floor(returned) - (extra.wagered as number ?? 0);
      this.time.delayedCall(900, () => this.tutEvent('result'));
      return net;
    }
    const r = store.resolveRound(this.gameId, returned, extra);
    this.inRound = false;
    bus.emit('round:after', this, r);
    if (this.guiding) this.time.delayedCall(900, () => this.tutEvent('result'));
    this.time.delayedCall(400, () => this.bankruptcyCheck());
    return r.net;
  }

  /** Cartel flotante de premio. */
  protected floatText(x: number, y: number, s: string, variant: 'gold' | 'red' | 'cyan' | 'pink' | '' = 'gold'): void {
    const t = mini(this, x, y, s, variant).setOrigin(0.5).setDepth(800);
    this.tweens.add({ targets: t, y: y - 14, alpha: 0, delay: 600, duration: 900, onComplete: () => t.destroy() });
  }

  /** Banner de gran premio. */
  protected bigWin(text: string): void {
    sfx('bigwin');
    const t = txt(this, 160, 80, text, { size: 16, color: PAL.gold, origin: [0.5, 0.5] }).setDepth(900);
    t.setScale(0.2);
    this.tweens.add({ targets: t, scale: 1, duration: 300, ease: 'Back.out' });
    this.tweens.add({ targets: t, alpha: 0, delay: 1600, duration: 400, onComplete: () => t.destroy() });
  }

  leave(): void {
    if (this.inRound) {
      sfx('error');
      this.setMsg('Termina la ronda antes de levantarte.', PAL.orange);
      return;
    }
    if (this.scene.isActive('Dialog')) return;
    sfx('back');
    store.requestSave('leave');
    this.cameras.main.fadeOut(180, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Lobby', { room: this.room }));
  }
}
