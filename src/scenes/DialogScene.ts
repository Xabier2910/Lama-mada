import { hdPortrait } from '../ui/hdOverlay';
import { PORTRAIT_SCALE } from '../gfx/portraitHD';
import type { PixelText } from '../gfx/pixelFont';
import Phaser from 'phaser';
import { store } from '../core/store';
import { lt } from '../core/i18n';
import { msPerChar } from '../core/settings';
import { txt, Btn, Menu, drawPanel } from '../ui/widgets';
import { PAL } from '../gfx/palette';
import { sfx } from '../audio/sfx';
import { DIALOGS, runActions, type ActionOutcome } from '../story/storyState';
import { checkCond, seenFlag, type DialogDef, type DialogLine, type DialogChoice } from '../story/dialogEngine';
import { resolveEvent } from '../story/specialEvents';

export interface DialogData {
  id?: string;
  lines?: DialogLine[];
  onEnd?: (out: ActionOutcome) => void;
  /** Muestra un botón SALTAR que termina el diálogo de golpe. */
  skippable?: boolean;
  /** Para el reloj del juego mientras dura (además de los diálogos "important"). */
  pauseClock?: boolean;
  /** Opciones para un diálogo hecho con `lines` (p. ej. los piques). */
  choices?: DialogChoice[];
  /** Personaje con el que se puede "Hablar libremente" (chat con IA) al final de sus opciones. */
  chatWith?: string;
}

const LINES_PER_PAGE = 4;

/**
 * Cuadro de diálogo estilo RPG: retrato pixelado, nombre, efecto máquina de escribir,
 * paginación y opciones de respuesta. Se lanza encima de la escena actual.
 */
export class DialogScene extends Phaser.Scene {
  private out!: ActionOutcome;
  private onEnd?: (out: ActionOutcome) => void;
  private queue: { s: string; page: string }[] = [];
  private current?: DialogDef;
  private currentId?: string;
  private body!: PixelText;
  private nameText!: PixelText;
  private nameBg!: Phaser.GameObjects.Graphics;
  private portrait!: Phaser.GameObjects.Image;
  private arrow!: Phaser.GameObjects.Image;
  private full = '';
  private shown = 0;
  private typing = false;
  private acc = 0;
  private choiceObjs: Phaser.GameObjects.GameObject[] = [];
  private choiceMenu?: Menu;
  private keyHandler!: (e: KeyboardEvent) => void;
  private measure!: PixelText;
  private chain = 0;
  private holdClock = false;
  private chatWith?: string;
  private chatOffered = false;

  constructor() {
    super('Dialog');
  }

  create(data: DialogData): void {
    this.out = { opens: [], events: [] };
    this.onEnd = data.onEnd;
    this.holdClock = !!(data.pauseClock || data.skippable);
    this.chatWith = data.chatWith;
    this.chatOffered = false;
    this.queue = [];
    this.choiceObjs = [];
    this.choiceMenu = undefined;
    this.chain = 0;
    this.finished = false;
    const g = this.add.graphics();
    drawPanel(g, 2, 124, 316, 54, 'dark');
    this.nameBg = this.add.graphics();
    this.nameText = txt(this, 12, 115, '', { color: PAL.gold });
    this.portrait = this.add.image(8, 132, 'portrait-player').setOrigin(0).setScale(PORTRAIT_SCALE);
    hdPortrait(this.portrait);
    this.body = txt(this, 46, 131, '', { wrap: 266, lineSpacing: 3 });
    this.measure = txt(this, -999, -999, '', { wrap: 266, lineSpacing: 3 }).setVisible(false);
    this.arrow = this.add.image(308, 172, 'icon-down').setVisible(false);
    this.tweens.add({ targets: this.arrow, y: 174, duration: 300, yoyo: true, repeat: -1 });

    this.keyHandler = (e: KeyboardEvent) => {
      if (this.choiceMenu) return;
      if (['Enter', 'Space', 'KeyE'].includes(e.code)) this.advance();
    };
    this.input.keyboard?.on('keydown', this.keyHandler);
    this.input.on('pointerup', () => {
      if (!this.choiceMenu) this.advance();
    });
    const onTouchE = (e: Event) => {
      if ((e as CustomEvent).detail === 'e' && !this.choiceMenu) this.advance();
    };
    window.addEventListener('touchbutton', onTouchE);
    this.events.once('shutdown', () => {
      this.input.keyboard?.off('keydown', this.keyHandler);
      window.removeEventListener('touchbutton', onTouchE);
    });

    if (data.skippable) {
      const skip = new Btn(this, 268, 2, 'SALTAR', () => this.finish(), { w: 50, h: 13, style: 'neon' });
      skip.setDepth(10);
      this.input.keyboard?.on('keydown-ESC', () => this.finish());
    }
    if (data.id) this.startDialog(data.id);
    else if (data.lines) this.startLines(data.lines, data.choices);
    else this.finish();
  }

