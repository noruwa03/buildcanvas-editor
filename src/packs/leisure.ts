import * as THREE from 'three';
import type { ComponentDef, Pack, ParamDef, PlanShape, TemplateDef, Vec2 } from '../core/types';
import { centroid, polygonArea } from '../core/geom';
import { boxMM, merge, num, str } from './util';
import { opening, outerWalls } from './arch';
import { P_INK, P_LINE, boxC, circ, cyl, cylX, cylZ, edgeBoxes, flatFace, liner, ln, openFrustum, prop, rad, rectPts, sph, tube, type PartSpec } from './props';

const size = (key: string, label: string, min: number, max: number, step = 0.01, unit = 'm'): ParamDef => ({ key, label, min, max, step, unit });

/* ------------------------------------------------------------------------------------------------ swimming pool */

const FINISHES: Record<string, { label: string; tile: string }> = {
  aqua: { label: 'Aqua tiles', tile: '#9fd8ea' },
  blue: { label: 'Blue tiles', tile: '#3d88c9' },
  white: { label: 'White plaster', tile: '#e8eef2' },
  slate: { label: 'Dark slate', tile: '#55636f' },
};

/**
 * The shell of a pool or pond from a plan outline: a floor, an inward-facing liner, a flat water surface
 * and a paved border. The outline is the water's edge; the border sits outside it.
 */
export function basinGeometry(pts: Vec2[], depth: number, freeboard: number, coping: number) {
  return {
    floor: flatFace(pts, -depth),
    walls: liner(pts, -depth, 0),
    coping: coping > 0.01 ? merge(edgeBoxes(pts, { off: 0, thick: coping, y0: 0, y1: 0.05, ext: 2 * coping })) : null,
    water: flatFace(pts, -freeboard),
  };
}

