import Phaser from 'phaser';
import { store } from '../core/store';
import { settings } from '../core/settings';
import { txt, mini, Btn, Menu, blocker } from '../ui/widgets';
import { sfx } from '../audio/sfx';
import { hdPortrait } from '../ui/hdOverlay';
import { PORTRAIT_SCALE } from '../gfx/portraitHD';
import { contacts, contactName, contactPortrait, contactWhere } from '../ai/contacts';
import { rageLevel, RAGE_LABEL, gilliGone } from '../ai/chatState';

/** Busca de los 80: lista de contactos. Al tocar uno se abre el chat. */
export class PagerScene extends Phaser.Scene {
  private from = 'Lobby';

  constructor() {
    super('Pager');
  }

  create(data: { from?: string }): void {
    this.from = data.from ?? 'Lobby';
    const d = store.d;
    blocker(this, 0.8);
    const g = this.add.graphics();
    g.fillStyle(0x2a2d36, 1).fillRoundedRect(8, 4, 304, 172, 10);
    g.lineStyle(2, 0x0b0618, 1).strokeRoundedRect(8, 4, 304, 172, 10);
    g.fillStyle(0x0f2a1c, 1).fillRect(16, 22, 288, 136);
    for (let y = 23; y < 158; y += 2) g.fillStyle(0x000000, 0.12).fillRect(16, y, 288, 1);
    txt(this, 18, 9, 'BUSCA · CONTACTOS', { color: '#9cff9c' });
    if (!settings.aiChat) mini(this, 160, 162, 'CHAT DESACTIVADO EN AJUSTES', 'red').setOrigin(0.5, 0);
    else mini(this, 160, 162, 'TOCA UN CONTACTO PARA ESCRIBIRLE', '').setOrigin(0.5, 0).setAlpha(0.7);
    const btns: Btn[] = [];
    const list = contacts(d);
    list.forEach((id, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = 20 + col * 142;
      const y = 25 + row * 16.5;
      const b = new Btn(this, x, y, '', () => this.open(id), { w: 138, h: 15 });
      const pic = this.add.image(2, 1, contactPortrait(id, d)).setOrigin(0).setScale(PORTRAIT_SCALE * 0.4);
      b.add(pic);
      hdPortrait(pic);
      b.add(mini(this, 18, 2, contactName(id).toUpperCase(), 'gold'));
      const rage = rageLevel(id, d);
      const state = id === 'gilliguayo' && gilliGone(d) ? 'NO ESTA' : rage >= 2 ? RAGE_LABEL[rage] : contactWhere(id, d).toUpperCase();
      b.add(mini(this, 18, 8, state.slice(0, 30), rage >= 2 ? 'red' : 'cyan'));
      btns.push(b);
    });
    const close = new Btn(this, 262, 7, 'SALIR', () => this.close(), { w: 44, h: 12, size: 8 });
    btns.push(close);
    new Menu(this, btns, () => this.close());
    sfx('blip');
  }

  private open(id: string): void {
    sfx('select');
    this.scene.stop();
    this.scene.launch('Chat', { id, from: 'Pager' });
  }

  private close(): void {
    sfx('back');
    this.scene.stop();
    this.scene.resume(this.from);
  }
}
