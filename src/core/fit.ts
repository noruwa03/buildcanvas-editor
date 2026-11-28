import type { Box2 } from './geom';
import { bboxOf, polygonArea, projectToSegment, round } from './geom';
import type { Entity, FitEnv, Vec2 } from './types';

/**
 * "Fit" helpers: a component that suits itself to its surroundings when it is placed. They are pure functions of
 * the entities on the level being edited, so they run the same in the browser and in tests.
 */

const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

const wallsOf = (list: Entity[]) => list.filter((e) => e.type === 'arch.wall' && !e.hidden && e.points && e.points.length >= 2);

function crosses(a0: Vec2, a1: Vec2, b0: Vec2, b1: Vec2): boolean {
  const o = (p: Vec2, q: Vec2, r: Vec2) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = o(a0, a1, b0);
  const d2 = o(a0, a1, b1);
  const d3 = o(b0, b1, a0);
  const d4 = o(b0, b1, a1);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

function touching(a: Entity, b: Entity, tol: number): boolean {
  const [a0, a1] = [a.points![0]!, a.points![1]!];
  const [b0, b1] = [b.points![0]!, b.points![1]!];
  if (crosses(a0, a1, b0, b1)) return true;
  return (
    projectToSegment(a0, b0, b1).d <= tol ||
    projectToSegment(a1, b0, b1).d <= tol ||
    projectToSegment(b0, a0, a1).d <= tol ||
    projectToSegment(b1, a0, a1).d <= tol
  );
}

/** Groups of walls that touch each other: a house, a garden wall, a shed. */
export function wallGroups(walls: Entity[], tol = 0.3): Entity[][] {
  const parent = walls.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]!]!;
      i = parent[i]!;
    }
    return i;
  };
  for (let i = 0; i < walls.length; i++) for (let j = i + 1; j < walls.length; j++) if (find(i) !== find(j) && touching(walls[i]!, walls[j]!, tol)) parent[find(i)] = find(j);
  const out = new Map<number, Entity[]>();
  walls.forEach((w, i) => {
    const r = find(i);
    (out.get(r) ?? out.set(r, []).get(r)!).push(w);
  });
  return [...out.values()];
}

export interface Footprint {
  box: Box2;
  /** The outer faces: the wall centrelines grown by half the thickest wall. */
  outer: Box2;
  /** Top of the tallest wall, above the level floor. */
  top: number;
  /** Height of the shortest wall. */
  low: number;
  walls: Entity[];
}

function boxArea(b: Box2) {
  return (b.maxX - b.minX) * (b.maxY - b.minY);
}
const inBox = (p: Vec2, b: Box2, m = 0) => p[0] >= b.minX - m && p[0] <= b.maxX + m && p[1] >= b.minY - m && p[1] <= b.maxY + m;

/** The building (group of touching walls) a plan point belongs to: the smallest one around it, else the nearest. */
export function buildingAt(entities: Entity[], at: Vec2): Footprint | null {
  const groups = wallGroups(wallsOf(entities)).filter((g) => g.length >= 2);
  const fps: Footprint[] = [];
  for (const g of groups) {
    const box = bboxOf(g.flatMap((w) => w.points!));
    if (!box || box.maxX - box.minX < 0.5 || box.maxY - box.minY < 0.5) continue;
    const half = Math.max(...g.map((w) => num(w.params.thickness, 0.2))) / 2;
    const outer: Box2 = { minX: box.minX - half, minY: box.minY - half, maxX: box.maxX + half, maxY: box.maxY + half };
    const heights = g.map((w) => num(w.z, 0) + num(w.params.height, 2.8));
    fps.push({ box, outer, top: Math.max(...heights), low: Math.min(...heights), walls: g });
  }
  if (!fps.length) return null;
  const around = fps.filter((f) => inBox(at, f.outer, 0.5)).sort((a, b) => boxArea(a.outer) - boxArea(b.outer));
  if (around.length) return around[0]!;
  const centre = (f: Footprint): Vec2 => [(f.outer.minX + f.outer.maxX) / 2, (f.outer.minY + f.outer.maxY) / 2];
  const near = [...fps].sort((a, b) => Math.hypot(centre(a)[0] - at[0], centre(a)[1] - at[1]) - Math.hypot(centre(b)[0] - at[0], centre(b)[1] - at[1]));
  const f = near[0]!;
  return Math.hypot(centre(f)[0] - at[0], centre(f)[1] - at[1]) <= 12 ? f : null;
}

/**
 * Roofs: sit on the building under the cursor. The ridge runs along the longer side, so the roof is turned a
 * quarter when the building is taller than it is wide. The roof stands on the top of the tallest wall.
 */
export function roofFit(env: FitEnv): Partial<Entity> | null {
  const f = buildingAt(env.entities, env.at);
  if (!f) return null;
  const w = f.outer.maxX - f.outer.minX;
  const d = f.outer.maxY - f.outer.minY;
  const turned = d > w + 1e-6;
  return {
    x: round((f.outer.minX + f.outer.maxX) / 2, 3),
    y: round((f.outer.minY + f.outer.maxY) / 2, 3),
    z: round(f.top, 3),
    rotation: turned ? 90 : 0,
    params: { width: round(turned ? d : w, 2), depth: round(turned ? w : d, 2) },
  };
}

/** The room (floor slab) under a plan point: the smallest slab that contains it. */
export function slabAt(entities: Entity[], at: Vec2): Entity | null {
  const inside = (p: Vec2, pts: Vec2[]) => {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i]!;
      const b = pts[j]!;
      if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  };
  let best: Entity | null = null;
  let bestArea = Infinity;
  for (const e of entities) {
    if (e.type !== 'arch.slab' || e.hidden || !e.points || e.points.length < 3 || !inside(at, e.points)) continue;
    const a = polygonArea(e.points);
    if (a < bestArea) {
      best = e;
      bestArea = a;
    }
  }
  return best;
}

/** Ceilings: fit the room slab under the cursor, and hang a little below the walls' top. */
export function ceilingFit(env: FitEnv): Partial<Entity> | null {
  const s = slabAt(env.entities, env.at);
  if (!s?.points) return null;
  const b = bboxOf(s.points);
  if (!b) return null;
  const f = buildingAt(env.entities, env.at);
  const out: Partial<Entity> = {
    x: round((b.minX + b.maxX) / 2, 3),
    y: round((b.minY + b.maxY) / 2, 3),
    params: { width: round(b.maxX - b.minX, 2), depth: round(b.maxY - b.minY, 2) },
  };
  if (f) out.z = round(Math.max(2, f.low - 0.1), 2);
  return out;
}

/** Stairs: as many steps as the level height needs, with an even rise. */
export function stairFit(env: FitEnv): Partial<Entity> | null {
  const h = env.levelHeight;
  if (!(h > 0.5)) return null;
  const steps = Math.max(2, Math.round(h / 0.18));
  return { params: { steps, rise: round(h / steps, 4) } };
}
