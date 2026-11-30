import { store } from '../core/store';
import { COLLECTIBLES, addCollectible, DIALOGS } from './storyState';
import type { DialogLine } from './dialogEngine';

const ROOM_NAMES: Record<string, string> = {
  entrance: 'la entrada',
  slots: 'el salón de tragaperras',
  tables: 'las mesas',
  bar: 'el bar',
  basement: 'el sótano',
  vip: 'la planta VIP',
};

export type EventResult = { dialog: string } | { lines: DialogLine[] } | null;

/**
 * Eventos de diálogo que se resuelven dentro del propio diálogo (pistas, cosas de Lukeng...).
 * Los que devuelven null los atiende la escena que abrió el diálogo.
 */
export function resolveEvent(name: string): EventResult {
  const d = store.d;
  switch (name) {
    case 'clue': {
      const n = store.counter('clues_bought') + 1;
      const id = `tito_clue_${n}`;
      if (!DIALOGS.dialogs[id]) return { dialog: 'tito_clue_none' };
      store.inc('clues_bought');
      return { dialog: id };
    }
    case 'lukeng_velvet': {
      const n = store.counter('lukeng_hints') + 1;
      const id = `lukeng_velvet_${n}`;
      if (!DIALOGS.dialogs[id]) return { dialog: 'lukeng_velvet_none' };
      store.inc('lukeng_hints');
      return { dialog: id };
    }
    case 'lukeng_where': {
      const missing = COLLECTIBLES.filter((c) => c.at && !d.collectibles.includes(c.id));
      if (!missing.length) {
        store.addChips(200);
        return { lines: [{ s: 'lukeng', t: 'Ya lo has encontrado todo lo que está tirado por ahí. Te devuelvo las fichas, peque.' }] };
      }
      const c = missing.find((x) => x.at!.high) ?? missing[0];
      const where = ROOM_NAMES[c.at!.room] ?? c.at!.room;
      const t = c.at!.high
        ? `Desde aquí arriba veo algo brillando en lo alto de ${where}. Ve a mirarlo y luego pídeme que te lo alcance.`
        : `Busca en ${where}. Cerca de ${c.at!.x < 8 ? 'la pared izquierda' : c.at!.x > 16 ? 'la pared derecha' : 'el centro'}. Brilla un poco, no tiene pérdida... para mí.`;
      return { lines: [{ s: 'lukeng', t }] };
    }
    case 'lukeng_reach': {
      const got = ['c03', 'c07'].filter((id) => d.flags[`high_seen:${id}`] && !d.collectibles.includes(id));
      got.forEach(addCollectible);
      return { dialog: 'lukeng_reach_ok' };
    }
  }
  return null;
}
