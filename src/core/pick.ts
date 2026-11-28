import type { Box2 } from './geom';
import { bboxOf, polygonArea, projectToSegment } from './geom';
import type { PlanShape, Vec2 } from './types';
import { getDef } from './registry';
import { planOf, shapePoints } from './plan';
import type { SceneStore } from './store';

function inside(p: Vec2, pts: Vec2[]): boolean {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i]!;
    const b = pts[j]!;
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}

function edgeDist(p: Vec2, pts: Vec2[], closed: boolean): number {
  let d = Infinity;
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) d = Math.min(d, projectToSegment(p, pts[i]!, pts[(i + 1) % pts.length]!).d);
  return d;
}

/** Distance from a plan point to a shape (0 when it falls on a filled area), or Infinity for labels. */
export function shapeDistance(s: PlanShape, p: Vec2): number {
  if (s.t !== 'text' && s.far) return Infinity;
  switch (s.t) {
    case 'poly': {
      if (s.closed && s.fill && inside(p, s.pts)) return 0;
      return edgeDist(p, s.pts, !!s.closed);
    }
    case 'circle': {
      const d = Math.hypot(p[0] - s.c[0], p[1] - s.c[1]);
      return s.fill ? Math.max(0, d - s.r) : Math.abs(d - s.r);
    }
    case 'line':
      return projectToSegment(p, s.a, s.b).d;
    case 'text':
      return Infinity;
  }
}

/**
 * The entity under a plan point. Higher layers win, then smaller areas, then the closer shape,
 * so a chair beats the slab it sits on and a wall beats the floor beside it.
 */
export function pickAt(store: SceneStore, p: Vec2, tol: number): string | null {
  let best: { id: string; layer: number; area: number; d: number } | null = null;
  for (const e of store.activeList()) {
    const def = getDef(e.type);
    if (!def || e.hidden) continue;
    const shapes = planOf(store.ctxFor(e));
    let d = Infinity;
    let area = 0;
    for (const s of shapes) {
      const sd = shapeDistance(s, p);
      if (sd < d) d = sd;
      if (s.t === 'poly' && s.closed && s.fill) area = Math.max(area, polygonArea(s.pts));
    }
    if (d > tol) continue;
    const cand = { id: e.id, layer: def.layer, area, d };
    if (!best || cand.layer > best.layer || (cand.layer === best.layer && (cand.area < best.area - 1e-9 || (Math.abs(cand.area - best.area) <= 1e-9 && cand.d < best.d)))) best = cand;
  }
  return best?.id ?? null;
}

/** Entities whose plan outline touches a rectangle (marquee selection). */
export function pickInRect(store: SceneStore, r: Box2): string[] {
  const out: string[] = [];
  for (const e of store.activeList()) {
    if (e.hidden || !getDef(e.type)) continue;
    const b = bboxOf(planOf(store.ctxFor(e)).filter((s) => s.t !== 'text').flatMap(shapePoints));
    if (!b) continue;
    // Roofs and ceilings cover everything under them, so a marquee must surround one to pick it.
    const hit = getDef(e.type)?.overlay
      ? b.minX >= r.minX && b.maxX <= r.maxX && b.minY >= r.minY && b.maxY <= r.maxY
      : b.maxX >= r.minX && b.minX <= r.maxX && b.maxY >= r.minY && b.minY <= r.maxY;
    if (hit) out.push(e.id);
  }
  return out;
}
