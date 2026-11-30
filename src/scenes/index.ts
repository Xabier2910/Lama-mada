import { BootScene } from './BootScene';
import { TitleScene } from './TitleScene';
import { SaveSlotsScene } from './SaveSlotsScene';
import { LobbyScene } from './LobbyScene';
import { UIScene } from './UIScene';

/** Orden = orden de dibujado (la última escena queda encima). UI siempre al final. */
export const SCENES = [BootScene, TitleScene, SaveSlotsScene, LobbyScene, UIScene];
