import type { GameId } from '../config';
import { AUTOSAVE_INTERVAL_MS } from '../config';
import type { GameMode, SaveData } from './state';
import { createNewSave, emptyStats } from './state';
import { bus } from './events';
import { settings } from './settings';
import { SaveManager, type LoadResult } from '../save/saveManager';
import { IdbWithFallback, type SaveStorage } from '../save/storage';

export type BetBlock = 'chips' | 'limit' | null;

export interface RoundResult {
  game: GameId;
  wagered: number;
  returned: number;
  net: number;
}

/**
 * Estado de la partida activa. Todas las fichas pasan por aquí.
 * Emite eventos en `bus`: 'chips', 'round', 'flag', 'counter', 'collectible', 'save:start', 'save:end'.
 */
export class Store {
  data: SaveData | null = null;
  saves: SaveManager;

  /** Apuestas descontadas del juego en curso aún no liquidadas. */
  private pending: Partial<Record<GameId, number>> = {};
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private saving: Promise<void> | null = null;
  private dirtyWhileSaving = false;
  private intervalId: ReturnType<typeof setInterval> | null = null;

  /** Sesión actual (juego responsable). */
  session = { startedAt: Date.now(), netLoss: 0, playedMs: 0, nextReminderMs: 0 };

  constructor(storage?: SaveStorage) {
    this.saves = new SaveManager(storage ?? new IdbWithFallback());
  }

  get d(): SaveData {
    if (!this.data) throw new Error('No hay partida cargada');
    return this.data;
  }

  get active(): boolean {
    return this.data !== null;
  }

  get chips(): number {
    return this.data?.chips ?? 0;
  }

  get mode(): GameMode {
    return this.data?.mode ?? 'free';
  }

  // ---------------- ciclo de vida ----------------

  async newGame(slot: number, mode: GameMode, name: string): Promise<SaveData> {
    this.data = createNewSave(slot, mode, name);
    this.resetSession();
    await this.saves.save(this.data);
    bus.emit('chips', this.data.chips);
    return this.data;
  }

  async load(slot: number): Promise<LoadResult | null> {
    const r = await this.saves.load(slot);
    if (!r) return null;
    this.data = r.data;
    this.resetSession();
    if (r.source !== 'main') await this.saves.save(this.data);
    bus.emit('chips', this.data.chips);
    return r;
  }

  /** Para tests y para el menú de título. */
  setData(d: SaveData | null): void {
    this.data = d;
    this.pending = {};
  }

  async unload(): Promise<void> {
    if (this.data) await this.flushSave();
    this.data = null;
    this.pending = {};
  }

  private resetSession(): void {
    this.pending = {};
    this.session = { startedAt: Date.now(), netLoss: 0, playedMs: 0, nextReminderMs: settings.timeReminderMin * 60_000 };
  }

  // ---------------- fichas ----------------

  /** ¿Se puede apostar esta cantidad? */
  betBlock(amount: number): BetBlock {
    if (!this.data || amount > this.data.chips) return 'chips';
    if (settings.lossLimit > 0 && this.session.netLoss >= settings.lossLimit) return 'limit';
    return null;
  }

  /** Descuenta una apuesta (también dobles, divisiones, seguros...). */
  placeBet(game: GameId, amount: number): boolean {
    amount = Math.floor(amount);
    if (amount <= 0 || this.betBlock(amount)) return false;
    this.d.chips -= amount;
    this.pending[game] = (this.pending[game] ?? 0) + amount;
    bus.emit('chips', this.d.chips);
    return true;
  }

  /** Devuelve apuestas no jugadas (p. ej. al retirar fichas del tapete). */
  refundBet(game: GameId, amount: number): void {
    const p = this.pending[game] ?? 0;
    const r = Math.min(p, Math.floor(amount));
    if (r <= 0) return;
    this.pending[game] = p - r;
    this.d.chips += r;
    bus.emit('chips', this.d.chips);
  }

  pendingBet(game: GameId): number {
    return this.pending[game] ?? 0;
  }

