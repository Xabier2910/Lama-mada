import { store } from '../core/store';
import { COLLECTIBLES, addCollectible, DIALOGS } from './storyState';
import type { DialogLine } from './dialogEngine';
import { lendOutcome } from '../games/minigames/ibonardoLogic';
import { rng } from '../core/rng';
import { bus } from '../core/events';
import { addFriendship } from './storyState';
import { BETO, borrow, pay, debt, dueDay, gameDay, minutesLeft, overdue, accrue, addDebt } from './beto';
import { duelDraw } from '../games/minigames/ibonardoLogic';
import { Shoe, rankLabel } from '../games/cards';
import { formatChips } from '../core/state';
import { formatSpan } from '../core/time';
import { pickFrom, lineOf, yamuTouch, heardYamu, yamuContext } from './regulars';

/** Líneas de un diálogo de dialogs.json con {tokens} rellenados (los textos siguen en el JSON). */
export function tpl(id: string, tokens: Record<string, string | number>): DialogLine[] {
  const def = DIALOGS.dialogs[id];
  if (!def) return [];
  return def.lines.map((l) => {
    let t = typeof l.t === 'string' ? l.t : l.t.es;
    for (const [k, v] of Object.entries(tokens)) t = t.split(`{${k}}`).join(String(v));
    return { s: l.s, t };
  });
}

