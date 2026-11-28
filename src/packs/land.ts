import * as THREE from 'three';
import type { ComponentDef, Ctx, Pack, ParamDef, PlanShape, TemplateDef, Vec2 } from '../core/types';
import { add, centroid, dist, mul, polygonArea } from '../core/geom';
import { boxMM, extrudePlan, frameOf, merge, num, planShape, str } from './util';
import { hostInfo, outerWalls } from './arch';
import { basinGeometry } from './leisure';
import {
  P_INK, P_LINE, blade, boxC, circ, cone, cyl, cylX, cylZ, edgeBoxes, hash, inPoly, ln, openFrustum, prismXY, prop, rectPts, rng, sph, tube,
  type PartSpec, type V3,
} from './props';

const size = (key: string, label: string, min: number, max: number, step = 0.01, unit = 'm'): ParamDef => ({ key, label, min, max, step, unit });
const GREEN = 'var(--bc-p-green)';
const GREEN2 = 'var(--bc-p-green-2)';
const EARTH = 'var(--bc-p-earth)';

/* ------------------------------------------------------------------------------------------------ ground */

interface Surface {
  label: string;
  color: string;
  material: 'grass' | 'concrete' | 'soil' | 'floor';
  plan: string;
}

const LAWNS: Record<string, Surface> = {
  lush: { label: 'Lush grass', color: '#68a84c', material: 'grass', plan: GREEN },
  turf: { label: 'Artificial turf', color: '#3f9d4a', material: 'grass', plan: GREEN },
  dry: { label: 'Dry grass', color: '#b9b56c', material: 'grass', plan: EARTH },
  gravel: { label: 'Gravel', color: '#b9b1a2', material: 'concrete', plan: 'var(--bc-p-fill)' },
  sand: { label: 'Sand', color: '#e2d2a4', material: 'floor', plan: EARTH },
  mulch: { label: 'Mulch', color: '#6b4a32', material: 'soil', plan: EARTH },
};

const PAVINGS: Record<string, Surface> = {
  blocks: { label: 'Interlocking blocks', color: '#b9a58f', material: 'concrete', plan: 'var(--bc-p-fill)' },
  concrete: { label: 'Concrete', color: '#b7b4ad', material: 'concrete', plan: 'var(--bc-p-fill)' },
  asphalt: { label: 'Asphalt', color: '#4a4d52', material: 'concrete', plan: 'var(--bc-p-fill-2)' },
  tiles: { label: 'Tiles', color: '#cfc7b8', material: 'floor', plan: 'var(--bc-p-fill)' },
  gravel: { label: 'Gravel', color: '#b5ac9a', material: 'concrete', plan: 'var(--bc-p-fill)' },
};

function surfaceDef(o: { type: string; label: string; icon: string; tags: string[]; table: Record<string, Surface>; first: string; thickness: number; maxThickness: number }): ComponentDef {
  return {
    type: o.type,
    label: o.label,
    pack: 'land',
    category: 'Ground',
    kind: 'polygon',
    layer: 1,
    dropSize: [8, 6],
    icon: o.icon,
    tags: o.tags,
    defaults: { style: o.first, thickness: o.thickness },
    params: [
      { key: 'style', label: 'Surface', type: 'select', options: Object.entries(o.table).map(([value, s]) => ({ value, label: s.label })) },
      { key: 'thickness', label: 'Thickness', min: 0.01, max: o.maxThickness, step: 0.01, unit: 'm' },
    ],
    summary: (e) => `${e.points ? polygonArea(e.points).toFixed(1) : '?'} m2`,
    build({ entity: e }) {
      if (!e.points || e.points.length < 3) return { parts: [] };
      const s = o.table[str(e.params.style, o.first)] ?? o.table[o.first]!;
      const t = num(e.params.thickness, o.thickness);
      return { parts: [{ name: 'Surface', geometry: extrudePlan(planShape(e.points), t), material: s.material, color: s.color }], position: [0, e.z, 0], rotationY: 0 };
    },
    plan({ entity: e }) {
      const pts = e.points;
      if (!pts || pts.length < 3) return [];
      const s = o.table[str(e.params.style, o.first)] ?? o.table[o.first]!;
      return [
        { t: 'poly', closed: true, pts, fill: s.plan, stroke: P_LINE, sw: 1 },
        { t: 'text', p: centroid(pts), text: `${s.label} ${polygonArea(pts).toFixed(0)} m2`, size: 0.24, fill: P_INK },
      ];
    },
  };
}

const lawn = surfaceDef({ type: 'land.lawn', label: 'Lawn / grass', icon: 'lucide:leaf', tags: ['grass', 'yard', 'garden', 'turf', 'green', 'gravel', 'sand', 'mulch'], table: LAWNS, first: 'lush', thickness: 0.06, maxThickness: 0.3 });
const paving = surfaceDef({ type: 'land.paving', label: 'Paving / driveway', icon: 'lucide:layout-grid', tags: ['driveway', 'patio', 'walkway', 'concrete', 'asphalt', 'tiles', 'parking', 'yard', 'interlock'], table: PAVINGS, first: 'blocks', thickness: 0.08, maxThickness: 0.5 });

const PLANTS = ['#e86a92', '#f2c744', '#f4f1ea', '#9b6fd1'];

/** Small plants scattered inside a plan polygon. Deterministic from the id, so a bed does not shuffle on every edit. */
function scatter(pts: Vec2[], id: string, spacing: number, cap = 450): Vec2[] {
  // Widen the spacing on a big bed so that the cap thins the planting evenly instead of leaving one end bare.
  const sp = Math.max(spacing, Math.sqrt(Math.max(1e-6, polygonArea(pts)) / cap) * 1.05);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const r = rng(hash(id));
  const out: Vec2[] = [];
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  for (let x = x0 + sp / 2; x < Math.max(...xs); x += sp) {
    for (let y = y0 + sp / 2; y < Math.max(...ys); y += sp) {
      const q: Vec2 = [x + (r() - 0.5) * sp * 0.7, y + (r() - 0.5) * sp * 0.7];
      if (inPoly(q, pts) && out.length < cap) out.push(q);
    }
  }
  return out;
}

const bed: ComponentDef = {
  type: 'land.bed',
  label: 'Garden bed',
  pack: 'land',
  category: 'Ground',
  kind: 'polygon',
  layer: 1,
  dropSize: [4, 1.5],
  icon: 'lucide:flower-2',
  tags: ['flower bed', 'planting', 'border', 'shrubs', 'garden', 'yard', 'soil'],
  defaults: { planting: 'shrubs', spacing: 0.45, height: 0.35, edging: true },
  params: [
    { key: 'planting', label: 'Planting', type: 'select', options: [{ value: 'shrubs', label: 'Shrubs' }, { value: 'flowers', label: 'Flowers' }, { value: 'both', label: 'Shrubs and flowers' }, { value: 'none', label: 'Bare soil' }] },
    size('spacing', 'Plant spacing', 0.2, 1.5, 0.05),
    size('height', 'Plant height', 0.1, 1.5, 0.05),
    { key: 'edging', label: 'Edging', type: 'bool' },
  ],
  summary: (e) => `${e.points ? polygonArea(e.points).toFixed(1) : '?'} m2, ${str(e.params.planting, 'shrubs')}`,
  build({ entity: e }) {
    if (!e.points || e.points.length < 3) return { parts: [] };
    const pts = e.points;
    const parts: { name: string; geometry: THREE.BufferGeometry; material: 'soil' | 'foliage' | 'plastic' | 'concrete'; color?: string; explode?: [number, number, number] }[] = [{ name: 'Soil', geometry: extrudePlan(planShape(pts), 0.12), material: 'soil' }];
    if (e.params.edging !== false) parts.push({ name: 'Edging', geometry: merge(edgeBoxes(pts, { off: 0, thick: 0.08, y0: 0, y1: 0.2 })), material: 'concrete', color: '#c4bfb4' });
    const mode = str(e.params.planting, 'shrubs');
    if (mode !== 'none') {
      const h = num(e.params.height, 0.35);
      const spots = scatter(pts, e.id, num(e.params.spacing, 0.45));
      const r = rng(hash(e.id) ^ 0x9e3779b9);
      const leaves: THREE.BufferGeometry[] = [];
      const blooms: THREE.BufferGeometry[][] = PLANTS.map(() => []);
      for (const [x, z] of spots) {
        const flower = mode === 'flowers' || (mode === 'both' && r() > 0.5);
        const k = 0.7 + r() * 0.6;
        if (flower) {
          leaves.push(cone(x, 0.1, z, 0.08 * k, h * 0.5 * k, 8));
          blooms[Math.floor(r() * PLANTS.length)]!.push(sph(x, 0.1 + h * 0.55 * k, z, 0.06 * k, 0.05 * k, 0.06 * k, 7, 5));
        } else leaves.push(sph(x, 0.1 + (h * 0.5 * k) / 1.3, z, 0.17 * k, (h * 0.5 * k) / 1.3, 0.17 * k, 8, 6));
      }
      if (leaves.length) parts.push({ name: 'Plants', geometry: merge(leaves), material: 'foliage' });
      blooms.forEach((g, i) => {
        if (g.length) parts.push({ name: `Flowers ${i + 1}`, geometry: merge(g), material: 'plastic', color: PLANTS[i]! });
      });
    }
    return { parts: parts.map((p, i) => ({ ...p, explode: [0, 0.12 * (i + 1), 0] as [number, number, number] })), position: [0, e.z, 0], rotationY: 0 };
  },
  plan({ entity: e }) {
    const pts = e.points;
    if (!pts || pts.length < 3) return [];
    const out: PlanShape[] = [{ t: 'poly', closed: true, pts, fill: EARTH, stroke: P_INK, sw: 1 }];
    if (str(e.params.planting, 'shrubs') !== 'none') for (const [x, y] of scatter(pts, e.id, Math.max(0.5, num(e.params.spacing, 0.45) * 1.4), 120)) out.push(circ(0.13, { cx: x, cy: y, fill: GREEN, stroke: 'none', sw: 0 }));
    return out;
  },
};

