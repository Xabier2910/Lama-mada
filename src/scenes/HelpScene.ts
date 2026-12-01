import { hdPortrait } from '../ui/hdOverlay';
import { PORTRAIT_SCALE } from '../gfx/portraitHD';
import Phaser from 'phaser';
import { txt, mini, Btn, Menu, drawPanel, blocker } from '../ui/widgets';
import { PAL, COL } from '../gfx/palette';
import { sfx } from '../audio/sfx';
import { tutorial, type HelpBet } from '../story/tutorials';
import { cards as parseCards, cardFrame, isRed, rankLabel, type Card } from '../games/cards';
import { RED_NUMBERS } from '../games/rouletteNumbers';
import type { DialogData } from './DialogScene';

type Tab = 'how' | 'bets' | 'pays' | 'tips';
const TABS: [Tab, string][] = [
  ['how', 'CÓMO JUGAR'],
  ['bets', 'APUESTAS'],
  ['pays', 'PAGOS'],
  ['tips', 'CONSEJOS'],
];

interface Block {
  h: number;
  draw: (y: number) => Phaser.GameObjects.GameObject[];
}

const TOP = 40;
const BOTTOM = 156;

/** Ranking de manos de póker con ejemplos (para Hold'em y video póker). */
export const HAND_RANKING: [string, string][] = [
  ['Escalera real', 'TS JS QS KS AS'],
  ['Escalera de color', '5H 6H 7H 8H 9H'],
  ['Póker', '9S 9H 9D 9C 2S'],
  ['Full', 'KS KH KD 4C 4S'],
  ['Color', '2D 6D 9D JD KD'],
  ['Escalera', '5S 6H 7D 8C 9S'],
  ['Trío', '7S 7H 7D 2C KS'],
  ['Doble pareja', '5S 5H 9D 9C KS'],
  ['Pareja', 'JS JH 4D 8C 2S'],
  ['Carta alta', 'AS 9H 6D 4C 2S'],
];

/**
 * Ventana de ayuda en 4 pestañas: cómo jugar, apuestas (con dibujo), pagos y consejos de Daniel.
 */
export class HelpScene extends Phaser.Scene {
  private game_ = '';
  private from = '';
  private tab: Tab = 'how';
  private page = 0;
  private pages: Block[][] = [];
  private content: Phaser.GameObjects.GameObject[] = [];
  private tabBtns: Btn[] = [];
  private pageText!: Phaser.GameObjects.BitmapText;
  private menu?: Menu;

  constructor() {
    super('Help');
  }

  create(data: { game: string; from: string; tab?: Tab }): void {
    this.game_ = data.game;
    this.from = data.from;
    this.tab = data.tab ?? 'how';
    this.page = 0;
    this.content = [];
    const tut = tutorial(this.game_);
    blocker(this, 0.75);
    const g = this.add.graphics();
    drawPanel(g, 4, 3, 312, 174, 'neon');
    txt(this, 160, 8, `AYUDA · ${tut?.title ?? ''}`.toUpperCase(), { origin: [0.5, 0], color: PAL.pink });
    let tx = 10;
    this.tabBtns = TABS.map(([k, label]) => {
      const w = label.length * 8 + 6;
      const b = new Btn(this, tx, 20, label, () => this.setTab(k), { w, h: 14 });
      tx += w + 2;
      return b;
    });
    this.pageText = mini(this, 160, 163, '', 'cyan').setOrigin(0.5, 0);
    const prev = new Btn(this, 128, 160, '<', () => this.flip(-1), { w: 18, h: 13 });
    const next = new Btn(this, 174, 160, '>', () => this.flip(1), { w: 18, h: 13 });
    const tutBtn = new Btn(this, 10, 160, 'VER TUTORIAL', () => this.replay(), { w: 104, h: 13, style: 'gold' });
    const close = new Btn(this, 250, 160, 'CERRAR', () => this.close(), { w: 60, h: 13 });
    this.menu = new Menu(this, [...this.tabBtns, tutBtn, prev, next, close], () => this.close(), true);
    this.input.keyboard?.on('keydown-H', () => this.close());
    this.input.keyboard?.on('keydown-ONE', () => this.setTab('how'));
    this.input.keyboard?.on('keydown-TWO', () => this.setTab('bets'));
    this.input.keyboard?.on('keydown-THREE', () => this.setTab('pays'));
    this.input.keyboard?.on('keydown-FOUR', () => this.setTab('tips'));
    this.input.keyboard?.on('keydown-PAGE_DOWN', () => this.flip(1));
    this.input.keyboard?.on('keydown-PAGE_UP', () => this.flip(-1));
    this.setTab(this.tab);
  }

