import { BootScene } from './BootScene';
import { TitleScene } from './TitleScene';
import { SaveSlotsScene } from './SaveSlotsScene';
import { LobbyScene } from './LobbyScene';
import { UIScene } from './UIScene';
import { DialogScene } from './DialogScene';

/** Orden = orden de dibujado (la última escena queda encima). UI siempre al final. */
export const SCENES = [BootScene, TitleScene, SaveSlotsScene, LobbyScene, DialogScene, UIScene];
