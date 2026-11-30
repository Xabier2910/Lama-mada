import { BootScene } from './BootScene';
import { TitleScene } from './TitleScene';
import { SaveSlotsScene } from './SaveSlotsScene';
import { LobbyScene, GAME_SCENES } from './LobbyScene';
import { BlackjackScene } from '../games/blackjack/BlackjackScene';
import { UIScene } from './UIScene';
import { DialogScene } from './DialogScene';
import { HelpScene } from './HelpScene';
import { CashierScene } from './CashierScene';

/** Orden = orden de dibujado (la última escena queda encima). UI siempre al final. */
export const SCENES = [BootScene, TitleScene, SaveSlotsScene, LobbyScene, BlackjackScene, CashierScene, HelpScene, DialogScene, UIScene]

GAME_SCENES.blackjack = 'Blackjack';
GAME_SCENES.cashier = 'Cashier';;
