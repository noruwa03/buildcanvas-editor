/**
 * Theme tokens: the colours, corner radius and font that people can change from inside the editor, and
 * that a host app can set through the `themeTokens` prop. Pure functions, so they run in tests and in Node.
 *
 * The editor's CSS already defines a full light and dark theme. `themeVars` turns a (usually small) set of
 * overrides into the CSS custom properties to put on the editor's root element: it returns nothing for
 * anything that was left alone, so an empty theme changes nothing.
 */
import { luminance, mix, normalizeColor, parseColor, readableOn, toHex6, type RGBA } from './color';

export interface ThemeColors {
  /** Buttons, selection, sliders, handles. */
  accent: string;
  /** Side panels and the top bar. */
  surface: string;
  /** The plan's paper. */
  canvas: string;
  /** The top of the 3D background (it fades a little towards the bottom). */
  sky: string;
  /** The 3D ground. */
  ground: string;
  /** The grid lines in 3D. */
  grid: string;
}

export const COLOR_KEYS = ['accent', 'surface', 'canvas', 'sky', 'ground', 'grid'] as const;
export type ColorKey = (typeof COLOR_KEYS)[number];

export const COLOR_LABELS: Record<ColorKey, { label: string; hint: string }> = {
  accent: { label: 'Accent', hint: 'Buttons, selection and handles.' },
  surface: { label: 'Panels', hint: 'The side panels and the top bar. Text colour follows it.' },
  canvas: { label: 'Plan paper', hint: 'The background of the plan.' },
  sky: { label: '3D background', hint: 'The top of the 3D view. It fades slightly towards the bottom.' },
  ground: { label: '3D ground', hint: 'Used when a pool or pond is cut into the ground, and when the scene sets no ground colour.' },
  grid: { label: '3D grid', hint: 'The grid lines on the ground.' },
};

export interface ThemeTokens {
  light?: Partial<ThemeColors>;
  dark?: Partial<ThemeColors>;
  /** Corner radius of controls, in pixels. The editor default is 6. */
  radius?: number;
  /** A key of FONTS. */
  font?: string;
}

/** What the stylesheet ships with. Shown in the editor as the starting point of each colour. */
export const DEFAULT_COLORS: Record<'light' | 'dark', ThemeColors> = {
  light: { accent: '#2383e2', surface: '#fbfbfa', canvas: '#ffffff', sky: '#f3f5f8', ground: '#eef0f3', grid: '#c9ced6' },
  dark: { accent: '#4a9eed', surface: '#202020', canvas: '#1c1c1e', sky: '#26282c', ground: '#202226', grid: '#4a4e56' },
};

export const DEFAULT_RADIUS = 6;
export const DEFAULT_FONT = 'satoshi';