  private replaceTokens(s: string): string {
    return s.split('{name}').join(store.data?.name ?? 'Forastero');
  }

  private startDialog(id: string): void {
    const def = DIALOGS.dialogs[id];
    if (!def || ++this.chain > 20) {
      this.finish();
      return;
    }
    this.current = def;
    this.currentId = id;
    this.enqueue(def.lines);
    this.nextPage();
  }

  private startLines(lines: DialogLine[], choices?: DialogChoice[]): void {
    this.current = { lines, choices };
    this.currentId = undefined;
    this.enqueue(lines);
    this.nextPage();
  }

  private enqueue(lines: DialogLine[]): void {
    this.queue = [];
    for (const l of lines) {
      const text = this.replaceTokens(lt(l.t));
      const wrapW = l.s === 'narrator' ? 300 : 266;
      this.measure.setWordWrapWidth(wrapW);
      const wrapped = this.measure.getWrappedText(text);
      for (let i = 0; i < wrapped.length; i += LINES_PER_PAGE)
        this.queue.push({ s: l.s, page: wrapped.slice(i, i + LINES_PER_PAGE).join('\n') });
    }
  }

  private setSpeaker(s: string): void {
    const narrator = s === 'narrator';
    const sp = DIALOGS.speakers[s];
    const name = s === 'player' ? store.data?.name ?? '' : sp ? lt(sp.name) : '';
    const portrait = s === 'player' ? 'portrait-player' : sp?.portrait ? `portrait-${sp.portrait}` : '';
    this.portrait.setVisible(!narrator && !!portrait && this.textures.exists(portrait));
    if (this.portrait.visible) this.portrait.setTexture(portrait);
    this.shineKey = this.portrait.visible && this.textures.exists(`${portrait}-shine`) ? portrait : '';
    this.talkKey = this.portrait.visible && this.textures.exists(`${portrait}-talk`) ? portrait : '';
    this.body.setX(narrator ? 10 : 46);
    this.body.setWordWrapWidth(narrator ? 300 : 266);
    this.body.setColor(narrator ? PAL.cyan : PAL.white);
    this.nameText.setText(name);
    this.nameBg.clear();
    if (name) drawPanel(this.nameBg, 6, 112, this.nameText.width + 12, 13, s === 'player' ? 'neon' : 'gold');
    this.nameText.setVisible(!!name);
  }

  private nextPage(): void {
    const p = this.queue.shift();
    if (!p) {
      this.endOfLines();
      return;
    }
    this.setSpeaker(p.s);
    this.full = p.page;
    this.shown = 0;
    this.acc = 0;
    this.typing = true;
    this.arrow.setVisible(false);
    this.body.setText('');
    if (msPerChar() === 0) this.completeTyping();
  }

  private completeTyping(): void {
    this.shown = this.full.length;
    this.body.setText(this.full);
    this.typing = false;
    this.arrow.setVisible(true);
  }

  private shineKey = '';
  /** Retratos que se mueven al hablar (el bigote de Gilliguayo). */
  private talkKey = '';

  update(t: number, dt: number): void {
    // retratos con brillo (el diente de oro de Beto)
    if (this.shineKey) this.portrait.setTexture(Math.floor(t / 450) % 4 === 0 ? `${this.shineKey}-shine` : this.shineKey);
    if (this.talkKey) this.portrait.setTexture(this.typing && Math.floor(t / 130) % 2 === 0 ? `${this.talkKey}-talk` : this.talkKey);
    if (!this.typing) return;
    const ms = msPerChar();
    this.acc += dt;
    let changed = false;
    while (this.acc >= ms && this.shown < this.full.length) {
      this.acc -= ms;
      this.shown++;
      changed = true;
      if (ms === 0) break;
    }
    if (changed) {
      this.body.setText(this.full.slice(0, this.shown));
      const ch = this.full[this.shown - 1];
      if (ch && ch !== ' ' && ch !== '\n') sfx('type');
    }
    if (this.shown >= this.full.length) this.completeTyping();
  }

