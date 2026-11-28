/**
 * The options that decide what a visitor can see and do in an embedded editor: which views, which panels. They arrive as
 * HTML attributes on the web component, so they are strings, and people write them the way they would say them
 * ("plan and 3d", "off"). These functions turn that into values the editor can use.
 */

/** 'plan': the 2D plan alone. 'split': plan and 3D side by side. '3d': the 3D view alone. */
export type Layout = 'plan' | 'split' | '3d';
export const LAYOUTS: readonly Layout[] = ['plan', 'split', '3d'];

/** What a person might write for each view. */
const ALIASES: Record<string, Layout> = {
  plan: 'plan',
  '2d': 'plan',
  split: 'split',
  both: 'split',
  'plan+3d': 'split',
  '2d+3d': 'split',
  '3d': '3d',
};

function words(v: unknown): string[] {
  const text = (Array.isArray(v) ? v.join(',') : typeof v === 'string' ? v : '')
    .toLowerCase()
    // "plan and 3d" is one view (the split one), not two
    .replace(/\b(?:plan|2d)\s*(?:and|&|\+|with)\s*3d\b/g, 'split')
    .replace(/\bonly\b/g, ' ');
  return text.split(/[\s,;|]+/).filter(Boolean);
}

/** One view from words like "plan", "2d", "plan only", "plan and 3d", "split", "3d only". Undefined when it is none of them. */
export function parseLayout(v: unknown): Layout | undefined {
  for (const w of words(v)) {
    const l = ALIASES[w];
    if (l) return l;
  }
  return undefined;
}

/** The views people may choose between, always in the order plan, split, 3d. Anything unrecognised, or nothing, allows all three. */
export function parseLayouts(v: unknown): Layout[] {
  const found = new Set<Layout>();
  for (const w of words(v)) {
    const l = ALIASES[w];
    if (l) found.add(l);
  }
  const out = LAYOUTS.filter((l) => found.has(l));
  return out.length ? out : [...LAYOUTS];
}

const NEAREST: Record<Layout, Layout[]> = { plan: ['split', '3d'], split: ['plan', '3d'], '3d': ['split', 'plan'] };
/** The view to show when `want` is not allowed: the closest one that is. */
export function coerceLayout(want: Layout, allowed: readonly Layout[]): Layout {
  if (allowed.includes(want)) return want;
  return NEAREST[want].find((l) => allowed.includes(l)) ?? allowed[0] ?? want;
}

/** 'open': shown, and can be closed. 'closed': there, but starts closed. 'off': not there at all. */
export type PanelMode = 'open' | 'closed' | 'off';

const OFF = new Set(['off', 'false', '0', 'no', 'none', 'hide', 'hidden', 'disabled']);
const CLOSED = new Set(['closed', 'close', 'collapsed', 'start-closed']);
const OPEN = new Set(['', 'open', 'on', 'true', '1', 'yes', 'show', 'shown']);

export function panelMode(v: unknown, fallback: PanelMode = 'open'): PanelMode {
  if (v === true) return 'open';
  if (v === false) return 'off';
  if (typeof v !== 'string') return fallback;
  const s = v.trim().toLowerCase();
  if (OFF.has(s)) return 'off';
  if (CLOSED.has(s)) return 'closed';
  if (OPEN.has(s)) return 'open';
  return fallback;
}
