import { es, type I18nKey } from '../i18n/es';
import { en } from '../i18n/en';
import { settings } from './settings';

export type { I18nKey };

const DICTS: Record<string, Partial<Record<string, string>>> = { es, en };

/** Traduce una clave de UI con parámetros {nombre}. Si falta en el idioma, usa español. */
export function t(key: I18nKey | string, params?: Record<string, string | number>): string {
  const dict = DICTS[settings.lang] ?? es;
  let s = dict[key] ?? (es as Record<string, string>)[key] ?? key;
  if (params) for (const [k, v] of Object.entries(params)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

/** Texto localizado de los JSON de historia: cadena (solo español) u objeto {es, en}. */
export type LText = string | { es: string; en?: string };

export function lt(x: LText | undefined): string {
  if (x === undefined) return '';
  if (typeof x === 'string') return x;
  return (settings.lang === 'en' && x.en) || x.es;
}
