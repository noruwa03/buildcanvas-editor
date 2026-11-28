import type { Vec2 } from './types';

export const rad = (d: number) => (d * Math.PI) / 180;
export const deg = (r: number) => (r * 180) / Math.PI;
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const round = (n: number, d = 3) => {
  const k = 10 ** d;
  return Math.round(n * k) / k;
};

export const add = (a: Vec2, b: Vec2): Vec2 => [a[0] + b[0], a[1] + b[1]];
export const sub = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]];
export const mul = (a: Vec2, k: number): Vec2 => [a[0] * k, a[1] * k];
export const dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1];
export const len = (a: Vec2) => Math.hypot(a[0], a[1]);
export const dist = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const norm = (a: Vec2): Vec2 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l];
};

/** Rotate by degrees. Matches SVG rotate(): clockwise on screen because plan y points down. */
export function rotate(p: Vec2, degrees: number): Vec2 {
  const c = Math.cos(rad(degrees));
  const s = Math.sin(rad(degrees));
  return [p[0] * c - p[1] * s, p[0] * s + p[1] * c];
}

export function projectToSegment(p: Vec2, a: Vec2, b: Vec2) {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  const t = l2 === 0 ? 0 : clamp(dot(sub(p, a), ab) / l2, 0, 1);
  const q = add(a, mul(ab, t));
  return { t, q, d: dist(p, q), along: t * Math.sqrt(l2) };
}

export function polygonArea(pts: Vec2[]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % pts.length]!;
    s += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(s) / 2;
}

export function centroid(pts: Vec2[]): Vec2 {
  if (!pts.length) return [0, 0];
  let x = 0;
  let y = 0;
  for (const p of pts) {
    x += p[0];
    y += p[1];
  }
  return [x / pts.length, y / pts.length];
}

export interface Box2 {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function bboxOf(pts: Vec2[]): Box2 | null {
  if (!pts.length) return null;
  const b: Box2 = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const [x, y] of pts) {
    if (x < b.minX) b.minX = x;
    if (y < b.minY) b.minY = y;
    if (x > b.maxX) b.maxX = x;
    if (y > b.maxY) b.maxY = y;
  }
  return b;
}

export function snapNum(v: number, step: number) {
  return Math.round(v / step) * step;
}

/** Smallest "nice" grid step that is at least `min` metres. */
export function niceStep(min: number): number {
  const steps = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100];
  return steps.find((s) => s >= min) ?? 100;
}

export function fmtLen(m: number): string {
  if (Math.abs(m) < 1) return `${Math.round(m * 1000)} mm`;
  return `${round(m, 2)} m`;
}
