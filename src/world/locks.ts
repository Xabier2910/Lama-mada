import type { SaveData } from '../core/state';
import type { Lock } from './rooms';

/** ¿Está abierta esta puerta? En modo libre todo está abierto. */
export function isUnlocked(lock: Lock | undefined, d: SaveData): boolean {
  if (!lock) return true;
  if (d.mode === 'free') return true;
  switch (lock) {
    case 'tables':
      return d.chapter >= 2;
    case 'bar':
      return d.chapter >= 3;
    case 'basement':
      return d.chapter >= 4;
    case 'vip':
      return d.chapter >= 5 && !!d.flags.vip_paid;
  }
}

export function lockMessage(lock: Lock): string {
  switch (lock) {
    case 'tables':
      return 'Cerrado. Don Pollo tiene la llave de las mesas.';
    case 'bar':
      return 'Cerrado. La crupier del blackjack sabe cómo abrirlo.';
    case 'basement':
      return 'Una cadena cierra la escalera. Josebo, el camarero, guarda la llave.';
    case 'vip':
      return 'Ascensor VIP. El portero cobra 100.000 fichas... cuando llegue el momento.';
  }
}
