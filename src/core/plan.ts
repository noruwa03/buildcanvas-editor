import type { Ctx, Entity, PlanShape, Vec2 } from './types';
import { getDef } from './registry';
import { bboxOf, projectToSegment, rotate, type Box2 } from './geom';

/** Map a local-space plan shape into world space for a placed entity. */
export function xfShape(s: PlanShape, e: Entity): PlanShape {
  const tp = (p: Vec2): Vec2 => {
    const r = rotate(p, e.rotation);
    return [r[0] + e.x, r[1] + e.y];
  };
  switch (s.t) {
    case 'poly':
      return { ...s, pts: s.pts.map(tp) };
    case 'circle':
      return { ...s, c: tp(s.c) };
    case 'line':
      return { ...s, a: tp(s.a), b: tp(s.b) };
    case 'text':
      return { ...s, p: tp(s.p) };
  }
}

/** Plan shapes in world coordinates, for every kind of component. */
export function planOf(ctx: Ctx): PlanShape[] {
  const def = getDef(ctx.entity.type);
  if (!def) return [];
  const shapes = def.plan(ctx);
  return def.kind === 'point' ? shapes.map((s) => xfShape(s, ctx.entity)) : shapes;
}

export function shapePoints(s: PlanShape): Vec2[] {
  // Far shapes (a well's path to its target) are drawn but never count for framing, handles or selection.
  if (s.t !== 'text' && s.far) return [];
  switch (s.t) {
    case 'poly':
      return s.pts;
    case 'circle':
      return [
        [s.c[0] - s.r, s.c[1] - s.r],
        [s.c[0] + s.r, s.c[1] + s.r],
      ];
    case 'line':
      return [s.a, s.b];
    case 'text':
      return [s.p];
  }
}

export function planBounds(shapes: PlanShape[]): Box2 | null {
  return bboxOf(shapes.filter((s) => s.t !== 'text').flatMap(shapePoints));
}

export interface HostHit {
  wall: Entity;
  offset: number;
  d: number;
  /** Which face of the wall the point is on: +1 on the side the wall's normal points to, -1 on the other. */
  side: 1 | -1;
}

/** Nearest wall to a plan point, for dropping and dragging doors and windows. */
export function hostAt(entities: Entity[], p: Vec2, reach = 0.35): HostHit | null {
  let best: HostHit | null = null;
  for (const w of entities) {
    if (w.type !== 'arch.wall' || w.hidden || !w.points || w.points.length < 2) continue;
    const t = typeof w.params.thickness === 'number' ? w.params.thickness : 0.2;
    const pr = projectToSegment(p, w.points[0]!, w.points[1]!);
    if (pr.d <= t / 2 + reach && (!best || pr.d < best.d)) {
      const a = w.points[0]!;
      const b = w.points[1]!;
      // The wall's normal is its direction turned a quarter: the side test is the sign of the cross product.
      const cross = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
      best = { wall: w, offset: pr.along, d: pr.d, side: cross >= 0 ? 1 : -1 };
    }
  }
  return best;
}
