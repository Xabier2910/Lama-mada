import Phaser from 'phaser';
import '@fontsource/press-start-2p/latin-400.css';
import '@fontsource/press-start-2p/latin-ext-400.css';
import './style.css';
import { WIDTH, HEIGHT } from './config';
import { store } from './core/store';
import { settings } from './core/settings';
import { bus } from './core/events';
import { audio } from './audio/engine';
import { SCENES } from './scenes';
import { initTouch } from './ui/touch';
import { installStoryController } from './story/controller';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: WIDTH,
  height: HEIGHT,
  pixelArt: true,
  roundPixels: true,
  antialias: false,
  backgroundColor: '#05030a',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  physics: { default: 'arcade', arcade: { debug: false } },
  input: { activePointers: 3 },
  disableContextMenu: true,
  audio: { noAudio: true }, // usamos nuestro propio sintetizador Web Audio
  scene: SCENES,
});

// Tiempo jugado (solo con la pestaña visible; se limita el delta para no contar pausas largas).
game.events.on(Phaser.Core.Events.STEP, (_time: number, delta: number) => {
  if (document.visibilityState === 'visible') store.tick(Math.min(delta, 250));
});

// El audio se activa con el primer gesto del usuario (política de autoplay).
const unlock = () => {
  audio.unlocked = true;
  audio.ensure();
};
window.addEventListener('pointerdown', unlock);
window.addEventListener('keydown', unlock);
window.addEventListener('touchstart', unlock, { passive: true });

// Filtro CRT: capa CSS que se ajusta al tamaño del canvas.
const crt = document.getElementById('crt')!;
function layoutCrt() {
  const c = game.canvas;
  if (!c) return;
  const r = c.getBoundingClientRect();
  Object.assign(crt.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  crt.classList.toggle('hidden', !settings.crt);
}
game.scale.on('resize', layoutCrt);
window.addEventListener('resize', () => setTimeout(layoutCrt, 50));
bus.on('settings', layoutCrt);
game.events.once(Phaser.Core.Events.READY, () => setTimeout(layoutCrt, 50));

store.installAutosave();
initTouch();
installStoryController();

if (import.meta.env.DEV) {
  // Ayudas para pruebas automáticas en desarrollo.
  (window as any).__game = game;
  (window as any).__dev = {
    store,
    async quick(mode: 'story' | 'free' = 'free', scene = 'Lobby', data: object = {}, skipTut = true) {
      await store.newGame(0, mode, 'Test');
      if (skipTut) ['blackjack', 'roulette', 'slots', 'cursed', 'videopoker', 'craps', 'baccarat', 'holdem', 'lukeng', 'oier', 'arcade', 'ibonardo'].forEach((g) => store.setFlag(`tut:${g}`));
      game.scene.getScenes(true).forEach((s) => s.scene.key !== 'UI' && s.scene.stop());
      game.scene.start(scene, data);
    },
  };
}