const pond: ComponentDef = {
  type: 'land.pond',
  label: 'Pond / water feature',
  pack: 'land',
  category: 'Ground',
  kind: 'polygon',
  layer: 1,
  dropSize: [4, 3],
  icon: 'lucide:droplets',
  tags: ['water', 'fish pond', 'lake', 'koi', 'garden'],
  defaults: { depth: 0.7, freeboard: 0.1, coping: 0.3 },
  params: [size('depth', 'Depth', 0.2, 3, 0.05), size('freeboard', 'Water below rim', 0.02, 0.4, 0.01), size('coping', 'Stone border width', 0, 1, 0.05)],
  hole: (ctx) => (ctx.entity.points && ctx.entity.points.length >= 3 ? ctx.entity.points : null),
  build({ entity: e }) {
    if (!e.points || e.points.length < 3) return { parts: [] };
    const g = basinGeometry(e.points, num(e.params.depth, 0.7), num(e.params.freeboard, 0.1), num(e.params.coping, 0.3));
    const parts: { name: string; geometry: THREE.BufferGeometry; material: 'soil' | 'concrete' | 'water'; color?: string; noEdges?: boolean; explode?: [number, number, number] }[] = [
      { name: 'Bed', geometry: g.floor, material: 'soil', color: '#4b3d32', explode: [0, -0.3, 0] },
      { name: 'Sides', geometry: g.walls, material: 'concrete', color: '#8d8a80' },
      { name: 'Water', geometry: g.water, material: 'water', color: '#4a9aa8', noEdges: true, explode: [0, 0.2, 0] },
    ];
    if (g.coping) parts.push({ name: 'Stone border', geometry: g.coping, material: 'concrete', color: '#a39f94', explode: [0, 0.4, 0] });
    return { parts, position: [0, e.z, 0], rotationY: 0 };
  },
  plan({ entity: e }) {
    const pts = e.points;
    if (!pts || pts.length < 3) return [];
    return [{ t: 'poly', closed: true, pts, fill: 'var(--bc-p-water)', stroke: P_INK, sw: 1.4 }];
  },
};

/* ------------------------------------------------------------------------------------------------ lines: paths, fences, hedges */

const path: ComponentDef = {
  type: 'land.path',
  label: 'Footpath',
  pack: 'land',
  category: 'Ground',
  kind: 'linear',
  layer: 1,
  chain: true,
  dropLength: 5,
  icon: 'lucide:footprints',
  tags: ['walkway', 'pavement', 'sidewalk', 'trail', 'garden path'],
  defaults: { width: 1.2, thickness: 0.08, style: 'blocks' },
  params: [size('width', 'Width', 0.4, 6, 0.05), size('thickness', 'Thickness', 0.02, 0.3, 0.01), { key: 'style', label: 'Surface', type: 'select', options: Object.entries(PAVINGS).map(([value, s]) => ({ value, label: s.label })) }],
  summary: (e) => `${e.points ? dist(e.points[0]!, e.points[1]!).toFixed(1) : '?'} m x ${num(e.params.width, 1.2)} m`,
  build({ entity: e }) {
    const f = frameOf(e.points);
    if (!f) return { parts: [] };
    const w = num(e.params.width, 1.2);
    const t = num(e.params.thickness, 0.08);
    const s = PAVINGS[str(e.params.style, 'blocks')] ?? PAVINGS.blocks!;
    return { parts: [{ name: 'Path', geometry: boxMM(0, 0, -w / 2, f.L, t, w / 2), material: s.material, color: s.color }], position: [f.a[0], e.z, f.a[1]], rotationY: -f.angle };
  },
  plan({ entity: e }) {
    const f = frameOf(e.points);
    if (!f) return [];
    const w = num(e.params.width, 1.2) / 2;
    const P = (x: number, s: number): Vec2 => add(add(f.a, mul(f.dir, x)), mul(f.nrm, s));
    return [{ t: 'poly', closed: true, pts: [P(0, -w), P(f.L, -w), P(f.L, w), P(0, w)], fill: 'var(--bc-p-fill)', stroke: P_LINE, sw: 1 }];
  },
};

const FENCES: Record<string, string> = { panel: 'Wooden panels', picket: 'Picket', chainlink: 'Chain-link', railing: 'Metal railing', rail: 'Post and rail' };

const fence: ComponentDef = {
  type: 'land.fence',
  label: 'Fence',
  pack: 'land',
  category: 'Fences and gates',
  kind: 'linear',
  layer: 4,
  chain: true,
  dropLength: 6,
  icon: 'lucide:fence',
  tags: ['boundary', 'railing', 'barrier', 'chain link', 'picket', 'perimeter', 'compound'],
  defaults: { style: 'panel', height: 1.8, spacing: 2.4 },
  params: [
    { key: 'style', label: 'Style', type: 'select', options: Object.entries(FENCES).map(([value, label]) => ({ value, label })) },
    size('height', 'Height', 0.4, 3.5, 0.05),
    size('spacing', 'Post spacing', 1, 4, 0.1),
  ],
  summary: (e) => `${e.points ? dist(e.points[0]!, e.points[1]!).toFixed(1) : '?'} m, ${FENCES[str(e.params.style, 'panel')]?.toLowerCase() ?? 'fence'}`,
  build({ entity: e }) {
    const f = frameOf(e.points);
    if (!f) return { parts: [] };
    const style = str(e.params.style, 'panel');
    const H = num(e.params.height, 1.8);
    const n = Math.max(1, Math.round(f.L / num(e.params.spacing, 2.4)));
    const step = f.L / n;
    const posts: THREE.BufferGeometry[] = [];
    for (let i = 0; i <= n; i++) posts.push(style === 'chainlink' || style === 'railing' ? cyl(i * step, 0, 0, 0.03, H + 0.05, 10) : boxMM(i * step - 0.05, 0, -0.05, i * step + 0.05, H + 0.05, 0.05));
    const out: PartSpec[] = [{ name: 'Posts', material: style === 'chainlink' || style === 'railing' ? 'darksteel' : 'wood', g: posts }];
    if (style === 'panel') out.push({ name: 'Boards', material: 'wood', color: '#a9794a', g: boxMM(0, 0.08, -0.015, f.L, H - 0.05, 0.015) }, { name: 'Rails', material: 'wood', g: [boxMM(0, H - 0.06, -0.04, f.L, H, 0.04), boxMM(0, 0.02, -0.04, f.L, 0.08, 0.04)] });
    else if (style === 'picket') {
      const pick: THREE.BufferGeometry[] = [];
      const pitch = 0.12;
      for (let x = 0.06; x < f.L - 0.04 && pick.length < 800; x += pitch) pick.push(boxMM(x - 0.035, 0.05, -0.012, x + 0.035, H - 0.05, 0.012));
      out.push({ name: 'Pickets', material: 'wood', color: '#f1ece0', g: pick }, { name: 'Rails', material: 'wood', color: '#f1ece0', g: [boxMM(0, H * 0.25, 0.012, f.L, H * 0.25 + 0.06, 0.04), boxMM(0, H * 0.7, 0.012, f.L, H * 0.7 + 0.06, 0.04)] });
    } else if (style === 'chainlink') out.push({ name: 'Mesh', material: 'steel', opacity: 0.28, noEdges: true, g: boxMM(0, 0.05, -0.005, f.L, H, 0.005) }, { name: 'Top rail', material: 'darksteel', g: cylX(f.L / 2, H + 0.03, 0, 0.018, f.L, 8) });
    else if (style === 'railing') {
      const bars: THREE.BufferGeometry[] = [];
      for (let x = 0.1; x < f.L - 0.05 && bars.length < 700; x += 0.13) bars.push(cyl(x, 0.05, 0, 0.011, H - 0.1, 6));
      out.push({ name: 'Bars', material: 'darksteel', g: bars }, { name: 'Rails', material: 'darksteel', g: [cylX(f.L / 2, H, 0, 0.02, f.L, 8), cylX(f.L / 2, 0.1, 0, 0.02, f.L, 8)] });
    } else out.push({ name: 'Rails', material: 'wood', g: [boxMM(0, H * 0.32, -0.02, f.L, H * 0.32 + 0.1, 0.02), boxMM(0, H * 0.75, -0.02, f.L, H * 0.75 + 0.1, 0.02)] });
    return { parts: out.map((p, i) => ({ name: p.name, material: p.material, geometry: Array.isArray(p.g) ? merge(p.g) : p.g, ...(p.color ? { color: p.color } : {}), ...(p.opacity !== undefined ? { opacity: p.opacity } : {}), ...(p.noEdges ? { noEdges: true } : {}), explode: [0, 0.1 * (i + 1), 0] as [number, number, number] })), position: [f.a[0], e.z, f.a[1]], rotationY: -f.angle };
  },
  plan({ entity: e }) {
    const f = frameOf(e.points);
    if (!f) return [];
    const n = Math.max(1, Math.round(f.L / num(e.params.spacing, 2.4)));
    const out: PlanShape[] = [{ t: 'line', a: f.a, b: f.b, stroke: P_INK, sw: 1.6, dash: '1 3' }];
    for (let i = 0; i <= n; i++) {
      const c = add(f.a, mul(f.dir, (i * f.L) / n));
      out.push({ t: 'poly', closed: true, pts: rectPts(0.12, 0.12, c[0], c[1]), fill: P_INK, stroke: P_INK, sw: 0.6 });
    }
    return out;
  },
};

