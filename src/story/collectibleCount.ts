import collectiblesJson from './collectibles.json';

/** Coleccionables secretos (no cuentan para los 10 del diario ni para el final bueno). */
export const SECRET_COLLECTIBLES = new Set(collectiblesJson.items.filter((c) => (c as { secret?: boolean }).secret).map((c) => c.id));
export const MAIN_COLLECTIBLES = collectiblesJson.items.length - SECRET_COLLECTIBLES.size;

/** Coleccionables normales conseguidos. */
export function mainCollected(list: string[]): number {
  return list.filter((id) => !SECRET_COLLECTIBLES.has(id)).length;
}
