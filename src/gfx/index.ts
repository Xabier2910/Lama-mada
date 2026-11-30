import Phaser from 'phaser';
import { generateMiniFonts } from './miniFont';
import { generateTitleArt } from './titleArt';
import { generateUiArt } from './uiArt';
import { generateWorldArt } from './worldArt';
import { generateCharacters } from './characters';
import { generateCardsArt } from './cardsArt';
import { generateBetoArt } from './beto';

/** Genera todas las texturas del juego por código. */
export function generateAll(scene: Phaser.Scene): void {
  generateMiniFonts(scene);
  generateUiArt(scene);
  generateTitleArt(scene);
  generateWorldArt(scene);
  generateCharacters(scene);
  generateCardsArt(scene);
  generateBetoArt(scene);
}