const pool: ComponentDef = {
  type: 'leisure.pool',
  label: 'Swimming pool',
  pack: 'leisure',
  category: 'Swimming pool',
  kind: 'polygon',
  layer: 3,
  dropSize: [8, 4],
  icon: 'lucide:waves-ladder',
  tags: ['pool', 'swim', 'plunge', 'water', 'lap pool', 'jacuzzi', 'leisure'],
  defaults: { depth: 1.5, freeboard: 0.15, coping: 0.3, finish: 'aqua' },
  params: [
    { key: 'depth', label: 'Depth', min: 0.5, max: 4, step: 0.05, unit: 'm', hint: 'To the floor of the pool.' },
    { key: 'freeboard', label: 'Water below rim', min: 0.05, max: 0.5, step: 0.01, unit: 'm' },
    { key: 'coping', label: 'Edge border width', min: 0, max: 1, step: 0.05, unit: 'm', hint: 'The paved lip around the water. Zero for none.' },
    { key: 'finish', label: 'Finish', type: 'select', options: Object.entries(FINISHES).map(([value, f]) => ({ value, label: f.label })) },
  ],
  summary: (e) => `${e.points ? polygonArea(e.points).toFixed(1) : '?'} m2, ${num(e.params.depth, 1.5)} m deep`,
  calc(e) {
    if (!e.points || e.points.length < 3) return [];
    const area = polygonArea(e.points);
    const vol = area * Math.max(0, num(e.params.depth, 1.5) - num(e.params.freeboard, 0.15));
    let per = 0;
    for (let i = 0; i < e.points.length; i++) {
      const a = e.points[i]!;
      const b = e.points[(i + 1) % e.points.length]!;
      per += Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    return [
      { label: 'Water surface', value: `${area.toFixed(1)} m²` },
      { label: 'Water volume', value: `${vol.toFixed(1)} m³`, note: `${Math.round(vol * 1000).toLocaleString('en-US')} litres, with a flat floor.` },
      { label: 'Edge length', value: `${per.toFixed(1)} m` },
    ];
  },
  hole: (ctx) => (ctx.entity.points && ctx.entity.points.length >= 3 ? ctx.entity.points : null),
  build({ entity: e }) {
    if (!e.points || e.points.length < 3) return { parts: [] };
    const f = FINISHES[str(e.params.finish, 'aqua')] ?? FINISHES.aqua!;
    const g = basinGeometry(e.points, num(e.params.depth, 1.5), num(e.params.freeboard, 0.15), num(e.params.coping, 0.3));
    const parts: { name: string; geometry: THREE.BufferGeometry; material: 'tile' | 'water' | 'concrete'; color?: string; opacity?: number; noEdges?: boolean; explode?: [number, number, number] }[] = [
      { name: 'Floor', geometry: g.floor, material: 'tile', color: f.tile, explode: [0, -0.4, 0] },
      { name: 'Walls', geometry: g.walls, material: 'tile', color: f.tile },
      { name: 'Water', geometry: g.water, material: 'water', noEdges: true, explode: [0, 0.3, 0] },
    ];
    if (g.coping) parts.push({ name: 'Edge border', geometry: g.coping, material: 'concrete', color: '#d9d3c7', explode: [0, 0.5, 0] });
    return { parts, position: [0, e.z, 0], rotationY: 0 };
  },
  plan({ entity: e }) {
    const pts = e.points;
    if (!pts || pts.length < 3) return [];
    const c = centroid(pts);
    return [
      { t: 'poly', closed: true, pts, fill: 'var(--bc-p-water)', stroke: P_INK, sw: 1.4 },
      { t: 'text', p: c, text: `Pool ${polygonArea(pts).toFixed(0)} m2`, size: 0.28, fill: P_INK },
    ];
  },
};

const lounger = prop({
  type: 'leisure.lounger',
  label: 'Sun lounger',
  pack: 'leisure',
  category: 'Swimming pool',
  icon: 'lucide:bed-single',
  tags: ['deck chair', 'poolside', 'sunbed', 'recliner', 'garden'],
  layer: 6,
  defaults: { width: 0.65, depth: 1.95, back: 40 },
  params: [size('width', 'Width', 0.5, 1), size('depth', 'Length', 1.5, 2.3), { key: 'back', label: 'Backrest angle', min: 0, max: 80, step: 1, unit: '°' }],
  parts(p) {
    const w = p.n('width');
    const d = p.n('depth');
    const a = rad(p.n('back'));
    const bl = d * 0.38;
    const z0 = -d / 2 + bl * Math.cos(a); // where the backrest meets the seat
    const legs = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => boxC((sx! * (w - 0.06)) / 2, 0.14, sz! * (d / 2 - 0.08), 0.04, 0.28, 0.04));
    return [
      { name: 'Legs', material: 'steel', g: legs },
      { name: 'Seat', material: 'fabric', color: '#f1ece0', g: boxMM(-w / 2 + 0.02, 0.28, z0, w / 2 - 0.02, 0.34, d / 2) },
      { name: 'Backrest', material: 'fabric', color: '#f1ece0', g: boxC(0, 0.31 + (bl / 2) * Math.sin(a), z0 - (bl / 2) * Math.cos(a), w - 0.04, 0.06, bl, 0, a) },
    ];
  },
  plan: (p) => [{ t: 'poly', closed: true, pts: rectPts(p.n('width'), p.n('depth')), fill: 'var(--bc-p-warm)', stroke: P_INK, sw: 1 }, ln([-p.n('width') / 2, -p.n('depth') / 2 + p.n('depth') * 0.38], [p.n('width') / 2, -p.n('depth') / 2 + p.n('depth') * 0.38])],
});

const parasol = prop({
  type: 'leisure.parasol',
  label: 'Parasol',
  pack: 'leisure',
  category: 'Swimming pool',
  icon: 'lucide:umbrella',
  tags: ['umbrella', 'sun shade', 'patio umbrella', 'garden'],
  layer: 7,
  defaults: { diameter: 2.4, height: 2.4 },
  params: [size('diameter', 'Canopy diameter', 1, 4), size('height', 'Height', 1.8, 3.2)],
  parts(p) {
    const r = p.n('diameter') / 2;
    const h = p.n('height');
    return [
      { name: 'Base', material: 'concrete', g: cyl(0, 0, 0, 0.3, 0.06, 28) },
      { name: 'Pole', material: 'steel', g: cyl(0, 0.06, 0, 0.02, h, 10) },
      { name: 'Canopy', material: 'fabric', color: '#f0e9da', g: openFrustum(0, h - 0.35, 0, r, 0.04, 0.35, 0.01, 8) },
    ];
  },
  plan: (p) => [circ(p.n('diameter') / 2, { fill: 'var(--bc-p-warm)', stroke: P_INK, sw: 1, dash: '5 3' }), circ(0.04, { fill: P_INK, stroke: P_INK }), ...Array.from({ length: 8 }, (_, i): PlanShape => ln([0, 0], [Math.cos((i / 8) * Math.PI * 2) * (p.n('diameter') / 2), Math.sin((i / 8) * Math.PI * 2) * (p.n('diameter') / 2)], { stroke: P_LINE, sw: 0.6 }))],
});

