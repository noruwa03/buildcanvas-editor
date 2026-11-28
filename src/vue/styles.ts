import css from './css/app.css?inline';

/** Satoshi (Indian Type Foundry) is free to use but its licence does not allow re-hosting the files, so it is loaded from Fontshare. */
export const DEFAULT_FONT_URL = 'https://api.fontshare.com/v2/css?f[]=satoshi@400,500,700&display=swap';

/**
 * Put the editor's stylesheet where the editor lives: inside the shadow root when it is used as a
 * custom element, otherwise once in the document head. Safe to call many times.
 */
export function ensureStyles(from: Node) {
  const root = from.getRootNode();
  const target: ParentNode = root instanceof ShadowRoot ? root : document.head;
  if (Array.from(target.children).some((c) => c.tagName === 'STYLE' && c.hasAttribute('data-buildcanvas'))) return;
  const el = document.createElement('style');
  el.setAttribute('data-buildcanvas', '');
  // A custom element is inline unless told otherwise, and the editor needs a box to fill. Any rule in the page wins over this one.
  el.textContent = (root instanceof ShadowRoot ? ':host{display:block}' : '') + css;
  target.appendChild(el);
}

/**
 * Load the editor font. A web font declared inside a shadow root is ignored by browsers, so the link
 * always goes in the document head, where it also serves shadow roots. Pass '' to skip it and use the
 * system font. If it cannot load (offline, blocked by a content security policy) the system font shows.
 */
export function ensureFont(url: string | undefined) {
  if (!url || typeof document === 'undefined') return;
  const exists = Array.from(document.head.querySelectorAll('link[data-buildcanvas-font]')).some((l) => l.getAttribute('data-buildcanvas-font') === url);
  if (exists) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = url;
  link.setAttribute('data-buildcanvas-font', url);
  document.head.appendChild(link);
}
