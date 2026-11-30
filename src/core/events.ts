type Handler = (...args: any[]) => void;

/** Bus de eventos mínimo e independiente de Phaser. */
export class Emitter {
  private map = new Map<string, Set<Handler>>();

  on(evt: string, fn: Handler): () => void {
    if (!this.map.has(evt)) this.map.set(evt, new Set());
    this.map.get(evt)!.add(fn);
    return () => this.off(evt, fn);
  }

  off(evt: string, fn: Handler): void {
    this.map.get(evt)?.delete(fn);
  }

  emit(evt: string, ...args: any[]): void {
    this.map.get(evt)?.forEach((fn) => {
      try {
        fn(...args);
      } catch (e) {
        console.error(`[events] ${evt}`, e);
      }
    });
  }
}

/** Bus global. Eventos: 'chips', 'state', 'save:start', 'save:end', 'toast', 'achievement', 'chapter', ... */
export const bus = new Emitter();
