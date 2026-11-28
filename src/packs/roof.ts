import * as THREE from 'three';
import type { ComponentDef, ParamDef, Params, PlanShape, Vec2 } from '../core/types';
import { clamp } from '../core/geom';
import { ceilingFit, roofFit } from '../core/fit';
import { boxMM } from './util';
import { P_LINE, boxC, flip, prismZY, prop, rad, rectPts, slab, tanDeg, tube, type PartSpec, type PropGet, type V3 } from './props';

/* ------------------------------------------------------------------------------------------------ roofs
 * Every roof is a point component: its centre is the middle of the building, its width runs along the ridge and its
 * depth across it. Turn it with the rotation handle. When it is dropped on a building it sizes itself to the walls
 * (see core/fit.ts). Geometry is in metres, y up from the eaves level, the roof sheets thickened downward.
 */

const RC = 'var(--bc-p-roof)';
const rline = (a: Vec2, b: Vec2, dash?: string): PlanShape => ({ t: 'line', a, b, stroke: RC, sw: 1, ...(dash ? { dash } : {}) });
const routline = (hx: number, hz: number): PlanShape => ({ t: 'poly', closed: true, pts: rectPts(2 * hx, 2 * hz), stroke: RC, sw: 1.4, dash: '7 4' });

const P_WIDTH: ParamDef = { key: 'width', label: 'Length', group: 'Size', min: 1, max: 60, step: 0.05, unit: 'm', hint: 'Along the ridge. Measured on the outside of the walls.' };
const P_DEPTH: ParamDef = { key: 'depth', label: 'Span', group: 'Size', min: 1, max: 40, step: 0.05, unit: 'm', hint: 'Across the ridge, from one eave wall to the other.' };
const P_PITCH: ParamDef = { key: 'pitch', label: 'Pitch', group: 'Shape', min: 5, max: 70, step: 1, unit: '°' };
const P_OVER: ParamDef = { key: 'overhang', label: 'Overhang', group: 'Shape', min: 0, max: 1.5, step: 0.05, unit: 'm' };
const P_THICK: ParamDef = { key: 'thickness', label: 'Thickness', group: 'Shape', min: 0.02, max: 0.4, step: 0.01, unit: 'm' };
const P_FILL: ParamDef = { key: 'gableFill', label: 'Close the gable ends', group: 'Options', type: 'bool', hint: 'Fills the triangle between the walls and the roof.' };

interface RoofSpec {
  id: string;
  label: string;
  icon: string;
  tags?: string[];
  defaults?: Params;
  params?: ParamDef[];
  /** Standard params to leave out. */
  omit?: string[];
  parts(p: PropGet): PartSpec[];
  plan(p: PropGet): PlanShape[];
}

function roof(s: RoofSpec): ComponentDef {
  const defaults: Params = { width: 8, depth: 6, pitch: 30, overhang: 0.4, thickness: 0.12, ...s.defaults };
  const std = [P_WIDTH, P_DEPTH, P_PITCH, P_OVER, P_THICK].filter((q) => !s.omit?.includes(q.key));
  return prop({
    type: `arch.${s.id}`,
    label: s.label,
    pack: 'arch',
    category: 'Roofs',
    icon: s.icon,
    tags: ['roof', ...(s.tags ?? [])],
    layer: 9,
    z: 2.8,
    zLabel: 'Eaves level',
    overlay: true,
    rides: true,
    noCopy: true,
    fit: roofFit,
    defaults,
    params: [...std, ...(s.params ?? [])],
    summary: (p) => `${p.n('width').toFixed(1)} x ${p.n('depth').toFixed(1)} m${s.omit?.includes('pitch') ? '' : `, ${p.n('pitch')}°`}`,
    parts: (p) => s.parts(p),
    plan: (p) => s.plan(p),
  });
}

function dims(p: PropGet) {
  const W = p.n('width');
  const D = p.n('depth');
  const ov = p.n('overhang');
  const T = tanDeg(p.n('pitch'));
  return { W, D, ov, T, th: p.n('thickness'), hx: W / 2 + ov, hz: D / 2 + ov };
}

/** The four planes of a hip roof over a W x D plate at height y0, with `ov` overhang, rising at slope T. */
function hipPlanes(W: number, D: number, ov: number, T: number, y0 = 0): { polys: V3[][]; ridge: [V3, V3] | null; corners: V3[]; R: number } {
  const hx = W / 2 + ov;
  const hz = D / 2 + ov;
  const yE = y0 - ov * T;
  const R = y0 + (Math.min(W, D) / 2) * T;
  const E: V3[] = [[-hx, yE, -hz], [hx, yE, -hz], [hx, yE, hz], [-hx, yE, hz]];
  const half = Math.abs(W - D) / 2;
  if (half < 1e-4) {
    const A: V3 = [0, R, 0];
    return { polys: [[E[0]!, E[1]!, A], [E[1]!, E[2]!, A], [E[2]!, E[3]!, A], [E[3]!, E[0]!, A]], ridge: null, corners: E, R };
  }
  if (W >= D) {
    const P1: V3 = [-half, R, 0];
    const P2: V3 = [half, R, 0];
    return { polys: [[E[0]!, E[1]!, P2, P1], [E[2]!, E[3]!, P1, P2], [E[3]!, E[0]!, P1], [E[1]!, E[2]!, P2]], ridge: [P1, P2], corners: E, R };
  }
  const P1: V3 = [0, R, -half];
  const P2: V3 = [0, R, half];
  return { polys: [[E[0]!, E[3]!, P2, P1], [E[1]!, E[2]!, P2, P1], [E[0]!, E[1]!, P1], [E[2]!, E[3]!, P2]], ridge: [P1, P2], corners: E, R };
}

