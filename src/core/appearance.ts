import cosmeticsJson from '../data/cosmetics.json';
import type { Rng } from './rng';
import type { PalName } from '../gfx/palette';

/**
 * Aspecto del personaje por capas. Los rasgos del cuerpo y la cara son parámetros;
 * pelo, vello, ropa y accesorio son objetos del catálogo de cosméticos (src/data/cosmetics.json),
 * el mismo que usará la Boutique.
 */
export type Slot = 'hair' | 'facial' | 'outfit' | 'accessory';
export const SLOTS: Slot[] = ['hair', 'facial', 'outfit', 'accessory'];

export interface CosmeticItem {
  id: string;
  slot: Slot;
  name: string;
  render: string;
  params?: Record<string, string>;
  starter?: boolean;
  price?: number;
  unlock?: string;
}

export const COSMETICS = cosmeticsJson.items as CosmeticItem[];

export type Height = 'short' | 'normal' | 'tall';
export type Build = 'thin' | 'normal' | 'strong' | 'fat';

export interface Appearance {
  height: Height;
  build: Build;
  skin: number;
  eyes: number;
  brows: number;
  nose: number;
  mouth: number;
  ears: number;
  hairColor: number;
  outfitColor: number;
  /** Capas de cosméticos: id del objeto del catálogo en cada hueco. */
  slots: Record<Slot, string>;
}

export const HEIGHTS: [Height, string][] = [
  ['short', 'Bajo'],
  ['normal', 'Normal'],
  ['tall', 'Alto'],
];
export const BUILDS: [Build, string][] = [
  ['thin', 'Flaco'],
  ['normal', 'Normal'],
  ['strong', 'Fuerte'],
  ['fat', 'Gordo'],
];
/** Tonos de piel: [color, sombra] de la paleta. */
export const SKINS: [PalName, PalName, string][] = [
  ['cream', 'skin1', 'Muy clara'],
  ['skin1', 'skin2', 'Clara'],
  ['skin2', 'skin3', 'Media'],
  ['skin3', 'brown', 'Oscura'],
  ['brown', 'darkBrown', 'Muy oscura'],
];
export const EYES = ['Normales', 'Grandes', 'Entornados', 'Alegres'];
export const BROWS = ['Finas', 'Gruesas', 'Enfadadas', 'Sin cejas'];
export const NOSES = ['Pequeña', 'Grande', 'Respingona'];
export const MOUTHS = ['Sonrisa', 'Seria', 'Abierta', 'Chulesca'];
export const EARS = ['Normales', 'Grandes (estilo Ibonardo)', 'Pequeñas'];
export const HAIR_COLORS: [PalName, PalName, string][] = [
  ['night1', 'night3', 'Negro'],
  ['darkBrown', 'brown', 'Castaño oscuro'],
  ['brown', 'orange', 'Castaño'],
  ['orange', 'gold', 'Pelirrojo'],
  ['gold', 'cream', 'Rubio'],
  ['grey1', 'white', 'Canoso'],
  ['pink', 'pinkLight', 'Rosa neón'],
  ['cyan', 'white', 'Cian neón'],
];
export const OUTFIT_COLORS: [PalName, string][] = [
  ['pink', 'Rosa'],
  ['cyan', 'Cian'],
  ['red', 'Rojo'],
  ['blue', 'Azul'],
  ['felt', 'Verde'],
  ['purple', 'Morado'],
  ['gold', 'Dorado'],
  ['white', 'Blanco'],
  ['night3', 'Gris noche'],
];

export function defaultAppearance(): Appearance {
  return {
    height: 'normal',
    build: 'normal',
    skin: 1,
    eyes: 0,
    brows: 0,
    nose: 0,
    mouth: 0,
    ears: 0,
    hairColor: 2,
    outfitColor: 0,
    slots: { hair: 'hair_mullet', facial: 'facial_none', outfit: 'outfit_tee', accessory: 'acc_none' },
  };
}

export function cosmetic(id: string): CosmeticItem | undefined {
  return COSMETICS.find((c) => c.id === id);
}

/** Objetos que se pueden elegir en un hueco (los iniciales y los desbloqueados por condición). */
export function availableItems(slot: Slot, flags: Record<string, boolean> = {}): CosmeticItem[] {
  return COSMETICS.filter((c) => c.slot === slot && (c.starter || (c.unlock?.startsWith('flag:') && flags[c.unlock.slice(5)])));
}

const pick = <T>(r: Rng, arr: readonly T[]): T => arr[r.int(0, arr.length - 1)];

export function randomAppearance(r: Rng): Appearance {
  const slots = {} as Record<Slot, string>;
  for (const s of SLOTS) slots[s] = pick(r, availableItems(s)).id;
  return {
    height: pick(r, HEIGHTS)[0],
    build: pick(r, BUILDS)[0],
    skin: r.int(0, SKINS.length - 1),
    eyes: r.int(0, EYES.length - 1),
    brows: r.int(0, BROWS.length - 1),
    nose: r.int(0, NOSES.length - 1),
    mouth: r.int(0, MOUTHS.length - 1),
    ears: r.int(0, EARS.length - 1),
    hairColor: r.int(0, HAIR_COLORS.length - 1),
    outfitColor: r.int(0, OUTFIT_COLORS.length - 1),
    slots,
  };
}

/** Corrige valores fuera de rango u objetos inexistentes (guardados viejos o editados). */
export function sanitizeAppearance(a: Partial<Appearance> | undefined): Appearance {
  const d = defaultAppearance();
  if (!a || typeof a !== 'object') return d;
  const inRange = (v: unknown, n: number, def: number) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < n ? v : def);
  const slots = { ...d.slots };
  for (const s of SLOTS) {
    const id = a.slots?.[s];
    if (id && cosmetic(id)?.slot === s) slots[s] = id;
  }
  return {
    height: HEIGHTS.some(([h]) => h === a.height) ? (a.height as Height) : d.height,
    build: BUILDS.some(([b]) => b === a.build) ? (a.build as Build) : d.build,
    skin: inRange(a.skin, SKINS.length, d.skin),
    eyes: inRange(a.eyes, EYES.length, d.eyes),
    brows: inRange(a.brows, BROWS.length, d.brows),
    nose: inRange(a.nose, NOSES.length, d.nose),
    mouth: inRange(a.mouth, MOUTHS.length, d.mouth),
    ears: inRange(a.ears, EARS.length, d.ears),
    hairColor: inRange(a.hairColor, HAIR_COLORS.length, d.hairColor),
    outfitColor: inRange(a.outfitColor, OUTFIT_COLORS.length, d.outfitColor),
    slots,
  };
}

/** Precio de la peluquería: cambiar pelo, color de pelo, cara o vello cuesta fichas (la ropa en el espejo es gratis). */
export const BARBER_PRICE = 250;
export function barberChanged(a: Appearance, b: Appearance): boolean {
  return (
    a.slots.hair !== b.slots.hair ||
    a.slots.facial !== b.slots.facial ||
    a.hairColor !== b.hairColor ||
    a.eyes !== b.eyes ||
    a.brows !== b.brows ||
    a.nose !== b.nose ||
    a.mouth !== b.mouth ||
    a.ears !== b.ears
  );
}