const hedge: ComponentDef = {
  type: 'land.hedge',
  label: 'Hedge',
  pack: 'land',
  category: 'Fences and gates',
  kind: 'linear',
  layer: 4,
  chain: true,
  dropLength: 5,
  icon: 'lucide:trees',
  tags: ['bush row', 'privacy hedge', 'boundary', 'shrub', 'garden'],
  defaults: { width: 0.7, height: 1.4 },
  params: [size('width', 'Thickness', 0.3, 2.5, 0.05), size('height', 'Height', 0.4, 4, 0.05)],
  summary: (e) => `${e.points ? dist(e.points[0]!, e.points[1]!).toFixed(1) : '?'} m x ${num(e.params.height, 1.4)} m high`,
  build({ entity: e }) {
    const f = frameOf(e.points);
    if (!f) return { parts: [] };
    const w = num(e.params.width, 0.7);
    const h = num(e.params.height, 1.4);
    const r = rng(hash(e.id));
    const blobs: THREE.BufferGeometry[] = [boxMM(0, 0.05, -w * 0.45, f.L, Math.max(0.2, h - w * 0.5), w * 0.45)];
    const step = Math.max(0.3, w * 0.6);
    for (let x = 0; x <= f.L + 1e-6 && blobs.length < 600; x += step) blobs.push(sph(Math.min(x, f.L), h - w * 0.42 + (r() - 0.5) * 0.06, 0, w * 0.6, w * 0.5, w * 0.58, 10, 7));
    return { parts: [{ name: 'Foliage', geometry: merge(blobs), material: 'foliage', color: '#3f7f35' }], position: [f.a[0], e.z, f.a[1]], rotationY: -f.angle };
  },
  plan({ entity: e }) {
    const f = frameOf(e.points);
    if (!f) return [];
    const w = num(e.params.width, 0.7) / 2;
    const P = (x: number, s: number): Vec2 => add(add(f.a, mul(f.dir, x)), mul(f.nrm, s));
    return [{ t: 'poly', closed: true, pts: [P(0, -w), P(f.L, -w), P(f.L, w), P(0, w)], fill: GREEN2, stroke: GREEN, sw: 1 }];
  },
};

const GATES: Record<string, string> = { double: 'Double swing gate', sliding: 'Sliding gate', single: 'Single (pedestrian) gate' };

const gate: ComponentDef = {
  type: 'land.gate',
  label: 'Gate',
  pack: 'land',
  category: 'Fences and gates',
  kind: 'hosted',
  layer: 4,
  icon: 'lucide:signpost',
  tags: ['entrance', 'driveway gate', 'compound gate', 'sliding gate', 'swing gate', 'door', 'access'],
  defaults: { style: 'double', width: 3.6, height: 2, offset: 3 },
  params: [
    { key: 'style', label: 'Type', type: 'select', options: Object.entries(GATES).map(([value, label]) => ({ value, label })) },
    size('width', 'Opening width', 0.8, 8, 0.05),
    size('height', 'Height', 1.2, 3.5, 0.05),
    { key: 'offset', label: 'Position on wall', min: 0, max: 80, step: 0.05, unit: 'm' },
  ],
  build(ctx: Ctx) {
    const o = hostInfo(ctx);
    if (!o) return { parts: [] };
    const { w, t, f, c, host } = o;
    const e = ctx.entity;
    const h = num(e.params.height, 2);
    const style = str(e.params.style, 'double');
    const bars = (x0: number, x1: number, z: number): THREE.BufferGeometry[] => {
      const out: THREE.BufferGeometry[] = [];
      for (let x = x0 + 0.1; x < x1 - 0.05 && out.length < 120; x += 0.14) out.push(boxMM(x - 0.012, 0.15, z - 0.012, x + 0.012, h - 0.1, z + 0.012));
      return out;
    };
    const leaf = (x0: number, x1: number, z: number): THREE.BufferGeometry[] => [boxMM(x0, 0.1, z - 0.025, x1, 0.18, z + 0.025), boxMM(x0, h - 0.18, z - 0.025, x1, h - 0.08, z + 0.025), boxMM(x0, 0.1, z - 0.025, x0 + 0.05, h - 0.08, z + 0.025), boxMM(x1 - 0.05, 0.1, z - 0.025, x1, h - 0.08, z + 0.025), ...bars(x0, x1, z)];
    const gap = 0.02;
    let leaves: THREE.BufferGeometry[];
    if (style === 'single') leaves = leaf(-w / 2 + gap, w / 2 - gap, 0);
    else if (style === 'sliding') leaves = [...leaf(-w / 2 + gap, w / 2 - gap, t / 2 + 0.06), boxMM(-w / 2, 0, t / 2 + 0.04, w * 1.4, 0.06, t / 2 + 0.08)];
    else leaves = [...leaf(-w / 2 + gap, -gap, 0), ...leaf(gap, w / 2 - gap, 0)];
    const pillar = (x: number) => boxMM(x - 0.2, 0, -(t + 0.1) / 2, x + 0.2, h + 0.35, (t + 0.1) / 2);
    return {
      parts: [
        { name: 'Pillars', geometry: merge([pillar(-w / 2 - 0.2), pillar(w / 2 + 0.2)]), material: 'concrete', color: '#cfc9bd', explode: [0, 0.2, 0] as [number, number, number] },
        { name: 'Pillar caps', geometry: merge([boxMM(-w / 2 - 0.45, h + 0.35, -(t + 0.2) / 2, -w / 2 + 0.05, h + 0.42, (t + 0.2) / 2), boxMM(w / 2 - 0.05, h + 0.35, -(t + 0.2) / 2, w / 2 + 0.45, h + 0.42, (t + 0.2) / 2)]), material: 'concrete', color: '#bdb6a8' },
        { name: 'Gate leaves', geometry: merge(leaves), material: 'darksteel', explode: [0, 0, 0.9] as [number, number, number] },
      ],
      position: [c[0], host.z, c[1]],
      rotationY: -f.angle,
    };
  },
  plan(ctx: Ctx) {
    const o = hostInfo(ctx);
    if (!o) return [];
    const { f, w, t, c } = o;
    const style = str(ctx.entity.params.style, 'double');
    const P = (x: number, s: number): Vec2 => add(add(c, mul(f.dir, x)), mul(f.nrm, s));
    const d = (t + 0.1) / 2;
    const pillar = (x0: number, x1: number): PlanShape => ({ t: 'poly', closed: true, pts: [P(x0, -d), P(x1, -d), P(x1, d), P(x0, d)], fill: 'var(--bc-p-fill)', stroke: P_INK, sw: 1 });
    const out: PlanShape[] = [pillar(-w / 2 - 0.4, -w / 2), pillar(w / 2, w / 2 + 0.4)];
    if (style === 'sliding') {
      out.push(ln(P(-w / 2, t / 2 + 0.06), P(w / 2, t / 2 + 0.06), { stroke: P_INK, sw: 2 }), ln(P(w / 2, t / 2 + 0.06), P(w * 1.4, t / 2 + 0.06), { stroke: P_LINE, sw: 1.2, dash: '4 3' }));
      return out;
    }
    // Swing leaves: the closed leaf lies along the wall, the dashed arc is where its tip travels when it opens.
    const leaves: { hinge: number; toward: number; len: number }[] = style === 'single' ? [{ hinge: -w / 2, toward: 1, len: w }] : [{ hinge: -w / 2, toward: 1, len: w / 2 }, { hinge: w / 2, toward: -1, len: w / 2 }];
    for (const l of leaves) {
      out.push(ln(P(l.hinge, 0), P(l.hinge + l.toward * l.len, 0), { stroke: P_INK, sw: 1.8 }));
      out.push({ t: 'poly', pts: Array.from({ length: 13 }, (_, i) => { const a = (Math.PI / 2) * (i / 12); return P(l.hinge + l.toward * l.len * Math.cos(a), l.len * Math.sin(a)); }), stroke: P_LINE, sw: 0.9, dash: '3 3' });
    }
    return out;
  },
};

/* ------------------------------------------------------------------------------------------------ trees and plants */