  private advance(): void {
    if (this.typing) {
      this.completeTyping();
      return;
    }
    if (this.choiceMenu) return;
    sfx('blip');
    this.nextPage();
  }

  private endOfLines(): void {
    const def = this.current!;
    const local: ActionOutcome = { opens: [], events: [] };
    runActions(def.actions, local);
    this.merge(local);
    const choices = (def.choices ?? []).filter((c) => checkCond(c.when, store.d));
    if (this.currentId) store.setFlag(seenFlag(this.currentId));
    if (def.important) store.requestSave('dialog');
    if (local.goto) return this.startDialog(local.goto);
    if (this.handleInline(local)) return;
    if (choices.length) {
      this.showChoices(def);
      return;
    }
    if (def.next) return this.startDialog(def.next);
    // al acabar lo que tenía que decir, se le puede hablar libremente (chat con IA)
    if (this.chatWith && !this.chatOffered) return this.showChoices({ lines: [], choices: [{ t: 'Adiós.' }] });
    this.finish();
  }

  /** Pistas y eventos que continúan el diálogo. Devuelve true si se ha encadenado otro. */
  private handleInline(local: ActionOutcome): boolean {
    if (local.clue) {
      const r = resolveEvent('clue');
      if (r && 'dialog' in r) {
        this.startDialog(r.dialog);
        return true;
      }
    }
    for (const ev of local.events) {
      const r = resolveEvent(ev);
      if (!r) continue;
      this.out.events = this.out.events.filter((e) => e !== ev);
      if ('dialog' in r) this.startDialog(r.dialog);
      else this.startLines(r.lines);
      return true;
    }
    return false;
  }

  private merge(local: ActionOutcome): void {
    this.out.opens.push(...local.opens);
    this.out.events.push(...local.events);
  }

  private showChoices(def: DialogDef): void {
    const choices = (def.choices ?? []).filter((c) => checkCond(c.when, store.d));
    if (this.chatWith && !this.chatOffered) {
      this.chatOffered = true;
      choices.splice(Math.max(0, choices.length - 1), 0, { t: 'Hablar libremente', actions: [{ do: 'event', name: `free_talk:${this.chatWith}` }] });
    }
    const W = 214;
    const btns: Btn[] = [];
    let y = 0;
    choices.forEach((c) => {
      const disabled = c.cost !== undefined && store.chips < c.cost;
      const b = new Btn(this, 320 - W - 4, 0, `▸ ${lt(c.t)}`, () => this.pick(c), { w: W, wrap: true, disabled });
      btns.push(b);
      y += b.bh + 1;
    });
    let yy = 122 - y;
    btns.forEach((b) => {
      b.setY(Math.max(2, yy));
      yy += b.bh + 1;
    });
    this.choiceObjs = btns;
    this.arrow.setVisible(false);
    this.choiceMenu = new Menu(this, btns);
  }

  private clearChoices(): void {
    this.choiceMenu?.destroy();
    this.choiceMenu = undefined;
    this.choiceObjs.forEach((o) => o.destroy());
    this.choiceObjs = [];
  }

  private pick(c: NonNullable<DialogDef['choices']>[number]): void {
    if (c.cost !== undefined && store.chips < c.cost) {
      sfx('error');
      return;
    }
    this.clearChoices();
    const local: ActionOutcome = { opens: [], events: [] };
    runActions(c.actions, local);
    this.merge(local);
    if (local.goto) return this.startDialog(local.goto);
    if (this.handleInline(local)) return;
    if (c.goto) return this.startDialog(c.goto);
    this.finish();
  }

  private finished = false;

  /** ¿Para el reloj? Los diálogos importantes, los tutoriales y las escenas lo paran. */
  blocksClock(): boolean {
    return this.holdClock || !!this.current?.important;
  }

  /** Corta la conversación a medias (Gilliguayo a las 19:00, desmayo a las 4:00). */
  cut(): void {
    this.clearChoices();
    this.finish();
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    const out = this.out;
    store.requestSave('dialog');
    this.scene.stop();
    this.onEnd?.(out);
  }
}
