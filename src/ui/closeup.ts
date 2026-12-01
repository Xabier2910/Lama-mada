import { hdPortrait } from './hdOverlay';
import { PORTRAIT_SCALE } from '../gfx/portraitHD';
import Phaser from 'phaser';
import { txt } from './widgets';
import { PAL } from '../gfx/palette';
import { sfx } from '../audio/sfx';

/**
 * Primer plano dramático a pantalla completa: bandas negras, el retrato en grande y,
 * de golpe, cambia de expresión (Gilliguayo a las 19:00). Se dibuja fijo en pantalla.
 */
export function dramaticCloseUp(scene: Phaser.Scene, from: string, to: string, name: string, onDone: () => void): void {
  const D = 10050;
  const objs: Phaser.GameObjects.GameObject[] = [];
  const fix = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
    (o as unknown as Phaser.GameObjects.Components.ScrollFactor).setScrollFactor?.(0);
    (o as unknown as Phaser.GameObjects.Components.Depth).setDepth?.(D);
    objs.push(o);
    return o;
  };
  const bg = fix(scene.add.rectangle(0, 0, 320, 180, 0x05030c, 0).setOrigin(0));
  const top = fix(scene.add.rectangle(0, -26, 320, 26, 0x000000).setOrigin(0));
  const bot = fix(scene.add.rectangle(0, 180, 320, 26, 0x000000).setOrigin(0));
  const lines = fix(scene.add.graphics());
  lines.setDepth(D);
  const pic = hdPortrait(fix(scene.add.image(160, 88, from).setScale(2 * PORTRAIT_SCALE).setAlpha(0)));
  const label = fix(txt(scene, 160, 136, name.toUpperCase(), { origin: [0.5, 0], color: PAL.white }).setAlpha(0));
  scene.tweens.add({ targets: bg, fillAlpha: 0.8, duration: 250 });
  scene.tweens.add({ targets: top, y: 0, duration: 300, ease: 'Cubic.out' });
  scene.tweens.add({ targets: bot, y: 154, duration: 300, ease: 'Cubic.out' });
  scene.tweens.add({ targets: pic, alpha: 1, scale: 3 * PORTRAIT_SCALE, duration: 450, ease: 'Cubic.out' });
  scene.tweens.add({ targets: label, alpha: 1, duration: 300, delay: 200 });
  // líneas de velocidad hacia el centro
  const draw = () => {
    lines.clear();
    lines.lineStyle(1, 0xffffff, 0.35);
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2;
      const r1 = 70 + Math.random() * 20;
      const r2 = r1 + 30 + Math.random() * 60;
      lines.lineBetween(160 + Math.cos(a) * r1, 88 + Math.sin(a) * r1 * 0.6, 160 + Math.cos(a) * r2, 88 + Math.sin(a) * r2 * 0.6);
    }
  };
  const timer = scene.time.addEvent({ delay: 70, loop: true, callback: draw });
  scene.time.delayedCall(650, () => {
    pic.setTexture(to);
    label.setColor(PAL.red);
    sfx('alarm');
    scene.cameras.main.shake(180, 0.006);
  });
  scene.time.delayedCall(1900, () => {
    timer.remove();
    scene.tweens.add({
      targets: objs,
      alpha: 0,
      duration: 300,
      onComplete: () => {
        objs.forEach((o) => o.destroy());
        onDone();
      },
    });
  });
}
