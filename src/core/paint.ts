/**
 * Paint: a solid colour or a gradient. This is what every colour field in the editor edits, what is
 * stored in the scene JSON, and what the plan (SVG) and 3D (vertex colour) renderers consume.
 */
import { type RGBA, isColor, mix, normalizeColor, parseColor, toHex, toRgbString } from './color';

export interface GradientStop { at: number; color: string } // at: 0..1
export interface LinearGradient { type: 'linear'; angle: number; stops: GradientStop[] }
export interface RadialGradient { type: 'radial'; stops: GradientStop[] }
export type Gradient = LinearGradient | RadialGradient;
export type Paint = string | Gradient;

export const MAX_STOPS = 8;

export const isGradient = (p: unknown): p is Gradient =>
  !!p && typeof p === 'object' && ((p as Gradient).type === 'linear' || (p as Gradient).type === 'radial');

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Clean up user or file input. Returns undefined when nothing usable is left. */
export function normalizePaint(p: unknown): Paint | undefined {
  if (typeof p === 'string') return isColor(p) ? normalizeColor(p) : undefined;
  if (!p || typeof p !== 'object') return undefined;
  const g = p as { type?: unknown; angle?: unknown; stops?: unknown };
  if (g.type !== 'linear' && g.type !== 'radial') return undefined;
  if (!Array.isArray(g.stops)) return undefined;
  const stops = (g.stops as unknown[])
    .filter((s): s is GradientStop => !!s && typeof (s as GradientStop).at === 'number' && Number.isFinite((s as GradientStop).at) && isColor((s as GradientStop).color))
    .slice(0, MAX_STOPS)
    .map((s) => ({ at: +clamp01(s.at).toFixed(4), color: normalizeColor(s.color) }))
    .sort((a, b) => a.at - b.at);
  if (stops.length < 2) return undefined;
  if (g.type === 'radial') return { type: 'radial', stops };
  const angle = typeof g.angle === 'number' && Number.isFinite(g.angle) ? ((g.angle % 360) + 360) % 360 : 180;
  return { type: 'linear', angle: +angle.toFixed(2), stops };
}

export const paintEquals = (a: Paint | undefined, b: Paint | undefined) => JSON.stringify(a) === JSON.stringify(b);

/** A representative solid colour: the colour itself, or the first stop. */
export function paintMain(p: Paint | undefined, fallback = '#808080'): string {
  if (!p) return fallback;
  return typeof p === 'string' ? p : p.stops[0]?.color ?? fallback;
}

export function defaultGradient(from: string, type: 'linear' | 'radial' = 'linear'): Gradient {
  const c = parseColor(from) ?? { r: 128, g: 128, b: 128, a: 1 };
  const light = mix(c, { r: 255, g: 255, b: 255, a: c.a }, 0.55);
  const dark = mix(c, { r: 0, g: 0, b: 0, a: c.a }, 0.25);
  const stops = [{ at: 0, color: toHex(light) }, { at: 1, color: toHex(dark) }];
  return type === 'radial' ? { type: 'radial', stops } : { type: 'linear', angle: 180, stops };
}

/** The colour of a gradient at position t (0..1). */
export function sampleGradient(g: Gradient, t: number): RGBA {
  const stops = g.stops;
  if (t <= stops[0]!.at) return parseColor(stops[0]!.color)!;
  const last = stops[stops.length - 1]!;
  if (t >= last.at) return parseColor(last.color)!;
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1]!, b = stops[i]!;
    if (t <= b.at) {
      const k = b.at === a.at ? 0 : (t - a.at) / (b.at - a.at);
      return mix(parseColor(a.color)!, parseColor(b.color)!, k);
    }
  }
  return parseColor(last.color)!;
}

/** CSS value for swatches and previews, e.g. "linear-gradient(180deg, #fff 0%, #000 100%)". */
export function paintCss(p: Paint | undefined): string {
  if (!p) return 'transparent';
  if (typeof p === 'string') return p;
  const stops = p.stops.map((s) => `${toRgbString(parseColor(s.color)!)} ${+(s.at * 100).toFixed(1)}%`).join(', ');
  return p.type === 'linear' ? `linear-gradient(${p.angle}deg, ${stops})` : `radial-gradient(circle at 50% 50%, ${stops})`;
}

/** Linear gradient endpoints in a unit square (SVG objectBoundingBox), from a CSS style angle. */
export function linearEnds(angle: number) {
  const a = (angle * Math.PI) / 180;
  const sx = Math.sin(a) / 2, sy = Math.cos(a) / 2;
  return { x1: 0.5 - sx, y1: 0.5 + sy, x2: 0.5 + sx, y2: 0.5 - sy };
}

/** Does any stop (or the solid colour) have transparency? */
export function paintHasAlpha(p: Paint | undefined): boolean {
  if (!p) return false;
  const cols = typeof p === 'string' ? [p] : p.stops.map((s) => s.color);
  return cols.some((c) => (parseColor(c)?.a ?? 1) < 0.999);
}