  private setTab(t: Tab): void {
    this.tab = t;
    this.page = 0;
    this.tabBtns.forEach((b, i) => b.setSelected(TABS[i][0] === t));
    this.pages = this.paginate(this.blocks(t));
    this.render();
  }

  private flip(d: number): void {
    const n = this.page + d;
    if (n < 0 || n >= this.pages.length) return;
    this.page = n;
    sfx('blip');
    this.render();
  }

  private paginate(blocks: Block[]): Block[][] {
    const pages: Block[][] = [[]];
    let h = 0;
    for (const b of blocks) {
      if (h + b.h > BOTTOM - TOP && pages[pages.length - 1].length) {
        pages.push([]);
        h = 0;
      }
      pages[pages.length - 1].push(b);
      h += b.h;
    }
    return pages;
  }

  private render(): void {
    this.content.forEach((o) => o.destroy());
    this.content = [];
    let y = TOP;
    for (const b of this.pages[this.page] ?? []) {
      this.content.push(...b.draw(y));
      y += b.h;
    }
    this.pageText.setText(this.pages.length > 1 ? `${this.page + 1}/${this.pages.length}` : '');
  }

  private textBlock(s: string, color: string = PAL.white, x = 14, wrap = 290): Block {
    const probe = txt(this, -999, -999, s, { wrap, lineSpacing: 2 });
    const h = probe.height + 4;
    probe.destroy();
    return { h, draw: (y) => [txt(this, x, y, s, { wrap, color, lineSpacing: 2 })] };
  }

  private blocks(t: Tab): Block[] {
    const help = tutorial(this.game_)?.help;
    if (!help) return [this.textBlock('Este minijuego no tiene ayuda detallada.')];
    switch (t) {
      case 'how':
        return help.how.map((l, i) => this.textBlock(l, i === 0 ? PAL.gold : PAL.white));
      case 'tips':
        return [
          {
            h: 36,
            draw: (y) => [
              hdPortrait(this.add.image(14, y, 'portrait-daniel').setOrigin(0).setScale(PORTRAIT_SCALE)),
              txt(this, 52, y + 4, 'Consejos de Daniel', { color: PAL.cyan }),
              mini(this, 52, y + 16, 'LAS MATEMATICAS NO MIENTEN', 'gold'),
            ],
          },
          ...help.tips.map((l) => this.textBlock(`· ${l}`)),
        ];
      case 'bets':
        return help.bets.map((b) => this.betBlock(b));
      case 'pays': {
        if (help.pays === 'ranking') return HAND_RANKING.map(([name, cs]) => this.rankRow(name, parseCards(cs)));
        const rows = help.pays === 'paytable' ? this.paytableFromGame() : help.pays;
        return rows.map(([a, b], i) => ({
          h: 12,
          draw: (y) => {
            const r = this.add.rectangle(12, y - 1, 296, 11, i % 2 ? COL.night2 : COL.night1).setOrigin(0);
            return [r, txt(this, 16, y + 1, a, { color: PAL.white }), txt(this, 304, y + 1, b, { color: PAL.gold, origin: [1, 0] })];
          },
        }));
      }
    }
  }

