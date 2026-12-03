import { hdPortrait } from '../ui/hdOverlay';
import { PORTRAIT_SCALE } from '../gfx/portraitHD';
import { EGGS, eggFound } from '../story/easterEggs';
import { SECRET_COLLECTIBLES } from '../story/collectibleCount';
import { mainCollected } from '../story/collectibleCount';
import Phaser from 'phaser';
import { store } from '../core/store';
import { formatChips, formatPlayTime } from '../core/state';
import { txt, mini, Btn, Menu, drawPanel, blocker, confirmBox } from '../ui/widgets';
import { PAL, COL } from '../gfx/palette';
import { sfx } from '../audio/sfx';
import { COLLECTIBLES, QUESTS, questStep, friendship, FRIEND_MAX } from '../story/storyState';
import { ACHIEVEMENTS } from '../story/achievements';
import { TUTORIALS } from '../story/tutorials';
import { GAME_IDS, type GameId } from '../config';
import { exportCode } from '../save/codec';
import { showCode } from '../ui/htmlModal';
import { setTouchMode } from '../ui/touch';

type Tab = 'journal' | 'secrets' | 'quests' | 'friends' | 'help' | 'stats' | 'achievements';

const TABS: [Tab | 'settings' | 'exit', string][] = [
  ['journal', 'DIARIO'],
  ['secrets', 'SECRETOS'],
  ['quests', 'MISIONES'],
  ['friends', 'AMIGOS'],
  ['help', 'AYUDA'],
  ['stats', 'STATS'],
  ['achievements', 'LOGROS'],
  ['settings', 'AJUSTES'],
  ['exit', 'SALIR'],
];

const GAME_NAMES: Record<GameId, string> = {
  slots: 'Tragaperras',
  cursed: 'La Viuda',
  roulette: 'Ruleta',
  blackjack: 'Blackjack',
  holdem: "Hold'em",
  videopoker: 'Video póker',
  craps: 'Dados',
  baccarat: 'Baccarat',
  lukeng: 'Reto Lukeng',
  oier: 'Duelo Oier',
  arcade: 'Arcade',
  ibonardo: 'Doble o nada',
};

/** Menú de pausa: diario (coleccionables), misiones, amigos, tutoriales, estadísticas, logros, ajustes y salir. */
export class MenuScene extends Phaser.Scene {
  private from = 'Lobby';
  private tab: Tab = 'journal';
  private content: Phaser.GameObjects.GameObject[] = [];
  private tabBtns: Btn[] = [];
  private sel = 0;
  private page = 0;

  constructor() {
    super('Menu');
  }

  create(data: { from?: string; tab?: Tab }): void {
    this.from = data.from ?? 'Lobby';
    this.content = [];
    this.sel = 0;
    this.page = 0;
    setTouchMode('games');
    blocker(this, 0.8);
    const g = this.add.graphics();
    drawPanel(g, 2, 2, 78, 176, 'neon');
    drawPanel(g, 82, 2, 236, 176, 'dark');
    this.tabBtns = TABS.map(([k, label], i) =>
      new Btn(this, 6, 6 + i * 15, label, () => this.choose(k), { w: 70, h: 14, color: k === 'exit' ? PAL.red : PAL.white }),
    );
    mini(this, 41, 148, formatPlayTime(store.d.playTimeMs), 'cyan').setOrigin(0.5, 0);
    mini(this, 41, 156, `${formatChips(store.chips)} FICHAS`, 'gold').setOrigin(0.5, 0);
    mini(this, 41, 164, 'ESC: VOLVER', '').setOrigin(0.5, 0);
    new Menu(this, this.tabBtns, () => this.close());
    this.input.keyboard?.on('keydown-J', () => this.close());
    this.input.keyboard?.on('keydown-PAGE_DOWN', () => this.flip(1));
    this.input.keyboard?.on('keydown-PAGE_UP', () => this.flip(-1));
    this.events.on('resume', () => setTouchMode('games'));
    this.setTab(data.tab ?? 'journal');
  }

  private choose(k: Tab | 'settings' | 'exit'): void {
    if (k === 'settings') {
      this.scene.pause();
      this.scene.launch('Settings', { from: 'Menu' });
      return;
    }
    if (k === 'exit') {
      confirmBox(this, '¿Volver al título? La partida está guardada.', 'SÍ', 'NO', (ok) => ok && this.exitToTitle());
      return;
    }
    this.setTab(k);
  }

  private setTab(t: Tab): void {
    this.tab = t;
    this.page = 0;
    this.tabBtns.forEach((b, i) => b.setSelected(TABS[i][0] === t));
    this.render();
  }

  private flip(d: number): void {
    this.page = Math.max(0, this.page + d);
    this.render();
  }