/** Rods along the ridge and from each corner up to the ridge: the hip and ridge tiles. */
function hipRods(h: ReturnType<typeof hipPlanes>, r = 0.05) {
  const out = [];
  const apexes: V3[] = h.ridge ? [h.ridge[0], h.ridge[1]] : [[0, h.R, 0]];
  if (h.ridge) out.push(tube(h.ridge[0], h.ridge[1], r));
  for (const c of h.corners) {
    const nearest = apexes.reduce((a, b) => (Math.hypot(a[0] - c[0], a[2] - c[2]) < Math.hypot(b[0] - c[0], b[2] - c[2]) ? a : b));
    out.push(tube(c, nearest, r));
  }
  return out;
}

const gable = roof({
  id: 'roof_gable',
  label: 'Gable roof',
  icon: '<path d="M3 15 12 6l9 9"/><path d="M6 13v6h12v-6"/>',
  tags: ['pitched', 'two slopes', 'duo pitch'],
  defaults: { gableFill: true },
  params: [P_FILL],
  parts(p) {
    const { W, D, ov, T, th, hx, hz } = dims(p);
    const R = (D / 2) * T;
    const yE = -ov * T;
    const sheets = [slab([[-hx, yE, -hz], [hx, yE, -hz], [hx, R, 0], [-hx, R, 0]], th), slab([[-hx, R, 0], [hx, R, 0], [hx, yE, hz], [-hx, yE, hz]], th)];
    const out: PartSpec[] = [
      { name: 'Roof sheets', material: 'roofing', g: sheets },
      { name: 'Ridge cap', material: 'roofing', g: boxMM(-hx, R - 0.11 * T, -0.11, hx, R + 0.06, 0.11) },
    ];
    if (p.b('gableFill')) {
      const tri: Vec2[] = [[-D / 2, 0], [D / 2, 0], [0, R]];
      out.push({ name: 'Gable ends', material: 'wall', g: [prismZY(tri, -W / 2, -W / 2 + 0.2), prismZY(tri, W / 2 - 0.2, W / 2)] });
    }
    return out;
  },
  plan(p) {
    const { W, hx, hz } = dims(p);
    return [routline(hx, hz), rline([-hx, 0], [hx, 0]), rline([-W / 2, -hz], [-W / 2, hz], '2 3'), rline([W / 2, -hz], [W / 2, hz], '2 3')];
  },
});

const hip = roof({
  id: 'roof_hip',
  label: 'Hip roof',
  icon: '<path d="M3 17l4-9h10l4 9z"/><path d="M7 8l-4 9M17 8l4 9"/>',
  tags: ['pitched', 'four slopes'],
  parts(p) {
    const { W, D, ov, T, th } = dims(p);
    const h = hipPlanes(W, D, ov, T);
    return [
      { name: 'Roof sheets', material: 'roofing', g: h.polys.map((q) => slab(q, th)) },
      { name: 'Ridge and hips', material: 'roofing', g: hipRods(h) },
    ];
  },
  plan(p) {
    const { W, D, ov, hx, hz } = dims(p);
    const h = hipPlanes(W, D, ov, 1);
    const flat = (v: V3): Vec2 => [v[0], v[2]];
    const lines = h.corners.map((c) => {
      const apex = h.ridge ? (Math.hypot(h.ridge[0][0] - c[0], h.ridge[0][2] - c[2]) < Math.hypot(h.ridge[1][0] - c[0], h.ridge[1][2] - c[2]) ? h.ridge[0] : h.ridge[1]) : ([0, 0, 0] as V3);
      return rline(flat(c), flat(apex));
    });
    return [routline(hx, hz), ...lines, ...(h.ridge ? [rline(flat(h.ridge[0]), flat(h.ridge[1]))] : [])];
  },
});

const pyramid = roof({
  id: 'roof_pyramid',
  label: 'Pyramid roof',
  icon: '<path d="M12 5 3 17h18z"/><path d="M12 5v12"/>',
  tags: ['pitched', 'four slopes', 'point', 'square'],
  defaults: { width: 6, depth: 6 },
  parts(p) {
    const { W, D, ov, T, th, hx, hz } = dims(p);
    const R = (Math.min(W, D) / 2) * T;
    const yE = -ov * T;
    const A: V3 = [0, R, 0];
    const E: V3[] = [[-hx, yE, -hz], [hx, yE, -hz], [hx, yE, hz], [-hx, yE, hz]];
    return [
      { name: 'Roof sheets', material: 'roofing', g: E.map((c, i) => slab([c, E[(i + 1) % 4]!, A], th)) },
      { name: 'Hips', material: 'roofing', g: E.map((c) => tube(c, A, 0.05)) },
    ];
  },
  plan(p) {
    const { hx, hz } = dims(p);
    return [routline(hx, hz), rline([-hx, -hz], [0, 0]), rline([hx, -hz], [0, 0]), rline([hx, hz], [0, 0]), rline([-hx, hz], [0, 0])];
  },
});

