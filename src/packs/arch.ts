import type { ComponentDef, Ctx, Entity, Pack, PlanShape, TemplateApi, TemplateDef, Vec2 } from '../core/types';
import { add, clamp, centroid, dist, len, mul, norm, polygonArea, sub } from '../core/geom';
import { boxMM, extrudePlan, merge, num, planShape } from './util';
import { wallFrame, type Frame } from './wallframe';
import { ceilings, roofs } from './roof';
import { roofFit, stairFit } from '../core/fit';

const INK = 'var(--bc-p-ink)';
const WALL_FILL = 'var(--bc-p-ink)';

export { wallFrame };
export type { Frame };

interface Opening {
  a: number;
  b: number;
  bottom: number;
  top: number;
}

function openingsOf(wall: Entity, kids: Entity[], L: number): Opening[] {
  const H = num(wall.params.height, 2.8);
  return kids
    .filter((k) => k.type === 'arch.door' || k.type === 'arch.window' || k.type === 'land.gate')
    .map((k) => {
      const w = num(k.params.width, 0.9);
      const o = num(k.params.offset, L / 2);
      const bottom = k.type === 'arch.window' ? num(k.params.sill, 0.9) : 0;
      return {
        a: clamp(o - w / 2, 0, L),
        b: clamp(o + w / 2, 0, L),
        bottom,
        top: Math.min(H, bottom + num(k.params.height, k.type === 'arch.window' ? 1.2 : 2.1)),
      };
    })
    .filter((o) => o.b - o.a > 0.01)
    .sort((p, q) => p.a - q.a);
}

/** Solid wall intervals along the wall axis, with a half-thickness extension at both ends. */
function solids(L: number, t: number, ops: Opening[]): [number, number][] {
  const out: [number, number][] = [];
  let x = -t / 2;
  for (const o of ops) {
    if (o.a > x + 1e-4) out.push([x, o.a]);
    x = Math.max(x, o.b);
  }
  if (L + t / 2 > x + 1e-4) out.push([x, L + t / 2]);
  return out;
}

/** Where a hosted component sits on its wall. */
export function hostInfo(ctx: Ctx) {
  const e = ctx.entity;
  const host = e.parentId ? ctx.get(e.parentId) : undefined;
  const f = wallFrame(host);
  if (!host || !f) return null;
  const w = num(e.params.width, 0.9);
  const t = num(host.params.thickness, 0.2);
  const off = clamp(num(e.params.offset, f.L / 2), w / 2, Math.max(w / 2, f.L - w / 2));
  return { host, f, w, t, c: add(f.a, mul(f.dir, off)) };
}

const wall: ComponentDef = {
  type: 'arch.wall',
  label: 'Wall',
  pack: 'arch',
  category: 'Walls and openings',
  kind: 'linear',
  layer: 3,
  chain: true,
  dropLength: 4,
  icon: '<rect x="3" y="9" width="18" height="6" rx="1"/><path d="M9 9v6M15 9v6"/>',
  defaults: { thickness: 0.2, height: 2.8 },
  params: [
    { key: 'thickness', label: 'Thickness', min: 0.05, max: 0.6, step: 0.01, unit: 'm' },
    { key: 'height', label: 'Height', min: 0.5, max: 8, step: 0.05, unit: 'm' },
  ],
  summary: (e) => `L ${e.points ? dist(e.points[0]!, e.points[1]!).toFixed(2) : '?'} m, T ${num(e.params.thickness, 0.2)} m, H ${num(e.params.height, 2.8)} m`,
  build(ctx) {
    const e = ctx.entity;
    const f = wallFrame(e);
    if (!f) return { parts: [] };
    const t = num(e.params.thickness, 0.2);
    const H = num(e.params.height, 2.8);
    const ops = openingsOf(e, ctx.childrenOf(e.id), f.L);
    const g = solids(f.L, t, ops).map(([x0, x1]) => boxMM(x0, 0, -t / 2, x1, H, t / 2));
    for (const o of ops) {
      if (o.bottom > 1e-3) g.push(boxMM(o.a, 0, -t / 2, o.b, o.bottom, t / 2));
      if (o.top < H - 1e-3) g.push(boxMM(o.a, o.top, -t / 2, o.b, H, t / 2));
    }
    return { parts: [{ name: 'Wall', geometry: merge(g), material: 'wall' }], position: [f.a[0], e.z, f.a[1]], rotationY: -f.angle };
  },
  plan(ctx) {
    const e = ctx.entity;
    const f = wallFrame(e);
    if (!f) return [];
    const t = num(e.params.thickness, 0.2);
    const h = t / 2;
    const P = (x: number, s: number): Vec2 => add(add(f.a, mul(f.dir, x)), mul(f.nrm, s));
    return solids(f.L, t, openingsOf(e, ctx.childrenOf(e.id), f.L)).map(
      ([x0, x1]): PlanShape => ({ t: 'poly', closed: true, pts: [P(x0, -h), P(x1, -h), P(x1, h), P(x0, h)], fill: WALL_FILL, stroke: INK, sw: 1 }),
    );
  },
};

