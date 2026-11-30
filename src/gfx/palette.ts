/**
 * Paleta limitada de 32 colores: noche morada, neón rosa/cian, dorados y tapetes verdes.
 * Todo el arte generado por código usa SOLO estos colores.
 */
export const PAL = {
  black: '#05030a',
  night0: '#0b0618',
  night1: '#1a1030',
  night2: '#2a1a4a',
  night3: '#3d2a6b',
  purple: '#5b3a8e',
  lilac: '#8a6bc1',
  pink: '#ff3ea5',
  pinkDark: '#b0206e',
  pinkLight: '#ff9bd2',
  cyan: '#3ef0ff',
  cyanDark: '#1a8fb0',
  teal: '#0f5a70',
  gold: '#ffd24a',
  goldDark: '#c8901e',
  cream: '#fff3a8',
  brown: '#7a4a1e',
  darkBrown: '#3e2410',
  felt: '#1f8a4c',
  feltDark: '#11553a',
  feltLight: '#3fbf6a',
  red: '#e8333a',
  redDark: '#8e1a2a',
  orange: '#ff8a2a',
  blue: '#3a5ad8',
  white: '#f4f0ff',
  grey1: '#b8b0d0',
  grey2: '#6e6890',
  grey3: '#3c3858',
  skin1: '#f2c19a',
  skin2: '#c98a5e',
  skin3: '#7d4a2e',
} as const;

export type PalName = keyof typeof PAL;

/** Color como número 0xRRGGBB para Phaser. */
export function hex(name: PalName): number {
  return parseInt(PAL[name].slice(1), 16);
}

export const COL = Object.fromEntries(Object.entries(PAL).map(([k, v]) => [k, parseInt(v.slice(1), 16)])) as Record<
  PalName,
  number
>;