const shed = roof({
  id: 'roof_shed',
  label: 'Shed roof',
  icon: '<path d="M3 17V9l18 5v3z"/>',
  tags: ['mono pitch', 'single slope', 'lean-to'],
  defaults: { pitch: 15, gableFill: true },
  params: [P_FILL],
  parts(p) {
    const { W, D, ov, T, th, hx, hz } = dims(p);
    const h = D * T;
    const top: V3[] = [[-hx, h + ov * T, -hz], [hx, h + ov * T, -hz], [hx, -ov * T, hz], [-hx, -ov * T, hz]];
    const out: PartSpec[] = [{ name: 'Roof sheet', material: 'roofing', g: slab(top, th) }];
    if (p.b('gableFill')) {
      const tri: Vec2[] = [[-D / 2, 0], [D / 2, 0], [-D / 2, h]];
      out.push({ name: 'Side walls', material: 'wall', g: [prismZY(tri, -W / 2, -W / 2 + 0.2), prismZY(tri, W / 2 - 0.2, W / 2)] });
    }
    return out;
  },
  plan(p) {
    const { W, D, hx, hz } = dims(p);
    // Arrows point down the slope, towards the low eave on the +y side.
    const arrow = (x: number): PlanShape[] => [rline([x, -D / 4], [x, D / 4]), rline([x - 0.18, D / 4 - 0.25], [x, D / 4]), rline([x + 0.18, D / 4 - 0.25], [x, D / 4])];
    return [routline(hx, hz), ...arrow(-W / 4), ...arrow(W / 4)];
  },
});

const flat = roof({
  id: 'roof_flat',
  label: 'Flat roof',
  icon: '<path d="M3 12h18v3H3z"/><path d="M3 12V8M21 12V8"/>',
  tags: ['parapet', 'terrace', 'slab roof'],
  omit: ['pitch'],
  defaults: { overhang: 0.1, thickness: 0.15, parapet: 0.45 },
  params: [{ key: 'parapet', label: 'Parapet height', group: 'Shape', min: 0, max: 1.5, step: 0.05, unit: 'm', hint: 'Zero for a plain slab edge.' }],
  parts(p) {
    const { th, hx, hz } = dims(p);
    const par = p.n('parapet');
    const pt = 0.2;
    const out: PartSpec[] = [{ name: 'Roof slab', material: 'concrete', g: boxMM(-hx, 0, -hz, hx, th, hz) }];
    if (par > 0.01) {
      out.push({
        name: 'Parapet',
        material: 'wall',
        g: [boxMM(-hx, th, -hz, hx, th + par, -hz + pt), boxMM(-hx, th, hz - pt, hx, th + par, hz), boxMM(-hx, th, -hz + pt, -hx + pt, th + par, hz - pt), boxMM(hx - pt, th, -hz + pt, hx, th + par, hz - pt)],
      });
    }
    return out;
  },
  plan(p) {
    const { hx, hz } = dims(p);
    const par = p.n('parapet') > 0.01;
    return [routline(hx, hz), ...(par ? [{ t: 'poly', closed: true, pts: rectPts(2 * hx - 0.4, 2 * hz - 0.4), stroke: RC, sw: 0.8 } as PlanShape] : []), rline([-hx, -hz], [hx, hz], '2 4'), rline([-hx, hz], [hx, -hz], '2 4')];
  },
});

