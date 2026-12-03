import { store } from '../core/store';
import { bus } from '../core/events';
import collectiblesJson from './collectibles.json';
import questsJson from './quests.json';
import dialogsJson from './dialogs.json';
import type { DialogFile, Action, Cond } from './dialogEngine';
import { checkCond } from './dialogEngine';
import { SECRET_COLLECTIBLES, mainCollected } from './collectibleCount';
import type { RoomId } from '../config';

export const DIALOGS = dialogsJson as unknown as DialogFile;

export interface Collectible {
  id: string;
  kind: 'clipping' | 'photo' | 'chip';
  title: string;
  text: string;
  at?: { room: RoomId; x: number; y: number; high?: boolean };
  from?: string;
}
export const COLLECTIBLES = collectiblesJson.items as Collectible[];

export interface QuestDef {
  title: string;
  giver: string;
  chapter?: number;
  steps: { text: string; done: Cond }[];
}
export const QUESTS = questsJson.quests as Record<string, QuestDef>;

export const FRIENDS = ['lukeng', 'oier', 'daniel', 'ibonardo', 'gilliguayo', 'yamu'] as const;
export type FriendId = (typeof FRIENDS)[number];
export const FRIEND_MAX = 100;

const FRIEND_NAMES: Record<string, string> = {
  lukeng: 'Lukeng', oier: 'Oier', daniel: 'Daniel', ibonardo: 'Ibonardo', gilliguayo: 'Gilliguayo', yamu: 'Yamu',
  beto: 'Beto', scooby: 'Scooby', crupier: 'Amaia', cashier: 'Graciela', detective: 'Cristina', barman: 'Josebo', doorman: 'Iván', oldman: 'Don Pollo', txomin: 'Txomin',
};

export function hasCollectible(id: string): boolean {
  return !!store.data?.collectibles.includes(id);
}

export function addCollectible(id: string): void {
  const d = store.d;
  if (d.collectibles.includes(id)) return;
  d.collectibles.push(id);
  // la foto vieja es una pista de que Beto es el padre de Daniel
  if (id === 'c11') d.flags.clue_photo = true;
  const c = COLLECTIBLES.find((x) => x.id === id);
  bus.emit('collectible', id);
  bus.emit('toast', {
    text: SECRET_COLLECTIBLES.has(id) ? `¡Coleccionable secreto! ${c?.title ?? id}` : `¡Coleccionable! ${c?.title ?? id} (${mainCollected(d.collectibles)}/10)`,
    color: '#ffd24a',
    icon: 'icon-star',
  });
  bus.emit('sfx', 'pickup');
  store.requestSave('collectible');
}

export function setQuest(id: string, state: 'active' | 'done'): void {
  const d = store.d;
  const prev = d.quests[id];
  if (prev === state || prev === 'done') return;
  d.quests[id] = state;
  const q = QUESTS[id];
  bus.emit('quest', id, state);
  bus.emit('toast', {
    text: state === 'active' ? `Nueva misión: ${q?.title ?? id}` : `¡Misión completada! ${q?.title ?? id}`,
    color: state === 'active' ? '#3ef0ff' : '#3fbf6a',
  });
  store.requestSave('quest');
}

/** Paso actual de una misión (índice) o -1 si está completa. */
export function questStep(id: string): number {
  const q = QUESTS[id];
  if (!q || !store.data) return -1;
  if (store.d.quests[id] === 'done') return -1;
  return q.steps.findIndex((s) => !checkCond(s.done, store.d));
}

export function friendship(who: string): number {
  return store.data?.friendship[who] ?? 0;
}

export function addFriendship(who: string, by: number): void {
  const d = store.d;
  const before = d.friendship[who] ?? 0;
  const after = Math.max(0, Math.min(FRIEND_MAX, before + by));
  if (after === before) return;
  d.friendship[who] = after;
  bus.emit('friend', who, after);
  bus.emit('toast', { text: `Amistad con ${FRIEND_NAMES[who] ?? who}: ${after}/${FRIEND_MAX}`, color: '#ff9bd2' });
  if (after >= FRIEND_MAX && before < FRIEND_MAX && (FRIENDS as readonly string[]).includes(who) && !['gilliguayo', 'yamu'].includes(who))
    bus.emit('toast', { text: `¡${FRIEND_NAMES[who]} es tu mejor amigo! +10 % de fichas en su juego.`, color: '#ffd24a', icon: 'icon-star' });
  else if (after >= FRIEND_MAX && before < FRIEND_MAX)
    bus.emit('toast', { text: `¡${FRIEND_NAMES[who]} es tu mejor amigo!`, color: '#ffd24a', icon: 'icon-star' });
}

/** +5 de amistad al hablar, una vez por capítulo. */
export function friendTalk(who: string): void {
  const key = `talk:${who}:${store.d.chapter}`;
  if (store.flag(key)) return;
  store.setFlag(key);
  addFriendship(who, 5);
}

/** Multiplicador de ganancias por amistad máxima (1.1) en el juego de cada amigo. */
export function friendBonus(who: FriendId): number {
  return friendship(who) >= FRIEND_MAX ? 1.1 : 1;
}

export interface ActionOutcome {
  /** Peticiones que debe atender la escena (abrir juego, minijuego, caja...). */
  opens: { what: string; id?: string }[];
  events: string[];
  goto?: string;
  clue?: boolean;
}

/** Ejecuta las acciones de un diálogo sobre la partida activa. */
export function runActions(actions: Action[] | undefined, out: ActionOutcome): void {
  if (!actions) return;
  for (const a of actions) {
    switch (a.do) {
      case 'flag':
        store.setFlag(a.flag, a.value ?? true);
        break;
      case 'inc':
        store.inc(a.counter, a.by ?? 1);
        break;
      case 'chips':
        store.addChips(a.amount, 'dialog');
        bus.emit('sfx', a.amount > 0 ? 'coin' : 'chip');
        break;
      case 'quest':
        setQuest(a.id, a.state);
        break;
      case 'collectible':
        addCollectible(a.id);
        break;
      case 'friend':
        addFriendship(a.who, a.by);
        break;
      case 'friendTalk':
        friendTalk(a.who);
        break;
      case 'open':
        out.opens.push({ what: a.what, id: a.id });
        break;
      case 'clue':
        out.clue = true;
        break;
      case 'event':
        out.events.push(a.name);
        break;
      case 'goto':
        out.goto = a.dialog;
        break;
    }
  }
}
