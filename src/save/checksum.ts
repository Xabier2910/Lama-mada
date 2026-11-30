/**
 * Checksum simple (FNV-1a 32 bits) con sal. No es seguridad real: solo sirve para
 * detectar que alguien ha editado el guardado a mano (p. ej. las fichas).
 */
const SALT = 'gran-neon/1987/velvet';

export function fnv1a(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function checksum(data: unknown): string {
  const json = JSON.stringify(data);
  // Dos pasadas con orden distinto de sal para reducir colisiones triviales.
  const a = fnv1a(SALT + json);
  const b = fnv1a(json + SALT + json.length);
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}
