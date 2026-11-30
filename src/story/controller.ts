import { store } from '../core/store';
import { bus } from '../core/events';
import { advanceChapter, canAdvance, chapterDef } from './progression';
import { unlockNew } from './achievements';

const ROOM_NAMES: Record<string, string> = {
  tables: 'Las mesas',
  bar: 'El bar',
  basement: 'El sótano',
  vip: 'La planta VIP',
};

let scheduled = false;

/** Comprueba si se ha completado el capítulo (en cuanto cambia algo relevante). */
export function checkProgress(): void {
  const d = store.data;
  if (!d || d.mode !== 'story' || !canAdvance(d)) return;
  const ch = advanceChapter(d);
  if (!ch) return;
  bus.emit('sfx', 'unlock');
  bus.emit('toast', { text: `¡Capítulo ${ch.id} completado! ${ch.unlocks ? `Se abre: ${ROOM_NAMES[ch.unlocks]}` : ''}`, color: '#ffd24a', icon: 'icon-star' });
  const next = chapterDef(d.chapter);
  if (next) bus.emit('toast', { text: `Capítulo ${next.id}: ${next.title}`, color: '#3ef0ff' });
  bus.emit('chapter', d.chapter);
  void store.flushSave();
}

/** Logros: se comprueban con cada cambio. */
export function checkAchievements(): void {
  const d = store.data;
  if (!d) return;
  for (const a of unlockNew(d)) {
    bus.emit('sfx', 'achievement');
    bus.emit('toast', { text: `Logro: ${a.name}`, color: '#ff9bd2', icon: 'icon-star' });
    store.requestSave('achievement');
  }
}

function schedule(): void {
  if (scheduled) return;
  scheduled = true;
  setTimeout(() => {
    scheduled = false;
    checkProgress();
    checkAchievements();
  }, 0);
}

/** Engancha la progresión de la historia a los eventos del store. */
export function installStoryController(): void {
  for (const ev of ['chips', 'counter', 'flag', 'collectible', 'quest', 'round', 'friend']) bus.on(ev, schedule);
  setInterval(schedule, 60_000);
}