const FOLIAGE = '#4f8f3e';
const FOLIAGE_DARK = '#3b7a31';

function blobCluster(seed: string, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, n: number, spread: number): { light: THREE.BufferGeometry[]; dark: THREE.BufferGeometry[] } {
  const r = rng(hash(seed));
  const light: THREE.BufferGeometry[] = [sph(cx, cy, cz, rx * 0.8, ry * 0.8, rz * 0.8, 14, 10)];
  const dark: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.8;
    const el = (r() - 0.35) * 1.1;
    const k = 0.55 + r() * 0.3;
    const g = sph(cx + Math.cos(a) * Math.cos(el) * rx * spread, cy + Math.sin(el) * ry * spread, cz + Math.sin(a) * Math.cos(el) * rz * spread, rx * k, ry * k, rz * k, 12, 8);
    (el < -0.1 ? dark : light).push(g);
  }
  return { light, dark };
}

const tree = prop({
  type: 'land.tree',
  label: 'Tree',
  pack: 'land',
  category: 'Trees and plants',
  icon: 'lucide:tree-deciduous',
  tags: ['broadleaf', 'shade tree', 'mango', 'neem', 'oak', 'garden', 'yard', 'plant'],
  layer: 7,
  defaults: { height: 6, canopy: 4.5, trunk: 0.3, shape: 'round' },
  params: [
    size('height', 'Height', 1, 25, 0.1),
    size('canopy', 'Canopy width', 0.5, 20, 0.1),
    size('trunk', 'Trunk diameter', 0.05, 1.5, 0.01),
    { key: 'shape', label: 'Shape', type: 'select', options: [{ value: 'round', label: 'Round' }, { value: 'umbrella', label: 'Spreading (umbrella)' }, { value: 'oval', label: 'Tall oval' }] },
  ],
  summary: (p) => `${p.n('height')} m tall, ${p.n('canopy')} m wide`,
  parts(p, e) {
    const H = p.n('height');
    const C = p.n('canopy');
    const T = p.n('trunk');
    const shape = p.s('shape');
    const r = C / 2;
    let blobs: ReturnType<typeof blobCluster>;
    let trunkTop: number;
    const extra: THREE.BufferGeometry[] = [];
    if (shape === 'umbrella') {
      const ry = Math.max(0.4, r * 0.45);
      trunkTop = Math.max(H * 0.45, H - ry * 2);
      blobs = blobCluster(e.id, 0, H - ry, 0, r * 0.7, ry, r * 0.7, 7, 0.9);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        extra.push(tube([0, trunkTop - 0.2, 0], [Math.cos(a) * r * 0.55, H - ry * 1.1, Math.sin(a) * r * 0.55], T * 0.22, 7));
      }
    } else if (shape === 'oval') {
      const ry = Math.min(H * 0.42, r * 1.8);
      trunkTop = Math.max(0.5, H - ry * 2);
      blobs = blobCluster(e.id, 0, H - ry, 0, r * 0.62, ry, r * 0.62, 6, 0.55);
    } else {
      const ry = r * 0.9;
      trunkTop = Math.max(0.5, H - ry * 1.9);
      blobs = blobCluster(e.id, 0, H - ry, 0, r, ry, r, 6, 0.55);
    }
    return [
      { name: 'Trunk', material: 'bark', g: [cyl(0, 0, 0, T / 2, trunkTop + 0.3, 12, T * 0.3), cyl(0, 0, 0, T * 0.62, 0.35, 12, T * 0.5), ...extra] },
      { name: 'Leaves', material: 'foliage', color: FOLIAGE, g: blobs.light },
      { name: 'Leaves (shaded)', material: 'foliage', color: FOLIAGE_DARK, g: blobs.dark.length ? blobs.dark : [sph(0, H - r * 1.7, 0, r * 0.3, r * 0.2, r * 0.3, 8, 6)] },
    ];
  },
  plan(p) {
    const r = p.n('canopy') / 2;
    return [circ(r, { fill: GREEN2, stroke: GREEN, sw: 1.2 }), circ(Math.max(0.06, p.n('trunk') / 2), { fill: 'var(--bc-p-earth)', stroke: P_INK, sw: 1 }), ...[0, 1, 2, 3, 4].map((i): PlanShape => ln([Math.cos((i / 5) * Math.PI * 2) * r * 0.25, Math.sin((i / 5) * Math.PI * 2) * r * 0.25], [Math.cos((i / 5) * Math.PI * 2) * r * 0.8, Math.sin((i / 5) * Math.PI * 2) * r * 0.8], { stroke: GREEN, sw: 0.7 }))];
  },
});

const conifer = prop({
  type: 'land.conifer',
  label: 'Pine / conifer',
  pack: 'land',
  category: 'Trees and plants',
  icon: 'lucide:tree-pine',
  tags: ['pine', 'fir', 'spruce', 'cypress', 'evergreen', 'christmas tree', 'garden'],
  layer: 7,
  defaults: { height: 7, canopy: 3.2, trunk: 0.25 },
  params: [size('height', 'Height', 1, 25, 0.1), size('canopy', 'Width at the base', 0.5, 12, 0.1), size('trunk', 'Trunk diameter', 0.05, 1, 0.01)],
  parts(p) {
    const H = p.n('height');
    const C = p.n('canopy');
    const T = p.n('trunk');
    const layers = Math.max(3, Math.round(H / 1.6));
    const cones: THREE.BufferGeometry[] = [];
    for (let i = 0; i < layers; i++) {
      const t = i / layers;
      const base = H * 0.14 + t * H * 0.78 * (1 - 0.1);
      const rr = (C / 2) * (1 - t * 0.78);
      cones.push(cone(0, base - H * 0.04, 0, rr, (H * 0.86 - base) * 0.55 + 0.5, 20));
    }
    return [{ name: 'Trunk', material: 'bark', g: cyl(0, 0, 0, T / 2, H * 0.3, 10, T * 0.35) }, { name: 'Foliage', material: 'foliage', color: '#2f6b3a', g: cones }];
  },
  plan: (p) => [circ(p.n('canopy') / 2, { fill: GREEN2, stroke: GREEN, sw: 1.2 }), circ(p.n('canopy') * 0.28, { fill: 'none', stroke: GREEN, sw: 0.8 }), circ(0.06, { fill: P_INK, stroke: P_INK })],
});

const palm = prop({
  type: 'land.palm',
  label: 'Palm tree',
  pack: 'land',
  category: 'Trees and plants',
  icon: 'lucide:tree-palm',
  tags: ['coconut', 'date palm', 'oil palm', 'tropical', 'fronds', 'garden', 'resort'],
  layer: 7,
  defaults: { height: 7, canopy: 5, trunk: 0.32, fronds: 12, lean: 0.6 },
  params: [size('height', 'Height', 1.5, 25, 0.1), size('canopy', 'Crown width', 1, 12, 0.1), size('trunk', 'Trunk diameter', 0.1, 1, 0.01), { key: 'fronds', label: 'Fronds', min: 6, max: 24, step: 1 }, size('lean', 'Lean', 0, 2, 0.05)],
  parts(p, e) {
    const H = p.n('height');
    const C = p.n('canopy');
    const T = p.n('trunk');
    const n = Math.round(p.n('fronds'));
    const lean = p.n('lean');
    const r = rng(hash(e.id));
    const trunk: THREE.BufferGeometry[] = [];
    const seg = 9;
    const at = (t: number): V3 => [lean * t * t * (H / 7), H * t, 0];
    for (let i = 0; i < seg; i++) {
      const a = at(i / seg);
      const b = at((i + 1) / seg);
      trunk.push(tube(a, b, (T / 2) * (1 - 0.45 * (i / seg)) + 0.005, 9));
    }
    trunk.push(cyl(0, 0, 0, T * 0.8, 0.25, 10, T * 0.55));
    const top = at(1);
    const fronds: THREE.BufferGeometry[] = [];
    for (let i = 0; i < n; i++) {
      const az = (i / n) * Math.PI * 2 + r() * 0.3;
      const len = (C / 2) * (0.85 + r() * 0.3);
      const pts: V3[] = [];
      const parts = 6;
      for (let k = 0; k <= parts; k++) {
        const t = k / parts;
        const out = len * t;
        const y = Math.sin(t * Math.PI * 0.55) * len * 0.35 - t * t * len * 0.55;
        pts.push([top[0] + Math.cos(az) * out, top[1] + 0.1 + y, top[2] + Math.sin(az) * out]);
      }
      for (let k = 0; k < parts; k++) fronds.push(blade(pts[k]!, pts[k + 1]!, 0.34 * (1 - k / (parts + 1)), 0.012));
    }
    const nuts = [0, 1, 2].map((i) => sph(top[0] + Math.cos(i * 2.1) * 0.22, top[1] - 0.15, top[2] + Math.sin(i * 2.1) * 0.22, 0.12, 0.14, 0.12, 8, 6));
    return [
      { name: 'Trunk', material: 'bark', color: '#8a6b4d', g: trunk },
      { name: 'Fronds', material: 'foliage', color: '#3f8a3a', g: fronds },
      { name: 'Coconuts', material: 'bark', color: '#5a3d22', g: nuts },
    ];
  },
  plan: (p) => [circ(p.n('canopy') / 2, { fill: GREEN2, stroke: GREEN, sw: 1, dash: '4 3' }), ...Array.from({ length: Math.round(p.n('fronds')) }, (_, i): PlanShape => ln([0, 0], [Math.cos((i / Math.round(p.n('fronds'))) * Math.PI * 2) * (p.n('canopy') / 2), Math.sin((i / Math.round(p.n('fronds'))) * Math.PI * 2) * (p.n('canopy') / 2)], { stroke: GREEN, sw: 1.2 })), circ(0.1, { fill: P_INK, stroke: P_INK })],
});

