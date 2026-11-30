import type { PixelText } from '../../gfx/pixelFont';
import Phaser from 'phaser';
import { CasinoScene } from '../GameScene';
import { Snake, ARCADE_COST, arcadePrize, withBonus } from './logic';
import { store } from '../../core/store';
import { Btn, txt, mini, drawPanel } from '../../ui/widgets';
import { PAL, COL } from '../../gfx/palette';
import { sfx } from '../../audio/sfx';
import { playMusic } from '../../audio/music';
import { rng } from '../../core/rng';
import { friendBonus, addFriendship } from '../../story/storyState';

const GW = 24;
const GH = 15;
const CS = 7;
const OX = 160 - (GW * CS) / 2;
const OY = 24;

/** Arcade retro de Daniel: "Serpiente de Neón". Come fichas y no te muerdas la cola. */
export class ArcadeScene extends CasinoScene {
  readonly gameId = 'arcade' as const;
  private snake?: Snake;
  private g!: Phaser.GameObjects.Graphics;
  private acc = 0;
  private speed = 150;
  private scoreText!: PixelText;
  private startBtn!: Btn;
  private swipe?: { x: number; y: number };

  constructor() {
    super('Arcade');
  }

  create(): void {
    this.createBase('ARCADE DE DANIEL', 'bg-dark');
    playMusic('lobby');
    this.snake = undefined;
    const frame = this.add.graphics();
    drawPanel(frame, OX - 6, OY - 6, GW * CS + 12, GH * CS + 12, 'neon');
    this.g = this.add.graphics();
    this.scoreText = txt(this, 160, 136, `SERPIENTE DE NEÓN · ${ARCADE_COST} FICHAS`, { origin: [0.5, 0], color: PAL.cyan });
    mini(this, 160, 146, 'FLECHAS / WASD O DESLIZA · CADA FICHA = 10 · MAS DE 25 = +250', '').setOrigin(0.5, 0);
    this.startBtn = new Btn(this, 110, 160, 'JUGAR (50)', () => this.start(), { w: 100, h: 15, style: 'neon' });
    // controles táctiles en pantalla
    const pad = (label: string, x: number, y: number, d: { x: number; y: number }) =>
      new Btn(this, x, y, label, () => this.snake?.turn(d), { w: 18, h: 14, sound: false });
    pad('<', 222, 156, { x: -1, y: 0 });
    pad('^', 242, 148, { x: 0, y: -1 });
    pad('v', 242, 164, { x: 0, y: 1 });
    pad('>', 262, 156, { x: 1, y: 0 });
    const kb = (k: string, d: { x: number; y: number }) => this.onKey(k, () => this.snake?.turn(d));
    kb('LEFT', { x: -1, y: 0 });
    kb('A', { x: -1, y: 0 });
    kb('RIGHT', { x: 1, y: 0 });
    kb('D', { x: 1, y: 0 });
    kb('UP', { x: 0, y: -1 });
    kb('W', { x: 0, y: -1 });
    kb('DOWN', { x: 0, y: 1 });
    kb('S', { x: 0, y: 1 });
    this.onKey('SPACE', () => this.start());
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => (this.swipe = { x: p.x, y: p.y }));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (!this.swipe || !this.snake) return;
      const dx = p.x - this.swipe.x;
      const dy = p.y - this.swipe.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) > 12) this.snake.turn(Math.abs(dx) > Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) });
      this.swipe = undefined;
    });
    this.draw();
    this.maybeTutorial();
  }

  private start(): void {
    if (this.snake?.alive) return;
    if (!this.wager(ARCADE_COST)) return;
    this.snake = new Snake(GW, GH, rng);
    this.speed = 150;
    this.acc = 0;
    this.inRound = true;
    this.startBtn.setDisabled(true);
    sfx('coin');
  }

  update(_t: number, dt: number): void {
    const s = this.snake;
    if (!s || !s.alive) return;
    this.acc += dt;
    while (this.acc >= this.speed) {
      this.acc -= this.speed;
      const ate = s.step();
      if (ate) {
        sfx('chip');
        this.speed = Math.max(60, this.speed - 4);
      }
      if (!s.alive) {
        this.gameOver();
        break;
      }
    }
    this.draw();
  }

  private draw(): void {
    const g = this.g;
    g.clear();
    g.fillStyle(COL.night0).fillRect(OX, OY, GW * CS, GH * CS);
    g.fillStyle(COL.night1);
    for (let x = 0; x < GW; x += 2) for (let y = 0; y < GH; y++) if ((x + y) % 2 === 0) g.fillRect(OX + x * CS + 3, OY + y * CS + 3, 1, 1);
    const s = this.snake;
    if (!s) return;
    g.fillStyle(COL.gold).fillCircle(OX + s.food.x * CS + 3.5, OY + s.food.y * CS + 3.5, 3);
    s.body.forEach((b, i) => {
      g.fillStyle(i === 0 ? COL.pink : i % 2 ? COL.cyan : COL.cyanDark).fillRect(OX + b.x * CS, OY + b.y * CS, CS - 1, CS - 1);
    });
    this.scoreText.setText(`PUNTOS: ${s.score} · PREMIO: ${arcadePrize(s.score)}`);
  }

  private gameOver(): void {
    const s = this.snake!;
    sfx('lose');
    const prize = withBonus(ARCADE_COST, arcadePrize(s.score), friendBonus('daniel'));
    this.finishRound(prize, { wagered: ARCADE_COST, score: s.score });
    if (!this.practice) {
      store.setMax('arcade_best', s.score);
      if (s.score > 25) addFriendship('daniel', 3);
    }
    this.floatText(160, 80, `GAME OVER · +${prize}`, prize > ARCADE_COST ? 'gold' : 'red');
    this.startBtn.setDisabled(false);
  }
}
