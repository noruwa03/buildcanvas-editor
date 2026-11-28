import type { Entity, Vec2 } from '../core/types';
import { len, norm, sub } from '../core/geom';

export interface Frame {
  a: Vec2;
  b: Vec2;
  L: number;
  dir: Vec2;
  nrm: Vec2;
  angle: number;
}

/** Geometry frame of a wall: start, direction, normal and angle in plan. */
export function wallFrame(e: Entity | undefined): Frame | null {
  if (!e || e.type !== 'arch.wall' || !e.points || e.points.length < 2) return null;
  const a = e.points[0]!;
  const b = e.points[1]!;
  const d = sub(b, a);
  const L = len(d);
  if (L < 1e-6) return null;
  const dir = norm(d);
  return { a, b, L, dir, nrm: [-dir[1], dir[0]], angle: Math.atan2(d[1], d[0]) };
}