const shrub = prop({
  type: 'land.shrub',
  label: 'Shrub / bush',
  pack: 'land',
  category: 'Trees and plants',
  icon: 'lucide:sprout',
  tags: ['bush', 'hibiscus', 'ixora', 'hedge plant', 'garden', 'plant', 'ornamental'],
  layer: 6,
  defaults: { height: 0.9, width: 1.1, flowers: false },
  params: [size('height', 'Height', 0.2, 3, 0.05), size('width', 'Width', 0.3, 3, 0.05), { key: 'flowers', label: 'Flowers', type: 'bool' }],
  parts(p, e) {
    const h = p.n('height');
    const w = p.n('width');
    const b = blobCluster(e.id, 0, h * 0.5, 0, w / 2, h * 0.5, w / 2, 5, 0.5);
    const out: PartSpec[] = [{ name: 'Leaves', material: 'foliage', color: FOLIAGE, g: [...b.light, ...b.dark] }];
    if (p.b('flowers')) {
      const r = rng(hash(e.id) + 7);
      out.push({ name: 'Flowers', material: 'plastic', color: '#e8527c', g: Array.from({ length: 14 }, () => { const a = r() * Math.PI * 2; const el = r() * 1.2; return sph(Math.cos(a) * Math.cos(el) * w * 0.45, h * 0.5 + Math.sin(el) * h * 0.45, Math.sin(a) * Math.cos(el) * w * 0.45, 0.06, 0.05, 0.06, 6, 5); }) });
    }
    return out;
  },
  plan: (p) => [circ(p.n('width') / 2, { fill: GREEN, stroke: GREEN2, sw: 1 }), ...(p.b('flowers') ? [circ(p.n('width') * 0.12, { fill: '#e8527c', stroke: 'none', sw: 0 })] : [])],
});

const POTTED: Record<string, string> = { fiddle: 'Fiddle-leaf fig', snake: 'Snake plant', areca: 'Areca palm', succulent: 'Succulent', flowers: 'Flowering plant' };

const potted = prop({
  type: 'land.potted',
  label: 'Potted plant',
  pack: 'land',
  category: 'Trees and plants',
  icon: 'lucide:flower',
  tags: ['indoor plant', 'houseplant', 'pot', 'plant', 'fern', 'decor', 'greenery'],
  layer: 6,
  defaults: { plant: 'fiddle', height: 1.2, pot: 0.35 },
  params: [
    { key: 'plant', label: 'Plant', type: 'select', options: Object.entries(POTTED).map(([value, label]) => ({ value, label })) },
    size('height', 'Total height', 0.2, 3, 0.05),
    size('pot', 'Pot diameter', 0.1, 1, 0.01),
  ],
  parts(p, e) {
    const H = p.n('height');
    const D = p.n('pot');
    const potH = Math.min(0.45, D * 1.05);
    const r = rng(hash(e.id));
    const kind = p.s('plant');
    const leaves: THREE.BufferGeometry[] = [];
    const extra: PartSpec[] = [];
    const top = potH;
    const ph = H - potH;
    if (kind === 'snake') {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + r();
        const rr = (D / 2) * 0.5 * r();
        const hh = ph * (0.55 + r() * 0.45);
        leaves.push(blade([Math.cos(a) * rr, top, Math.sin(a) * rr], [Math.cos(a) * (rr + 0.04), top + hh, Math.sin(a) * (rr + 0.04)], 0.06, 0.012));
      }
    } else if (kind === 'areca') {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + r() * 0.4;
        const len = ph * (0.7 + r() * 0.4);
        let prev: V3 = [0, top, 0];
        for (let k = 1; k <= 5; k++) {
          const t = k / 5;
          const next: V3 = [Math.cos(a) * len * t * 0.55, top + len * Math.sin(t * 1.2) * 0.9, Math.sin(a) * len * t * 0.55];
          leaves.push(blade(prev, next, 0.09 * (1 - t * 0.5), 0.01));
          prev = next;
        }
      }
    } else if (kind === 'succulent') {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const ring2 = i % 2 ? 0.5 : 1;
        leaves.push(blade([0, top + 0.03, 0], [Math.cos(a) * (D / 2) * 0.9 * ring2, top + ph * 0.25 + ring2 * 0.03, Math.sin(a) * (D / 2) * 0.9 * ring2], 0.07, 0.025));
      }
    } else if (kind === 'flowers') {
      const b = blobCluster(e.id, 0, top + ph * 0.45, 0, D * 0.7, ph * 0.45, D * 0.7, 4, 0.5);
      leaves.push(...b.light, ...b.dark);
      extra.push({ name: 'Flowers', material: 'plastic', color: '#e8527c', g: Array.from({ length: 12 }, () => { const a = r() * Math.PI * 2; const el = r() * 1.2; return sph(Math.cos(a) * Math.cos(el) * D * 0.65, top + ph * 0.45 + Math.sin(el) * ph * 0.4, Math.sin(a) * Math.cos(el) * D * 0.65, 0.05, 0.045, 0.05, 6, 5); }) });
    } else {
      extra.push({ name: 'Stem', material: 'bark', g: tube([0, top, 0], [0.02, top + ph * 0.85, 0], 0.015, 7) });
      for (let i = 0; i < 12; i++) {
        const t = 0.35 + (i / 12) * 0.62;
        const a = i * 2.4;
        const sz = 0.16 + 0.08 * (1 - t);
        leaves.push(sph(Math.cos(a) * 0.14, top + ph * t, Math.sin(a) * 0.14, sz * 0.8, 0.012, sz, 10, 6));
      }
    }
    return [
      { name: 'Pot', material: 'ceramic', color: '#b5654a', g: cyl(0, 0, 0, D / 2 * 0.72, potH, 24, D / 2) },
      { name: 'Soil', material: 'soil', g: cyl(0, potH - 0.03, 0, D / 2 * 0.95, 0.04, 20) },
      { name: 'Leaves', material: 'foliage', color: kind === 'succulent' ? '#7aa66b' : kind === 'snake' ? '#3a6b3a' : FOLIAGE, g: leaves },
      ...extra,
    ];
  },
  plan: (p) => [circ(p.n('pot') / 2, { fill: 'var(--bc-p-warm)', stroke: P_INK, sw: 1 }), ...Array.from({ length: 6 }, (_, i): PlanShape => ln([0, 0], [Math.cos((i / 6) * Math.PI * 2) * (p.n('pot') / 2) * 1.5, Math.sin((i / 6) * Math.PI * 2) * (p.n('pot') / 2) * 1.5], { stroke: GREEN, sw: 1.4 }))],
});

const planter = prop({
  type: 'land.planter',
  label: 'Planter box',
  pack: 'land',
  category: 'Trees and plants',
  icon: 'lucide:flower-2',
  tags: ['flower box', 'raised bed', 'trough', 'garden', 'plants'],
  layer: 6,
  defaults: { width: 1.4, depth: 0.45, height: 0.45, shrubs: 4 },
  params: [size('width', 'Length', 0.4, 6), size('depth', 'Width', 0.25, 1.5), size('height', 'Height', 0.2, 1), { key: 'shrubs', label: 'Plants', min: 0, max: 12, step: 1 }],
  parts(p, e) {
    const w = p.n('width');
    const d = p.n('depth');
    const h = p.n('height');
    const n = Math.round(p.n('shrubs'));
    const t = 0.04;
    const r = rng(hash(e.id));
    const plants = Array.from({ length: n }, (_, i) => {
      const k = 0.8 + r() * 0.5;
      return sph(-w / 2 + ((i + 0.5) * w) / Math.max(1, n), h + 0.12 * k, (r() - 0.5) * d * 0.2, Math.min(0.2, w / n / 2.2) * k, 0.18 * k, Math.min(0.2, d * 0.45) * k, 10, 8);
    });
    return [
      { name: 'Box', material: 'wood', g: [boxMM(-w / 2, 0, -d / 2, w / 2, h, -d / 2 + t), boxMM(-w / 2, 0, d / 2 - t, w / 2, h, d / 2), boxMM(-w / 2, 0, -d / 2 + t, -w / 2 + t, h, d / 2 - t), boxMM(w / 2 - t, 0, -d / 2 + t, w / 2, h, d / 2 - t), boxMM(-w / 2 + t, 0, -d / 2 + t, w / 2 - t, 0.03, d / 2 - t)] },
      { name: 'Soil', material: 'soil', g: boxMM(-w / 2 + t, 0.03, -d / 2 + t, w / 2 - t, h - 0.05, d / 2 - t) },
      { name: 'Plants', material: 'foliage', g: plants },
    ];
  },
  plan: (p) => [{ t: 'poly', closed: true, pts: rectPts(p.n('width'), p.n('depth')), fill: 'var(--bc-p-warm)', stroke: P_INK, sw: 1 }, ...Array.from({ length: Math.round(p.n('shrubs')) }, (_, i): PlanShape => circ(Math.min(0.16, p.n('depth') * 0.35), { cx: -p.n('width') / 2 + ((i + 0.5) * p.n('width')) / Math.max(1, Math.round(p.n('shrubs'))), fill: GREEN, stroke: 'none', sw: 0 }))],
});