const gambrel = roof({
  id: 'roof_gambrel',
  label: 'Gambrel (barn) roof',
  icon: '<path d="M4 17l2-6 6-4 6 4 2 6z"/>',
  tags: ['barn', 'two pitches', 'dutch'],
  defaults: { pitch: 25, overhang: 0.3, steep: 62, lowerShare: 0.32, gableFill: true },
  params: [
    { key: 'steep', label: 'Lower slope', group: 'Shape', min: 40, max: 80, step: 1, unit: '°' },
    { key: 'lowerShare', label: 'Lower slope share', group: 'Shape', min: 0.1, max: 0.7, step: 0.01, hint: 'How much of each half of the span the steep part takes.' },
    P_FILL,
  ],
  parts(p) {
    const { W, D, ov, T, th, hx } = dims(p);
    const s = D / 2;
    const steep = p.n('steep');
    const lr = clamp(p.n('lowerShare'), 0.1, 0.7) * s;
    const byL = lr * tanDeg(steep);
    const R = byL + (s - lr) * T;
    const ez = s + ov * Math.cos(rad(steep));
    const ey = -ov * Math.sin(rad(steep));
    // Profile of the left half as (z, y); the right half mirrors it.
    const L: Vec2[] = [[-ez, ey], [-s + lr, byL], [0, R]];
    const at = (q: Vec2, x: number): V3 => [x, q[1], q[0]];
    const sheets: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 2; i++) {
      sheets.push(slab([at(L[i]!, -hx), at(L[i]!, hx), at(L[i + 1]!, hx), at(L[i + 1]!, -hx)], th));
      const m = (q: Vec2): Vec2 => [-q[0], q[1]];
      sheets.push(slab([at(m(L[i]!), -hx), at(m(L[i]!), hx), at(m(L[i + 1]!), hx), at(m(L[i + 1]!), -hx)], th));
    }
    const out: PartSpec[] = [
      { name: 'Roof sheets', material: 'roofing', g: sheets },
      { name: 'Ridge cap', material: 'roofing', g: boxMM(-hx, R - 0.1 * T, -0.1, hx, R + 0.06, 0.1) },
    ];
    if (p.b('gableFill')) {
      const pent: Vec2[] = [[-s, 0], [-s + lr, byL], [0, R], [s - lr, byL], [s, 0]];
      out.push({ name: 'Gable ends', material: 'wall', g: [prismZY(pent, -W / 2, -W / 2 + 0.2), prismZY(pent, W / 2 - 0.2, W / 2)] });
    }
    return out;
  },
  plan(p) {
    const { W, D, hx, hz } = dims(p);
    const s = D / 2;
    const lr = clamp(p.n('lowerShare'), 0.1, 0.7) * s;
    return [routline(hx, hz), rline([-hx, 0], [hx, 0]), rline([-hx, -s + lr], [hx, -s + lr], '4 3'), rline([-hx, s - lr], [hx, s - lr], '4 3'), rline([-W / 2, -hz], [-W / 2, hz], '2 3'), rline([W / 2, -hz], [W / 2, hz], '2 3')];
  },
});

const mansard = roof({
  id: 'roof_mansard',
  label: 'Mansard roof',
  icon: '<path d="M3 17l3-7h12l3 7z"/><path d="M6 10l2-3h8l2 3"/>',
  tags: ['french', 'two pitches', 'four sides'],
  defaults: { width: 8, depth: 6, pitch: 12, overhang: 0.25, steep: 72, run: 0.9 },
  params: [
    { key: 'steep', label: 'Lower slope', group: 'Shape', min: 50, max: 85, step: 1, unit: '°' },
    { key: 'run', label: 'Lower slope width', group: 'Shape', min: 0.3, max: 3, step: 0.05, unit: 'm', hint: 'How far the steep part reaches in from the wall.' },
  ],
  parts(p) {
    const { W, D, ov, T, th } = dims(p);
    const steep = p.n('steep');
    const run = clamp(p.n('run'), 0.2, Math.min(W, D) / 2 - 0.3);
    const byL = run * tanDeg(steep);
    const oh = ov * Math.cos(rad(steep));
    const ey = -ov * Math.sin(rad(steep));
    const ex = W / 2 + oh;
    const ez = D / 2 + oh;
    const bx = W / 2 - run;
    const bz = D / 2 - run;
    const E: V3[] = [[-ex, ey, -ez], [ex, ey, -ez], [ex, ey, ez], [-ex, ey, ez]];
    const B: V3[] = [[-bx, byL, -bz], [bx, byL, -bz], [bx, byL, bz], [-bx, byL, bz]];
    const lower = E.map((e, i) => slab([e, E[(i + 1) % 4]!, B[(i + 1) % 4]!, B[i]!], th));
    const top = hipPlanes(2 * bx, 2 * bz, 0, T, byL);
    return [
      { name: 'Steep sides', material: 'roofing', g: lower },
      { name: 'Top sheets', material: 'roofing', g: top.polys.map((q) => slab(q, th)) },
      { name: 'Ridge and hips', material: 'roofing', g: hipRods(top) },
    ];
  },
  plan(p) {
    const { W, D, hx, hz } = dims(p);
    const run = clamp(p.n('run'), 0.2, Math.min(W, D) / 2 - 0.3);
    return [routline(hx, hz), { t: 'poly', closed: true, pts: rectPts(W - 2 * run, D - 2 * run), stroke: RC, sw: 1 }, rline([-hx, -hz], [-W / 2 + run, -D / 2 + run]), rline([hx, -hz], [W / 2 - run, -D / 2 + run]), rline([hx, hz], [W / 2 - run, D / 2 - run]), rline([-hx, hz], [-W / 2 + run, D / 2 - run])];
  },
});

/** Points on the arch across the span: z from -D/2 to D/2, y the height of the arc. */
function arc(D: number, rise: number, n: number): Vec2[] {
  const hs = D / 2;
  const rs = clamp(rise, 0.05, hs);
  const r = (hs * hs + rs * rs) / (2 * rs);
  const phi0 = Math.atan2(hs, r - rs);
  return Array.from({ length: n + 1 }, (_, i) => {
    const phi = -phi0 + (2 * phi0 * i) / n;
    return [r * Math.sin(phi), rs - r + r * Math.cos(phi)] as Vec2;
  });
}