const door: ComponentDef = {
  type: 'arch.door',
  label: 'Door',
  pack: 'arch',
  category: 'Walls and openings',
  kind: 'hosted',
  layer: 4,
  icon: '<path d="M4 20h16M6 20V4h12v16"/><path d="M14.5 12.5v.01" stroke-width="2"/>',
  defaults: { width: 0.9, height: 2.1, offset: 1, flip: false, hingeRight: false },
  params: [
    { key: 'width', label: 'Width', min: 0.5, max: 2.4, step: 0.05, unit: 'm' },
    { key: 'height', label: 'Height', min: 1.8, max: 2.8, step: 0.05, unit: 'm' },
    { key: 'offset', label: 'Position on wall', min: 0, max: 50, step: 0.05, unit: 'm' },
    { key: 'flip', label: 'Swing to other side', type: 'bool' },
    { key: 'hingeRight', label: 'Hinge on right', type: 'bool' },
  ],
  build(ctx) {
    const o = hostInfo(ctx);
    if (!o) return { parts: [] };
    const { w, t, f, c, host } = o;
    const h = num(ctx.entity.params.height, 2.1);
    const fs = 0.06;
    const d = t + 0.04;
    const frame = merge([
      boxMM(-w / 2, 0, -d / 2, -w / 2 + fs, h, d / 2),
      boxMM(w / 2 - fs, 0, -d / 2, w / 2, h, d / 2),
      boxMM(-w / 2 + fs, h - fs, -d / 2, w / 2 - fs, h, d / 2),
    ]);
    const leaf = boxMM(-w / 2 + fs + 0.004, 0, -0.02, w / 2 - fs - 0.004, h - fs - 0.004, 0.02);
    return {
      parts: [
        { name: 'Frame', geometry: frame, material: 'plastic' },
        { name: 'Leaf', geometry: leaf, material: 'wood', explode: [0, 0, 0.9] },
      ],
      position: [c[0], host.z, c[1]],
      rotationY: -f.angle,
    };
  },
  plan(ctx) {
    const o = hostInfo(ctx);
    if (!o) return [];
    const { f, w, t, c } = o;
    const e = ctx.entity;
    const s = e.params.hingeRight ? -1 : 1;
    const nv = mul(f.nrm, e.params.flip ? 1 : -1);
    const along = mul(f.dir, s);
    const hinge = sub(c, mul(along, w / 2));
    const open = add(hinge, mul(nv, w));
    const arc: Vec2[] = [];
    for (let i = 0; i <= 14; i++) {
      const a = (Math.PI / 2) * (i / 14);
      arc.push(add(hinge, add(mul(along, Math.cos(a) * w), mul(nv, Math.sin(a) * w))));
    }
    const jamb = (x: Vec2): PlanShape => ({ t: 'line', a: sub(x, mul(f.nrm, t / 2)), b: add(x, mul(f.nrm, t / 2)), stroke: INK, sw: 1 });
    return [
      jamb(sub(c, mul(f.dir, w / 2))),
      jamb(add(c, mul(f.dir, w / 2))),
      { t: 'poly', pts: arc, stroke: 'var(--bc-p-line)', sw: 1, dash: '3 3' },
      { t: 'line', a: hinge, b: open, stroke: INK, sw: 1.8 },
    ];
  },
};

