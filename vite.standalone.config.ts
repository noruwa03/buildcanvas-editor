// One self-contained file (Vue and Three.js included): dist/standalone.js, for pages with no bundler.
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import { scopeInjectedCss } from './tools/scopeCss.ts';
import { resolve } from 'node:path';

export default defineConfig({
  plugins: [vue(), tailwindcss(), scopeInjectedCss()],
  // Library mode leaves `process.env.NODE_ENV` alone for consumers to set. Here Vue is inside the file and a page has no `process`.
  define: { __SANDBOX__: 'false', 'process.env.NODE_ENV': '"production"' },
  build: {
    emptyOutDir: false,
    lib: { entry: resolve(import.meta.dirname, 'src/standalone.ts'), formats: ['es'], fileName: () => 'standalone.js' },
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