/* ------------------------------------------------------------------------------------------------ outdoor furniture and extras */

const bench = prop({
  type: 'land.bench',
  label: 'Garden bench',
  pack: 'land',
  category: 'Outdoor',
  icon: 'lucide:armchair',
  tags: ['seat', 'park bench', 'outdoor furniture', 'garden'],
  layer: 6,
  defaults: { width: 1.5, depth: 0.5, height: 0.85 },
  params: [size('width', 'Length', 0.8, 3), size('depth', 'Depth', 0.4, 0.8), size('height', 'Height', 0.6, 1.1)],
  parts(p) {
    const w = p.n('width');
    const d = p.n('depth');
    const h = p.n('height');
    const slat = (y0: number, y1: number, z0: number, z1: number) => boxMM(-w / 2, y0, z0, w / 2, y1, z1);
    return [
      { name: 'Seat slats', material: 'wood', g: [0, 1, 2, 3].map((i) => slat(0.43, 0.46, -d / 2 + 0.07 + i * ((d - 0.1) / 4), -d / 2 + 0.07 + i * ((d - 0.1) / 4) + (d - 0.1) / 4 - 0.015)) },
      { name: 'Back slats', material: 'wood', g: [0, 1, 2].map((i) => boxC(0, 0.62 + i * 0.1, -d / 2 + 0.03, w, 0.07, 0.025, 0, -0.18)).concat(h > 0.8 ? [boxC(0, h - 0.04, -d / 2 + 0.01, w, 0.05, 0.025, 0, -0.18)] : []) },
      { name: 'Frame', material: 'darksteel', g: [-1, 1].flatMap((s) => [boxMM(s * (w / 2 - 0.06) - 0.025, 0, -d / 2 + 0.03, s * (w / 2 - 0.06) + 0.025, 0.43, -d / 2 + 0.08), boxMM(s * (w / 2 - 0.06) - 0.025, 0, d / 2 - 0.08, s * (w / 2 - 0.06) + 0.025, 0.43, d / 2 - 0.03), boxMM(s * (w / 2 - 0.06) - 0.025, 0.28, -d / 2, s * (w / 2 - 0.06) + 0.025, 0.31, d / 2), boxMM(s * (w / 2 - 0.06) - 0.025, 0.43, -d / 2 + 0.03, s * (w / 2 - 0.06) + 0.025, 0.65, -d / 2 + 0.08)]) },
    ];
  },
  plan: (p) => [{ t: 'poly', closed: true, pts: rectPts(p.n('width'), p.n('depth')), fill: 'var(--bc-p-warm)', stroke: P_INK, sw: 1 }, ln([-p.n('width') / 2, -p.n('depth') / 2 + 0.06], [p.n('width') / 2, -p.n('depth') / 2 + 0.06], { stroke: P_INK, sw: 2 })],
});

const patio = prop({
  type: 'land.patio',
  label: 'Patio table set',
  pack: 'land',
  category: 'Outdoor',
  icon: 'lucide:umbrella',
  tags: ['outdoor dining', 'garden table', 'chairs', 'terrace', 'veranda'],
  layer: 6,
  defaults: { table: 1.2, chairs: 4, umbrella: true, height: 0.75 },
  params: [size('table', 'Table diameter', 0.6, 2.4, 0.05), { key: 'chairs', label: 'Chairs', min: 1, max: 8, step: 1 }, { key: 'umbrella', label: 'Parasol', type: 'bool' }],
  parts(p) {
    const R = p.n('table') / 2;
    const n = Math.round(p.n('chairs'));
    const h = p.n('height');
    const chairs: THREE.BufferGeometry[] = [];
    const backs: THREE.BufferGeometry[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const cx = Math.cos(a) * (R + 0.3);
      const cz = Math.sin(a) * (R + 0.3);
      const seat = boxC(0, 0.44, 0, 0.42, 0.04, 0.42);
      const back = boxC(0, 0.7, -0.2, 0.42, 0.4, 0.03);
      const legs = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => boxC(sx! * 0.18, 0.21, sz! * 0.18, 0.03, 0.42, 0.03));
      const g = [seat, ...legs];
      for (const q of g) {
        q.rotateY(-a - Math.PI / 2);
        q.translate(cx, 0, cz);
      }
      back.rotateY(-a - Math.PI / 2);
      back.translate(cx, 0, cz);
      chairs.push(...g);
      backs.push(back);
    }
    const out: PartSpec[] = [
      { name: 'Table top', material: 'wood', g: cyl(0, h - 0.04, 0, R, 0.04, 36) },
      { name: 'Table base', material: 'darksteel', g: [cyl(0, 0, 0, 0.035, h - 0.04, 12), cyl(0, 0, 0, 0.3, 0.03, 20)] },
      { name: 'Chairs', material: 'darksteel', g: chairs },
      { name: 'Chair backs', material: 'wood', g: backs },
    ];
    if (p.b('umbrella')) out.push({ name: 'Parasol', material: 'fabric', color: '#f0e9da', g: [cyl(0, h, 0, 0.018, 1.7, 8), openFrustum(0, 2.05, 0, 1.3, 0.04, 0.4, 0.01, 10)] });
    return out;
  },
  plan(p) {
    const R = p.n('table') / 2;
    const n = Math.round(p.n('chairs'));
    return [...Array.from({ length: n }, (_, i): PlanShape => ({ t: 'poly', closed: true, pts: rectPts(0.42, 0.42, Math.cos((i / n) * Math.PI * 2) * (R + 0.3), Math.sin((i / n) * Math.PI * 2) * (R + 0.3)), fill: 'var(--bc-p-warm)', stroke: P_INK, sw: 1 })), circ(R, { fill: 'var(--bc-p-warm)', stroke: P_INK, sw: 1 }), ...(p.b('umbrella') ? [circ(1.3, { fill: 'none', stroke: P_LINE, sw: 0.8, dash: '5 3' })] : [])];
  },
});

/** A half-round lid lying along x: a squashed cylinder sitting on y0. */
function lid(w: number, d: number, y0: number, rise: number): THREE.BufferGeometry {
  const g = cylX(0, 0, 0, d / 2, w, 20);
  g.scale(1, Math.max(0.05, rise) / (d / 2), 1);
  g.translate(0, y0, 0);
  return g;
}

const bbq = prop({
  type: 'land.bbq',
  label: 'BBQ grill',
  pack: 'land',
  category: 'Outdoor',
  icon: 'lucide:flame',
  tags: ['barbecue', 'braai', 'suya', 'grill', 'cookout', 'outdoor kitchen'],
  layer: 6,
  defaults: { width: 0.8, depth: 0.5, height: 1.1 },
  params: [size('width', 'Width', 0.5, 1.5), size('depth', 'Depth', 0.4, 0.9), size('height', 'Height', 0.8, 1.4)],
  parts(p) {
    const w = p.n('width');
    const d = p.n('depth');
    const h = p.n('height');
    return [
      { name: 'Legs', material: 'darksteel', g: [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => boxMM(sx! * (w / 2 - 0.05) - 0.02, 0, sz! * (d / 2 - 0.05) - 0.02, sx! * (w / 2 - 0.05) + 0.02, 0.75, sz! * (d / 2 - 0.05) + 0.02)) },
      { name: 'Body', material: 'darksteel', g: boxMM(-w / 2, 0.75, -d / 2, w / 2, 0.75 + (h - 0.75) * 0.55, d / 2) },
      { name: 'Lid', material: 'darksteel', color: '#2a2d33', g: lid(w, d, 0.75 + (h - 0.75) * 0.55, (h - 0.75) * 0.45) },
      { name: 'Handle', material: 'chrome', g: tube([-w * 0.3, h - 0.02, d / 2 + 0.04], [w * 0.3, h - 0.02, d / 2 + 0.04], 0.012, 8) },
      { name: 'Shelf', material: 'wood', g: boxMM(-w / 2 + 0.05, 0.3, -d / 2 + 0.05, w / 2 - 0.05, 0.33, d / 2 - 0.05) },
    ];
  },
  plan: (p) => [{ t: 'poly', closed: true, pts: rectPts(p.n('width'), p.n('depth')), fill: 'var(--bc-p-fill)', stroke: P_INK, sw: 1.2 }, { t: 'poly', closed: true, pts: rectPts(p.n('width') - 0.1, p.n('depth') - 0.1), stroke: P_LINE, sw: 0.8, dash: '2 2' }],
});

