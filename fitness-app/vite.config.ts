import { defineConfig } from 'vite';

declare const process: { env: Record<string, string | undefined> };

// Relative base so the build works under any GitHub Pages sub-path.
// Milestone 7 revisits this together with the service worker scope.
export default defineConfig({
  base: process.env.VITE_BASE ?? './',
  build: { target: 'es2022' },
});