const barrel = roof({
  id: 'roof_barrel',
  label: 'Barrel (curved) roof',
  icon: '<path d="M3 17c0-6 4-9 9-9s9 3 9 9z"/>',
  tags: ['arched', 'vault', 'curved', 'hangar'],
  omit: ['pitch'],
  defaults: { overhang: 0.25, rise: 1.6, gableFill: true },
  params: [{ key: 'rise', label: 'Rise', group: 'Shape', min: 0.2, max: 12, step: 0.05, unit: 'm', hint: 'Height of the arch above the eaves.' }, P_FILL],
  parts(p) {
    const { W, D, th, hx } = dims(p);
    const pts = arc(D, p.n('rise'), 18);
    const sheets = pts.slice(0, -1).map((q, i) => {
      const r = pts[i + 1]!;
      return slab([[-hx, q[1], q[0]], [hx, q[1], q[0]], [hx, r[1], r[0]], [-hx, r[1], r[0]]], th);
    });
    const out: PartSpec[] = [{ name: 'Roof sheets', material: 'roofing', g: sheets }];
    if (p.b('gableFill')) out.push({ name: 'Gable ends', material: 'wall', g: [prismZY(pts, -W / 2, -W / 2 + 0.2), prismZY(pts, W / 2 - 0.2, W / 2)] });
    return out;
  },
  plan(p) {
    const { W, hx, hz } = dims(p);
    return [routline(hx, hz), rline([-hx, 0], [hx, 0]), rline([-hx, -hz / 2], [hx, -hz / 2], '3 4'), rline([-hx, hz / 2], [hx, hz / 2], '3 4'), rline([-W / 2, -hz], [-W / 2, hz], '2 3'), rline([W / 2, -hz], [W / 2, hz], '2 3')];
  },
});

const dome = roof({
  id: 'roof_dome',
  label: 'Dome roof',
  icon: '<path d="M4 17a8 8 0 0 1 16 0z"/><path d="M12 6V4"/>',
  tags: ['round', 'cupola', 'mosque', 'hemisphere'],
  omit: ['pitch'],
  defaults: { width: 6, depth: 6, overhang: 0.1, thickness: 0.15, rise: 2.4 },
  params: [{ key: 'rise', label: 'Height', group: 'Shape', min: 0.3, max: 12, step: 0.05, unit: 'm' }],
  parts(p) {
    const { hx, hz, th } = dims(p);
    const rise = p.n('rise');
    const outer = new THREE.SphereGeometry(1, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2);
    outer.scale(hx, rise, hz);
    const inner = flip(new THREE.SphereGeometry(1, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2));
    inner.scale(Math.max(0.05, hx - th), Math.max(0.05, rise - th), Math.max(0.05, hz - th));
    const rim = new THREE.RingGeometry(Math.max(hx, hz) - th, Math.max(hx, hz), 40);
    rim.rotateX(-Math.PI / 2);
    rim.scale(hx / Math.max(hx, hz), 1, hz / Math.max(hx, hz));
    return [{ name: 'Shell', material: 'roofing', g: [outer, inner, rim] }];
  },
  plan(p) {
    const { hx, hz } = dims(p);
    const ring = (k: number): Vec2[] => Array.from({ length: 36 }, (_, i) => [Math.cos((i / 36) * Math.PI * 2) * hx * k, Math.sin((i / 36) * Math.PI * 2) * hz * k] as Vec2);
    return [{ t: 'poly', closed: true, pts: ring(1), stroke: RC, sw: 1.4, dash: '7 4' }, { t: 'poly', closed: true, pts: ring(0.5), stroke: RC, sw: 0.8 }, rline([-hx, 0], [hx, 0], '2 4'), rline([0, -hz], [0, hz], '2 4')];
  },
});

export const roofs: ComponentDef[] = [gable, hip, pyramid, shed, flat, gambrel, mansard, barrel, dome];

/* ------------------------------------------------------------------------------------------------ ceilings
 * Ceilings are point components too: a rectangle (width x depth) hung at the ceiling height. Dropped inside a room's
 * floor slab they fit the room. Local y = 0 is the lowest visible surface; the rest sits above it.
 */

const cline = (a: Vec2, b: Vec2, dash = '4 3'): PlanShape => ({ t: 'line', a, b, stroke: P_LINE, sw: 0.7, dash });
const coutline = (W: number, D: number): PlanShape => ({ t: 'poly', closed: true, pts: rectPts(W, D), stroke: P_LINE, sw: 1, dash: '5 3' });
const C_BOARD = '#f4f1ea';

const C_W: ParamDef = { key: 'width', label: 'Width', group: 'Size', min: 0.5, max: 40, step: 0.05, unit: 'm' };
const C_D: ParamDef = { key: 'depth', label: 'Depth', group: 'Size', min: 0.5, max: 40, step: 0.05, unit: 'm' };

interface CeilSpec {
  id: string;
  label: string;
  icon: string;
  tags?: string[];
  defaults?: Params;
  params?: ParamDef[];
  parts(p: PropGet): PartSpec[];
  plan(p: PropGet): PlanShape[];
}

