import type { RoomId, GameId } from '../config';
import type { LText } from '../core/i18n';
import type { TrackName } from '../audio/music';
import { T } from '../gfx/tiles';

/**
 * Salas del casino en ASCII. Leyenda:
 *  #  muro (se dibuja como "techo" o "fachada" según lo que haya debajo)
 *  .  suelo   =  alfombra
 *  En la fila de fachada: D puerta, E ascensor, v escaleras, X salida, P cartel, W ventana,
 *     H estantería con botellas, K ventanilla de caja, N rótulo de neón
 *  p planta   c columna   s taburete   x caja   b barra del bar
 *  S tragaperras   V video póker
 * Los objetos grandes (mesas, máquina maldita, arcade...) van en `objects`.
 */
export type Interaction =
  | { type: 'game'; game: GameId; variant?: string }
  | { type: 'cashier' }
  | { type: 'inspect'; id: string }
  | { type: 'arcade' }
  | { type: 'none' };

export interface ObjDef {
  id: string;
  tex: string;
  /** Posición en tiles (esquina superior izquierda de la huella sólida). */
  x: number;
  y: number;
  /** Huella sólida en tiles. */
  w: number;
  h: number;
  interact?: Interaction;
  /** Animación de 2 frames (texturas hechas con makeSheet). */
  animated?: boolean;
}

export type Lock = 'tables' | 'bar' | 'basement' | 'vip';

export interface DoorDef {
  id: string;
  x: number;
  y: number;
  to: RoomId;
  toDoor: string;
  lock?: Lock;
}

export interface RoomDef {
  id: RoomId;
  name: LText;
  floor: number;
  music: TrackName;
  dark?: boolean;
  map: string[];
  objects: ObjDef[];
  doors: DoorDef[];
  spawn: { x: number; y: number };
}