/* ------------------------------------------------------------------------------------------------ gym and fitness */

const RUBBER = 'rubber';

const treadmill = prop({
  type: 'leisure.treadmill',
  label: 'Treadmill',
  pack: 'leisure',
  category: 'Gym and fitness',
  icon: 'lucide:footprints',
  tags: ['running machine', 'cardio', 'gym equipment', 'exercise'],
  layer: 6,
  defaults: { width: 0.9, depth: 1.9, height: 1.4 },
  params: [size('width', 'Width', 0.7, 1.2), size('depth', 'Length', 1.5, 2.4), size('height', 'Console height', 1.1, 1.7)],
  parts(p) {
    const w = p.n('width');
    const d = p.n('depth');
    const h = p.n('height');
    const f = -d / 2; // front of the machine, where the console is
    const rails = [-1, 1].map((s) => tube([s * (w / 2 - 0.04), 0.9, f + 0.15], [s * (w / 2 - 0.04), 1.05, f + 0.7], 0.018, 8));
    return [
      { name: 'Deck', material: 'darksteel', g: boxMM(-w / 2, 0.12, -d / 2 + 0.05, w / 2, 0.24, d / 2) },
      { name: 'Belt', material: RUBBER, g: boxMM(-w / 2 + 0.1, 0.24, -d / 2 + 0.2, w / 2 - 0.1, 0.255, d / 2 - 0.1) },
      { name: 'Uprights', material: 'darksteel', g: [tube([-w / 2 + 0.05, 0.24, f + 0.1], [-w / 2 + 0.05, h - 0.1, f + 0.12], 0.025, 8), tube([w / 2 - 0.05, 0.24, f + 0.1], [w / 2 - 0.05, h - 0.1, f + 0.12], 0.025, 8), ...rails] },
      { name: 'Console', material: 'screen', g: boxC(0, h - 0.1, f + 0.12, w - 0.06, 0.28, 0.08, 0, -0.35) },
      { name: 'Feet', material: RUBBER, g: [boxMM(-w / 2, 0, -d / 2 + 0.1, -w / 2 + 0.08, 0.12, -d / 2 + 0.25), boxMM(w / 2 - 0.08, 0, -d / 2 + 0.1, w / 2, 0.12, -d / 2 + 0.25), boxMM(-w / 2, 0, d / 2 - 0.2, -w / 2 + 0.08, 0.12, d / 2), boxMM(w / 2 - 0.08, 0, d / 2 - 0.2, w / 2, 0.12, d / 2)] },
    ];
  },
  plan: (p) => [{ t: 'poly', closed: true, pts: rectPts(p.n('width'), p.n('depth')), fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1 }, { t: 'poly', closed: true, pts: rectPts(p.n('width') - 0.2, p.n('depth') - 0.4, 0, 0.1), stroke: P_LINE, sw: 0.8 }, { t: 'poly', closed: true, pts: rectPts(p.n('width') - 0.06, 0.2, 0, -p.n('depth') / 2 + 0.15), fill: P_INK, stroke: P_INK, sw: 1 }],
});