function ceiling(s: CeilSpec): ComponentDef {
  return prop({
    type: `arch.${s.id}`,
    label: s.label,
    pack: 'arch',
    category: 'Ceilings',
    icon: s.icon,
    tags: ['ceiling', ...(s.tags ?? [])],
    layer: 8,
    z: 2.7,
    zLabel: 'Ceiling height',
    overlay: true,
    fit: ceilingFit,
    defaults: { width: 4, depth: 3, ...s.defaults },
    params: [C_W, C_D, ...(s.params ?? [])],
    summary: (p) => `${p.n('width').toFixed(1)} x ${p.n('depth').toFixed(1)} m`,
    parts: (p) => s.parts(p),
    plan: (p) => s.plan(p),
  });
}

/** Four boxes forming a rectangular frame between an outer and an inner rectangle, from y0 to y1. */
function frame(W: number, D: number, b: number, y0: number, y1: number): THREE.BufferGeometry[] {
  const x = W / 2;
  const z = D / 2;
  return [boxMM(-x, y0, -z, x, y1, -z + b), boxMM(-x, y0, z - b, x, y1, z), boxMM(-x, y0, -z + b, -x + b, y1, z - b), boxMM(x - b, y0, -z + b, x, y1, z - b)];
}

const ceilFlat = ceiling({
  id: 'ceiling_flat',
  label: 'Flat ceiling',
  icon: '<rect x="4" y="5" width="16" height="14" rx="1"/>',
  tags: ['plasterboard', 'pop', 'plain'],
  defaults: { cornice: true },
  params: [{ key: 'cornice', label: 'Cornice (edge moulding)', group: 'Options', type: 'bool' }],
  parts(p) {
    const W = p.n('width');
    const D = p.n('depth');
    const out: PartSpec[] = [{ name: 'Board', material: 'wall', color: C_BOARD, g: boxMM(-W / 2, -0.025, -D / 2, W / 2, 0, D / 2) }];
    if (p.b('cornice')) out.push({ name: 'Cornice', material: 'wall', color: C_BOARD, g: frame(W, D, 0.09, -0.09, 0) });
    return out;
  },
  plan: (p) => [coutline(p.n('width'), p.n('depth')), cline([-p.n('width') / 2, -p.n('depth') / 2], [p.n('width') / 2, p.n('depth') / 2], '2 5')],
});

const ceilTray = ceiling({
  id: 'ceiling_tray',
  label: 'Tray (POP) ceiling',
  icon: '<rect x="4" y="5" width="16" height="14" rx="1"/><rect x="8" y="9" width="8" height="6" rx="0.5"/>',
  tags: ['pop', 'plaster of paris', 'false ceiling', 'cove', 'stepped', 'recessed'],
  defaults: { border: 0.5, step: 0.18, cove: true },
  params: [
    { key: 'border', label: 'Border width', group: 'Shape', min: 0.2, max: 1.5, step: 0.05, unit: 'm' },
    { key: 'step', label: 'Step up', group: 'Shape', min: 0.05, max: 0.6, step: 0.01, unit: 'm', hint: 'How far the centre panel is raised.' },
    { key: 'cove', label: 'Cove light', group: 'Options', type: 'bool', hint: 'A glowing strip around the recess.' },
  ],
  parts(p) {
    const W = p.n('width');
    const D = p.n('depth');
    const b = Math.min(p.n('border'), W / 2 - 0.1, D / 2 - 0.1);
    const st = p.n('step');
    const iw = W - 2 * b;
    const id = D - 2 * b;
    const out: PartSpec[] = [
      { name: 'Border', material: 'wall', color: C_BOARD, g: frame(W, D, b, -0.025, 0) },
      { name: 'Risers', material: 'wall', color: C_BOARD, g: frame(iw + 0.08, id + 0.08, 0.04, 0, st) },
      { name: 'Centre panel', material: 'wall', color: C_BOARD, g: boxMM(-iw / 2, st, -id / 2, iw / 2, st + 0.025, id / 2) },
    ];
    if (p.b('cove')) out.push({ name: 'Cove light', material: 'light', g: frame(iw + 0.04, id + 0.04, 0.04, st - 0.03, st - 0.005) });
    return out;
  },
  plan(p) {
    const W = p.n('width');
    const D = p.n('depth');
    const b = Math.min(p.n('border'), W / 2 - 0.1, D / 2 - 0.1);
    return [coutline(W, D), { t: 'poly', closed: true, pts: rectPts(W - 2 * b, D - 2 * b), stroke: P_LINE, sw: 0.8, dash: '4 3' }];
  },
});

