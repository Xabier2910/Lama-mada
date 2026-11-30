import Phaser from 'phaser';
import { generateAll } from '../gfx';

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
    // La fuente ya está cargada (main.ts espera a document.fonts antes de crear el juego).
    generateAll(this);
    await this.applyOverrides();
    document.getElementById('loading')?.remove();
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