const bike = prop({
  type: 'leisure.bike',
  label: 'Exercise bike',
  pack: 'leisure',
  category: 'Gym and fitness',
  icon: 'lucide:bike',
  tags: ['spin bike', 'stationary bike', 'cardio', 'gym equipment', 'cycling'],
  layer: 6,
  defaults: { width: 0.55, depth: 1.2, height: 1.25 },
  params: [size('width', 'Width', 0.4, 0.8), size('depth', 'Length', 0.9, 1.6), size('height', 'Handlebar height', 1.0, 1.5)],
  parts(p) {
    const w = p.n('width');
    const d = p.n('depth');
    const h = p.n('height');
    const f = -d / 2 + 0.15;
    const b = d / 2 - 0.15;
    return [
      { name: 'Base', material: 'darksteel', g: [boxMM(-w / 2, 0, f - 0.1, w / 2, 0.05, f + 0.1), boxMM(-w / 2, 0, b - 0.1, w / 2, 0.05, b + 0.1), tube([0, 0.05, f], [0, 0.05, b], 0.025, 8)] },
      { name: 'Frame', material: 'steel', color: '#c0392b', g: [tube([0, 0.05, f + 0.1], [0, h - 0.1, f + 0.2], 0.03, 10), tube([0, 0.5, f + 0.12], [0, 0.95, b - 0.2], 0.03, 10), tube([0, 0.95, b - 0.2], [0, 0.05, b], 0.025, 8)] },
      { name: 'Flywheel', material: 'darksteel', g: cylX(0, 0.4, f + 0.2, 0.2, 0.06, 28) },
      { name: 'Handlebar', material: RUBBER, g: [tube([-w * 0.4, h - 0.05, f + 0.22], [w * 0.4, h - 0.05, f + 0.22], 0.02, 8), tube([0, h - 0.1, f + 0.2], [0, h - 0.05, f + 0.22], 0.025, 8)] },
      { name: 'Seat', material: RUBBER, g: boxC(0, 1.02, b - 0.2, 0.22, 0.06, 0.28) },
      { name: 'Pedals', material: 'darksteel', g: [tube([-0.17, 0.35, f + 0.2], [0.17, 0.3, f + 0.2], 0.012, 6), boxC(-0.17, 0.35, f + 0.2, 0.1, 0.03, 0.14), boxC(0.17, 0.3, f + 0.2, 0.1, 0.03, 0.14)] },
    ];
  },
  plan: (p) => [{ t: 'poly', closed: true, pts: rectPts(p.n('width'), p.n('depth')), fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1 }, ln([0, -p.n('depth') / 2 + 0.1], [0, p.n('depth') / 2 - 0.1], { stroke: P_INK, sw: 1.6 }), circ(0.08, { cy: p.n('depth') / 2 - 0.2, fill: 'var(--bc-p-warm)', stroke: P_INK })],
});

const elliptical = prop({
  type: 'leisure.elliptical',
  label: 'Cross trainer',
  pack: 'leisure',
  category: 'Gym and fitness',
  icon: 'lucide:footprints',
  tags: ['elliptical', 'cardio', 'gym equipment', 'exercise'],
  layer: 6,
  defaults: { width: 0.7, depth: 1.7, height: 1.7 },
  params: [size('width', 'Width', 0.5, 0.9), size('depth', 'Length', 1.4, 2.1), size('height', 'Height', 1.4, 2)],
  parts(p) {
    const w = p.n('width');
    const d = p.n('depth');
    const h = p.n('height');
    const f = -d / 2 + 0.15;
    return [
      { name: 'Base', material: 'darksteel', g: [boxMM(-w / 2, 0, -d / 2, w / 2, 0.1, d / 2), boxMM(-w / 2, 0.1, -d / 2, w / 2, 0.45, -d / 2 + 0.45)] },
      { name: 'Column', material: 'steel', color: '#444b55', g: [tube([-0.12, 0.3, f + 0.1], [-0.12, h - 0.2, f + 0.3], 0.035, 10), tube([0.12, 0.3, f + 0.1], [0.12, h - 0.2, f + 0.3], 0.035, 10)] },
      { name: 'Pedal arms', material: 'darksteel', g: [tube([-w / 2 + 0.1, 0.25, f + 0.2], [-w / 2 + 0.1, 0.2, d / 2 - 0.45], 0.03, 8), tube([w / 2 - 0.1, 0.25, f + 0.2], [w / 2 - 0.1, 0.2, d / 2 - 0.45], 0.03, 8), boxC(-w / 2 + 0.1, 0.23, d / 2 - 0.4, 0.14, 0.04, 0.32), boxC(w / 2 - 0.1, 0.23, d / 2 - 0.4, 0.14, 0.04, 0.32)] },
      { name: 'Handles', material: RUBBER, g: [tube([-w / 2 + 0.1, 1.0, f + 0.3], [-w / 2 + 0.1, h - 0.3, f + 0.35], 0.022, 8), tube([w / 2 - 0.1, 1.0, f + 0.3], [w / 2 - 0.1, h - 0.3, f + 0.35], 0.022, 8)] },
      { name: 'Console', material: 'screen', g: boxC(0, h - 0.1, f + 0.32, 0.3, 0.2, 0.06, 0, -0.4) },
    ];
  },
  plan: (p) => [{ t: 'poly', closed: true, pts: rectPts(p.n('width'), p.n('depth')), fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1 }, ln([-p.n('width') / 2 + 0.1, -p.n('depth') / 2 + 0.2], [-p.n('width') / 2 + 0.1, p.n('depth') / 2 - 0.3], { stroke: P_LINE }), ln([p.n('width') / 2 - 0.1, -p.n('depth') / 2 + 0.2], [p.n('width') / 2 - 0.1, p.n('depth') / 2 - 0.3], { stroke: P_LINE })],
});

