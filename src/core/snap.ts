import type { Vec2 } from './types';
import { getDef } from './registry';
import type { SceneStore } from './store';
import { dist, snapNum } from './geom';

export interface SnapOpts {
  /** Grid step in metres. */
  step: number;
  grid: boolean;
  /** Pointer reach for snapping to existing points, in metres. */
  reach: number;
  /** Start of the segment being drawn; enables the 45 degree lock. */
  from?: Vec2 | undefined;
  ortho?: boolean;
  /** Entities to ignore, such as the ones being dragged. */
  exclude?: string[];
}

export interface Snap {
  p: Vec2;
  kind: 'point' | 'ortho' | 'grid' | 'free';
}

const clean = (v: number) => (Math.abs(v) < 1e-9 ? 0 : v);

/** Candidate snap points: ends of linear components, corners of polygons, positions of point components. */
export function snapTargets(store: SceneStore, exclude: string[] = []): Vec2[] {
  const out: Vec2[] = [];
  for (const e of store.snapList()) {
    if (exclude.includes(e.id) || e.hidden) continue;
    const def = getDef(e.type);
    if (!def) continue;
    if (def.kind === 'point') out.push([e.x, e.y]);
    else if (e.points && def.kind !== 'hosted') out.push(...e.points);
  }
  return out;
}

export function snapPoint(store: SceneStore, p: Vec2, o: SnapOpts): Snap {
  let best: Vec2 | null = null;
  let bd = o.reach;
  for (const t of snapTargets(store, o.exclude)) {
    const d = dist(t, p);
    if (d <= bd) {
      bd = d;
      best = t;
    }
  }
  if (best) return { p: [best[0], best[1]], kind: 'point' };
  if (o.ortho && o.from) {
    const dx = p[0] - o.from[0];
    const dy = p[1] - o.from[1];
    const len = Math.hypot(dx, dy);
    const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
    const l = o.grid ? snapNum(len, o.step) : len;
    return { p: [clean(o.from[0] + Math.cos(a) * l), clean(o.from[1] + Math.sin(a) * l)], kind: 'ortho' };
  }
  if (o.grid) return { p: [clean(snapNum(p[0], o.step)), clean(snapNum(p[1], o.step))], kind: 'grid' };
  return { p: [p[0], p[1]], kind: 'free' };
}