const ceilCoffer = ceiling({
  id: 'ceiling_coffered',
  label: 'Coffered ceiling',
  icon: '<rect x="4" y="5" width="16" height="14" rx="1"/><path d="M9.3 5v14M14.7 5v14M4 9.7h16M4 14.3h16"/>',
  tags: ['coffer', 'panels', 'grid beams'],
  defaults: { cell: 1, beam: 0.12, drop: 0.15 },
  params: [
    { key: 'cell', label: 'Panel size', group: 'Shape', min: 0.4, max: 3, step: 0.05, unit: 'm' },
    { key: 'beam', label: 'Beam width', group: 'Shape', min: 0.04, max: 0.4, step: 0.01, unit: 'm' },
    { key: 'drop', label: 'Beam depth', group: 'Shape', min: 0.04, max: 0.5, step: 0.01, unit: 'm' },
  ],
  parts(p) {
    const W = p.n('width');
    const D = p.n('depth');
    const nx = Math.max(1, Math.round(W / p.n('cell')));
    const nz = Math.max(1, Math.round(D / p.n('cell')));
    const bw = p.n('beam');
    const drop = p.n('drop');
    const beams: THREE.BufferGeometry[] = [];
    for (let i = 0; i <= nx; i++) {
      const x = -W / 2 + (i * W) / nx;
      beams.push(boxMM(Math.max(-W / 2, x - bw / 2), -drop, -D / 2, Math.min(W / 2, x + bw / 2), 0, D / 2));
    }
    for (let j = 0; j <= nz; j++) {
      const z = -D / 2 + (j * D) / nz;
      beams.push(boxMM(-W / 2, -drop, Math.max(-D / 2, z - bw / 2), W / 2, 0, Math.min(D / 2, z + bw / 2)));
    }
    return [
      { name: 'Panels', material: 'wall', color: C_BOARD, g: boxMM(-W / 2, 0, -D / 2, W / 2, 0.025, D / 2) },
      { name: 'Beams', material: 'wall', color: '#ebe6dc', g: beams },
    ];
  },
  plan(p) {
    const W = p.n('width');
    const D = p.n('depth');
    const nx = Math.max(1, Math.round(W / p.n('cell')));
    const nz = Math.max(1, Math.round(D / p.n('cell')));
    const out: PlanShape[] = [coutline(W, D)];
    for (let i = 1; i < nx; i++) out.push(cline([-W / 2 + (i * W) / nx, -D / 2], [-W / 2 + (i * W) / nx, D / 2]));
    for (let j = 1; j < nz; j++) out.push(cline([-W / 2, -D / 2 + (j * D) / nz], [W / 2, -D / 2 + (j * D) / nz]));
    return out;
  },
});

const ceilGrid = ceiling({
  id: 'ceiling_grid',
  label: 'Suspended tile ceiling',
  icon: '<rect x="4" y="5" width="16" height="14" rx="1"/><path d="M8 5v14M12 5v14M16 5v14M4 9h16M4 13h16M4 17h16"/>',
  tags: ['office', 'acoustic', 'grid', 't-bar', 'drop ceiling'],
  defaults: { tile: 0.6 },
  params: [{ key: 'tile', label: 'Tile size', group: 'Shape', min: 0.3, max: 1.2, step: 0.05, unit: 'm' }],
  parts(p) {
    const W = p.n('width');
    const D = p.n('depth');
    const t = p.n('tile');
    const nx = Math.max(1, Math.round(W / t));
    const nz = Math.max(1, Math.round(D / t));
    const bars: THREE.BufferGeometry[] = [];
    const bw = 0.024;
    for (let i = 0; i <= nx; i++) {
      const x = -W / 2 + (i * W) / nx;
      bars.push(boxMM(Math.max(-W / 2, x - bw / 2), -0.03, -D / 2, Math.min(W / 2, x + bw / 2), 0, D / 2));
    }
    for (let j = 0; j <= nz; j++) {
      const z = -D / 2 + (j * D) / nz;
      bars.push(boxMM(-W / 2, -0.03, Math.max(-D / 2, z - bw / 2), W / 2, 0, Math.min(D / 2, z + bw / 2)));
    }
    return [
      { name: 'Tiles', material: 'plastic', color: '#f2f2ef', g: boxMM(-W / 2, -0.012, -D / 2, W / 2, 0.01, D / 2) },
      { name: 'Grid', material: 'steel', color: '#e4e7ec', g: bars },
    ];
  },
  plan(p) {
    const W = p.n('width');
    const D = p.n('depth');
    const t = p.n('tile');
    const nx = Math.max(1, Math.round(W / t));
    const nz = Math.max(1, Math.round(D / t));
    const out: PlanShape[] = [coutline(W, D)];
    for (let i = 1; i < nx; i++) out.push(cline([-W / 2 + (i * W) / nx, -D / 2], [-W / 2 + (i * W) / nx, D / 2], '1 3'));
    for (let j = 1; j < nz; j++) out.push(cline([-W / 2, -D / 2 + (j * D) / nz], [W / 2, -D / 2 + (j * D) / nz], '1 3'));
    return out;
  },
});