  /**
   * Liquida la ronda: abona lo devuelto (apuesta + ganancia), actualiza estadísticas
   * y dispara el autoguardado. `extra` se pasa al evento 'round' (para misiones y logros).
   */
  resolveRound(game: GameId, returned: number, extra: Record<string, unknown> = {}): RoundResult {
    const d = this.d;
    returned = Math.max(0, Math.floor(returned));
    const wagered = this.pending[game] ?? 0;
    this.pending[game] = 0;
    d.chips += returned;
    const st = (d.stats[game] ??= emptyStats());
    const net = returned - wagered;
    st.rounds++;
    st.wagered += wagered;
    st.returned += returned;
    if (net > st.biggestWin) st.biggestWin = net;
    if (net > d.biggestWin) d.biggestWin = net;
    this.session.netLoss = Math.max(0, this.session.netLoss - net);
    const res: RoundResult = { game, wagered, returned, net };
    bus.emit('chips', d.chips);
    bus.emit('round', res, extra);
    this.requestSave('round');
    return res;
  }

  /** Fichas que no vienen de apuestas (premios de misión, préstamos, recargas). */
  addChips(n: number, reason = ''): void {
    this.d.chips = Math.max(0, this.d.chips + Math.floor(n));
    bus.emit('chips', this.d.chips, reason);
  }

  // ---------------- banderas y contadores ----------------

  flag(name: string): boolean {
    return !!this.data?.flags[name];
  }

  setFlag(name: string, value = true): void {
    if (this.d.flags[name] === value) return;
    this.d.flags[name] = value;
    bus.emit('flag', name, value);
  }

  counter(name: string): number {
    return this.data?.counters[name] ?? 0;
  }

  inc(name: string, by = 1): void {
    this.d.counters[name] = (this.d.counters[name] ?? 0) + by;
    bus.emit('counter', name, this.d.counters[name]);
  }

  setCounter(name: string, value: number): void {
    this.d.counters[name] = value;
    bus.emit('counter', name, value);
  }

  setMax(name: string, value: number): void {
    if (value > this.counter(name)) this.setCounter(name, value);
  }

  // ---------------- tiempo ----------------

  tick(dtMs: number): void {
    if (!this.data) return;
    this.data.playTimeMs += dtMs;
    this.session.playedMs += dtMs;
    if (settings.timeReminderMin > 0 && this.session.playedMs >= this.session.nextReminderMs) {
      if (this.session.nextReminderMs > 0) bus.emit('reminder', Math.round(this.session.playedMs / 60000));
      this.session.nextReminderMs = this.session.playedMs + settings.timeReminderMin * 60_000;
    }
  }

  // ---------------- autoguardado ----------------

  /** Pide un guardado; varias peticiones seguidas se agrupan en una. */
  requestSave(reason = ''): void {
    if (!this.data) return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      void this.doSave(reason);
    }, 250);
  }

  async flushSave(): Promise<void> {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    await this.doSave('flush');
  }

  private async doSave(reason: string): Promise<void> {
    if (!this.data) return;
    if (this.saving) {
      this.dirtyWhileSaving = true;
      return this.saving;
    }
    bus.emit('save:start', reason);
    const snapshot: SaveData = JSON.parse(JSON.stringify(this.data));
    this.saving = this.saves
      .save(snapshot)
      .then(() => {
        if (this.data) this.data.updatedAt = snapshot.updatedAt;
      })
      .catch((e) => console.error('[save] error', e))
      .finally(() => {
        this.saving = null;
        bus.emit('save:end', reason);
        if (this.dirtyWhileSaving) {
          this.dirtyWhileSaving = false;
          this.requestSave('again');
        }
      });
    return this.saving;
  }

  /** Guardado síncrono (al cerrar o recargar la pestaña). */
  saveNowSync(): void {
    if (this.data) this.saves.saveSync(this.data);
  }

  /** Arranca el respaldo cada 30 s y los avisos al cerrar/ocultar la pestaña. */
  installAutosave(): void {
    if (this.intervalId || typeof window === 'undefined') return;
    this.intervalId = setInterval(() => this.requestSave('interval'), AUTOSAVE_INTERVAL_MS);
    window.addEventListener('beforeunload', () => this.saveNowSync());
    window.addEventListener('pagehide', () => this.saveNowSync());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        this.saveNowSync();
        void this.flushSave();
      }
    });
  }
}

export const store = new Store();
