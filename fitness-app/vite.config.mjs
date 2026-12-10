import { defineConfig } from 'vite';
import { swPlugin } from './scripts/sw-plugin.mjs';

// The deploy workflow sets VITE_BASE to /<repo-name>/. Locally it stays relative, which works anywhere.
export default defineConfig({
  base: process.env.VITE_BASE ?? './',
  build: { target: 'es2022' },
  plugins: [swPlugin()],
});