  private clear(): void {
    this.content.forEach((o) => o.destroy());
    this.content = [];
  }

  private add_<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.content.push(o);
    return o;
  }

  private render(): void {
    this.clear();
    const d = store.d;
    const X = 90;
    switch (this.tab) {
      case 'journal': {
        this.add_(txt(this, X, 8, `DIARIO · ${mainCollected(d.collectibles)}/10 COLECCIONABLES`, { color: PAL.gold }));
        COLLECTIBLES.filter((c) => !SECRET_COLLECTIBLES.has(c.id)).forEach((c, i) => {
          const has = d.collectibles.includes(c.id);
          const x = X + 4 + (i % 5) * 44;
          const y = 24 + Math.floor(i / 5) * 30;
          const icon = c.kind === 'clipping' ? 'icon-clipping' : c.kind === 'photo' ? 'icon-photo' : 'icon-oldchip';
          const box = this.add_(this.add.rectangle(x, y, 40, 26, i === this.sel ? COL.night3 : COL.night1).setOrigin(0).setStrokeStyle(1, i === this.sel ? COL.gold : COL.grey3));
          box.setInteractive({ useHandCursor: true }).on('pointerup', () => {
            this.sel = i;
            sfx('blip');
            this.render();
          });
          this.add_(this.add.image(x + 20, y + 10, icon).setAlpha(has ? 1 : 0.15).setTint(has ? 0xffffff : 0x000000));
          this.add_(mini(this, x + 20, y + 19, has ? c.id.toUpperCase() : '???', has ? 'gold' : '').setOrigin(0.5, 0));
        });
        const c = COLLECTIBLES[this.sel];
        const has = d.collectibles.includes(c.id);
        if (has) {
          this.add_(txt(this, X, 88, c.title, { color: PAL.cyan, wrap: 222 }));
          this.add_(txt(this, X, 104, c.text, { wrap: 222, color: PAL.white, lineSpacing: 2 }));
          // recortes y ticket: botón para leerlos en grande
          const readable = c as { paper?: unknown; ticket?: unknown };
          if (readable.paper || readable.ticket)
            this.add_(
              new Btn(this, X + 170, 160, 'LEER', () => {
                sfx('select');
                this.scene.pause();
                this.scene.launch('Clipping', { id: c.id, from: 'Menu' });
              }, { w: 44, h: 13, style: 'gold' }),
            );
        } else {
          const hint = d.mode === 'free' ? 'Los coleccionables solo aparecen en el modo historia.' : c.from ? 'Se consigue completando una misión.' : 'Sigue buscando por el casino...';
          this.add_(txt(this, X, 92, `??? · ${hint}`, { wrap: 222, color: PAL.grey1 }));
        }
        this.input.keyboard?.removeAllListeners('keydown-RIGHT');
        this.input.keyboard?.on('keydown-RIGHT', () => this.tab === 'journal' && ((this.sel = (this.sel + 1) % 10), this.render()));
        this.input.keyboard?.on('keydown-LEFT', () => this.tab === 'journal' && ((this.sel = (this.sel + 9) % 10), this.render()));
        break;
      }
      case 'secrets': {
        // Secretos: un easter egg por página (+ coleccionables secretos al final)
        const found = EGGS.filter((e) => eggFound(e.id));
        const photos = COLLECTIBLES.filter((x) => SECRET_COLLECTIBLES.has(x.id) && d.collectibles.includes(x.id));
        const pages = EGGS.length + (photos.length ? 1 : 0);
        if (this.page >= pages) this.page = pages - 1;
        this.add_(txt(this, X, 8, `SECRETOS · ${found.length}/${EGGS.length}`, { color: PAL.pink }));
        const e = EGGS[this.page];
        if (e) {
          const has = eggFound(e.id);
          this.add_(this.add.image(X + 4, 28, 'icon-star').setAlpha(has ? 1 : 0.2));
          this.add_(txt(this, X + 12, 24, has ? e.name : '???', { color: has ? PAL.gold : PAL.grey1 }));
          this.add_(txt(this, X, 40, has ? e.journal : 'Aún no lo has descubierto. Sigue jugando... y hablando con todo el mundo.', { wrap: 222, color: has ? PAL.white : PAL.grey1, lineSpacing: 2 }));
        } else {
          this.add_(txt(this, X, 24, 'Coleccionables secretos', { color: PAL.cyan }));
          photos.forEach((c, i) => {
            this.add_(this.add.image(X + 4, 44 + i * 40, 'icon-photo'));
            this.add_(txt(this, X + 14, 40 + i * 40, c.title, { color: PAL.gold, wrap: 210 }));
          });
        }
        this.add_(new Btn(this, X + 170, 160, '<', () => this.flip(-1), { w: 18, h: 13 }));
        this.add_(new Btn(this, X + 192, 160, '>', () => this.page < pages - 1 && this.flip(1), { w: 18, h: 13 }));
        this.add_(mini(this, X, 164, `PAG ${this.page + 1}/${pages}`, 'cyan'));
        break;
      }
      case 'quests': {
        this.add_(txt(this, X, 8, 'MISIONES', { color: PAL.gold }));
        const ids = Object.keys(d.quests);
        if (!ids.length) this.add_(txt(this, X, 26, 'Aún no tienes misiones. Habla con la gente del casino.', { wrap: 222, color: PAL.grey1 }));
        let y = 24;
        for (const id of ids.slice(this.page * 4, this.page * 4 + 4)) {
          const q = QUESTS[id];
          if (!q) continue;
          const st = questStep(id);
          const done = d.quests[id] === 'done';
          this.add_(this.add.image(X + 4, y + 4, done ? 'icon-check' : 'icon-star'));
          this.add_(txt(this, X + 12, y, q.title, { color: done ? PAL.feltLight : PAL.cyan }));
          const t = this.add_(txt(this, X + 12, y + 11, done ? 'Completada.' : q.steps[st]?.text ?? '', { wrap: 210, color: PAL.white }));
          y += 16 + t.height;
        }
        if (ids.length > 4) this.add_(mini(this, X, 166, `PAG ${this.page + 1} · RE PAG/AV PAG`, 'cyan'));
        break;
      }
      case 'friends': {
        this.add_(txt(this, X, 8, 'AMIGOS · AMISTAD', { color: PAL.gold }));
        const info: [string, string, string, string][] = [
          ['lukeng', 'Lukeng', 'Bar · informante', 'Reto de Lukeng +10%'],
          ['oier', 'Oier', 'Mesa de dados', 'Dados y duelo +10%'],
          ['daniel', 'Daniel', 'Salón de tragaperras', 'Tragaperras y arcade +10%'],
          ['ibonardo', 'Ibonardo', 'De máquina en máquina', 'Doble o nada +10%'],
          ['gilliguayo', 'Gilliguayo', 'De mesa en mesa · hasta las 19:00', ''],
          ['yamu', 'Yamu', 'Tragaperras y bar · sin prisa', ''],
        ];
        const pages = Math.ceil(info.length / 4);
        if (this.page >= pages) this.page = pages - 1;
        if (pages > 1) {
          this.add_(new Btn(this, X + 170, 160, '<', () => this.flip(-1), { w: 18, h: 13 }));
          this.add_(new Btn(this, X + 192, 160, '>', () => this.page < pages - 1 && this.flip(1), { w: 18, h: 13 }));
          this.add_(mini(this, X, 164, `PAG ${this.page + 1}/${pages}`, 'cyan'));
        }
        info.slice(this.page * 4, this.page * 4 + 4).forEach(([id, name, where, bonus], i) => {
          const y = 20 + i * 36;
          if (id === 'ibonardo') {
            const debt = store.counter('ibo_debt');
            const extra = store.flag('ibo_rescued') ? 'RESCATADO · TE LO HA DEVUELTO TODO' : `LO QUE TE DEBE IBONARDO: ${formatChips(debt)}`;
            this.add_(mini(this, X + 38, y + 33, extra, store.flag('ibo_rescued') ? 'cyan' : 'red'));
          }
          this.add_(hdPortrait(this.add.image(X, y, `portrait-${id === 'ibonardo' && store.flag('ibo_rescued') ? 'ibonardo_ok' : id}`).setOrigin(0).setScale(PORTRAIT_SCALE)));
          this.add_(txt(this, X + 38, y, name, { color: PAL.cyan }));
          this.add_(mini(this, X + 38, y + 10, where.toUpperCase(), ''));
          const f = friendship(id);
          this.add_(this.add.rectangle(X + 38, y + 18, 150, 6, COL.night0).setOrigin(0).setStrokeStyle(1, COL.grey2));
          this.add_(this.add.rectangle(X + 39, y + 19, (148 * f) / FRIEND_MAX, 4, f >= FRIEND_MAX ? COL.gold : COL.pink).setOrigin(0));
          this.add_(mini(this, X + 192, y + 18, `${f}/${FRIEND_MAX}`, 'gold'));
          if (bonus)
            this.add_(mini(this, X + 38, y + 27, f >= FRIEND_MAX ? `BONUS ACTIVO: ${bonus}` : `AL MAXIMO: ${bonus}`.toUpperCase(), f >= FRIEND_MAX ? 'gold' : 'cyan'));
          else if (id === 'gilliguayo')
            this.add_(mini(this, X + 38, y + 27, `LE HAS VISTO IRSE: ${store.counter('gilli_seen')} VECES`, 'cyan'));
          else if (id === 'yamu')
            this.add_(mini(this, X + 38, y + 27, `CALORIAS CONTADAS: ${store.counter('yamu_cal_distinct')} COSAS`, 'cyan'));
        });
        break;
      }
      case 'help': {
        this.add_(txt(this, X, 8, 'TUTORIALES Y AYUDA', { color: PAL.gold }));
        const games = GAME_IDS.filter((g) => TUTORIALS[g]);
        games.forEach((gid, i) => {
          const b = new Btn(this, X + (i % 2) * 112, 24 + Math.floor(i / 2) * 18, GAME_NAMES[gid as GameId].toUpperCase(), () => this.openHelp(gid), {
            w: 108,
            h: 15,
          });
          this.add_(b);
        });
        break;
      }
      case 'stats': {
        this.add_(txt(this, X, 8, `${d.name.toUpperCase()} · ${d.mode === 'story' ? 'HISTORIA' : 'MODO LIBRE'}`, { color: PAL.gold }));
        this.add_(mini(this, X, 20, `TIEMPO ${formatPlayTime(d.playTimeMs)} · MAYOR PREMIO ${formatChips(d.biggestWin)} · CAP ${Math.min(d.chapter, 5)}`, 'cyan'));
        this.add_(mini(this, X, 32, 'JUEGO', 'pink'));
        this.add_(mini(this, X + 90, 32, 'RONDAS', 'pink'));
        this.add_(mini(this, X + 130, 32, 'BALANCE', 'pink'));
        this.add_(mini(this, X + 180, 32, 'MEJOR', 'pink'));
        let y = 40;
        let total = 0;
        for (const gid of GAME_IDS) {
          const st = d.stats[gid];
          if (!st) continue;
          const net = st.returned - st.wagered;
          total += net;
          this.add_(mini(this, X, y, GAME_NAMES[gid].toUpperCase(), ''));
          this.add_(mini(this, X + 90, y, String(st.rounds), ''));
          this.add_(mini(this, X + 130, y, `${net >= 0 ? '+' : ''}${formatChips(net)}`, net >= 0 ? 'gold' : 'red'));
          this.add_(mini(this, X + 180, y, formatChips(st.biggestWin), 'cyan'));
          y += 8;
        }
        if (y === 40) this.add_(mini(this, X, 40, 'AUN NO HAS JUGADO A NADA', ''));
        this.add_(mini(this, X, Math.min(y + 4, 140), `TOTAL: ${total >= 0 ? '+' : ''}${formatChips(total)}`, total >= 0 ? 'gold' : 'red'));
        this.add_(new Btn(this, X, 156, 'EXPORTAR PARTIDA', () => void showCode('Copia este código y pégalo en otro navegador (Título > Importar).', exportCode(store.d)), { w: 132, h: 15, style: 'gold' }));
        break;
      }
      case 'achievements': {
        this.add_(txt(this, X, 8, `LOGROS · ${d.achievements.length}/${ACHIEVEMENTS.length}`, { color: PAL.gold }));
        const per = 9;
        ACHIEVEMENTS.slice(this.page * per, this.page * per + per).forEach((a, i) => {
          const has = d.achievements.includes(a.id);
          const y = 22 + i * 15;
          this.add_(this.add.image(X + 4, y + 5, 'icon-star').setAlpha(has ? 1 : 0.2));
          this.add_(mini(this, X + 12, y, has ? a.name.toUpperCase() : '????', has ? 'gold' : ''));
          this.add_(mini(this, X + 12, y + 7, !has && (a as { secret?: boolean }).secret ? 'LOGRO SECRETO' : a.desc.toUpperCase(), has ? 'cyan' : ''));
        });
        const pages = Math.ceil(ACHIEVEMENTS.length / per);
        if (pages > 1) {
          this.add_(new Btn(this, X + 170, 160, '<', () => this.flip(-1), { w: 18, h: 13 }));
          this.add_(new Btn(this, X + 192, 160, '>', () => this.page < pages - 1 && this.flip(1), { w: 18, h: 13 }));
          this.add_(mini(this, X, 164, `PAG ${this.page + 1}/${pages}`, 'cyan'));
        }
        break;
      }
    }
  }

  private openHelp(game: string): void {
    this.scene.pause();
    this.scene.launch('Help', { game, from: 'Menu' });
  }

  private close(): void {
    sfx('back');
    this.scene.stop();
    this.scene.resume(this.from);
    if (this.from === 'Lobby') setTouchMode('lobby');
  }

  private async exitToTitle(): Promise<void> {
    await store.flushSave();
    await store.unload();
    this.scene.stop(this.from);
    this.scene.start('Title', { skipIntro: true });
  }
}
