import { defineConfig } from 'vite';
import pkg from './package.json';

// base relativa: el build funciona en Netlify, Vercel y GitHub Pages (subcarpeta).
export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 2000,
  },
});