function barbell(y: number, z: number, len: number, plate: number): THREE.BufferGeometry[] {
  return [
    cylX(0, y, z, 0.014, len, 12),
    cylX(-len / 2 + 0.25, y, z, plate, 0.03, 24),
    cylX(len / 2 - 0.25, y, z, plate, 0.03, 24),
    cylX(-len / 2 + 0.3, y, z, plate * 0.8, 0.03, 24),
    cylX(len / 2 - 0.3, y, z, plate * 0.8, 0.03, 24),
  ];
}

const bench = prop({
  type: 'leisure.bench',
  label: 'Bench press',
  pack: 'leisure',
  category: 'Gym and fitness',
  icon: 'lucide:dumbbell',
  tags: ['weight bench', 'barbell', 'strength', 'gym equipment', 'weights'],
  layer: 6,
  defaults: { bar: true },
  params: [{ key: 'bar', label: 'Barbell and rack', type: 'bool' }],
  parts(p) {
    const out: PartSpec[] = [
      { name: 'Pad', material: 'fabric', color: '#1f2227', g: boxMM(-0.15, 0.4, -0.75, 0.15, 0.48, 0.55) },
      { name: 'Frame', material: 'darksteel', g: [boxMM(-0.2, 0, -0.55, 0.2, 0.05, -0.45), boxMM(-0.2, 0, 0.4, 0.2, 0.05, 0.5), tube([0, 0.05, -0.5], [0, 0.4, -0.5], 0.03, 8), tube([0, 0.05, 0.45], [0, 0.4, 0.45], 0.03, 8)] },
    ];
    if (p.b('bar')) {
      const posts = [-0.55, 0.55].map((x) => boxMM(x - 0.025, 0, -0.62, x + 0.025, 1.3, -0.57));
      const feet = [-0.55, 0.55].map((x) => boxMM(x - 0.04, 0, -0.9, x + 0.04, 0.04, -0.5));
      out.push({ name: 'Rack', material: 'darksteel', g: [...posts, ...feet] }, { name: 'Barbell', material: 'chrome', g: barbell(1.2, -0.595, 1.9, 0.22).slice(0, 1) }, { name: 'Plates', material: RUBBER, g: barbell(1.2, -0.595, 1.9, 0.22).slice(1) });
    }
    return out;
  },
  plan: (p) => [{ t: 'poly', closed: true, pts: rectPts(0.4, 1.3, 0, -0.1), fill: 'var(--bc-p-fill)', stroke: P_INK, sw: 1 }, ...(p.b('bar') ? [ln([-0.95, -0.595], [0.95, -0.595], { stroke: P_INK, sw: 2 })] : [])],
});

const powerRack = prop({
  type: 'leisure.rack',
  label: 'Power rack',
  pack: 'leisure',
  category: 'Gym and fitness',
  icon: 'lucide:dumbbell',
  tags: ['squat rack', 'cage', 'strength', 'barbell', 'gym equipment'],
  layer: 6,
  defaults: { width: 1.3, depth: 1.3, height: 2.3 },
  params: [size('width', 'Width', 1, 1.8), size('depth', 'Depth', 1, 2), size('height', 'Height', 2, 2.6)],
  parts(p) {
    const w = p.n('width');
    const d = p.n('depth');
    const h = p.n('height');
    const posts = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => boxMM(sx! * (w / 2 - 0.04) - 0.04, 0, sz! * (d / 2 - 0.04) - 0.04, sx! * (w / 2 - 0.04) + 0.04, h, sz! * (d / 2 - 0.04) + 0.04));
    const top = [boxMM(-w / 2, h - 0.08, -d / 2, w / 2, h, -d / 2 + 0.08), boxMM(-w / 2, h - 0.08, d / 2 - 0.08, w / 2, h, d / 2), boxMM(-w / 2, h - 0.08, -d / 2, -w / 2 + 0.08, h, d / 2), boxMM(w / 2 - 0.08, h - 0.08, -d / 2, w / 2, h, d / 2)];
    const feet = [boxMM(-w / 2 - 0.1, 0, -d / 2, -w / 2 + 0.1, 0.05, d / 2), boxMM(w / 2 - 0.1, 0, -d / 2, w / 2 + 0.1, 0.05, d / 2)];
    return [
      { name: 'Frame', material: 'darksteel', g: [...posts, ...top, ...feet] },
      { name: 'Barbell', material: 'chrome', g: barbell(1.35, 0, w + 0.5, 0.22).slice(0, 1) },
      { name: 'Plates', material: RUBBER, g: barbell(1.35, 0, w + 0.5, 0.22).slice(1) },
    ];
  },
  plan: (p) => [{ t: 'poly', closed: true, pts: rectPts(p.n('width'), p.n('depth')), fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1.2 }, ln([-p.n('width') / 2 - 0.2, 0], [p.n('width') / 2 + 0.2, 0], { stroke: P_INK, sw: 2 })],
});

