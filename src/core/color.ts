/**
 * Colour parsing and conversion. Dependency free, so it runs in the editor, in Node and in tests.
 *
 * Any colour is accepted: #rgb, #rgba, #rrggbb, #rrggbbaa, rgb()/rgba(), hsl()/hsla(), hwb-free CSS
 * names for the common colours, and "transparent". Everything is stored as a lowercase hex string.
 */

export interface RGBA { r: number; g: number; b: number; a: number } // r g b: 0..255, a: 0..1
export interface HSLA { h: number; s: number; l: number; a: number } // h: 0..360, s l: 0..100
export interface HSVA { h: number; s: number; v: number; a: number } // h: 0..360, s v: 0..100

const NAMED: Record<string, string> = {
  black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000', blue: '#0000ff', yellow: '#ffff00',
  orange: '#ffa500', purple: '#800080', pink: '#ffc0cb', gray: '#808080', grey: '#808080', silver: '#c0c0c0',
  brown: '#a52a2a', cyan: '#00ffff', aqua: '#00ffff', magenta: '#ff00ff', fuchsia: '#ff00ff', teal: '#008080',
  navy: '#000080', maroon: '#800000', olive: '#808000', lime: '#00ff00', gold: '#ffd700', indigo: '#4b0082',
  violet: '#ee82ee', coral: '#ff7f50', salmon: '#fa8072', beige: '#f5f5dc', ivory: '#fffff0', tan: '#d2b48c',
  crimson: '#dc143c', khaki: '#f0e68c', turquoise: '#40e0d0', transparent: '#00000000',
};

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const num = (s: string) => {
  const t = s.trim();
  if (t.endsWith('%')) return parseFloat(t) / 100;
  return parseFloat(t);
};

export function parseColor(input: string): RGBA | null {
  if (typeof input !== 'string') return null;
  const s = input.trim().toLowerCase();
  if (!s) return null;
  if (NAMED[s]) return parseColor(NAMED[s]);

  if (s[0] === '#') {
    const h = s.slice(1);
    if (!/^[0-9a-f]+$/.test(h)) return null;
    if (h.length === 3 || h.length === 4) {
      const [r, g, b, a] = h.split('').map((c) => parseInt(c + c, 16));
      return { r: r!, g: g!, b: b!, a: a === undefined ? 1 : a / 255 };
    }
    if (h.length === 6 || h.length === 8) {
      return {
        r: parseInt(h.slice(0, 2), 16),
        g: parseInt(h.slice(2, 4), 16),
        b: parseInt(h.slice(4, 6), 16),
        a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1,
      };
    }
    return null;
  }

  const m = s.match(/^(rgba?|hsla?)\(\s*([^)]*)\)$/);
  if (!m) return null;
  const parts = m[2]!.split(/[\s,/]+/).filter(Boolean);
  if (parts.length < 3 || parts.length > 4) return null;
  const alpha = parts[3] === undefined ? 1 : clamp(num(parts[3]), 0, 1);
  if (Number.isNaN(alpha)) return null;
  if (m[1]!.startsWith('rgb')) {
    const ch = parts.slice(0, 3).map((p) => (p.endsWith('%') ? (parseFloat(p) / 100) * 255 : parseFloat(p)));
    if (ch.some((v) => Number.isNaN(v))) return null;
    return { r: clamp(ch[0]!, 0, 255), g: clamp(ch[1]!, 0, 255), b: clamp(ch[2]!, 0, 255), a: alpha };
  }
  const h = parseFloat(parts[0]!);
  const sat = parseFloat(parts[1]!);
  const lig = parseFloat(parts[2]!);
  if ([h, sat, lig].some((v) => Number.isNaN(v))) return null;
  return { ...hslToRgb({ h, s: sat, l: lig, a: 1 }), a: alpha };
}

export const isColor = (s: unknown): s is string => typeof s === 'string' && parseColor(s) !== null;

const hex2 = (v: number) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');

/** '#rrggbb', or '#rrggbbaa' when the colour is not fully opaque. */
export function toHex(c: RGBA): string {
  const base = `#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}`;
  return c.a < 0.999 ? base + hex2(c.a * 255) : base;
}

/** Always '#rrggbb', alpha dropped. */
export const toHex6 = (c: RGBA) => `#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}`;

export const toRgbString = (c: RGBA) =>
  c.a < 0.999 ? `rgba(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)}, ${+c.a.toFixed(3)})` : `rgb(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)})`;

/** Parse and re-emit as lowercase hex. Returns the fallback for anything that is not a colour. */
export function normalizeColor(input: unknown, fallback = '#000000'): string {
  const c = typeof input === 'string' ? parseColor(input) : null;
  return c ? toHex(c) : fallback;
}

export function rgbToHsl({ r, g, b, a }: RGBA): HSLA {
  const R = r / 255, G = g / 255, B = b / 255;
  const max = Math.max(R, G, B), min = Math.min(R, G, B);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0, s = 0;
  if (d > 1e-9) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === R) h = ((G - B) / d) % 6;
    else if (max === G) h = (B - R) / d + 2;
    else h = (R - G) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: s * 100, l: l * 100, a };
}

export function hslToRgb({ h, s, l, a }: HSLA): RGBA {
  const S = clamp(s, 0, 100) / 100, L = clamp(l, 0, 100) / 100;
  const k = (n: number) => (n + (((h % 360) + 360) % 360) / 30) % 12;
  const f = (n: number) => L - S * Math.min(L, 1 - L) * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return { r: f(0) * 255, g: f(8) * 255, b: f(4) * 255, a };
}

export function rgbToHsv({ r, g, b, a }: RGBA): HSVA {
  const R = r / 255, G = g / 255, B = b / 255;
  const max = Math.max(R, G, B), min = Math.min(R, G, B);
  const d = max - min;
  let h = 0;
  if (d > 1e-9) {
    if (max === R) h = ((G - B) / d) % 6;
    else if (max === G) h = (B - R) / d + 2;
    else h = (R - G) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max === 0 ? 0 : (d / max) * 100, v: max * 100, a };
}

export function hsvToRgb({ h, s, v, a }: HSVA): RGBA {
  const S = clamp(s, 0, 100) / 100, V = clamp(v, 0, 100) / 100;
  const f = (n: number) => {
    const k = (n + (((h % 360) + 360) % 360) / 60) % 6;
    return V - V * S * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return { r: f(5) * 255, g: f(3) * 255, b: f(1) * 255, a };
}

/** Linear mix in sRGB, t = 0 gives a and t = 1 gives b. */
export function mix(a: RGBA, b: RGBA, t: number): RGBA {
  return { r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t, a: a.a + (b.a - a.a) * t };
}

/** Relative luminance, 0 (black) to 1 (white). */
export function luminance({ r, g, b }: RGBA): number {
  const f = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

/** Near-black or white, whichever has the higher WCAG contrast against the given colour. */
export function readableOn(c: RGBA): '#111111' | '#ffffff' {
  const L = luminance(c);
  const onDark = (L + 0.05) / (luminance({ r: 17, g: 17, b: 17, a: 1 }) + 0.05);
  const onWhite = 1.05 / (L + 0.05);
  return onDark >= onWhite ? '#111111' : '#ffffff';
}