const ceilBeams = ceiling({
  id: 'ceiling_beams',
  label: 'Exposed beam ceiling',
  icon: '<rect x="4" y="5" width="16" height="14" rx="1"/><path d="M8 5v14M12 5v14M16 5v14"/>',
  tags: ['timber', 'wood beams', 'rustic', 'rafters'],
  defaults: { spacing: 0.9, beamW: 0.12, beamH: 0.2 },
  params: [
    { key: 'spacing', label: 'Beam spacing', group: 'Shape', min: 0.3, max: 3, step: 0.05, unit: 'm' },
    { key: 'beamW', label: 'Beam width', group: 'Shape', min: 0.05, max: 0.4, step: 0.01, unit: 'm' },
    { key: 'beamH', label: 'Beam depth', group: 'Shape', min: 0.08, max: 0.6, step: 0.01, unit: 'm' },
  ],
  parts(p) {
    const W = p.n('width');
    const D = p.n('depth');
    const n = Math.max(2, Math.round(W / p.n('spacing')));
    const bw = p.n('beamW');
    const bh = p.n('beamH');
    const beams = Array.from({ length: n }, (_, i) => {
      const x = -W / 2 + ((i + 0.5) * W) / n;
      return boxMM(x - bw / 2, -bh, -D / 2, x + bw / 2, 0, D / 2);
    });
    return [
      { name: 'Board', material: 'wall', color: C_BOARD, g: boxMM(-W / 2, 0, -D / 2, W / 2, 0.025, D / 2) },
      { name: 'Beams', material: 'wood', g: beams },
    ];
  },
  plan(p) {
    const W = p.n('width');
    const D = p.n('depth');
    const n = Math.max(2, Math.round(W / p.n('spacing')));
    return [coutline(W, D), ...Array.from({ length: n }, (_, i): PlanShape => cline([-W / 2 + ((i + 0.5) * W) / n, -D / 2], [-W / 2 + ((i + 0.5) * W) / n, D / 2], '6 2'))];
  },
});

const ceilVault = ceiling({
  id: 'ceiling_vault',
  label: 'Vaulted (arched) ceiling',
  icon: '<path d="M4 18h16"/><path d="M4 18c0-7 3-10 8-10s8 3 8 10"/><path d="M12 8v10"/>',
  tags: ['barrel', 'arch', 'curved'],
  defaults: { rise: 0.8 },
  params: [{ key: 'rise', label: 'Rise', group: 'Shape', min: 0.1, max: 4, step: 0.05, unit: 'm', hint: 'Height of the arch above the ceiling line.' }],
  parts(p) {
    const W = p.n('width');
    const D = p.n('depth');
    const th = 0.04;
    const pts = arc(D, Math.min(p.n('rise'), D / 2), 16);
    const sheets = pts.slice(0, -1).map((q, i) => {
      const r = pts[i + 1]!;
      return slab([[-W / 2, q[1] + th, q[0]], [W / 2, q[1] + th, q[0]], [W / 2, r[1] + th, r[0]], [-W / 2, r[1] + th, r[0]]], th);
    });
    return [{ name: 'Vault', material: 'wall', color: C_BOARD, g: sheets }];
  },
  plan: (p) => [coutline(p.n('width'), p.n('depth')), cline([-p.n('width') / 2, 0], [p.n('width') / 2, 0], '8 3'), cline([-p.n('width') / 2, -p.n('depth') / 4], [p.n('width') / 2, -p.n('depth') / 4], '2 4'), cline([-p.n('width') / 2, p.n('depth') / 4], [p.n('width') / 2, p.n('depth') / 4], '2 4')],
});

const ceilPitched = ceiling({
  id: 'ceiling_pitched',
  label: 'Pitched (cathedral) ceiling',
  icon: '<path d="M3 17 12 7l9 10"/><path d="M12 7v10"/>',
  tags: ['cathedral', 'sloped', 'gable', 'open to roof'],
  defaults: { rise: 1.2, beams: true },
  params: [
    { key: 'rise', label: 'Rise', group: 'Shape', min: 0.1, max: 5, step: 0.05, unit: 'm', hint: 'Height of the ridge above the ceiling line.' },
    { key: 'beams', label: 'Tie beams', group: 'Options', type: 'bool' },
  ],
  parts(p) {
    const W = p.n('width');
    const D = p.n('depth');
    const R = p.n('rise');
    const th = 0.04;
    const sheets = [
      slab([[-W / 2, th, -D / 2], [W / 2, th, -D / 2], [W / 2, R + th, 0], [-W / 2, R + th, 0]], th),
      slab([[-W / 2, R + th, 0], [W / 2, R + th, 0], [W / 2, th, D / 2], [-W / 2, th, D / 2]], th),
    ];
    const out: PartSpec[] = [{ name: 'Slopes', material: 'wall', color: C_BOARD, g: sheets }];
    if (p.b('beams')) {
      const n = Math.max(2, Math.round(W / 1.2));
      out.push({ name: 'Tie beams', material: 'wood', g: Array.from({ length: n }, (_, i) => boxC(-W / 2 + ((i + 0.5) * W) / n, -0.07, 0, 0.1, 0.14, D)) });
    }
    return out;
  },
  plan: (p) => [coutline(p.n('width'), p.n('depth')), cline([-p.n('width') / 2, 0], [p.n('width') / 2, 0], '8 3')],
});

export const ceilings: ComponentDef[] = [ceilFlat, ceilTray, ceilCoffer, ceilGrid, ceilBeams, ceilVault, ceilPitched];