const windowDef: ComponentDef = {
  type: 'arch.window',
  label: 'Window',
  pack: 'arch',
  category: 'Walls and openings',
  kind: 'hosted',
  layer: 4,
  icon: '<rect x="4" y="5" width="16" height="14" rx="1"/><path d="M12 5v14M4 12h16"/>',
  defaults: { width: 1.2, height: 1.2, sill: 0.9, offset: 1 },
  params: [
    { key: 'width', label: 'Width', min: 0.4, max: 4, step: 0.05, unit: 'm' },
    { key: 'height', label: 'Height', min: 0.4, max: 2.4, step: 0.05, unit: 'm' },
    { key: 'sill', label: 'Sill height', min: 0, max: 2, step: 0.05, unit: 'm' },
    { key: 'offset', label: 'Position on wall', min: 0, max: 50, step: 0.05, unit: 'm' },
  ],
  build(ctx) {
    const o = hostInfo(ctx);
    if (!o) return { parts: [] };
    const { w, t, f, c, host } = o;
    const e = ctx.entity;
    const h = num(e.params.height, 1.2);
    const s = num(e.params.sill, 0.9);
    const fs = 0.05;
    const d = t + 0.03;
    const frame = merge([
      boxMM(-w / 2, s, -d / 2, -w / 2 + fs, s + h, d / 2),
      boxMM(w / 2 - fs, s, -d / 2, w / 2, s + h, d / 2),
      boxMM(-w / 2 + fs, s, -d / 2, w / 2 - fs, s + fs, d / 2),
      boxMM(-w / 2 + fs, s + h - fs, -d / 2, w / 2 - fs, s + h, d / 2),
    ]);
    const glass = boxMM(-w / 2 + fs, s + fs, -0.006, w / 2 - fs, s + h - fs, 0.006);
    return {
      parts: [
        { name: 'Frame', geometry: frame, material: 'plastic' },
        { name: 'Glass', geometry: glass, material: 'glass', explode: [0, 0, 0.7] },
      ],
      position: [c[0], host.z, c[1]],
      rotationY: -f.angle,
    };
  },
  plan(ctx) {
    const o = hostInfo(ctx);
    if (!o) return [];
    const { f, w, t, c } = o;
    const P = (x: number, s: number): Vec2 => add(add(c, mul(f.dir, x)), mul(f.nrm, s));
    const line = (s: number, sw: number): PlanShape => ({ t: 'line', a: P(-w / 2, s), b: P(w / 2, s), stroke: INK, sw });
    return [
      { t: 'poly', closed: true, pts: [P(-w / 2, -t / 2), P(w / 2, -t / 2), P(w / 2, t / 2), P(-w / 2, t / 2)], fill: 'var(--bc-p-glass)', stroke: INK, sw: 1 },
      line(0, 1.6),
      line(-t / 2, 1),
      line(t / 2, 1),
    ];
  },
};

const slab: ComponentDef = {
  type: 'arch.slab',
  label: 'Floor slab',
  pack: 'arch',
  category: 'Walls and openings',
  kind: 'polygon',
  layer: 2,
  dropSize: [4, 3],
  icon: '<path d="M3 9l9-4 9 4-9 4-9-4z"/><path d="M3 9v3l9 4 9-4V9"/>',
  defaults: { thickness: 0.2 },
  params: [{ key: 'thickness', label: 'Thickness', min: 0.05, max: 0.6, step: 0.01, unit: 'm' }],
  summary: (e) => `${e.points ? polygonArea(e.points).toFixed(1) : '?'} m2, T ${num(e.params.thickness, 0.2)} m`,
  build(ctx) {
    const e = ctx.entity;
    if (!e.points || e.points.length < 3) return { parts: [] };
    const t = num(e.params.thickness, 0.2);
    const g = extrudePlan(planShape(e.points), t);
    g.translate(0, -t, 0);
    return { parts: [{ name: 'Slab', geometry: g, material: 'floor' }], position: [0, e.z, 0], rotationY: 0 };
  },
  plan(ctx) {
    const pts = ctx.entity.points;
    if (!pts || pts.length < 3) return [];
    const c = centroid(pts);
    return [
      { t: 'poly', closed: true, pts, fill: 'var(--bc-p-fill)', stroke: 'var(--bc-p-faint)', sw: 1 },
      { t: 'text', p: c, text: `${polygonArea(pts).toFixed(1)} m2`, size: 0.24, fill: 'var(--bc-p-line)' },
    ];
  },
};

