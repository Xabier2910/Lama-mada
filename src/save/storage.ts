import { get, set, del } from 'idb-keyval';

/** Almacén clave-valor asíncrono (cadenas JSON). */
export interface SaveStorage {
  get(key: string): Promise<string | undefined>;
  set(key: string, value: string): Promise<void>;
  del(key: string): Promise<void>;
  /** Escritura síncrona de emergencia (beforeunload). Puede no estar disponible. */
  setSync?(key: string, value: string): void;
  getSync?(key: string): string | undefined;
}

const LS_PREFIX = 'gran-neon:';

export class LocalStorageBackend implements SaveStorage {
  async get(key: string) {
    return this.getSync(key);
  }
  async set(key: string, value: string) {
    this.setSync(key, value);
  }
  async del(key: string) {
    localStorage.removeItem(LS_PREFIX + key);
  }
  setSync(key: string, value: string) {
    localStorage.setItem(LS_PREFIX + key, value);
  }
  getSync(key: string) {
    return localStorage.getItem(LS_PREFIX + key) ?? undefined;
  }
}

/**
 * IndexedDB (idb-keyval) como almacén principal y localStorage como respaldo
 * si IndexedDB falla (modo privado, cuota, navegador antiguo...).
 */
export class IdbWithFallback implements SaveStorage {
  private ls = new LocalStorageBackend();
  private idbBroken = false;

  async get(key: string) {
    if (!this.idbBroken) {
      try {
        const v = await get<string>(key);
        if (v !== undefined) return v;
      } catch (e) {
        console.warn('[save] IndexedDB no disponible, uso localStorage', e);
        this.idbBroken = true;
      }
    }
    try {
      return await this.ls.get(key);
    } catch {
      return undefined;
    }
  }

  async set(key: string, value: string) {
    if (!this.idbBroken) {
      try {
        await set(key, value);
        return;
      } catch (e) {
        console.warn('[save] fallo al escribir en IndexedDB, uso localStorage', e);
        this.idbBroken = true;
      }
    }
    await this.ls.set(key, value);
  }

  async del(key: string) {
    try {
      await del(key);
    } catch {
      /* ignorado */
    }
    try {
      await this.ls.del(key);
    } catch {
      /* ignorado */
    }
  }

  setSync(key: string, value: string) {
    try {
      this.ls.setSync(key, value);
    } catch {
      /* cuota llena: nada más que hacer */
    }
  }

  getSync(key: string) {
    try {
      return this.ls.getSync(key);
    } catch {
      return undefined;
    }
  }
}

/** Almacén en memoria para tests. */
export class MemoryStorage implements SaveStorage {
  map = new Map<string, string>();
  async get(key: string) {
    return this.map.get(key);
  }
  async set(key: string, value: string) {
    this.map.set(key, value);
  }
  async del(key: string) {
    this.map.delete(key);
    this.map.delete("sync:" + key);
  }
  setSync(key: string, value: string) {
    this.map.set('sync:' + key, value);
  }
  getSync(key: string) {
    return this.map.get('sync:' + key);
  }
}