const dumbbells = prop({
  type: 'leisure.dumbbells',
  label: 'Dumbbell rack',
  pack: 'leisure',
  category: 'Gym and fitness',
  icon: 'lucide:dumbbell',
  tags: ['weights', 'free weights', 'strength', 'gym equipment'],
  layer: 6,
  defaults: { width: 1.7, depth: 0.55, height: 0.85, pairs: 5 },
  params: [size('width', 'Width', 1, 3), size('depth', 'Depth', 0.4, 0.8), size('height', 'Height', 0.6, 1.1), { key: 'pairs', label: 'Pairs per shelf', min: 2, max: 10, step: 1 }],
  parts(p) {
    const w = p.n('width');
    const d = p.n('depth');
    const h = p.n('height');
    const n = Math.round(p.n('pairs'));
    const bells: THREE.BufferGeometry[] = [];
    const handle: THREE.BufferGeometry[] = [];
    for (const y of [h * 0.5, h]) {
      for (let i = 0; i < n * 2; i++) {
        const x = -w / 2 + 0.15 + (i * (w - 0.3)) / Math.max(1, n * 2 - 1);
        const r = 0.05 + 0.02 * ((i % n) / n);
        bells.push(cylZ(x, y + r, 0, r, 0.1, 14), cylZ(x, y + r, -d / 2 + 0.07, r * 0.9, 0.06, 14), cylZ(x, y + r, d / 2 - 0.07, r * 0.9, 0.06, 14));
        handle.push(cylZ(x, y + r, 0, 0.012, d - 0.1, 8));
      }
    }
    return [
      { name: 'Frame', material: 'darksteel', g: [boxMM(-w / 2, 0, -d / 2, -w / 2 + 0.05, h, d / 2), boxMM(w / 2 - 0.05, 0, -d / 2, w / 2, h, d / 2), boxMM(-w / 2, h * 0.5 - 0.03, -d / 2, w / 2, h * 0.5, d / 2), boxMM(-w / 2, h - 0.03, -d / 2, w / 2, h, d / 2), boxMM(-w / 2, 0.12, -d / 2, w / 2, 0.15, d / 2)] },
      { name: 'Dumbbells', material: RUBBER, g: bells },
      { name: 'Handles', material: 'chrome', g: handle },
    ];
  },
  plan: (p) => [{ t: 'poly', closed: true, pts: rectPts(p.n('width'), p.n('depth')), fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1 }, ...Array.from({ length: Math.round(p.n('pairs')) * 2 }, (_, i): PlanShape => circ(0.05, { cx: -p.n('width') / 2 + 0.15 + (i * (p.n('width') - 0.3)) / Math.max(1, Math.round(p.n('pairs')) * 2 - 1), fill: P_LINE, stroke: P_LINE }))],
});

const rower = prop({
  type: 'leisure.rower',
  label: 'Rowing machine',
  pack: 'leisure',
  category: 'Gym and fitness',
  icon: 'lucide:footprints',
  tags: ['rower', 'ergometer', 'cardio', 'gym equipment'],
  layer: 6,
  defaults: { width: 0.55, depth: 2.4, height: 0.55 },
  params: [size('width', 'Width', 0.4, 0.8), size('depth', 'Length', 1.8, 2.8), size('height', 'Height', 0.4, 0.8)],
  parts(p) {
    const w = p.n('width');
    const d = p.n('depth');
    const h = p.n('height');
    const f = -d / 2;
    return [
      { name: 'Rail', material: 'darksteel', g: [boxMM(-0.04, 0.2, f + 0.4, 0.04, 0.26, d / 2), boxMM(-w / 2, 0, d / 2 - 0.15, w / 2, 0.06, d / 2), boxMM(-w / 2, 0, f + 0.2, w / 2, 0.06, f + 0.35)] },
      { name: 'Flywheel housing', material: 'darksteel', g: cylX(0, 0.4, f + 0.3, 0.3, 0.14, 32) },
      { name: 'Seat', material: RUBBER, g: boxC(0, 0.3, 0.1, 0.3, 0.06, 0.28) },
      { name: 'Footplates', material: 'darksteel', g: [boxC(-0.16, 0.45, f + 0.7, 0.14, 0.02, 0.28, 0, -0.5), boxC(0.16, 0.45, f + 0.7, 0.14, 0.02, 0.28, 0, -0.5)] },
      { name: 'Handle', material: RUBBER, g: [tube([-0.2, h * 0.6, f + 0.3], [0.2, h * 0.6, f + 0.3], 0.015, 8)] },
      { name: 'Monitor', material: 'screen', g: boxC(0, h + 0.35, f + 0.25, 0.22, 0.14, 0.04, 0, -0.5) },
    ];
  },
  plan: (p) => [{ t: 'poly', closed: true, pts: rectPts(p.n('width'), p.n('depth')), fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1 }, ln([0, -p.n('depth') / 2 + 0.3], [0, p.n('depth') / 2 - 0.1], { stroke: P_INK, sw: 1.6 }), circ(0.14, { cy: -p.n('depth') / 2 + 0.3, fill: 'none', stroke: P_INK })],
});

