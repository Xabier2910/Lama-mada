import { bus } from './events';

export type TextSpeed = 'slow' | 'normal' | 'fast' | 'instant';
export type Lang = 'es' | 'en';

export interface Settings {
  musicVolume: number;
  sfxVolume: number;
  textSpeed: TextSpeed;
  crt: boolean;
  lang: Lang;
  /** Límite de pérdidas por sesión (0 = sin límite). */
  lossLimit: number;
  /** Aviso de tiempo jugado cada N minutos (0 = desactivado). */
  timeReminderMin: number;
  /** Pistas contextuales de Daniel durante el juego. */
  hints: boolean;
  /** Velocidad de movimiento del personaje. */
  moveSpeed: 'slow' | 'normal' | 'fast';
  /** Joystick virtual en pantallas táctiles (si no, se toca el suelo para andar). */
  joystick: boolean;
  /** Velocidad del reloj del juego. */
  timeSpeed: 'slow' | 'normal' | 'fast';
  /** Modo relajado: a las 4:00 empieza otro día sin desmayo ni penalización. */
  relaxed: boolean;
  /** Cuánto se pican los personajes entre ellos. */
  banterLevel: 'low' | 'normal' | 'high';
  /** Chat con los personajes por IA (busca y "Hablar libremente"). */
  aiChat: boolean;
}

const KEY = 'lama-mada:settings';

export const DEFAULT_SETTINGS: Settings = {
  musicVolume: 0.5,
  sfxVolume: 0.7,
  textSpeed: 'normal',
  crt: true,
  lang: 'es',
  lossLimit: 0,
  timeReminderMin: 30,
  hints: true,
  moveSpeed: 'normal',
  joystick: false,
  timeSpeed: 'normal',
  relaxed: false,
  banterLevel: 'normal',
  aiChat: true,
};

function load(): Settings {
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    /* sin localStorage */
  }
  return { ...DEFAULT_SETTINGS };
}

export const settings: Settings = load();

export function updateSettings(patch: Partial<Settings>): void {
  Object.assign(settings, patch);
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* ignorado */
  }
  bus.emit('settings', settings);
}

/** Milisegundos por carácter del efecto máquina de escribir. */
export function msPerChar(): number {
  return { slow: 55, normal: 30, fast: 12, instant: 0 }[settings.textSpeed];
}
