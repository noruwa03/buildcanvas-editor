import type { Plugin } from 'vite';
import postcss, { type AtRule, type Rule } from 'postcss';

/**
 * Scope the editor's compiled stylesheet so it cannot touch the host page, and so the host page's
 * own CSS cannot outrank it.
 *
 * Tailwind emits plain global selectors (`.flex`, `.px-2`) inside cascade layers. Injected into a
 * host page that would (a) restyle the host's own `.flex`, and (b) lose to any unlayered global rule
 * such as `button { padding: 8px }`, because unlayered CSS always beats layered CSS. So:
 *
 *  - every selector is prefixed with :where(.bc-root), which adds no specificity;
 *  - `:root` (where Tailwind puts its theme variables) becomes .bc-root;
 *  - layers are flattened, so ordinary specificity and source order apply;
 *  - the `properties` fallback that sets Tailwind's --tw-* defaults is made unconditional. Inside a
 *    shadow root browsers ignore @property, so without it shadows, rings and transforms silently fail.
 *
 * @font-face, @property and @keyframes are document-level by nature and are left alone.
 */
export const SCOPE = 'bc-root';

const SKIP = new Set(['font-face', 'property', 'keyframes', '-webkit-keyframes', 'import', 'charset', 'namespace', 'counter-style', 'page']);

function scopeSelector(sel: string): string {
  const s = sel.trim();
  if (!s) return s;
  if (s.includes(`.${SCOPE}`)) return s;
  if (s === ':root' || s === ':host' || s === 'html' || s === 'body') return `.${SCOPE}`;
  if (s.startsWith(':root')) return `.${SCOPE}${s.slice(5)}`;
  if (s.startsWith(':host(') || s.startsWith(':host-context(')) return s;
  if (s.startsWith('::backdrop')) return s;
  return `:where(.${SCOPE}) ${s}`;
}

interface Walk { type: string; name?: string; parent?: Walk }
function inAtRule(rule: Rule, names: Set<string>): boolean {
  let p: Walk | undefined = (rule as unknown as Walk).parent;
  while (p) {
    if (p.type === 'atrule' && names.has((p.name ?? '').toLowerCase())) return true;
    p = p.parent;
  }
  return false;
}

export function scopeCss(css: string): string {
  const root = postcss.parse(css);

  // The --tw-* defaults: unwrap the @supports guard and apply to every element in the editor.
  root.walkAtRules('layer', (layer) => {
    if (layer.params.trim() !== 'properties') return;
    layer.walkAtRules('supports', (sup) => {
      sup.walkRules((r) => {
        r.selector = `.${SCOPE}, :where(.${SCOPE}) *, :where(.${SCOPE}) ::before, :where(.${SCOPE}) ::after`;
      });
      sup.replaceWith(sup.nodes ?? []);
    });
  });

  root.walkRules((rule) => {
    if (inAtRule(rule, SKIP)) return;
    const parent = rule.parent as AtRule | undefined;
    if (parent?.type === 'atrule' && parent.name === 'layer' && parent.params.trim() === 'properties') return;
    rule.selectors = rule.selectors.map(scopeSelector);
  });

  // Flatten layers: `@layer x { ... }` becomes its contents; bare `@layer a, b;` statements go away.
  root.walkAtRules('layer', (layer) => {
    if (layer.nodes) layer.replaceWith(layer.nodes);
    else layer.remove();
  });

  return root.toString();
}

/** Applies scopeCss to stylesheets imported with `?inline` from src/vue/css. */
export function scopeInjectedCss(): Plugin {
  return {
    name: 'buildcanvas:scope-injected-css',
    enforce: 'post',
    transform(code, id) {
      if (!id.includes('/css/') || !id.includes('?inline')) return null;
      const m = code.match(/export\s+default\s+("(?:[^"\\]|\\.)*")/);
      if (!m) {
        this.warn(`[buildcanvas] could not scope ${id}: unexpected ?inline output. The editor's CSS would leak into the host page.`);
        return null;
      }
      const original = JSON.parse(m[1]!) as string;
      return { code: `export default ${JSON.stringify(scopeCss(original))}`, map: null };
    },
  };
}
