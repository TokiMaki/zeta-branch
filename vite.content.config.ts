import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// MV3 콘텐츠 스크립트는 모듈 로더 없이 독립 실행되어야 한다.
export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    lib: { entry: resolve(process.cwd(), 'src/entrypoints/content/index.ts'), name: 'ZetaBranchContent', formats: ['iife'], fileName: () => 'content.js' },
  },
});