export const ROOMS: Record<RoomId, RoomDef> = {
  entrance: {
    id: 'entrance',
    name: { es: 'Entrada', en: 'Entrance' },
    floor: T.carpetPurple,
    music: 'lobby',
    map: [
      '######################',
      '##KK###P#NDN#P##E#####',
      '#.....S.V............#',
      '#p.......====.......p#',
      '#........====........#',
      '#........====........#',
      '#..c.....====.....c..#',
      '#........====........#',
      '#........====........#',
      '#p.......====.......p#',
      '#........====........#',
      '###D######XX##########',
    ],
    objects: [
      { id: 'cashier', tex: '', x: 2, y: 1, w: 2, h: 1, interact: { type: 'cashier' } },
      { id: 'sofa', tex: 'obj-sofa', x: 4, y: 8, w: 2, h: 1 },
      { id: 'tutslot', tex: 'obj-slot-2', x: 7, y: 2, w: 1, h: 1, animated: true, interact: { type: 'game', game: 'slots', variant: 'tutorial' } },
      { id: 'mirror', tex: 'obj-mirror', x: 19, y: 3, w: 1, h: 1, animated: true, interact: { type: 'inspect', id: 'mirror' } },
      { id: 'cloakroom', tex: 'obj-cloakroom', x: 15, y: 3, w: 2, h: 1, interact: { type: 'inspect', id: 'cloakroom' } },
      { id: 'mini-blackjack', tex: 'obj-mini-blackjack', x: 1, y: 4, w: 2, h: 1, interact: { type: 'game', game: 'blackjack' } },
      { id: 'mini-roulette', tex: 'obj-mini-roulette', x: 5, y: 4, w: 2, h: 1, interact: { type: 'game', game: 'roulette' } },
      { id: 'mini-craps', tex: 'obj-mini-craps', x: 1, y: 7, w: 2, h: 1, interact: { type: 'game', game: 'craps' } },
      { id: 'mini-baccarat', tex: 'obj-mini-baccarat', x: 15, y: 5, w: 2, h: 1, interact: { type: 'game', game: 'baccarat' } },
      { id: 'mini-holdem', tex: 'obj-mini-holdem', x: 15, y: 8, w: 2, h: 1, interact: { type: 'game', game: 'holdem' } },
      { id: 'exit', tex: '', x: 10, y: 11, w: 2, h: 1, interact: { type: 'inspect', id: 'exit' } },
    ],
    doors: [
      { id: 'to-slots', x: 10, y: 1, to: 'slots', toDoor: 'to-entrance' },
      { id: 'to-vip', x: 16, y: 1, to: 'vip', toDoor: 'to-entrance', lock: 'vip' },
      { id: 'to-terrace', x: 3, y: 11, to: 'terrace', toDoor: 'to-entrance' },
    ],
    spawn: { x: 10, y: 9 },
  },
  slots: {
    id: 'slots',
    name: { es: 'Salón de tragaperras', en: 'Slot hall' },
    floor: T.carpetPurple,
    music: 'lobby',
    map: [
      '########################',
      '##N#P##N###D###N##P#N###',
      '#......................#',
      '#.SSSS..SSSS..SSSS...V.#',
      '#......................#',
      '#......................#',
      '#.SSSS..SSSS..SSSS.....#',
      '#......................#',
      '#p....................p#',
      '#......................#',
      '###########D############',
    ],
    objects: [
      { id: 'lucy', tex: 'obj-slot-lucy', x: 20, y: 6, w: 1, h: 1, animated: true, interact: { type: 'inspect', id: 'lucy' } },
      { id: 'mini-blackjack', tex: 'obj-mini-blackjack', x: 2, y: 8, w: 2, h: 1, interact: { type: 'game', game: 'blackjack' } },
      { id: 'mini-roulette', tex: 'obj-mini-roulette', x: 5, y: 8, w: 2, h: 1, interact: { type: 'game', game: 'roulette' } },
      { id: 'mini-holdem', tex: 'obj-mini-holdem', x: 8, y: 8, w: 2, h: 1, interact: { type: 'game', game: 'holdem' } },
      { id: 'mini-craps', tex: 'obj-mini-craps', x: 14, y: 8, w: 2, h: 1, interact: { type: 'game', game: 'craps' } },
      { id: 'mini-baccarat', tex: 'obj-mini-baccarat', x: 17, y: 8, w: 2, h: 1, interact: { type: 'game', game: 'baccarat' } },
      { id: 'arcade', tex: 'obj-arcade', x: 20, y: 3, w: 1, h: 1, animated: true, interact: { type: 'arcade' } },
    ],
    doors: [
      { id: 'to-tables', x: 11, y: 1, to: 'tables', toDoor: 'to-slots', lock: 'tables' },
      { id: 'to-entrance', x: 11, y: 10, to: 'entrance', toDoor: 'to-slots' },
    ],
    spawn: { x: 11, y: 8 },
  },
  tables: {
    id: 'tables',
    name: { es: 'Las mesas', en: 'The tables' },
    floor: T.carpetRed,
    music: 'tables',
    map: [
      '##########################',
      '##P#N##W#####D####W##N#P##',
      '#....SSS...........VV....#',
      '#........................#',
      '#..c.................c...#',
      '#........................#',
      '#........................#',
      '#........................#',
      '#........................#',
      '#p......................p#',
      '#........................#',
      '#############D############',
    ],
    objects: [
      { id: 'bj', tex: 'obj-table-bj', x: 3, y: 6, w: 4, h: 2, interact: { type: 'game', game: 'blackjack' } },
      { id: 'roulette', tex: 'obj-table-roulette', x: 15, y: 6, w: 5, h: 2, interact: { type: 'game', game: 'roulette' } },
      { id: 'mini-craps', tex: 'obj-mini-craps', x: 4, y: 9, w: 2, h: 1, interact: { type: 'game', game: 'craps' } },
      { id: 'mini-baccarat', tex: 'obj-mini-baccarat', x: 7, y: 9, w: 2, h: 1, interact: { type: 'game', game: 'baccarat' } },
      { id: 'mini-holdem', tex: 'obj-mini-holdem', x: 17, y: 9, w: 2, h: 1, interact: { type: 'game', game: 'holdem' } },
      { id: 'trash', tex: 'obj-trash', x: 23, y: 2, w: 1, h: 1, interact: { type: 'inspect', id: 'trash' } },
    ],
    doors: [
      { id: 'to-bar', x: 13, y: 1, to: 'bar', toDoor: 'to-tables', lock: 'bar' },
      { id: 'to-slots', x: 13, y: 11, to: 'slots', toDoor: 'to-tables' },
    ],
    spawn: { x: 13, y: 9 },
  },
  bar: {
    id: 'bar',
    name: { es: 'El bar', en: 'The bar' },
    floor: T.wood,
    music: 'bar',
    map: [
      '############################',
      '#HHHHHHHHH##N##P####W##v####',
      '#.........#.....SSS........#',
      '#bbbbbbbbb#................#',
      '#..........................#',
      '#..s..s..s.................#',
      '#........................VV#',
      '#..........................#',
      '#..........................#',
      '#p........................p#',
      '#..........................#',
      '##############D#############',
    ],
    objects: [
      { id: 'craps', tex: 'obj-table-craps', x: 14, y: 4, w: 4, h: 2, interact: { type: 'game', game: 'craps' } },
      { id: 'baccarat', tex: 'obj-table-baccarat', x: 4, y: 7, w: 4, h: 2, interact: { type: 'game', game: 'baccarat' } },
      { id: 'piano', tex: 'obj-piano', x: 22, y: 7, w: 2, h: 1, interact: { type: 'inspect', id: 'piano' } },
      { id: 'jukebox', tex: 'obj-jukebox', x: 26, y: 2, w: 1, h: 1, interact: { type: 'inspect', id: 'jukebox' } },
      { id: 'mini-blackjack', tex: 'obj-mini-blackjack', x: 20, y: 4, w: 2, h: 1, interact: { type: 'game', game: 'blackjack' } },
      { id: 'mini-roulette', tex: 'obj-mini-roulette', x: 24, y: 4, w: 2, h: 1, interact: { type: 'game', game: 'roulette' } },
      { id: 'mini-holdem', tex: 'obj-mini-holdem', x: 17, y: 10, w: 2, h: 1, interact: { type: 'game', game: 'holdem' } },
      { id: 'counter', tex: '', x: 1, y: 3, w: 9, h: 1, interact: { type: 'inspect', id: 'counter' } },
      // reservado de Beto: sofá de terciopelo y mesa llena de comida
      { id: 'velvet_sofa', tex: 'obj-velvet-sofa', x: 23, y: 8, w: 3, h: 1, interact: { type: 'inspect', id: 'reservado' } },
      { id: 'food_table', tex: 'obj-food-table', x: 23, y: 10, w: 3, h: 1, animated: true },
    ],
    doors: [
      { id: 'to-basement', x: 23, y: 1, to: 'basement', toDoor: 'to-bar', lock: 'basement' },
      { id: 'to-tables', x: 14, y: 11, to: 'tables', toDoor: 'to-bar' },
    ],
    spawn: { x: 14, y: 9 },
  },
  basement: {
    id: 'basement',
    name: { es: 'El sótano', en: 'The basement' },
    floor: T.concrete,
    music: 'basement',
    dark: true,
    map: [
      '########################',
      '##C###C####C###C#####C##',
      '#xx..................xx#',
      '#x....V.V.V.......SS...#',
      '#......................#',
      '#......................#',
      '#..x.............x.....#',
      '#..x...................#',
      '#xx..................xx#',
      '###########D############',
    ],
    objects: [
      { id: 'cursed', tex: 'obj-cursed', x: 15, y: 3, w: 2, h: 1, animated: true, interact: { type: 'game', game: 'cursed' } },
      { id: 'mini-roulette', tex: 'obj-mini-roulette', x: 5, y: 6, w: 2, h: 1, interact: { type: 'game', game: 'roulette' } },
      { id: 'mini-blackjack', tex: 'obj-mini-blackjack', x: 8, y: 6, w: 2, h: 1, interact: { type: 'game', game: 'blackjack' } },
      { id: 'mini-craps', tex: 'obj-mini-craps', x: 13, y: 6, w: 2, h: 1, interact: { type: 'game', game: 'craps' } },
      { id: 'mini-baccarat', tex: 'obj-mini-baccarat', x: 19, y: 6, w: 2, h: 1, interact: { type: 'game', game: 'baccarat' } },
      { id: 'mini-holdem', tex: 'obj-mini-holdem', x: 7, y: 8, w: 2, h: 1, interact: { type: 'game', game: 'holdem' } },
      { id: 'fusebox', tex: 'obj-fusebox', x: 21, y: 4, w: 1, h: 1, interact: { type: 'inspect', id: 'fusebox' } },
    ],
    doors: [{ id: 'to-bar', x: 11, y: 9, to: 'bar', toDoor: 'to-basement' }],
    spawn: { x: 11, y: 7 },
  },
  vip: {
    id: 'vip',
    name: { es: 'Planta VIP', en: 'VIP floor' },
    floor: T.vip,
    music: 'vip',
    map: [
      '######################',
      '##W#N##W####W##N#W####',
      '#....SS........VV....#',
      '#..c..............c..#',
      '#....................#',
      '#....................#',
      '#....................#',
      '#..c..............c..#',
      '#p..................p#',
      '##########E###########',
    ],
    objects: [
      { id: 'mini-roulette', tex: 'obj-mini-roulette', x: 1, y: 5, w: 2, h: 1, interact: { type: 'game', game: 'roulette' } },
      { id: 'mini-blackjack', tex: 'obj-mini-blackjack', x: 19, y: 5, w: 2, h: 1, interact: { type: 'game', game: 'blackjack' } },
      { id: 'mini-craps', tex: 'obj-mini-craps', x: 5, y: 8, w: 2, h: 1, interact: { type: 'game', game: 'craps' } },
      { id: 'mini-baccarat', tex: 'obj-mini-baccarat', x: 14, y: 8, w: 2, h: 1, interact: { type: 'game', game: 'baccarat' } },
      { id: 'mini-holdem', tex: 'obj-mini-holdem', x: 1, y: 7, w: 2, h: 1, interact: { type: 'game', game: 'holdem' } },
      { id: 'poker', tex: 'obj-table-poker', x: 8, y: 4, w: 6, h: 2, interact: { type: 'game', game: 'holdem', variant: 'tournament' } },
    ],
    doors: [{ id: 'to-entrance', x: 10, y: 9, to: 'entrance', toDoor: 'to-vip' }],
    spawn: { x: 10, y: 7 },
  },
  terrace: {
    id: 'terrace',
    name: { es: 'Terraza', en: 'Terrace' },
    floor: T.concrete,
    music: 'lobby',
    map: [
      '################',
      '##W#W#WDW#W#WN##',
      '#..............#',
      '#p............p#',
      '#..............#',
      '#..............#',
      '#..............#',
      '#p............p#',
      '################',
    ],
    objects: [
      { id: 'dummy', tex: 'obj-dummy', x: 4, y: 4, w: 1, h: 1, interact: { type: 'inspect', id: 'dummy' } },
      { id: 'bench', tex: 'obj-sofa', x: 11, y: 6, w: 2, h: 1 },
    ],
    doors: [{ id: 'to-entrance', x: 7, y: 1, to: 'entrance', toDoor: 'to-terrace' }],
    spawn: { x: 7, y: 3 },
  },
};

/** Tiles sólidos por carácter del mapa. */
export const SOLID_CHARS = new Set(['#', 'p', 'c', 's', 'x', 'b', 'S', 'V', 'K', 'P', 'W', 'H', 'N', 'C', 'X']);
export const FACE_CHARS: Record<string, number> = {
  D: T.doorOpen,
  E: T.elevator,
  v: T.stairs,
  X: T.exitDoor,
  P: T.poster,
  W: T.window,
  H: T.shelf,
  K: T.cashier,
  N: T.neonSign,
  C: T.wallFaceCyan,
};
