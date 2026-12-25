import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    lib: { entry: resolve(process.cwd(), 'src/entrypoints/background/index.ts'), name: 'ZetaBranchBackground', formats: ['iife'], fileName: () => 'background.js' },
  },
});
