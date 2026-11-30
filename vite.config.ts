import { defineConfig } from 'vite';
import pkg from './package.json';

/**
 * Base de las rutas públicas:
 * - En GitHub Actions se pasa VITE_BASE (p. ej. "/lama-mada/"), sacado de la configuración de Pages,
 *   para que assets, manifest e iconos cuelguen de https://USUARIO.github.io/lama-mada/.
 * - En local y en otros hostings se usa una base relativa ("./"), que funciona en la raíz o en una subcarpeta.
 */
const base = process.env.VITE_BASE || './';

/** Fecha del build (zona de Madrid), visible en el menú de título. */
const buildDate = new Intl.DateTimeFormat('es-ES', {
  timeZone: 'Europe/Madrid',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})
  .format(new Date())
  .replace(',', '');

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_DATE__: JSON.stringify(buildDate),
  },
  build: {
    target: 'es2022', // Safari 15+ (await en el módulo principal para esperar a la fuente)
    chunkSizeWarningLimit: 2000,
  },
});
