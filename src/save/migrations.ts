import { SAVE_VERSION, JACKPOT_SEED } from '../core/state';
import { defaultAppearance } from '../core/appearance';

/**
 * Migraciones de guardado. Cada entrada transforma un guardado de la versión N a la N+1.
 * Para añadir una versión nueva: subir SAVE_VERSION en core/state.ts y añadir aquí `N: (d) => {...}`.
 */
type Raw = Record<string, any>;

export const MIGRATIONS: Record<number, (d: Raw) => Raw> = {
  // v1 (prototipo): no tenía bandeja de fichas, finales ni bote progresivo; "money" en vez de "chips".
  1: (d) => {
    const out: Raw = { ...d };
    if (out.chips === undefined && typeof out.money === 'number') out.chips = out.money;
    delete out.money;
    out.tray ??= [5, 25, 100, 500];
    out.endings ??= [];
    out.progressiveJackpot ??= JACKPOT_SEED;
    out.achievements ??= [];
    out.pendingCutscene ??= null;
    out.chapterCounterSnapshot ??= {};
    out.friendship ??= {};
    out.version = 2;
    return out;
  },
};

// v2 -> v3: aparece el creador de personaje y el tutorial inicial.
// Las partidas existentes reciben el personaje por defecto y no repiten el tutorial.
MIGRATIONS[2] = (d) => ({
  ...d,
  appearance: d.appearance ?? defaultAppearance(),
  flags: { ...(d.flags ?? {}), creator_done: true, tutorial_done: true },
  version: 3,
});

export function migrate(raw: Raw): Raw {
  let d = { ...raw };
  let v = typeof d.version === 'number' ? d.version : 1;
  if (v > SAVE_VERSION) throw new Error(`Guardado de una versión futura (${v})`);
  while (v < SAVE_VERSION) {
    const step = MIGRATIONS[v];
    if (!step) throw new Error(`Falta migración desde v${v}`);
    d = step(d);
    v = d.version;
  }
  return d;
}