const stairs: ComponentDef = {
  type: 'arch.stairs',
  label: 'Stairs',
  pack: 'arch',
  category: 'Walls and openings',
  kind: 'point',
  layer: 4,
  icon: '<path d="M3 20h5v-4h5v-4h5V8h3"/>',
  fit: stairFit,
  defaults: { width: 1, steps: 12, rise: 0.18, run: 0.27 },
  params: [
    { key: 'width', label: 'Width', min: 0.6, max: 3, step: 0.05, unit: 'm' },
    { key: 'steps', label: 'Steps', min: 2, max: 30, step: 1 },
    { key: 'rise', label: 'Rise per step', min: 0.1, max: 0.25, step: 0.005, unit: 'm' },
    { key: 'run', label: 'Run per step', min: 0.2, max: 0.4, step: 0.005, unit: 'm' },
  ],
  summary: (e) => `${num(e.params.steps, 12)} steps, rise ${num(e.params.rise, 0.18)} m, run ${num(e.params.run, 0.27)} m`,
  build({ entity: e }) {
    const W = num(e.params.width, 1);
    const n = Math.max(1, Math.round(num(e.params.steps, 12)));
    const rise = num(e.params.rise, 0.18);
    const run = num(e.params.run, 0.27);
    const L = n * run;
    const g = Array.from({ length: n }, (_, i) => boxMM(-L / 2 + i * run, 0, -W / 2, -L / 2 + (i + 1) * run, (i + 1) * rise, W / 2));
    return { parts: [{ name: 'Steps', geometry: merge(g), material: 'concrete' }] };
  },
  plan({ entity: e }) {
    const W = num(e.params.width, 1);
    const n = Math.max(1, Math.round(num(e.params.steps, 12)));
    const run = num(e.params.run, 0.27);
    const L = n * run;
    const out: PlanShape[] = [{ t: 'poly', closed: true, pts: [[-L / 2, -W / 2], [L / 2, -W / 2], [L / 2, W / 2], [-L / 2, W / 2]], fill: 'var(--bc-p-fill-2)', stroke: INK, sw: 1 }];
    for (let i = 1; i < n; i++) out.push({ t: 'line', a: [-L / 2 + i * run, -W / 2], b: [-L / 2 + i * run, W / 2], stroke: 'var(--bc-p-line)', sw: 0.8 });
    out.push({ t: 'line', a: [-L / 2 + 0.1, 0], b: [L / 2 - 0.1, 0], stroke: INK, sw: 1 });
    return out;
  },
};

// Furniture: small point components built from a few boxes. They show the catalog pattern.
interface FurnSpec {
  type: string;
  label: string;
  icon: string;
  defaults: { width: number; depth: number; height: number };
  parts(w: number, d: number, h: number): { name: string; boxes: [number, number, number, number, number, number][]; material: 'wood' | 'fabric' | 'darksteel' | 'plastic' }[];
  plan(w: number, d: number): PlanShape[];
}

const rectPts = (w: number, d: number): Vec2[] => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
const outline = (w: number, d: number, fill = 'var(--bc-p-fill-2)'): PlanShape => ({ t: 'poly', closed: true, pts: rectPts(w, d), fill, stroke: INK, sw: 1 });

