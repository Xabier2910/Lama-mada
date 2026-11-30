import Phaser from 'phaser';
import { createRng } from '../core/rng';
import { makeTexture, rect, dot, gradient, pix, disc } from './pixel';

/** Fondo de la pantalla de título: Neon Bay de noche, skyline, mar y la fachada del casino. */
export function generateTitleArt(scene: Phaser.Scene): void {
  const r = createRng(1987);
  makeTexture(scene, 'title-bg', 320, 180, (ctx) => {
    gradient(ctx, 0, 0, 320, 128, ['night0', 'night1', 'night2', 'night3', 'purple', 'pinkDark']);
    // estrellas
    for (let i = 0; i < 70; i++) {
      const x = r.int(0, 319);
      const y = r.int(0, 80);
      dot(ctx, x, y, r.chance(0.2) ? 'cyan' : r.chance(0.5) ? 'white' : 'grey1');
    }
    // luna
    disc(ctx, 268, 26, 11, 'cream');
    disc(ctx, 273, 22, 9, 'night1');
    // skyline lejano
    let x = 0;
    while (x < 320) {
      const w = r.int(8, 22);
      const h = r.int(18, 52);
      rect(ctx, x, 128 - h, w, h, 'night2');
      for (let wy = 128 - h + 3; wy < 124; wy += 4)
        for (let wx = x + 2; wx < x + w - 2; wx += 3) if (r.chance(0.18)) dot(ctx, wx, wy, r.chance(0.7) ? 'goldDark' : 'cyanDark');
      x += w + r.int(0, 3);
    }
    // skyline cercano
    x = 0;
    while (x < 320) {
      const w = r.int(14, 30);
      const h = r.int(10, 34);
      if (x > 84 && x < 236) {
        x += w;
        continue;
      }
      rect(ctx, x, 128 - h, w, h, 'night1');
      if (r.chance(0.4)) rect(ctx, x + (w >> 1), 128 - h - 6, 1, 6, 'night1');
      for (let wy = 128 - h + 3; wy < 125; wy += 5)
        for (let wx = x + 2; wx < x + w - 2; wx += 4) if (r.chance(0.3)) rect(ctx, wx, wy, 2, 2, r.chance(0.6) ? 'gold' : 'cyan');
      x += w;
    }
    // fachada del casino
    rect(ctx, 92, 80, 136, 48, 'night0');
    rect(ctx, 96, 84, 128, 44, 'night1');
    for (let i = 0; i < 8; i++) rect(ctx, 100 + i * 16, 92, 8, 10, i % 2 ? 'pinkDark' : 'teal');
    rect(ctx, 140, 106, 40, 22, 'goldDark');
    rect(ctx, 142, 108, 36, 20, 'night0');
    rect(ctx, 159, 108, 2, 20, 'goldDark');
    rect(ctx, 130, 104, 60, 2, 'gold');
    // marquesina
    for (let i = 0; i < 30; i++) dot(ctx, 131 + i * 2, 103, i % 2 ? 'cream' : 'orange');
    // paseo marítimo
    rect(ctx, 0, 128, 320, 4, 'grey3');
    rect(ctx, 0, 128, 320, 1, 'grey2');
    for (let i = 0; i < 320; i += 20) rect(ctx, i + 6, 120, 1, 8, 'grey3');
    // mar con reflejos
    gradient(ctx, 0, 132, 320, 48, ['night2', 'night1', 'night0']);
    for (let y = 134; y < 180; y += 3)
      for (let i = 0; i < 6; i++) {
        const rx = r.int(0, 316);
        rect(ctx, rx, y, r.int(2, 7), 1, r.chance(0.5) ? 'purple' : 'night3');
      }
    // reflejo del letrero
    for (let y = 136; y < 176; y += 2) {
      const w = 60 - (y - 136);
      if (w > 4) rect(ctx, 160 - w / 2 + r.int(-2, 2), y, w, 1, y % 4 ? 'pinkDark' : 'pink');
    }
    // palmeras
    const palm = [
      '...gg.gg....',
      '.gggggggggg.',
      'gg..ggg...gg',
      'g..g.b.g...g',
      '....b.......',
      '....b.......',
      '.....b......',
      '.....b......',
      '.....b......',
      '.....b......',
      '.....b......',
      '....bbb.....',
    ];
    const pmap = { g: 'night0', b: 'night0' };
    for (const px of [20, 60, 250, 292]) {
      for (let s = 0; s < 2; s++) pix(ctx, palm, pmap, px, 100 + s, false);
      rect(ctx, px + 5, 104, 1, 24, 'night0');
    }
  });
}