  private paytableFromGame(): [string, string][] {
    const s = this.scene.get(this.from) as unknown as { helpPaytable?: () => [string, string][] };
    return s?.helpPaytable?.() ?? [];
  }

  private betBlock(b: HelpBet): Block {
    const probe = txt(this, -999, -999, b.text, { wrap: 170, lineSpacing: 2 });
    const h = Math.max(38, probe.height + 16);
    probe.destroy();
    return {
      h,
      draw: (y) => {
        const out: Phaser.GameObjects.GameObject[] = [
          txt(this, 14, y, b.name, { color: PAL.gold }),
          txt(this, 14, y + 11, b.text, { wrap: 170, lineSpacing: 2 }),
        ];
        const x0 = 196;
        if (b.cards) parseCards(b.cards).forEach((c, i) => out.push(this.add.image(x0 + i * 12, y, 'cards', cardFrame(c)).setOrigin(0)));
        if (b.dice) b.dice.forEach((v, i) => out.push(this.add.image(x0 + 10 + i * 16, y + 6, 'dice', v - 1).setOrigin(0)));
        if (b.nums) out.push(...this.miniRoulette(x0, y + 2, b.nums));
        if (b.slots)
          b.slots.forEach((sym, i) => {
            const key = `sym-${sym}`;
            out.push(this.add.rectangle(x0 + i * 20, y + 2, 18, 18, COL.white).setOrigin(0));
            if (this.textures.exists(key)) out.push(this.add.image(x0 + i * 20 + 9, y + 11, key).setScale(0.75));
            else out.push(mini(this, x0 + i * 20 + 7, y + 8, sym === '-' ? '' : sym, 'dark'));
          });
        return out;
      },
    };
  }

  private miniRoulette(x: number, y: number, nums: number[]): Phaser.GameObjects.GameObject[] {
    const out: Phaser.GameObjects.GameObject[] = [];
    out.push(this.add.rectangle(x, y, 6, 21, COL.felt).setOrigin(0));
    for (let n = 1; n <= 36; n++) {
      const col = Math.floor((n - 1) / 3);
      const row = 2 - ((n - 1) % 3);
      const cx = x + 7 + col * 9;
      const cy = y + row * 7;
      out.push(this.add.rectangle(cx, cy, 8, 6, RED_NUMBERS.has(n) ? COL.red : COL.night0).setOrigin(0));
      if (nums.includes(n)) out.push(this.add.circle(cx + 4, cy + 3, 2, COL.gold));
    }
    return out;
  }

  private rankRow(name: string, cs: Card[]): Block {
    return {
      h: 23,
      draw: (y) => {
        const out: Phaser.GameObjects.GameObject[] = [txt(this, 14, y + 6, name, { color: PAL.white })];
        cs.forEach((c, i) => {
          const x = 180 + i * 18;
          out.push(this.add.rectangle(x, y, 16, 20, COL.white).setOrigin(0).setStrokeStyle(1, COL.grey2));
          out.push(mini(this, x + 2, y + 2, rankLabel(c.rank), isRed(c) ? 'red' : 'dark'));
          out.push(mini(this, x + 2, y + 10, ['S', 'H', 'D', 'C'][c.suit], isRed(c) ? 'red' : 'dark'));
        });
        return out;
      },
    };
  }

  private replay(): void {
    const from = this.scene.get(this.from) as unknown as { playTutorial?: (offer: boolean) => void };
    this.close();
    if (from?.playTutorial) from.playTutorial(true);
    else {
      const tut = tutorial(this.game_);
      if (tut) this.scene.launch('Dialog', { lines: tut.intro.map((t) => ({ s: 'daniel', t })), skippable: true } satisfies DialogData);
    }
  }

  private close(): void {
    sfx('back');
    this.menu?.destroy();
    this.scene.stop();
    this.scene.resume(this.from);
  }
}