function furniture(s: FurnSpec): ComponentDef {
  return {
    type: s.type,
    label: s.label,
    pack: 'arch',
    category: 'Furniture',
    kind: 'point',
    layer: 5,
    icon: s.icon,
    defaults: s.defaults,
    params: [
      { key: 'width', label: 'Width', min: 0.2, max: 4, step: 0.05, unit: 'm' },
      { key: 'depth', label: 'Depth', min: 0.2, max: 4, step: 0.05, unit: 'm' },
      { key: 'height', label: 'Height', min: 0.2, max: 2.5, step: 0.05, unit: 'm' },
    ],
    build({ entity: e }) {
      const w = num(e.params.width, s.defaults.width);
      const d = num(e.params.depth, s.defaults.depth);
      const h = num(e.params.height, s.defaults.height);
      return {
        parts: s.parts(w, d, h).map((p, i) => ({
          name: p.name,
          material: p.material,
          geometry: merge(p.boxes.map(([a, b, c, x, y, z]) => boxMM(a, b, c, x, y, z))),
          explode: [0, 0.18 * (i + 1), 0] as [number, number, number],
        })),
      };
    },
    plan: ({ entity: e }) => s.plan(num(e.params.width, s.defaults.width), num(e.params.depth, s.defaults.depth)),
  };
}

const bed = furniture({
  type: 'arch.bed',
  label: 'Bed',
  icon: '<path d="M3 18V8M3 14h18v4M21 14v-3a3 3 0 0 0-3-3h-7v6"/>',
  defaults: { width: 1.6, depth: 2, height: 0.5 },
  parts: (w, d, h) => [
    { name: 'Frame', material: 'wood', boxes: [[-w / 2, 0.1, -d / 2, w / 2, 0.3, d / 2], [-w / 2, 0, -d / 2, -w / 2 + 0.06, 0.1, -d / 2 + 0.06], [w / 2 - 0.06, 0, -d / 2, w / 2, 0.1, -d / 2 + 0.06], [-w / 2, 0, d / 2 - 0.06, -w / 2 + 0.06, 0.1, d / 2], [w / 2 - 0.06, 0, d / 2 - 0.06, w / 2, 0.1, d / 2], [-w / 2, 0.1, -d / 2, w / 2, h + 0.35, -d / 2 + 0.06]] },
    { name: 'Mattress', material: 'fabric', boxes: [[-w / 2 + 0.04, 0.3, -d / 2 + 0.08, w / 2 - 0.04, h, d / 2 - 0.02]] },
    { name: 'Pillows', material: 'plastic', boxes: [[-w / 2 + 0.12, h, -d / 2 + 0.12, -0.04, h + 0.1, -d / 2 + 0.5], [0.04, h, -d / 2 + 0.12, w / 2 - 0.12, h + 0.1, -d / 2 + 0.5]] },
  ],
  plan: (w, d) => [outline(w, d), { t: 'line', a: [-w / 2, -d / 2 + 0.55], b: [w / 2, -d / 2 + 0.55], stroke: 'var(--bc-p-line)', sw: 0.8 }, { t: 'poly', closed: true, pts: rectPts(w / 2 - 0.15, 0.4).map(([x, y]) => [x - w / 4, y - d / 2 + 0.32] as Vec2), stroke: 'var(--bc-p-line)', sw: 0.8 }, { t: 'poly', closed: true, pts: rectPts(w / 2 - 0.15, 0.4).map(([x, y]) => [x + w / 4, y - d / 2 + 0.32] as Vec2), stroke: 'var(--bc-p-line)', sw: 0.8 }],
});

const table = furniture({
  type: 'arch.table',
  label: 'Table',
  icon: '<path d="M4 9h16M6 9v9M18 9v9"/>',
  defaults: { width: 1.4, depth: 0.8, height: 0.75 },
  parts: (w, d, h) => [
    { name: 'Top', material: 'wood', boxes: [[-w / 2, h - 0.04, -d / 2, w / 2, h, d / 2]] },
    { name: 'Legs', material: 'darksteel', boxes: [[-w / 2 + 0.05, 0, -d / 2 + 0.05, -w / 2 + 0.1, h - 0.04, -d / 2 + 0.1], [w / 2 - 0.1, 0, -d / 2 + 0.05, w / 2 - 0.05, h - 0.04, -d / 2 + 0.1], [-w / 2 + 0.05, 0, d / 2 - 0.1, -w / 2 + 0.1, h - 0.04, d / 2 - 0.05], [w / 2 - 0.1, 0, d / 2 - 0.1, w / 2 - 0.05, h - 0.04, d / 2 - 0.05]] },
  ],
  plan: (w, d) => [outline(w, d, 'var(--bc-p-warm)')],
});