const lampPost = prop({
  type: 'land.lamp_post',
  label: 'Garden / street light',
  pack: 'land',
  category: 'Outdoor',
  icon: 'lucide:lamp',
  tags: ['light pole', 'lamp post', 'bollard', 'security light', 'solar light', 'floodlight', 'yard'],
  layer: 6,
  defaults: { height: 3.5, arm: 0.6, style: 'arm' },
  params: [
    size('height', 'Height', 0.4, 12, 0.1),
    { key: 'style', label: 'Type', type: 'select', options: [{ value: 'arm', label: 'Street light (arm)' }, { value: 'lantern', label: 'Garden lantern' }, { value: 'bollard', label: 'Bollard' }] },
    size('arm', 'Arm length', 0.2, 2, 0.05),
  ],
  parts(p) {
    const h = p.n('height');
    const style = p.s('style');
    if (style === 'bollard') return [{ name: 'Body', material: 'darksteel', g: cyl(0, 0, 0, 0.09, Math.min(h, 1), 18) }, { name: 'Lamp', material: 'light', g: cyl(0, Math.min(h, 1) - 0.18, 0, 0.092, 0.1, 18) }];
    if (style === 'lantern') return [{ name: 'Pole', material: 'darksteel', g: [cyl(0, 0, 0, 0.06, h, 12, 0.035), cyl(0, 0, 0, 0.1, 0.12, 12)] }, { name: 'Lantern', material: 'light', opacity: 0.95, g: cyl(0, h, 0, 0.12, 0.28, 8, 0.16) }, { name: 'Cap', material: 'darksteel', g: cone(0, h + 0.28, 0, 0.2, 0.14, 8) }];
    const a = p.n('arm');
    return [
      { name: 'Pole', material: 'darksteel', g: [cyl(0, 0, 0, 0.09, h, 14, 0.05), cyl(0, 0, 0, 0.14, 0.15, 14), tube([0, h, 0], [a, h + 0.12, 0], 0.03, 8)] },
      { name: 'Lamp head', material: 'darksteel', g: boxMM(a - 0.05, h + 0.06, -0.14, a + 0.4, h + 0.18, 0.14) },
      { name: 'Lamp', material: 'light', g: boxMM(a, h + 0.05, -0.12, a + 0.36, h + 0.065, 0.12) },
    ];
  },
  plan: (p) => [circ(0.1, { fill: 'var(--bc-p-paper)', stroke: 'var(--bc-p-light)', sw: 1.4 }), ...[0, 1, 2, 3, 4, 5, 6, 7].map((i): PlanShape => ln([Math.cos((i / 8) * Math.PI * 2) * 0.14, Math.sin((i / 8) * Math.PI * 2) * 0.14], [Math.cos((i / 8) * Math.PI * 2) * 0.3, Math.sin((i / 8) * Math.PI * 2) * 0.3], { stroke: 'var(--bc-p-light)', sw: 1 }))],
});

const pergola = prop({
  type: 'land.pergola',
  label: 'Pergola / gazebo',
  pack: 'land',
  category: 'Outdoor',
  icon: 'lucide:tent',
  tags: ['canopy', 'shade structure', 'gazebo', 'carport', 'veranda', 'arbour', 'patio cover'],
  layer: 6,
  defaults: { width: 3.6, depth: 3, height: 2.7, slats: 9, roof: false },
  params: [size('width', 'Width', 1.5, 12), size('depth', 'Depth', 1.5, 10), size('height', 'Height', 2, 4), { key: 'slats', label: 'Roof slats', min: 3, max: 30, step: 1 }, { key: 'roof', label: 'Solid roof', type: 'bool' }],
  parts(p) {
    const w = p.n('width');
    const d = p.n('depth');
    const h = p.n('height');
    const n = Math.round(p.n('slats'));
    const posts = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => boxMM(sx! * (w / 2 - 0.1) - 0.1, 0, sz! * (d / 2 - 0.1) - 0.1, sx! * (w / 2 - 0.1) + 0.1, h, sz! * (d / 2 - 0.1) + 0.1));
    const beams = [boxMM(-w / 2, h, -d / 2 + 0.02, w / 2, h + 0.2, -d / 2 + 0.16), boxMM(-w / 2, h, d / 2 - 0.16, w / 2, h + 0.2, d / 2 - 0.02)];
    const out: PartSpec[] = [{ name: 'Posts', material: 'wood', color: '#e9e4d8', g: posts }, { name: 'Beams', material: 'wood', color: '#e9e4d8', g: beams }];
    if (p.b('roof')) out.push({ name: 'Roof', material: 'roofing', g: boxMM(-w / 2 - 0.1, h + 0.2, -d / 2 - 0.1, w / 2 + 0.1, h + 0.26, d / 2 + 0.1) });
    else out.push({ name: 'Slats', material: 'wood', color: '#c9a578', g: Array.from({ length: n }, (_, i) => { const x = -w / 2 + 0.06 + (i * (w - 0.12)) / Math.max(1, n - 1); return boxMM(x - 0.04, h + 0.2, -d / 2 - 0.1, x + 0.04, h + 0.26, d / 2 + 0.1); }) });
    return out;
  },
  plan: (p) => [{ t: 'poly', closed: true, pts: rectPts(p.n('width'), p.n('depth')), stroke: P_INK, sw: 1.2, dash: '6 3' }, ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]): PlanShape => ({ t: 'poly', closed: true, pts: rectPts(0.2, 0.2, sx! * (p.n('width') / 2 - 0.1), sz! * (p.n('depth') / 2 - 0.1)), fill: P_INK, stroke: P_INK, sw: 1 })), ...Array.from({ length: Math.round(p.n('slats')) }, (_, i): PlanShape => ln([-p.n('width') / 2 + 0.06 + (i * (p.n('width') - 0.12)) / Math.max(1, Math.round(p.n('slats')) - 1), -p.n('depth') / 2], [-p.n('width') / 2 + 0.06 + (i * (p.n('width') - 0.12)) / Math.max(1, Math.round(p.n('slats')) - 1), p.n('depth') / 2], { stroke: P_LINE, sw: 0.7 }))],
});

const fountain = prop({
  type: 'land.fountain',
  label: 'Fountain',
  pack: 'land',
  category: 'Outdoor',
  icon: 'lucide:droplets',
  tags: ['water feature', 'garden', 'decor', 'pond', 'courtyard'],
  layer: 6,
  defaults: { diameter: 2.2, height: 1.6, tiers: 2 },
  params: [size('diameter', 'Basin diameter', 0.8, 6), size('height', 'Height', 0.6, 4), { key: 'tiers', label: 'Tiers', min: 1, max: 3, step: 1 }],
  parts(p) {
    const D = p.n('diameter');
    const H = p.n('height');
    const n = Math.round(p.n('tiers'));
    const s = (H - 0.45) / (n + 0.5);
    const tiers: THREE.BufferGeometry[] = [];
    for (let i = 0; i < n; i++) {
      const y0 = 0.45 + i * s;
      const r = (D / 2) * (0.55 - i * 0.14);
      tiers.push(cyl(0, y0, 0, 0.06, s, 12), cyl(0, y0 + s - 0.1, 0, r * 0.5, 0.1, 28, r));
    }
    return [
      { name: 'Basin', material: 'concrete', color: '#c8c2b6', g: [cyl(0, 0, 0, D / 2, 0.45, 36), cyl(0, 0.45, 0, D / 2 - 0.08, 0.04, 36, D / 2)] },
      { name: 'Water', material: 'water', noEdges: true, g: cyl(0, 0.38, 0, D / 2 - 0.1, 0.03, 36) },
      { name: 'Tiers', material: 'concrete', color: '#c8c2b6', g: tiers },
      { name: 'Jet', material: 'water', noEdges: true, g: cone(0, 0.45 + n * s, 0, 0.05, s * 0.5, 10) },
    ];
  },
  plan: (p) => [circ(p.n('diameter') / 2, { fill: 'var(--bc-p-water)', stroke: P_INK, sw: 1.4 }), circ(p.n('diameter') * 0.22, { fill: 'var(--bc-p-fill)', stroke: P_INK, sw: 1 }), circ(0.06, { fill: P_INK, stroke: P_INK })],
});

interface CarShape {
  label: string;
  len: number;
  /** x of the cabin's rear and front base, measured from the car's centre (front is +x). */
  cabin: [number, number];
  roof: number;
  /** How far the windscreen and the rear window lean back, in metres along x. */
  front: number;
  rear: number;
  waist: number;
  bed?: number;
}

const CARS: Record<string, CarShape> = {
  sedan: { label: 'Sedan', len: 4.6, cabin: [-1.3, 0.85], roof: 1.42, front: 0.6, rear: 0.5, waist: 0.9 },
  suv: { label: 'SUV', len: 4.7, cabin: [-1.95, 0.7], roof: 1.75, front: 0.5, rear: 0.2, waist: 1.0 },
  hatch: { label: 'Hatchback', len: 4.0, cabin: [-1.6, 0.55], roof: 1.5, front: 0.6, rear: 0.35, waist: 0.88 },
  pickup: { label: 'Pickup', len: 5.2, cabin: [-0.45, 1.05], roof: 1.8, front: 0.55, rear: 0.12, waist: 1.0, bed: 1.7 },
};

