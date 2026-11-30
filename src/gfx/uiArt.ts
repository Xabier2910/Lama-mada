import Phaser from 'phaser';
import { makeTexture, pix } from './pixel';

/** Iconos de interfaz: disquete de guardado, flecha, candado, estrella de logro... */
export function generateUiArt(scene: Phaser.Scene): void {
  makeTexture(scene, 'icon-floppy', 12, 12, (ctx) =>
    pix(
      ctx,
      [
        'kkkkkkkkkkk.',
        'kbbwwwwwbbkk',
        'kbbwwwwwbbbk',
        'kbbwwkwwbbbk',
        'kbbwwwwwbbbk',
        'kbbbbbbbbbbk',
        'kbcccccccbbk',
        'kbcwwwwwcbbk',
        'kbcckkkccbbk',
        'kbcwwwwwcbbk',
        'kbcccccccbbk',
        'kkkkkkkkkkkk',
      ],
      { k: 'night0', b: 'cyanDark', w: 'white', c: 'grey1' },
    ),
  );
  makeTexture(scene, 'icon-arrow', 5, 7, (ctx) =>
    pix(ctx, ['g....', 'gg...', 'ggg..', 'gggg.', 'ggg..', 'gg...', 'g....'], { g: 'gold' }),
  );
  makeTexture(scene, 'icon-down', 7, 4, (ctx) => pix(ctx, ['ggggggg', '.ggggg.', '..ggg..', '...g...'], { g: 'gold' }));
  makeTexture(scene, 'icon-lock', 7, 8, (ctx) =>
    pix(ctx, ['.ggg...', 'g...g..', 'g...g..', 'yyyyy..', 'yykyy..', 'yykyy..', 'yyyyy..', '.......'].map((r) => r.slice(0, 5)), {
      g: 'grey1',
      y: 'gold',
      k: 'night0',
    }),
  );
  makeTexture(scene, 'icon-star', 7, 7, (ctx) =>
    pix(ctx, ['...y...', '..yyy..', 'yyyyyyy', '.yyyyy.', '..yyy..', '.yy.yy.', 'y.....y'], { y: 'gold' }),
  );
  makeTexture(scene, 'icon-check', 7, 6, (ctx) =>
    pix(ctx, ['......g', '.....gg', 'g...gg.', 'gg.gg..', '.ggg...', '..g....'], { g: 'feltLight' }),
  );
  makeTexture(scene, 'icon-e', 9, 9, (ctx) =>
    pix(
      ctx,
      ['.kkkkkkk.', 'kwwwwwwwk', 'kwkkkkkwk', 'kwkwwwwwk', 'kwkkkkwwk', 'kwkwwwwwk', 'kwkkkkkwk', 'kwwwwwwwk', '.kkkkkkk.'],
      { k: 'night0', w: 'gold' },
    ),
  );
  makeTexture(scene, 'icon-chip', 9, 9, (ctx) =>
    pix(
      ctx,
      ['..kkkkk..', '.kpwpwpk.', 'kpppppppk', 'kwpwwwpwk', 'kppwwwppk', 'kwpwwwpwk', 'kpppppppk', '.kpwpwpk.', '..kkkkk..'],
      { k: 'night0', p: 'pink', w: 'white' },
    ),
  );
  makeTexture(scene, 'tut-arrow', 11, 10, (ctx) =>
    pix(
      ctx,
      ['..kkkkkkk..', '..kgggggk..', '..kgggggk..', 'kkkgggggkkk', 'kgggggggggk', '.kgggggggk.', '..kgggggk..', '...kgggk...', '....kgk....', '.....k.....'],
      { k: 'night0', g: 'pink' },
    ),
  );
  makeTexture(scene, 'icon-clipping', 14, 14, (ctx) =>
    pix(ctx, ['kkkkkkkkkkkkk.', 'kwwwwwwwwwwwk.', 'kwkkkkkkkkkwk.', 'kwwwwwwwwwwwk.', 'kwkkkkwggggwk.', 'kwwwwwwggggwk.', 'kwkkkkwggggwk.', 'kwwwwwwwwwwwk.', 'kwkkkkkkkkkwk.', 'kwwwwwwwwwwwk.', 'kwkkkkkkkkkwk.', 'kwwwwwwwwwwwk.', 'kkkkkkkkkkkkk.'], { k: 'night0', w: 'cream', g: 'grey2' }),
  );
  makeTexture(scene, 'icon-photo', 14, 14, (ctx) =>
    pix(ctx, ['kkkkkkkkkkkkk.', 'kwwwwwwwwwwwk.', 'kwbbbbbbbbbwk.', 'kwbbbyybbbbwk.', 'kwbbbyybbbbwk.', 'kwbbbbbbbgbwk.', 'kwbbgbbbgggwk.', 'kwbgggbgggggk.', 'kwgggggggggwk.', 'kwwwwwwwwwwwk.', 'kwwwwwwwwwwwk.', 'kkkkkkkkkkkkk.'], { k: 'night0', w: 'white', b: 'teal', y: 'cream', g: 'grey2' }),
  );
  makeTexture(scene, 'icon-oldchip', 14, 14, (ctx) =>
    pix(ctx, ['....kkkkk.....', '..kkgggggkk...', '.kgwgggggwgk..', '.kggyyyyyggk..', 'kgwyyggggywgk.', 'kggygggggyggk.', 'kgwyggggyywgk.', 'kggyyyyyyyggk.', '.kgwgggggwgk..', '.kkgggggggkk..', '..kkkkkkkkk...'], { k: 'night0', g: 'goldDark', w: 'cream', y: 'gold' }),
  );
  makeTexture(scene, 'px', 1, 1, (ctx) => pix(ctx, ['w'], { w: 'white' }));
}