const multigym = prop({
  type: 'leisure.multigym',
  label: 'Multi-gym station',
  pack: 'leisure',
  category: 'Gym and fitness',
  icon: 'lucide:dumbbell',
  tags: ['cable machine', 'weight stack', 'lat pulldown', 'strength', 'gym equipment'],
  layer: 6,
  defaults: { width: 1.3, depth: 1.1, height: 2.1 },
  params: [size('width', 'Width', 0.9, 2), size('depth', 'Depth', 0.8, 1.6), size('height', 'Height', 1.8, 2.5)],
  parts(p) {
    const w = p.n('width');
    const d = p.n('depth');
    const h = p.n('height');
    const stack = Array.from({ length: 12 }, (_, i) => boxMM(-w / 2 + 0.08, 0.1 + i * 0.065, -d / 2 + 0.08, -w / 2 + 0.34, 0.1 + i * 0.065 + 0.055, -d / 2 + 0.32));
    return [
      { name: 'Frame', material: 'darksteel', g: [boxMM(-w / 2, 0, -d / 2, w / 2, 0.08, d / 2), boxMM(-w / 2, 0, -d / 2, -w / 2 + 0.06, h, -d / 2 + 0.06), boxMM(-w / 2 + 0.36, 0, -d / 2, -w / 2 + 0.42, h, -d / 2 + 0.06), boxMM(-w / 2, h - 0.06, -d / 2, w / 2 - 0.2, h, -d / 2 + 0.06), boxMM(w / 2 - 0.08, 0, -d / 2, w / 2, 1.1, -d / 2 + 0.06)] },
      { name: 'Weight stack', material: 'steel', g: stack },
      { name: 'Seat and pad', material: 'fabric', color: '#1f2227', g: [boxMM(-0.2, 0.42, 0.0, 0.2, 0.5, 0.4), boxMM(-0.2, 0.5, -0.1, 0.2, 1.0, -0.04)] },
      { name: 'Bar and cable', material: 'chrome', g: [tube([-0.45, h - 0.15, -d / 2 + 0.4], [0.45, h - 0.15, -d / 2 + 0.4], 0.014, 8), tube([-0.3, h - 0.15, -d / 2 + 0.4], [-w / 2 + 0.2, h - 0.04, -d / 2 + 0.04], 0.004, 4)] },
    ];
  },
  plan: (p) => [{ t: 'poly', closed: true, pts: rectPts(p.n('width'), p.n('depth')), fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1 }, { t: 'poly', closed: true, pts: rectPts(0.26, 0.24, -p.n('width') / 2 + 0.21, -p.n('depth') / 2 + 0.2), fill: P_LINE, stroke: P_INK, sw: 0.8 }],
});