/** Typefaces the editor can switch between. Satoshi is loaded from Fontshare by the editor, never bundled. */
export const FONTS: Record<string, { label: string; stack: string }> = {
  satoshi: { label: 'Satoshi', stack: "'Satoshi', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif" },
  system: { label: 'System UI', stack: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif" },
  serif: { label: 'Serif', stack: "ui-serif, Georgia, Cambria, 'Times New Roman', serif" },
  mono: { label: 'Monospace', stack: "ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, Consolas, monospace" },
};

export interface ThemePreset {
  id: string;
  label: string;
  tokens: Pick<ThemeTokens, 'light' | 'dark'>;
}

export const PRESETS: ThemePreset[] = [
  { id: 'default', label: 'Notion', tokens: {} },
  {
    id: 'ocean',
    label: 'Ocean',
    tokens: {
      light: { accent: '#0891b2', surface: '#f8fafb', canvas: '#ffffff', sky: '#eef6fa', ground: '#e6f0f5', grid: '#bcd0da' },
      dark: { accent: '#22d3ee', surface: '#16202a', canvas: '#121a22', sky: '#1b2a38', ground: '#16222d', grid: '#36506a' },
    },
  },
  {
    id: 'forest',
    label: 'Forest',
    tokens: {
      light: { accent: '#2f855a', surface: '#f8faf7', canvas: '#ffffff', sky: '#f0f5ee', ground: '#e6efe1', grid: '#c3d1be' },
      dark: { accent: '#4ade80', surface: '#1a211c', canvas: '#161c18', sky: '#1f2b23', ground: '#1a241d', grid: '#3d5645' },
    },
  },
  {
    id: 'sunset',
    label: 'Sunset',
    tokens: {
      light: { accent: '#ea580c', surface: '#fcfaf8', canvas: '#ffffff', sky: '#fbf3ec', ground: '#f3e8de', grid: '#dcc9b8' },
      dark: { accent: '#fb923c', surface: '#221c18', canvas: '#1d1814', sky: '#2d2520', ground: '#241d18', grid: '#5a4637' },
    },
  },
  {
    id: 'violet',
    label: 'Violet',
    tokens: {
      light: { accent: '#7c3aed', surface: '#faf9fc', canvas: '#ffffff', sky: '#f4f1fa', ground: '#ece8f5', grid: '#cfc7e0' },
      dark: { accent: '#a78bfa', surface: '#1d1a24', canvas: '#19161f', sky: '#28233a', ground: '#201c2b', grid: '#4a4266' },
    },
  },
  {
    id: 'rose',
    label: 'Rose',
    tokens: {
      light: { accent: '#e11d48', surface: '#fcf9fa', canvas: '#ffffff', sky: '#f9f1f3', ground: '#f1e6e9', grid: '#dcc8cd' },
      dark: { accent: '#fb7185', surface: '#221a1d', canvas: '#1c1517', sky: '#2e2226', ground: '#241a1e', grid: '#58404a' },
    },
  },
  {
    id: 'graphite',
    label: 'Graphite',
    tokens: {
      light: { accent: '#3f3f46', surface: '#fafafa', canvas: '#ffffff', sky: '#f4f4f5', ground: '#ececee', grid: '#cfcfd4' },
      dark: { accent: '#d4d4d8', surface: '#1b1b1d', canvas: '#161618', sky: '#232326', ground: '#1c1c1f', grid: '#46464c' },
    },
  },
];

const BLACK: RGBA = { r: 0, g: 0, b: 0, a: 1 };
const WHITE: RGBA = { r: 255, g: 255, b: 255, a: 1 };

/** Keep only known keys with real colours (alpha dropped), a sane radius and a known font. Never throws. */
export function sanitizeTheme(input: unknown): ThemeTokens {
  const out: ThemeTokens = {};
  if (!input || typeof input !== 'object') return out;
  const src = input as Record<string, unknown>;
  for (const mode of ['light', 'dark'] as const) {
    const raw = src[mode];
    if (!raw || typeof raw !== 'object') continue;
    const colors: Partial<ThemeColors> = {};
    for (const k of COLOR_KEYS) {
      const v = (raw as Record<string, unknown>)[k];
      const c = typeof v === 'string' ? parseColor(v) : null;
      if (c) colors[k] = toHex6(c);
    }
    if (Object.keys(colors).length) out[mode] = colors;
  }
  if (typeof src.radius === 'number' && Number.isFinite(src.radius)) out.radius = Math.round(Math.min(16, Math.max(0, src.radius)) * 2) / 2;
  if (typeof src.font === 'string' && src.font in FONTS) out.font = src.font;
  return out;
}

export function isDefaultTheme(t: ThemeTokens): boolean {
  const s = sanitizeTheme(t);
  return !s.light && !s.dark && (s.radius === undefined || s.radius === DEFAULT_RADIUS) && (s.font === undefined || s.font === DEFAULT_FONT);
}

const rgba = (c: RGBA, a: number) => `rgb(${Math.round(c.r)} ${Math.round(c.g)} ${Math.round(c.b)} / ${a})`;

/** Plan drawing colours for a light or a dark paper. Used when the paper's darkness differs from the theme's. */
const PLAN_PALETTE = {
  light: { '--bc-p-ink': '#2f3640', '--bc-p-line': '#7a8494', '--bc-p-faint': '#c0c7d2', '--bc-p-fill': '#e6e9ee', '--bc-p-fill-2': '#f1f3f6', '--bc-p-warm': '#efe6da', '--bc-p-glass': '#cfe6fb' },
  dark: { '--bc-p-ink': '#cfd4dc', '--bc-p-line': '#8a93a3', '--bc-p-faint': '#4a5260', '--bc-p-fill': '#2f343d', '--bc-p-fill-2': '#262a31', '--bc-p-warm': '#3a342b', '--bc-p-glass': '#20384f' },
} as const;

/**
 * The CSS custom properties to set on the editor root for a theme, in light or dark mode.
 * Only what was changed is returned: an empty theme gives an empty object.
 */
export function themeVars(tokens: ThemeTokens, dark: boolean): Record<string, string> {
  const t = sanitizeTheme(tokens);
  const v: Record<string, string> = {};
  const c = (dark ? t.dark : t.light) ?? {};

  if (c.accent) {
    const a = parseColor(c.accent)!;
    v['--bc-accent'] = c.accent;
    v['--bc-accent-soft'] = rgba(a, dark ? 0.18 : 0.12);
    v['--bc-on-accent'] = readableOn(a);
  }

  if (c.surface) {
    const s = parseColor(c.surface)!;
    const surfaceDark = luminance(s) < 0.4;
    v['--bc-surface'] = c.surface;
    v['--bc-bg'] = toHex6(mix(s, BLACK, surfaceDark ? 0.22 : 0.016));
    v['--bc-raised'] = toHex6(mix(s, WHITE, surfaceDark ? 0.055 : 0.9));
    v['--bc-sunken'] = toHex6(mix(s, BLACK, surfaceDark ? 0.35 : 0.045));
    // Text and lines follow how dark the panels are, so any panel colour stays readable.
    const ink: RGBA = surfaceDark ? WHITE : { r: 55, g: 53, b: 47, a: 1 };
    v['--bc-ink'] = surfaceDark ? 'rgb(255 255 255 / 0.9)' : '#37352f';
    v['--bc-ink-2'] = rgba(ink, surfaceDark ? 0.6 : 0.65);
    v['--bc-ink-3'] = rgba(ink, surfaceDark ? 0.4 : 0.42);
    v['--bc-line'] = rgba(ink, surfaceDark ? 0.094 : 0.09);
    v['--bc-line-strong'] = rgba(ink, surfaceDark ? 0.2 : 0.18);
    v['--bc-hover'] = rgba(ink, surfaceDark ? 0.055 : 0.06);
    v['--bc-active'] = rgba(ink, surfaceDark ? 0.1 : 0.1);
    v['color-scheme'] = surfaceDark ? 'dark' : 'light';
  }

  if (c.canvas) {
    const p = parseColor(c.canvas)!;
    const paperDark = luminance(p) < 0.4;
    v['--bc-canvas'] = c.canvas;
    v['--bc-p-paper'] = c.canvas;
    v['--bc-dot'] = paperDark ? 'rgb(255 255 255 / 0.2)' : 'rgb(55 53 47 / 0.3)';
    v['--bc-dot-major'] = paperDark ? 'rgb(255 255 255 / 0.38)' : 'rgb(55 53 47 / 0.4)';
    // When the paper is darker or lighter than the theme expects, the plan's ink has to switch sides to stay readable.
    if (paperDark !== dark) Object.assign(v, PLAN_PALETTE[paperDark ? 'dark' : 'light']);
  }

  if (c.sky) {
    const s = parseColor(c.sky)!;
    v['--bc-3d-top'] = c.sky;
    v['--bc-3d-bottom'] = toHex6(mix(s, BLACK, luminance(s) < 0.4 ? 0.3 : 0.04));
  }
  if (c.ground) v['--bc-3d-ground'] = c.ground;
  if (c.grid) v['--bc-3d-grid'] = c.grid;

  if (t.radius !== undefined && t.radius !== DEFAULT_RADIUS) v['--bc-radius'] = `${t.radius}px`;
  if (t.font && t.font !== DEFAULT_FONT) v['--bc-font'] = FONTS[t.font]!.stack;
  return v;
}

/** A preset's colours with the person's radius and font kept. */
export function withPreset(current: ThemeTokens, id: string): ThemeTokens {
  const p = PRESETS.find((x) => x.id === id);
  const keep = sanitizeTheme(current);
  const out: ThemeTokens = {};
  if (keep.radius !== undefined) out.radius = keep.radius;
  if (keep.font !== undefined) out.font = keep.font;
  if (p?.tokens.light) out.light = { ...p.tokens.light };
  if (p?.tokens.dark) out.dark = { ...p.tokens.dark };
  return out;
}

/** The preset whose colours the tokens match, if any. */
export function matchPreset(t: ThemeTokens): string | null {
  const s = sanitizeTheme(t);
  const same = (a?: Partial<ThemeColors>, b?: Partial<ThemeColors>) => {
    const ka = Object.keys(a ?? {}) as ColorKey[];
    const kb = Object.keys(b ?? {}) as ColorKey[];
    return ka.length === kb.length && ka.every((k) => normalizeColor(a![k]) === normalizeColor(b?.[k]));
  };
  for (const p of PRESETS) if (same(s.light, p.tokens.light) && same(s.dark, p.tokens.dark)) return p.id;
  return null;
}
