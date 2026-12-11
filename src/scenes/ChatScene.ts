import Phaser from 'phaser';
import { store } from '../core/store';
import { settings } from '../core/settings';
import { hhmm } from '../core/time';
import { txt, mini, Btn, blocker } from '../ui/widgets';
import { PAL } from '../gfx/palette';
import { sfx } from '../audio/sfx';
import { hdPortrait } from '../ui/hdOverlay';
import { PORTRAIT_SCALE } from '../gfx/portraitHD';
import { toast } from './UIScene';
import { sendChat, chatHealth } from '../ai/chatClient';
import { contactName, contactPortrait, contactWhere } from '../ai/contacts';
import { buildContext, cannedReply, applyReply, session, chatSave, countMessage, usageToday, rageLevel, RAGE_LABEL } from '../ai/chatState';

type Line = { who: 'me' | 'them' | 'sys'; text: string };

/** Lo que se ve en pantalla de cada conversación (se mantiene mientras dure la partida abierta). */
const shown = new Map<string, Line[]>();

let coverage: { ok: boolean; at: number } | null = null;

/** ¿Hay cobertura? (se comprueba como mucho una vez por minuto) */
async function hasCoverage(): Promise<boolean> {
  if (coverage && Date.now() - coverage.at < 60_000) return coverage.ok;
  const ok = await chatHealth();
  coverage = { ok, at: Date.now() };
  return ok;
}

const MAX_CHARS = 300;
const LCD = 0x0f2a1c;
const LCD_TEXT = '#9cff9c';

/**
 * Chat con un personaje: un busca de los 80 con pantalla de cristal líquido. Se escribe con el teclado
 * del iPad (un campo de texto HTML encima del juego) y la respuesta sale con efecto de máquina de escribir.
 */
export class ChatScene extends Phaser.Scene {
  private id = '';
  private from = 'Lobby';
  private inPerson = false;
  private input_?: HTMLInputElement;
  private layer!: Phaser.GameObjects.Container;
  private status!: Phaser.GameObjects.BitmapText;
  private counter!: Phaser.GameObjects.BitmapText;
  private waiting = false;
  private typingLine: Line | null = null;
  private typed = 0;
  private dots?: Phaser.GameObjects.BitmapText;
  private onResize = () => this.placeInput();

  constructor() {
    super('Chat');
  }

  create(data: { id: string; from?: string; inPerson?: boolean }): void {
    this.id = data.id;
    this.from = data.from ?? 'Lobby';
    this.inPerson = !!data.inPerson;
    this.waiting = false;
    this.typingLine = null;
    const d = store.d;
    blocker(this, 0.8);
    // carcasa del busca
    const g = this.add.graphics();
    g.fillStyle(0x2a2d36, 1).fillRoundedRect(8, 4, 304, 172, 10);
    g.lineStyle(2, 0x0b0618, 1).strokeRoundedRect(8, 4, 304, 172, 10);
    g.fillStyle(0x3d424e, 1).fillRoundedRect(11, 7, 298, 166, 8);
    g.fillStyle(LCD, 1).fillRect(18, 14, 284, 128);
    g.lineStyle(1, 0x5df28a, 0.35).strokeRect(18, 14, 284, 128);
    for (let y = 15; y < 142; y += 2) g.fillStyle(0x000000, 0.12).fillRect(18, y, 284, 1);
    mini(this, 160, 166, this.inPerson ? 'CARA A CARA' : 'BUSCA NEON-87', '').setOrigin(0.5, 0).setAlpha(0.6);

    // cabecera: retrato, nombre y estado
    const pic = this.add.image(21, 16, contactPortrait(this.id, d)).setOrigin(0).setScale(PORTRAIT_SCALE * 0.62);
    hdPortrait(pic);
    txt(this, 45, 17, contactName(this.id), { color: LCD_TEXT });
    this.status = mini(this, 45, 28, '', 'cyan');
    this.counter = mini(this, 298, 31, '', '').setOrigin(1, 0).setAlpha(0.8);
    const close = new Btn(this, 258, 16, 'SALIR', () => this.close(), { w: 42, h: 12, size: 8 });
    void close;
    this.layer = this.add.container(0, 0);
    this.refreshStatus();
    void hasCoverage().then(() => this.refreshStatus());

    if (!shown.has(this.id)) shown.set(this.id, []);
    const lines = shown.get(this.id)!;
    if (!lines.length) {
      const mem = chatSave(d).memories[this.id];
      lines.push({ who: 'sys', text: this.inPerson ? `Estás con ${contactName(this.id)}. Escríbele lo que quieras.` : `Mensaje para ${contactName(this.id)}. Escribe y pulsa ENVIAR.` });
      if (mem) lines.push({ who: 'sys', text: '(Se acuerda de lo que hablasteis.)' });
    }
    this.render();

    // campo de texto HTML (teclado del iPad)
    this.createInput();
    new Btn(this, 246, 148, 'ENVIAR', () => this.send(), { w: 56, h: 16, style: 'gold' });
    this.input.keyboard?.on('keydown-ESC', () => this.close());
    // mientras escribes, el juego no se queda con las teclas (W, A, S, D, espacio...)
    if (this.game.input.keyboard) this.game.input.keyboard.enabled = false;
    this.events.once('shutdown', () => this.cleanup());
    sfx('blip');
  }