const heavybag = prop({
  type: 'leisure.heavybag',
  label: 'Punching bag',
  pack: 'leisure',
  category: 'Gym and fitness',
  icon: 'lucide:target',
  tags: ['boxing', 'heavy bag', 'martial arts', 'gym equipment', 'sandbag'],
  layer: 6,
  z: 2.7,
  zLabel: 'Hanging point',
  defaults: { length: 1.2, diameter: 0.38, chain: 0.4 },
  params: [size('length', 'Bag length', 0.6, 1.8), size('diameter', 'Diameter', 0.25, 0.5), size('chain', 'Chain length', 0.1, 1)],
  parts(p) {
    const L = p.n('length');
    const r = p.n('diameter') / 2;
    const c = p.n('chain');
    return [
      { name: 'Mount', material: 'darksteel', g: cyl(0, -0.05, 0, 0.07, 0.05, 16) },
      { name: 'Chains', material: 'chrome', g: [tube([-0.1, -0.05, 0], [0, -0.05 - c, 0], 0.006, 6), tube([0.1, -0.05, 0], [0, -0.05 - c, 0], 0.006, 6)] },
      { name: 'Bag', material: 'rubber', color: '#7b1f1f', g: [cyl(0, -0.05 - c - L, 0, r, L, 28), sph(0, -0.05 - c, 0, r, 0.06, r, 20, 6), sph(0, -0.05 - c - L, 0, r, 0.06, r, 20, 6)] },
    ];
  },
  plan: (p) => [circ(p.n('diameter') / 2, { fill: 'var(--bc-p-fill)', stroke: P_INK, sw: 1.2 }), circ(0.04, { fill: P_INK, stroke: P_INK })],
});

const mat = prop({
  type: 'leisure.mat',
  label: 'Exercise mat',
  pack: 'leisure',
  category: 'Gym and fitness',
  icon: 'lucide:rectangle-horizontal',
  tags: ['yoga mat', 'fitness', 'pilates', 'floor mat', 'gym flooring'],
  layer: 5,
  defaults: { width: 0.62, depth: 1.83 },
  params: [size('width', 'Width', 0.4, 6), size('depth', 'Length', 0.8, 10)],
  parts: (p) => [{ name: 'Mat', material: 'rubber', color: '#4c7fb3', g: boxMM(-p.n('width') / 2, 0, -p.n('depth') / 2, p.n('width') / 2, 0.012, p.n('depth') / 2) }],
  plan: (p) => [{ t: 'poly', closed: true, pts: rectPts(p.n('width'), p.n('depth')), fill: 'var(--bc-p-glass)', stroke: P_INK, sw: 1 }],
});


const gymRoom: TemplateDef = {
  id: 'leisure.gym',
  label: 'Gym room 7 x 5 m',
  pack: 'leisure',
  category: 'Templates',
  icon: 'lucide:dumbbell',
  size: [7, 5],
  create(api, at) {
    const level = api.levelAbove(0);
    const [w, d] = [7, 5];
    const x0 = at[0] - w / 2;
    const y0 = at[1] - d / 2;
    const ids: string[] = [api.add({ type: 'arch.slab', level, points: [[x0, y0], [x0 + w, y0], [x0 + w, y0 + d], [x0, y0 + d]], name: 'Floor' }).id];
    const [n, e, s, wst] = outerWalls(api, level, x0, y0, w, d);
    ids.push(n!.id, e!.id, s!.id, wst!.id);
    ids.push(opening(api, s!, 'arch.door', 5.6, 'Door', 1.0).id);
    ids.push(opening(api, n!, 'arch.window', 2.2, 'Window west', 1.5).id, opening(api, n!, 'arch.window', 4.8, 'Window east', 1.5).id);
    const at2 = (type: string, x: number, y: number, rotation = 0, name?: string, params?: Record<string, number | string | boolean>) =>
      ids.push(api.add({ type, level, x: x0 + x, y: y0 + y, rotation, ...(name ? { name } : {}), ...(params ? { params } : {}) }).id);
    // Cardio along the north wall, facing it; strength on the west and south sides.
    at2('leisure.treadmill', 1.4, 1.3, 0, 'Treadmill 1');
    at2('leisure.treadmill', 2.6, 1.3, 0, 'Treadmill 2');
    at2('leisure.bike', 3.9, 1.1, 0, 'Exercise bike');
    at2('leisure.elliptical', 5.1, 1.2, 0, 'Cross trainer');
    at2('leisure.rack', 1.3, 3.9, 0, 'Power rack');
    at2('leisure.bench', 3.1, 3.5, 0, 'Bench press', { bar: false });
    at2('leisure.dumbbells', 6.3, 3.1, 270, 'Dumbbell rack');
    at2('leisure.mat', 4.5, 3.9, 0, 'Floor mat');
    at2('leisure.multigym', 6.2, 1.6, 270, 'Multi-gym');
    return ids;
  },
};

export const leisure: Pack = {
  id: 'leisure',
  label: 'Pool and gym',
  components: [pool, lounger, parasol, treadmill, bike, elliptical, bench, powerRack, dumbbells, rower, multigym, heavybag, mat],
  templates: [gymRoom],
};
