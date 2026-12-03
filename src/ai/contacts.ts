import sheet from './characters.json';
import npcsJson from '../story/npcs.json';
import type { SaveData } from '../core/state';
import { currentSpot } from '../world/schedule';
import { ROOMS } from '../world/rooms';
import type { NpcDef } from '../world/Npc';
import type { RoomId } from '../config';

/** Contactos del busca (en este orden). Txomin solo aparece cuando se le descubre en la historia. */
export const CONTACT_IDS = ['lukeng', 'oier', 'daniel', 'ibonardo', 'gilliguayo', 'yamu', 'beto', 'scooby', 'crupier', 'cashier', 'detective', 'barman', 'doorman', 'oldman', 'txomin'] as const;
export type ContactId = (typeof CONTACT_IDS)[number];

const SHEETS = (sheet as unknown as { characters: Record<string, { name: string }> }).characters;

export function contactName(id: string): string {
  return SHEETS[id]?.name ?? id;
}

/** Retrato del contacto (Ibonardo cambia al rescatarle; Cristina sale como "la turista" hasta que se descubre). */
export function contactPortrait(id: string, d: SaveData): string {
  if (id === 'ibonardo' && d.flags.ibo_rescued) return 'portrait-ibonardo_ok';
  return `portrait-${id}`;
}

export function contactUnlocked(id: string, d: SaveData): boolean {
  if (id === 'txomin') return !!d.flags['seen:txomin_intro'];
  return (CONTACT_IDS as readonly string[]).includes(id);
}

export function contacts(d: SaveData): string[] {
  return CONTACT_IDS.filter((id) => contactUnlocked(id, d));
}

const ROOM_NAMES: Record<string, string> = {
  entrance: 'la entrada',
  slots: 'el salón de tragaperras',
  tables: 'las mesas',
  bar: 'el bar',
  basement: 'el sótano',
  vip: 'la planta VIP',
  terrace: 'la terraza',
};

/** Dónde está ahora (según su horario) o null si no está en el casino. */
export function contactRoom(id: string, d: SaveData): RoomId | null {
  const def = (npcsJson as { npcs: NpcDef[] }).npcs.find((n) => n.id === id);
  if (!def) return null;
  const spot = currentSpot(def, d);
  return spot && spot.room in ROOMS ? (spot.room as RoomId) : null;
}

export function contactWhere(id: string, d: SaveData): string {
  const r = contactRoom(id, d);
  return r ? `en ${ROOM_NAMES[r]}` : 'fuera del casino';
}
