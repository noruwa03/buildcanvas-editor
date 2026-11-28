// Single-file demo build (one self-contained index.html), used for the hosted preview.
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import { scopeInjectedCss } from './tools/scopeCss.ts';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  plugins: [vue(), tailwindcss(), scopeInjectedCss(), viteSingleFile()],
  define: { __SANDBOX__: JSON.stringify(process.env.BC_SANDBOX === '1') },
  build: { outDir: 'dist-demo', emptyOutDir: true },
});
