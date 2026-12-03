/** Glitch de la esquina de la recepción: con la clave 2910 te puedes meter las fichas que quieras. */
export const GLITCH_CODE = '2910';
export const GLITCH_MAX = 999_999_999;

export function glitchCodeOk(code: string): boolean {
  return code === GLITCH_CODE;
}

/** Cantidad válida de fichas a meter (0 si no vale). */
export function glitchAmount(digits: string): number {
  const n = parseInt(digits, 10);
  return Number.isFinite(n) && n > 0 ? Math.min(GLITCH_MAX, n) : 0;
}
