import { rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

/**
 * public/local/ holds engines whose licenses forbid publishing them with FileArt (see
 * docs/opensource.md). Vite copies all of public/ into the build, so take them out again unless
 * this is a local build that asked for them.
 */
const localOnly = {
  name: 'fileart-local-only',
  apply: 'build' as const,
  closeBundle() {
    if (process.env.VITE_FILEART_LOCAL !== '1') rmSync(resolve('dist/local'), { recursive: true, force: true });
  },
};

// A relative base lets the same build run from a GitHub Pages project path or any static host.
export default defineConfig({
  base: './',
  plugins: [localOnly],
  worker: { format: 'es' },
  // Two pages over one bundle: Chinese at the root, English under en/.
  build: { target: 'es2022', sourcemap: true, rollupOptions: { input: { main: resolve('index.html'), en: resolve('en/index.html') } } },
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 60_000,
  },
});