const chair = furniture({
  type: 'arch.chair',
  label: 'Chair',
  icon: '<path d="M8 4v9h8M8 13v7M16 13v7M8 4h2"/>',
  defaults: { width: 0.45, depth: 0.45, height: 0.9 },
  parts: (w, d, h) => [
    { name: 'Seat', material: 'wood', boxes: [[-w / 2, 0.42, -d / 2, w / 2, 0.46, d / 2]] },
    { name: 'Back', material: 'wood', boxes: [[-w / 2, 0.46, -d / 2, w / 2, h, -d / 2 + 0.04]] },
    { name: 'Legs', material: 'darksteel', boxes: [[-w / 2, 0, -d / 2, -w / 2 + 0.04, 0.42, -d / 2 + 0.04], [w / 2 - 0.04, 0, -d / 2, w / 2, 0.42, -d / 2 + 0.04], [-w / 2, 0, d / 2 - 0.04, -w / 2 + 0.04, 0.42, d / 2], [w / 2 - 0.04, 0, d / 2 - 0.04, w / 2, 0.42, d / 2]] },
  ],
  plan: (w, d) => [outline(w, d, 'var(--bc-p-warm)'), { t: 'line', a: [-w / 2, -d / 2 + 0.05], b: [w / 2, -d / 2 + 0.05], stroke: INK, sw: 2 }],
});

const sofa = furniture({
  type: 'arch.sofa',
  label: 'Sofa',
  icon: '<path d="M4 12a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v5H4v-5zM6 17v2M18 17v2M7 10V8h10v2"/>',
  defaults: { width: 2, depth: 0.9, height: 0.85 },
  parts: (w, d, h) => [
    { name: 'Base', material: 'fabric', boxes: [[-w / 2, 0.1, -d / 2, w / 2, 0.4, d / 2]] },
    { name: 'Back', material: 'fabric', boxes: [[-w / 2 + 0.15, 0.4, -d / 2, w / 2 - 0.15, h, -d / 2 + 0.2]] },
    { name: 'Arms', material: 'fabric', boxes: [[-w / 2, 0.4, -d / 2, -w / 2 + 0.15, 0.65, d / 2], [w / 2 - 0.15, 0.4, -d / 2, w / 2, 0.65, d / 2]] },
  ],
  plan: (w, d) => [outline(w, d, 'var(--bc-p-fill-2)'), { t: 'line', a: [-w / 2 + 0.15, -d / 2 + 0.2], b: [w / 2 - 0.15, -d / 2 + 0.2], stroke: 'var(--bc-p-line)', sw: 0.8 }],
});

const room: TemplateDef = {
  id: 'arch.room',
  label: 'Room 4 x 3 m',
  pack: 'arch',
  category: 'Templates',
  icon: '<path d="M4 5h16v14H4z"/><path d="M4 12h6"/>',
  size: [4, 3],
  create(api, at) {
    const w = 4;
    const d = 3;
    const x0 = at[0] - w / 2;
    const y0 = at[1] - d / 2;
    const pts: Vec2[] = [[x0, y0], [x0 + w, y0], [x0 + w, y0 + d], [x0, y0 + d]];
    const names = ['North', 'East', 'South', 'West'];
    const ids = [api.add({ type: 'arch.slab', points: pts, name: 'Floor' }).id];
    pts.forEach((p, i) => ids.push(api.add({ type: 'arch.wall', points: [p, pts[(i + 1) % 4]!], name: `${names[i]} wall` }).id));
    return ids;
  },
};

