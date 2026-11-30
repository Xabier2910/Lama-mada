import type { SaveData, SaveSummary } from '../core/state';
import { summarize } from '../core/state';
import { SLOT_COUNT } from '../config';
import type { SaveStorage } from './storage';
import { decodeEnvelope, encodeEnvelope } from './codec';

export type LoadSource = 'main' | 'backup' | 'emergency';

export interface LoadResult {
  data: SaveData;
  source: LoadSource;
  /** Motivo por el que no se usó el guardado principal (si aplica). */
  mainProblem?: string;
}

const mainKey = (slot: number) => `slot${slot}`;
const backupKey = (slot: number) => `slot${slot}.bak`;
const emergencyKey = (slot: number) => `slot${slot}.emergency`;

/**
 * Gestiona las 3 ranuras:
 * - Al guardar, el guardado principal anterior (si es válido) pasa a ser la copia (.bak).
 * - Al cargar: principal válido > copia válida. Si existe un guardado de emergencia
 *   (escrito de forma síncrona al cerrar la pestaña) válido y más reciente, se usa ese.
 */
export class SaveManager {
  constructor(private storage: SaveStorage) {}

  async save(data: SaveData): Promise<void> {
    data.updatedAt = Date.now();
    const json = JSON.stringify(encodeEnvelope(data));
    const prev = await this.storage.get(mainKey(data.slot));
    if (prev && decodeEnvelope(prev).ok) {
      await this.storage.set(backupKey(data.slot), prev);
    }
    await this.storage.set(mainKey(data.slot), json);
  }

  /** Guardado síncrono para beforeunload / pagehide. */
  saveSync(data: SaveData): void {
    if (!this.storage.setSync) return;
    data.updatedAt = Date.now();
    this.storage.setSync(emergencyKey(data.slot), JSON.stringify(encodeEnvelope(data)));
  }

  async load(slot: number): Promise<LoadResult | null> {
    const main = decodeEnvelope(await this.storage.get(mainKey(slot)));
    let best: LoadResult | null = null;
    if (main.ok) {
      best = { data: main.data, source: 'main' };
    } else {
      const bak = decodeEnvelope(await this.storage.get(backupKey(slot)));
      if (bak.ok) best = { data: bak.data, source: 'backup', mainProblem: main.reason };
    }
    const emRaw = this.storage.getSync?.(emergencyKey(slot)) ?? (await this.storage.get(emergencyKey(slot)));
    const em = decodeEnvelope(emRaw);
    if (em.ok && (!best || em.data.updatedAt > best.data.updatedAt)) {
      best = { data: em.data, source: 'emergency', mainProblem: best?.mainProblem };
    }
    if (best) best.data.slot = slot;
    return best;
  }

  async delete(slot: number): Promise<void> {
    await this.storage.del(mainKey(slot));
    await this.storage.del(backupKey(slot));
    await this.storage.del(emergencyKey(slot));
  }

  async summaries(): Promise<(SaveSummary | null)[]> {
    const out: (SaveSummary | null)[] = [];
    for (let i = 0; i < SLOT_COUNT; i++) {
      const r = await this.load(i);
      out.push(r ? { ...summarize(r.data), restoredFromBackup: r.source === 'backup' } : null);
    }
    return out;
  }
}
