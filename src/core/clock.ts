import { store } from './store';
import { bus } from './events';
import { settings } from './settings';
import { dayTotals } from './state';
import { advance, crossed, msPerMinute, minutesPerRound, nextDay, summarizeDay, DAY_END, type DaySummary } from './time';
import type { RoundResult } from './store';

/**
 * Reloj en marcha. El vestíbulo llama a tickClock() cada frame (si no hay menús, tutoriales
 * ni diálogos importantes); en las mesas el tiempo avanza por ronda.
 * Eventos en `bus`: 'clock' (cada minuto), 'clock:hour', 'clock:warn' (3:30), 'clock:at' ("19:00"),
 * 'clock:dayend' (4:00, hay que dormir o desmayarse) y 'clock:newday'.
 */

/** Horas a las que pasan cosas (se avisa con 'clock:at'). */
const WATCH = ['19:00'];

let acc = 0;

export function tickClock(dtMs: number): void {
  const d = store.data;
  if (!d || d.time.minute >= DAY_END) return;
  acc += Math.min(dtMs, 250);
  const per = msPerMinute(settings.timeSpeed);
  let n = 0;
  while (acc >= per) {
    acc -= per;
    n++;
  }
  if (n) addMinutes(n);
}

export function addMinutes(n: number): void {
  const d = store.data;
  if (!d || n <= 0) return;
  const st = advance(d.time, n);
  if (!st.passed.length && !st.ended) return;
  // primero las horas especiales (Gilliguayo a las 19:00) y luego el resto (horarios de los NPCs)
  for (const at of WATCH) if (crossed(st, at)) bus.emit('clock:at', at);
  bus.emit('clock', d.time);
  if (st.hourChanged) bus.emit('clock:hour', d.time);
  if (st.warned) bus.emit('clock:warn');
  if (st.ended) {
    if (settings.relaxed) {
      const sum = endDay(false);
      bus.emit('clock:newday', sum);
    } else bus.emit('clock:dayend');
  }
}

export function dayEnded(): boolean {
  return !!store.data && store.d.time.minute >= DAY_END;
}

/**
 * Cierra el día: calcula el resumen, aplica la penalización si te has desmayado,
 * pasa al día siguiente a las 7:00 y guarda.
 */
export function endDay(passedOut: boolean, penalty = 0): DaySummary {
  const d = store.d;
  if (penalty > 0) store.addChips(-penalty, 'pickpocket');
  const sum = summarizeDay(d.time, dayTotals(d), passedOut, penalty);
  nextDay(d.time, dayTotals(d));
  acc = 0;
  store.inc('days_ended');
  bus.emit('clock', d.time);
  bus.emit('clock:hour', d.time);
  void store.flushSave();
  return sum;
}

let installed = false;

/** En las mesas, cada ronda hace avanzar el reloj unos minutos. */
export function installClock(): void {
  if (installed) return;
  installed = true;
  bus.on('round', (r: RoundResult) => addMinutes(minutesPerRound(r.game)));
}
