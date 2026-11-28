// Library build + dev server. `npm run build` emits ES modules in dist/.
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import { scopeInjectedCss } from './tools/scopeCss.ts';
import { resolve } from 'node:path';

const here = import.meta.dirname;

export default defineConfig({
  plugins: [vue(), tailwindcss(), scopeInjectedCss()],
  // The demo page reads this to turn downloads off inside a sandboxed frame. Locally they are on.
  define: { __SANDBOX__: 'false' },
  build: {
    lib: {
      entry: { index: resolve(here, 'src/index.ts'), element: resolve(here, 'src/element.ts'), headless: resolve(here, 'src/headless.ts') },
      formats: ['es'],
    },
    rollupOptions: { external: ['vue', /^three(\/.*)?$/] },
  },
});