  private refreshStatus(): void {
    const d = store.d;
    const where = contactWhere(this.id, d).toUpperCase();
    const cov = coverage?.ok;
    const rage = RAGE_LABEL[rageLevel(this.id, d)];
    const s = !settings.aiChat ? 'CHAT DESACTIVADO EN AJUSTES' : cov === false ? 'NO HAY COBERTURA' : rage ? `${rage} · ${hhmm(d.time.minute)}` : `${where} · ${hhmm(d.time.minute)}`;
    this.status.setText(s);
    this.counter.setText(`HOY ${usageToday()}`);
  }

  private createInput(): void {
    const app = document.getElementById('app');
    if (!app) return;
    const el = document.createElement('input');
    el.type = 'text';
    el.maxLength = MAX_CHARS;
    el.placeholder = 'Escribe aquí...';
    el.autocomplete = 'off';
    el.setAttribute('autocapitalize', 'sentences');
    el.setAttribute('enterkeyhint', 'send');
    el.style.cssText =
      "position:absolute;z-index:7;box-sizing:border-box;border:2px solid #5df28a;background:#0f2a1c;color:#9cff9c;font-family:'Press Start 2P',monospace;padding:0 6px;outline:none;border-radius:2px;";
    el.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        this.send();
      } else if (e.key === 'Escape') this.close();
    });
    app.appendChild(el);
    this.input_ = el;
    this.placeInput();
    window.addEventListener('resize', this.onResize);
    // en ordenador, el cursor va directo al campo; en el iPad el teclado sale al tocarlo
    if (!('ontouchstart' in window)) setTimeout(() => el.focus(), 50);
  }

  /** Coloca el campo de texto sobre su hueco del busca. */
  private placeInput(): void {
    const el = this.input_;
    if (!el) return;
    const canvas = this.game.canvas;
    const rect = canvas.getBoundingClientRect();
    const host = (document.getElementById('app') as HTMLElement).getBoundingClientRect();
    const k = rect.width / this.scale.width;
    el.style.left = `${rect.left - host.left + 18 * k}px`;
    el.style.top = `${rect.top - host.top + 148 * k}px`;
    el.style.width = `${224 * k}px`;
    el.style.height = `${16 * k}px`;
    el.style.fontSize = `${Math.max(12, Math.round(6 * k))}px`;
  }

  private cleanup(): void {
    window.removeEventListener('resize', this.onResize);
    this.input_?.remove();
    this.input_ = undefined;
    if (this.game.input.keyboard) this.game.input.keyboard.enabled = true;
  }

  private add_(line: Line): void {
    shown.get(this.id)!.push(line);
    const lines = shown.get(this.id)!;
    if (lines.length > 40) lines.splice(0, lines.length - 40);
    this.render();
  }

  /** Dibuja los mensajes de abajo arriba (los que caben en la pantalla). */
  private render(): void {
    this.layer.removeAll(true);
    const lines = shown.get(this.id) ?? [];
    let y = 138;
    if (this.waiting) {
      this.dots = mini(this, 26, y - 7, '. . .', '').setAlpha(0.9);
      this.layer.add(this.dots);
      y -= 12;
    }
    for (let i = lines.length - 1; i >= 0 && y > 40; i--) {
      const l = lines[i];
      const text = l === this.typingLine ? l.text.slice(0, this.typed) : l.text;
      const color = l.who === 'me' ? PAL.pinkLight : l.who === 'them' ? LCD_TEXT : PAL.cyan;
      const t = txt(this, 0, 0, text || ' ', { wrap: 210, color, lineSpacing: 2 });
      const h = t.height;
      if (y - h < 40) {
        t.destroy();
        break;
      }
      y -= h;
      if (l.who === 'me') t.setPosition(298 - t.width, y);
      else t.setPosition(l.who === 'sys' ? 24 : 26, y);
      if (l.who === 'sys') t.setAlpha(0.75);
      this.layer.add(t);
      y -= 5;
    }
  }

  update(time: number): void {
    if (this.dots) this.dots.setText('. . .'.slice(0, 1 + (Math.floor(time / 300) % 3) * 2));
    // efecto máquina de escribir en la respuesta
    if (this.typingLine) {
      this.typed = Math.min(this.typingLine.text.length, this.typed + 1);
      if (this.typed % 3 === 0) sfx('type');
      if (this.typed >= this.typingLine.text.length) this.typingLine = null;
      this.render();
    }
  }

  private async send(): Promise<void> {
    const el = this.input_;
    if (!el || this.waiting) return;
    const text = el.value.trim().slice(0, MAX_CHARS);
    if (!text) return;
    el.value = '';
    sfx('select');
    this.add_({ who: 'me', text });
    const d = store.d;
    if (!settings.aiChat) return this.add_({ who: 'sys', text: 'El chat con IA está desactivado en Ajustes.' });
    const canned = cannedReply(this.id, d);
    if (canned) return this.add_({ who: 'sys', text: canned });

    const hist = session(this.id);
    const messages = [...hist, { role: 'user' as const, content: text }].slice(-10);
    this.waiting = true;
    this.render();
    const res = await sendChat({ character: this.id, messages, memory: chatSave(d).memories[this.id] ?? '', context: buildContext(this.id, d, this.inPerson) });
    this.waiting = false;
    this.dots = undefined;
    if (!this.scene.isActive()) return;
    if (!res.ok) {
      if (res.reason === 'nocoverage') {
        coverage = { ok: false, at: Date.now() };
        this.refreshStatus();
        return this.add_({ who: 'sys', text: 'No hay cobertura.' });
      }
      if (res.reason === 'too_long') return this.add_({ who: 'sys', text: 'Mensaje demasiado largo para el busca.' });
      return this.add_({
        who: 'sys',
        text: res.remainingToday === 0 ? 'Se han acabado los mensajes de hoy. Mañana más.' : `Demasiado rápido. Espera ${res.retryAfter ?? 60} segundos.`,
      });
    }
    coverage = { ok: true, at: Date.now() };
    hist.push({ role: 'user', content: text }, { role: 'assistant', content: res.reply });
    if (hist.length > 20) hist.splice(0, hist.length - 20);
    countMessage();
    const line: Line = { who: 'them', text: res.reply };
    this.typingLine = line;
    this.typed = 0;
    this.add_(line);
    const fx = applyReply(this.id, d, res);
    if (fx.furious) {
      // se añade ya (debajo de su respuesta); la máquina de escribir sigue con la respuesta
      shown.get(this.id)!.push({ who: 'sys', text: `(${contactName(this.id)} está FURIOSO. Sigue y verás.)` });
      sfx('error');
      this.cameras.main.shake(200, 0.01);
      toast(`${contactName(this.id)} está que echa humo.`, PAL.red);
    }
    this.refreshStatus();
  }

  private close(): void {
    sfx('back');
    this.scene.stop();
    if (this.from === 'Pager') this.scene.launch('Pager', { from: 'Lobby' });
    else this.scene.resume(this.from);
  }
}