const studio: TemplateDef = {
  id: 'arch.studio',
  label: 'Studio 6 x 4 m',
  pack: 'arch',
  category: 'Templates',
  icon: '<path d="M3 5h18v14H3z"/><path d="M8 19v-4h4M15 5h3"/>',
  size: [6, 4],
  create(api, at) {
    const w = 6;
    const d = 4;
    const x0 = at[0] - w / 2;
    const y0 = at[1] - d / 2;
    const pts: Vec2[] = [[x0, y0], [x0 + w, y0], [x0 + w, y0 + d], [x0, y0 + d]];
    const names = ['North', 'East', 'South', 'West'];
    const ids = [api.add({ type: 'arch.slab', points: pts, name: 'Floor' }).id];
    const walls = pts.map((p, i) => api.add({ type: 'arch.wall', points: [p, pts[(i + 1) % 4]!], name: `${names[i]} wall` }));
    ids.push(...walls.map((x) => x.id));
    ids.push(api.add({ type: 'arch.door', parentId: walls[2]!.id, params: { offset: 1.2 }, name: 'Front door' }).id);
    ids.push(api.add({ type: 'arch.window', parentId: walls[0]!.id, params: { offset: 3 }, name: 'North window' }).id);
    ids.push(api.add({ type: 'arch.window', parentId: walls[1]!.id, params: { offset: 2, width: 1.5 }, name: 'East window' }).id);
    return ids;
  },
};


/** Four outer walls round a rectangle, named by compass side. Returns them north, east, south, west. */
export function outerWalls(api: TemplateApi, level: string, x0: number, y0: number, w: number, d: number, params?: Record<string, number>): Entity[] {
  const pts: Vec2[] = [[x0, y0], [x0 + w, y0], [x0 + w, y0 + d], [x0, y0 + d]];
  const names = ['North', 'East', 'South', 'West'];
  return pts.map((p, i) => api.add({ type: 'arch.wall', level, points: [p, pts[(i + 1) % 4]!], name: `${names[i]} wall`, ...(params ? { params } : {}) }));
}

/** A window or door on a wall, `x` metres from the wall's start. */
export function opening(api: TemplateApi, wall: Entity, type: 'arch.door' | 'arch.window', offset: number, name: string, width?: number): Entity {
  return api.add({ type, parentId: wall.id, name, params: { offset, ...(width ? { width } : {}) } });
}

/** A roof that fits the walls it is given, standing on the level. */
function roofOn(api: TemplateApi, level: string, walls: Entity[], at: Vec2, type: string, name: string): Entity {
  const fit = roofFit({ at, entities: walls, levelHeight: 3 });
  return api.add({ type, level, name, ...(fit ?? {}) });
}

const house1: TemplateDef = {
  id: 'arch.house1',
  label: 'House with roof 10 x 7 m',
  pack: 'arch',
  category: 'Templates',
  icon: 'lucide:house',
  size: [10.4, 7.4],
  create(api, at) {
    const L0 = api.levelAbove(0);
    const [w, d] = [10, 7];
    const x0 = at[0] - w / 2;
    const y0 = at[1] - d / 2;
    const ids: string[] = [api.add({ type: 'arch.slab', level: L0, points: [[x0, y0], [x0 + w, y0], [x0 + w, y0 + d], [x0, y0 + d]], name: 'Floor' }).id];
    const [n, e, s, wst] = outerWalls(api, L0, x0, y0, w, d);
    const part = api.add({ type: 'arch.wall', level: L0, points: [[x0 + 6, y0], [x0 + 6, y0 + d]], name: 'Partition' });
    ids.push(n!.id, e!.id, s!.id, wst!.id, part.id);
    ids.push(opening(api, s!, 'arch.door', 8, 'Front door').id);
    ids.push(opening(api, s!, 'arch.window', 5.2, 'South window', 1.5).id, opening(api, s!, 'arch.window', 2.2, 'Hall window', 1.2).id);
    ids.push(opening(api, n!, 'arch.window', 2.5, 'North window west', 1.5).id, opening(api, n!, 'arch.window', 8, 'North window east', 1.2).id);
    ids.push(opening(api, e!, 'arch.window', 3.5, 'East window', 1.2).id, opening(api, wst!, 'arch.window', 3.5, 'West window', 1.5).id);
    ids.push(opening(api, part, 'arch.door', 3.5, 'Room door').id);
    ids.push(roofOn(api, L0, [n!, e!, s!, wst!, part], at, 'arch.roof_gable', 'Roof').id);
    return ids;
  },
};

