import type { SaveData } from '../core/state';
import { createNewSave, SAVE_VERSION } from '../core/state';
import { ROOM_IDS } from '../config';
import { checksum } from './checksum';
import { migrate } from './migrations';
import { sanitizeAppearance } from '../core/appearance';

/** Lo que se guarda realmente en disco. `sum` se calcula sobre `data` tal y como se escribe. */
export interface Envelope {
  v: number;
  data: SaveData;
  sum: string;
}

export type DecodeResult =
  | { ok: true; data: SaveData; migrated: boolean }
  | { ok: false; reason: 'empty' | 'format' | 'checksum' | 'invalid' | 'version' };

export function encodeEnvelope(data: SaveData): Envelope {
  const copy: SaveData = JSON.parse(JSON.stringify(data));
  return { v: copy.version, data: copy, sum: checksum(copy) };
}

const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

/** Comprueba la forma y los rangos del guardado (después de migrar). */
export function validateSave(d: unknown): d is SaveData {
  if (!isObj(d)) return false;
  const s = d as Record<string, any>;
  if (s.version !== SAVE_VERSION) return false;
  if (!isNum(s.slot) || s.slot < 0 || s.slot > 9) return false;
  if (s.mode !== 'story' && s.mode !== 'free') return false;
  if (!isNum(s.chips) || s.chips < 0 || !Number.isInteger(s.chips) || s.chips > 1e12) return false;
  if (!isNum(s.chapter) || s.chapter < 1 || s.chapter > 6) return false;
  if (!isNum(s.playTimeMs) || s.playTimeMs < 0) return false;
  if (!isNum(s.updatedAt)) return false;
  if (!(ROOM_IDS as readonly string[]).includes(s.room)) return false;
  if (!isObj(s.flags) || !isObj(s.counters) || !isObj(s.quests) || !isObj(s.stats)) return false;
  if (!Array.isArray(s.collectibles) || !Array.isArray(s.achievements) || !Array.isArray(s.tray)) return false;
  if (!isObj(s.pos) || !isNum(s.pos.x) || !isNum(s.pos.y)) return false;
  return true;
}

/** Rellena campos que falten con los valores por defecto (tolerancia ante guardados parciales). */
function fillDefaults(d: Record<string, any>): Record<string, any> {
  const base = createNewSave(typeof d.slot === 'number' ? d.slot : 0, d.mode === 'free' ? 'free' : 'story');
  const out: Record<string, any> = { ...base, ...d };
  out.pos = { ...base.pos, ...(isObj(d.pos) ? d.pos : {}) };
  return out;
}

export function decodeEnvelope(raw: unknown): DecodeResult {
  if (raw === undefined || raw === null) return { ok: false, reason: 'empty' };
  let env: unknown = raw;
  if (typeof raw === 'string') {
    try {
      env = JSON.parse(raw);
    } catch {
      return { ok: false, reason: 'format' };
    }
  }
  if (!isObj(env) || !isObj(env.data) || typeof env.sum !== 'string') return { ok: false, reason: 'format' };
  if (checksum(env.data) !== env.sum) return { ok: false, reason: 'checksum' };
  let data: Record<string, any>;
  let migrated = false;
  try {
    const before = (env.data as any).version;
    data = fillDefaults(migrate(env.data as Record<string, any>));
    data.appearance = sanitizeAppearance(data.appearance);
    migrated = before !== data.version;
  } catch {
    return { ok: false, reason: 'version' };
  }
  if (!validateSave(data)) return { ok: false, reason: 'invalid' };
  return { ok: true, data, migrated };
}

// ---------- Exportar / importar como código de texto ----------

const PREFIX = 'GNEON1:';

function toBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
}

function fromBase64(b64: string): string {
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function exportCode(data: SaveData): string {
  return PREFIX + toBase64(JSON.stringify(encodeEnvelope(data)));
}

export function importCode(code: string): DecodeResult {
  const clean = code.trim().replace(/\s+/g, '');
  if (!clean.startsWith(PREFIX)) return { ok: false, reason: 'format' };
  let json: string;
  try {
    json = fromBase64(clean.slice(PREFIX.length));
  } catch {
    return { ok: false, reason: 'format' };
  }
  return decodeEnvelope(json);
}