const car = prop({
  type: 'land.car',
  label: 'Car',
  pack: 'land',
  category: 'Vehicles',
  icon: 'lucide:car',
  tags: ['vehicle', 'parking', 'sedan', 'suv', 'pickup', 'driveway', 'garage', 'automobile', 'hatchback'],
  layer: 6,
  defaults: { body: 'sedan', width: 1.85, color: '#b8322a' },
  params: [
    { key: 'body', label: 'Body', type: 'select', options: Object.entries(CARS).map(([value, c]) => ({ value, label: c.label })) },
    size('width', 'Width', 1.5, 2.3, 0.01),
    { key: 'color', label: 'Paint', type: 'color' },
  ],
  summary: (p) => CARS[p.s('body')]?.label ?? 'Car',
  parts(p) {
    const c = CARS[p.s('body')] ?? CARS.sedan!;
    const w = p.n('width');
    const L = c.len;
    const fx = L / 2; // the front bumper; the car points along +x
    const low = 0.28;
    const [cx0, cx1] = c.cabin;
    const paint = p.s('color');
    const bedX = c.bed ? -fx + c.bed : -fx;
    // The lower body: a convex side profile with a sloping bonnet, extruded across the full width.
    const lower = prismXY(
      [[bedX, low], [fx - 0.05, low], [fx, low + 0.15], [fx, c.waist - 0.2], [cx1 + 0.1, c.waist], [cx0 - 0.05, c.waist], ...(c.bed ? [] : [[-fx, c.waist - 0.08], [-fx, low + 0.1]] as Vec2[]), ...(c.bed ? [[bedX, c.waist - 0.05]] as Vec2[] : [])],
      -w / 2,
      w / 2,
    );
    const roofTop = c.roof;
    const cabinPoly: Vec2[] = [[cx0, c.waist], [cx1, c.waist], [cx1 - c.front, roofTop], [cx0 + c.rear, roofTop]];
    const cabin = prismXY(cabinPoly, -w / 2 + 0.08, w / 2 - 0.08);
    // A dark interior just inside the glass, so the windows read as windows and not as pink body colour.
    const inset: Vec2[] = [[cx0 + 0.1, c.waist], [cx1 - 0.1, c.waist], [cx1 - c.front - 0.05, roofTop - 0.06], [cx0 + c.rear + 0.05, roofTop - 0.06]];
    const interior = prismXY(inset, -w / 2 + 0.2, w / 2 - 0.2);
    const roof = boxMM(cx0 + c.rear - 0.02, roofTop - 0.05, -w / 2 + 0.07, cx1 - c.front + 0.02, roofTop + 0.01, w / 2 - 0.07);
    const bed = c.bed
      ? [boxMM(-fx, low, -w / 2, bedX, c.waist - 0.35, w / 2), boxMM(-fx, c.waist - 0.35, -w / 2, bedX, c.waist + 0.05, -w / 2 + 0.06), boxMM(-fx, c.waist - 0.35, w / 2 - 0.06, bedX, c.waist + 0.05, w / 2), boxMM(-fx, c.waist - 0.35, -w / 2, -fx + 0.06, c.waist + 0.05, w / 2)]
      : [];
    const wheelX = fx - 0.9;
    const wheels = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => cylZ(sx * wheelX, 0.33, sz * (w / 2 - 0.14), 0.33, 0.25, 24)));
    return [
      { name: 'Body', material: 'plastic', color: paint, g: [lower, roof, ...bed] },
      { name: 'Interior', material: 'darksteel', g: interior },
      { name: 'Cabin glass', material: 'glass', g: cabin },
      { name: 'Wheels', material: 'rubber', g: wheels },
      { name: 'Headlights', material: 'light', g: [boxMM(fx - 0.02, low + 0.38, -w / 2 + 0.08, fx + 0.015, low + 0.5, -w / 2 + 0.4), boxMM(fx - 0.02, low + 0.38, w / 2 - 0.4, fx + 0.015, low + 0.5, w / 2 - 0.08)] },
      { name: 'Tail lights', material: 'plastic', color: '#9e1b1b', g: [boxMM(-fx - 0.015, low + 0.4, -w / 2 + 0.06, -fx + 0.02, low + 0.52, -w / 2 + 0.34), boxMM(-fx - 0.015, low + 0.4, w / 2 - 0.34, -fx + 0.02, low + 0.52, w / 2 - 0.06)] },
      { name: 'Bumpers', material: 'darksteel', g: [boxMM(fx - 0.04, 0.3, -w / 2 + 0.02, fx + 0.08, 0.48, w / 2 - 0.02), boxMM(-fx - 0.08, 0.3, -w / 2 + 0.02, -fx + 0.04, 0.48, w / 2 - 0.02)] },
    ];
  },
  plan(p) {
    const c = CARS[p.s('body')] ?? CARS.sedan!;
    const w = p.n('width');
    const L = c.len;
    const [cx0, cx1] = c.cabin;
    return [
      { t: 'poly', closed: true, pts: [[-L / 2, -w / 2 + 0.1], [-L / 2 + 0.1, -w / 2], [L / 2 - 0.3, -w / 2], [L / 2, -w / 2 + 0.2], [L / 2, w / 2 - 0.2], [L / 2 - 0.3, w / 2], [-L / 2 + 0.1, w / 2], [-L / 2, w / 2 - 0.1]], fill: 'var(--bc-p-fill)', stroke: P_INK, sw: 1.2 },
      { t: 'poly', closed: true, pts: rectPts(cx1 - c.front - (cx0 + c.rear) + 0.5, w - 0.3, (cx0 + c.rear + cx1 - c.front) / 2, 0), fill: 'var(--bc-p-glass)', stroke: P_INK, sw: 0.9 },
      ln([L / 2 - 0.5, -w / 2 + 0.15], [L / 2 - 0.5, w / 2 - 0.15], { stroke: P_LINE, sw: 0.8 }),
    ];
  },
});


const garden: TemplateDef = {
  id: 'land.garden',
  label: 'Garden with pool 20 x 14 m',
  pack: 'land',
  category: 'Templates',
  icon: 'lucide:trees',
  size: [20, 14],
  create(api, at) {
    const level = api.levelAbove(0);
    const [w, d] = [20, 14];
    const x0 = at[0] - w / 2;
    const y0 = at[1] - d / 2;
    const P = (x: number, y: number): Vec2 => [x0 + x, y0 + y];
    const ids: string[] = [];
    const add = (spec: Parameters<typeof api.add>[0]) => ids.push(api.add({ level, ...spec }).id);
    // The lawn leaves the pool corner open, since a lawn is a solid slab and would cover the water.
    add({ type: 'land.lawn', points: [P(0.1, 0.1), P(10.6, 0.1), P(10.6, 5.9), P(19.9, 5.9), P(19.9, 13.9), P(0.1, 13.9)], name: 'Lawn' });
    add({ type: 'leisure.pool', points: [P(11.5, 1.5), P(19, 1.5), P(19, 5), P(11.5, 5)], name: 'Pool' });
    const boundary = outerWalls(api, level, x0, y0, w, d, { height: 2.2 });
    ids.push(...boundary.map((wall) => wall.id));
    const south = boundary[2]!;
    ids.push(api.add({ type: 'land.gate', parentId: south.id, params: { offset: 16.5, width: 3.6, style: 'double' }, name: 'Gate' }).id);
    add({ type: 'land.path', points: [P(3.4, 13.9), P(3.4, 7)], params: { width: 1.4 }, name: 'Path' });
    add({ type: 'land.bed', points: [P(0.6, 0.6), P(9.8, 0.6), P(9.8, 2.2), P(0.6, 2.2)], name: 'Flower bed', params: { planting: 'both' } });
    add({ type: 'land.tree', x: x0 + 6, y: y0 + 9.5, params: { height: 7, canopy: 5 }, name: 'Shade tree' });
    add({ type: 'land.palm', x: x0 + 17.5, y: y0 + 8.5, name: 'Palm' });
    add({ type: 'land.palm', x: x0 + 19, y: y0 + 11, params: { height: 6 }, name: 'Palm 2' });
    add({ type: 'land.shrub', x: x0 + 1.2, y: y0 + 12.5, params: { flowers: true }, name: 'Shrub' });
    add({ type: 'land.hedge', points: [P(0.9, 4.2), P(0.9, 12)], name: 'Hedge' });
    add({ type: 'leisure.lounger', x: x0 + 13, y: y0 + 6.9, rotation: 90, name: 'Lounger 1' });
    add({ type: 'leisure.lounger', x: x0 + 14.2, y: y0 + 6.9, rotation: 90, name: 'Lounger 2' });
    add({ type: 'leisure.parasol', x: x0 + 13.6, y: y0 + 8.2, name: 'Parasol' });
    add({ type: 'land.bench', x: x0 + 9, y: y0 + 11, rotation: 0, name: 'Bench' });
    add({ type: 'land.lamp_post', x: x0 + 5, y: y0 + 7, params: { style: 'lantern', height: 2.6 }, name: 'Garden light' });
    return ids;
  },
};

export const land: Pack = {
  id: 'land',
  label: 'Landscape and yard',
  components: [lawn, paving, bed, pond, path, fence, hedge, gate, tree, conifer, palm, shrub, potted, planter, bench, patio, bbq, lampPost, pergola, fountain, car],
  templates: [garden],
};