function betoTokens(): Record<string, string | number> {
  const d = store.d;
  return { debt: formatChips(debt(d)), due: dueDay(d), day: gameDay(d), left: formatSpan(minutesLeft(d)) };
}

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
    case 'lukeng_txomin': {
      const n = store.counter('lukeng_hints') + 1;
      const id = `lukeng_txomin_${n}`;
      if (!DIALOGS.dialogs[id]) return { dialog: 'lukeng_txomin_none' };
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
    case 'ibo_lend_100':
    case 'ibo_lend_500': {
      const amount = name === 'ibo_lend_100' ? 100 : 500;
      store.inc('ibo_lends');
      addFriendship('ibonardo', 3);
      const o = lendOutcome(amount, rng);
      if (o.kind === 'double') {
        store.addChips(o.returned, 'ibonardo');
        bus.emit('sfx', 'jackpot');
        return {
          lines: [
            { s: 'narrator', t: `Ibonardo corre a la Viuda... no, a una tragaperras normal. Vuelve con las orejas temblando.` },
            { s: 'ibonardo', t: `¡¡TOMAAA!! ¿Lo ves? ¡Te devuelvo ${o.returned}! El doble. Palabra de rey. ¿Lo has visto? Esta vez SÍ lo ha visto alguien.` },
          ],
        };
      }
      store.inc('ibo_debt', o.debtAdded);
      store.setMax('ibo_debt_max', store.counter('ibo_debt'));
      const excuses = [
        'Estaba a punto, socio. A PUNTO. La máquina me ha mirado mal.',
        'Ha salido rojo. Yo iba al rojo. Bueno, iba al negro. Pero pensaba en rojo.',
        'Era la buena. Te lo juro por mis orejas. Era la buena.',
        'Las he invertido. A largo plazo. Muy largo.',
      ];
      return {
        lines: [
          { s: 'narrator', t: 'Ibonardo desaparece entre las máquinas. Vuelve a los dos minutos con los bolsillos del revés.' },
          { s: 'ibonardo', t: excuses[rng.int(0, excuses.length - 1)] },
          { s: 'ibonardo', t: `Te apunto lo que te debo: ${store.counter('ibo_debt')} fichas. ¿Me dejas otras poquitas para recuperarlas?` },
        ],
      };
    }
    case 'ibo_tip': {
      const n = store.counter('ibo_tips') + 1;
      store.inc('ibo_tips');
      const k = n <= 6 ? n : rng.int(1, 6);
      if (n > 6) return { dialog: 'ibo_tip_none' };
      store.setCounter('ibo_last_tip', k);
      return { dialog: `ibo_tip_${k}` };
    }
    case 'daniel_ibo':
      return { dialog: `daniel_ibo_${Math.max(1, store.counter('ibo_last_tip'))}` };
    case 'ibo_repay': {
      const debt = store.counter('ibo_debt');
      store.setCounter('ibo_debt', 0);
      if (debt > 0) store.addChips(debt, 'ibonardo');
      bus.emit('sfx', 'coin');
      return {
        lines: [
          { s: 'narrator', t: debt > 0 ? `Ibonardo te devuelve las ${debt} fichas que te debía. Todas. Contadas dos veces.` : 'Ibonardo no te debía nada... y aun así te da un abrazo que huele a chicle.' },
          { s: 'narrator', t: 'Has conseguido: las gafas de flipado de Ibonardo.' },
        ],
      };
    }
    case 'beto_borrow_500':
    case 'beto_borrow_2000':
    case 'beto_borrow_10000': {
      const amount = parseInt(name.split('_').pop()!, 10);
      if (!borrow(store.d, amount)) return { lines: tpl('beto_borrow_no', {}) };
      bus.emit('chips', store.chips);
      bus.emit('sfx', 'coin');
      store.requestSave('beto');
      // pista: las mismas gafas de culo de botella que Daniel
      const glasses = !store.flag('father_revealed') ? tpl('beto_glasses', {}) : [];
      if (glasses.length) store.setFlag('clue_glasses');
      return { lines: [...tpl('beto_borrow_ok', { ...betoTokens(), amount: formatChips(amount) }).slice(0, 1), ...glasses, ...tpl('beto_borrow_ok', { ...betoTokens(), amount: formatChips(amount) }).slice(1)] };
    }
    case 'beto_status': {
      accrue(store.d);
      if (!debt(store.d)) return { lines: tpl('beto_status_none', {}) };
      return { lines: tpl(overdue(store.d) ? 'beto_status_late' : 'beto_status', betoTokens()) };
    }
    case 'beto_pay': {
      const r = pay(store.d);
      bus.emit('chips', store.chips);
      store.requestSave('beto');
      if (!r.paid) return { lines: tpl('beto_pay_none', {}) };
      bus.emit('sfx', 'coin');
      if (r.cleared) {
        store.inc('beto_cleared');
        bus.emit('beto:cleared', r);
        return { lines: tpl('beto_pay_clear', {}) };
      }
      return { lines: tpl('beto_pay_part', { ...betoTokens(), paid: formatChips(r.paid) }) };
    }
    case 'beto_cards': {
      // a la carta más alta, al mejor de tres
      const shoe = new Shoe(1);
      let wins = 0;
      const hands: string[] = [];
      for (let i = 0; i < 3; i++) {
        const h = duelDraw(shoe);
        if (h.win) wins++;
        hands.push(`${rankLabel(h.mine.rank)} contra ${rankLabel(h.his.rank)} (${h.win ? 'tú' : 'Beto'})`);
      }
      const tk = { hands: hands.join(', '), lost: formatChips(BETO.cardsLossDebt) };
      if (wins >= 2) {
        store.setFlag('ibo_debt_paid');
        bus.emit('sfx', 'win');
        return { lines: tpl('beto_cards_win', tk) };
      }
      addDebt(store.d, BETO.cardsLossDebt);
      bus.emit('sfx', 'lose');
      store.requestSave('beto');
      return { lines: tpl('beto_cards_lose', tk) };
    }
    case 'daniel_father':
      return { dialog: pickFrom('daniel_father') };
    case 'beto_family_discount': {
      store.setFlag('father_discount');
      accrue(store.d);
      const owed = debt(store.d);
      if (!owed) return { lines: tpl('beto_family_discount_none', {}) };
      store.d.counters.beto_debt = Math.ceil(owed / 2);
      store.requestSave('beto');
      return { lines: tpl('beto_family_discount_ok', betoTokens()) };
    }
    case 'gilli_chat':
      return { dialog: pickFrom('gilli_chat') };
    case 'gilli_why':
      // nunca lo explica
      return { dialog: pickFrom('gilli_why') };
    case 'yamu_touch': {
      // Yamu casi no habla: un gesto, "…" o, a veces, una fanfarronada (con total calma)
      const tic = yamuTouch();
      heardYamu(tic);
      const lines: DialogLine[] = [lineOf(tic.id)];
      if (tic.kind === 'police' && yamuContext.cristinaNear) lines.push(lineOf('yamu_cristina_look'));
      return { lines };
    }
    case 'lukeng_reach': {
      const got = ['c03', 'c07'].filter((id) => d.flags[`high_seen:${id}`] && !d.collectibles.includes(id));
      got.forEach(addCollectible);
      return { dialog: 'lukeng_reach_ok' };
    }
  }
  return null;
}
