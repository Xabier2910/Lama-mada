import { BootScene } from './BootScene';
import { TitleScene } from './TitleScene';
import { SaveSlotsScene } from './SaveSlotsScene';
import { LobbyScene, GAME_SCENES } from './LobbyScene';
import { BlackjackScene } from '../games/blackjack/BlackjackScene';
import { SlotsScene, CursedScene } from '../games/slots/SlotsScene';
import { RouletteScene } from '../games/roulette/RouletteScene';
import { VideoPokerScene } from '../games/videopoker/VideoPokerScene';
import { CrapsScene } from '../games/craps/CrapsScene';
import { BaccaratScene } from '../games/baccarat/BaccaratScene';
import { HoldemScene } from '../games/holdem/HoldemScene';
import { LukengScene } from '../games/minigames/LukengScene';
import { OierScene } from '../games/minigames/OierScene';
import { ArcadeScene } from '../games/minigames/ArcadeScene';
import { IbonardoScene } from '../games/minigames/IbonardoScene';
import { UIScene } from './UIScene';
import { DialogScene } from './DialogScene';
import { HelpScene } from './HelpScene';
import { CashierScene } from './CashierScene';
import { CreatorScene } from './CreatorScene';
import { InventoryScene } from './InventoryScene';
import { ObjectivesScene } from './ObjectivesScene';
import { MenuScene } from './MenuScene';
import { SettingsScene } from './SettingsScene';
import { EndingScene } from './EndingScene';
import { DebugScene } from './DebugScene';
import { DaySummaryScene } from './DaySummaryScene';
import { FightScene } from '../combat/FightScene';
import { PagerScene } from './PagerScene';
import { ChatScene } from './ChatScene';
import { ClippingScene } from './ClippingScene';
import { GlitchScene } from './GlitchScene';

/** Orden = orden de dibujado (la última escena queda encima). UI siempre al final. */
export const SCENES = [BootScene, TitleScene, SaveSlotsScene, LobbyScene, BlackjackScene, SlotsScene, CursedScene, RouletteScene, VideoPokerScene, CrapsScene, BaccaratScene, HoldemScene, LukengScene, OierScene, ArcadeScene, IbonardoScene, CashierScene, FightScene, CreatorScene, EndingScene, ObjectivesScene, InventoryScene, MenuScene, SettingsScene, HelpScene, PagerScene, ChatScene, DialogScene, ClippingScene, GlitchScene, DaySummaryScene, DebugScene, UIScene]

GAME_SCENES.blackjack = 'Blackjack';
GAME_SCENES.cashier = 'Cashier';
GAME_SCENES.slots = 'Slots';
GAME_SCENES.cursed = 'Cursed';
GAME_SCENES.roulette = 'Roulette';
GAME_SCENES.videopoker = 'VideoPoker';
GAME_SCENES.craps = 'Craps';
GAME_SCENES.baccarat = 'Baccarat';
GAME_SCENES.holdem = 'Holdem';
GAME_SCENES.lukeng = 'LukengGame';
GAME_SCENES.oier = 'OierGame';
GAME_SCENES.arcade = 'Arcade';
GAME_SCENES.ibonardo = 'IbonardoGame';;
