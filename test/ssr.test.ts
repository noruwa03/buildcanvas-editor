// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';

/** Next.js and Nuxt run components on a server before the browser takes over. There is no document or window there. */
describe('server rendering', () => {
  it('has no browser globals in this environment', () => {
    expect(typeof (globalThis as { document?: unknown }).document).toBe('undefined');
    expect(typeof (globalThis as { customElements?: unknown }).customElements).toBe('undefined');
  });

  it('importing the web component entry does not throw, and registering is a no-op', async () => {
    const m = await import('../src/element');
    expect(() => m.defineBuildCanvas()).not.toThrow();
  });

  it('renders the Vue component to a string without throwing', async () => {
    const { default: BuildCanvas } = await import('../src/vue/BuildCanvas.vue');
    const errors: unknown[] = [];
    const app = createSSRApp(BuildCanvas);
    app.config.errorHandler = (e) => errors.push(e);
    const html = await renderToString(app);
    expect(errors).toEqual([]);
    expect(html).toContain('bc-root');
  });
});
