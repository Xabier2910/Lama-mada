import Phaser from 'phaser';
import { generateAll } from '../gfx';
import { txt } from '../ui/widgets';
import { PAL } from '../gfx/palette';

interface Manifest {
  images?: Record<string, string>;
  sheets?: Record<string, { url: string; frameWidth: number; frameHeight: number }>;
}

/** Arranque: espera a la fuente, genera todas las texturas y aplica los PNG de sustitución. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    this.load.json('asset-manifest', 'assets/manifest.json');
    this.load.on('loaderror', () => {
      /* el manifiesto es opcional */
    });
  }

  async create(): Promise<void> {
    try {
      await Promise.race([
        Promise.all([document.fonts.load('8px "Press Start 2P"'), document.fonts.load('16px "Press Start 2P"')]),
        new Promise((r) => setTimeout(r, 2500)),
      ]);
    } catch {
      /* se usará monospace */
    }
    const loading = txt(this, 160, 90, 'CARGANDO...', { origin: [0.5, 0.5], color: PAL.pink });
    generateAll(this);
    await this.applyOverrides();
    loading.destroy();
    this.scene.launch('UI');
    this.scene.start('Title');
  }

  /** Carga los PNG listados en public/assets/manifest.json sustituyendo a las texturas generadas. */
  private applyOverrides(): Promise<void> {
    const m = this.cache.json.get('asset-manifest') as Manifest | undefined;
    if (!m) return Promise.resolve();
    let n = 0;
    for (const [key, url] of Object.entries(m.images ?? {})) {
      if (this.textures.exists(key)) this.textures.remove(key);
      this.load.image(key, `assets/${url}`);
      n++;
    }
    for (const [key, s] of Object.entries(m.sheets ?? {})) {
      if (this.textures.exists(key)) this.textures.remove(key);
      this.load.spritesheet(key, `assets/${s.url}`, { frameWidth: s.frameWidth, frameHeight: s.frameHeight });
      n++;
    }
    if (!n) return Promise.resolve();
    return new Promise((resolve) => {
      this.load.once('complete', () => resolve());
      this.load.start();
    });
  }
}