const house2: TemplateDef = {
  id: 'arch.house2',
  label: 'Two-storey house 10 x 7 m',
  pack: 'arch',
  category: 'Templates',
  icon: 'lucide:building',
  size: [10.4, 7.4],
  create(api, at) {
    const L0 = api.levelAbove(0);
    const L1 = api.levelAbove(1);
    const [w, d] = [10, 7];
    const x0 = at[0] - w / 2;
    const y0 = at[1] - d / 2;
    const rect: Vec2[] = [[x0, y0], [x0 + w, y0], [x0 + w, y0 + d], [x0, y0 + d]];
    const ids: string[] = [];

    // Ground floor: living space on the left, a stair hall on the right.
    ids.push(api.add({ type: 'arch.slab', level: L0, points: rect, name: 'Ground floor slab' }).id);
    const [n, e, s, wst] = outerWalls(api, L0, x0, y0, w, d);
    const part = api.add({ type: 'arch.wall', level: L0, points: [[x0 + 6, y0], [x0 + 6, y0 + d]], name: 'Hall partition' });
    ids.push(n!.id, e!.id, s!.id, wst!.id, part.id);
    ids.push(opening(api, s!, 'arch.door', 8, 'Front door').id);
    ids.push(opening(api, s!, 'arch.window', 5.4, 'Living window', 1.8).id, opening(api, s!, 'arch.window', 2.3, 'Hall window', 1.2).id);
    ids.push(opening(api, n!, 'arch.window', 2.5, 'Kitchen window', 1.5).id, opening(api, n!, 'arch.window', 8, 'Hall window north', 1.2).id);
    ids.push(opening(api, wst!, 'arch.window', 3.5, 'West window', 1.5).id, opening(api, part, 'arch.door', 3.5, 'Hall door').id);
    // The stair climbs from the north end of the hall to the south, along the east wall.
    ids.push(api.add({ type: 'arch.stairs', level: L0, x: x0 + 9.3, y: y0 + 3.4, rotation: 90, params: { width: 1, ...(stairFit({ at, entities: [], levelHeight: 3 })?.params ?? {}) }, name: 'Stairs' }).id);

    // First floor: the same footprint, with an opening in the slab where the stair arrives.
    const gap: Vec2[] = [[x0, y0], [x0 + w, y0], [x0 + w, y0 + 1], [x0 + 8.6, y0 + 1], [x0 + 8.6, y0 + 5.8], [x0 + w, y0 + 5.8], [x0 + w, y0 + d], [x0, y0 + d]];
    ids.push(api.add({ type: 'arch.slab', level: L1, points: gap, name: 'First floor slab' }).id);
    const up = outerWalls(api, L1, x0, y0, w, d);
    const upPart = api.add({ type: 'arch.wall', level: L1, points: [[x0 + 6, y0], [x0 + 6, y0 + d]], name: 'Bedroom partition' });
    ids.push(...up.map((x) => x.id), upPart.id);
    ids.push(opening(api, up[0]!, 'arch.window', 2.5, 'Bedroom window north', 1.5).id, opening(api, up[0]!, 'arch.window', 8, 'Landing window', 1.2).id);
    ids.push(opening(api, up[2]!, 'arch.window', 5.4, 'Bedroom window south', 1.5).id, opening(api, up[2]!, 'arch.window', 2.3, 'Bedroom window south 2', 1.2).id);
    ids.push(opening(api, up[3]!, 'arch.window', 3.5, 'Bedroom window west', 1.5).id, opening(api, upPart, 'arch.door', 5.5, 'Bedroom door').id);
    ids.push(roofOn(api, L1, [...up, upPart], at, 'arch.roof_gable', 'Roof').id);
    return ids;
  },
};

export const arch: Pack = {
  id: 'arch',
  label: 'Architecture',
  components: [wall, door, windowDef, slab, stairs, ...roofs, ...ceilings, bed, table, chair, sofa],
  templates: [room, studio, house1, house2],
};
