import * as THREE from 'three';
import type { ComponentDef, Entity, Pack, Part, Params, PlanShape, TemplateDef, Vec2 } from '../core/types';
import { add, centroid, dist, mul, norm, polygonArea, sub } from '../core/geom';
import { alongZ, alongX, boxMM, circlePts, cylY, extrudePlan, frameOf, hollowCyl, merge, mm, num, planShape, shift } from './util';

const INK = 'var(--bc-p-ink)';
const FLANGE = 1.6; // flange radius as a multiple of pipe radius, shared by pipes, valves and nozzles

/** Cylinder or tube along X from x0 to x1, centred on (y, z). */
const cx = (rOut: number, rIn: number, x0: number, x1: number, y = 0, z = 0, seg = 40) => shift(alongX(hollowCyl(rOut, rIn, x1 - x0, seg)), x0, y, z);
/** Cylinder or tube along Z from z0 to z1, centred on (x, y). */
const cz = (rOut: number, rIn: number, z0: number, z1: number, x = 0, y = 0, seg = 40) => shift(alongZ(hollowCyl(rOut, rIn, z1 - z0, seg)), x, y, z0);
const rect = (x0: number, z0: number, x1: number, z1: number): Vec2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const box = (x0: number, z0: number, x1: number, z1: number, fill: string, dash?: string): PlanShape => ({ t: 'poly', closed: true, pts: rect(x0, z0, x1, z1), fill, stroke: INK, sw: 1, ...(dash ? { dash } : {}) });

export const MOTOR_DEFAULTS = { diameter: 220, length: 420, axis: 180 };
export const PUMP_DEFAULTS = { casing: 300, suction: 100, discharge: 80, axis: 180 };

export function motorDims(p: Params) {
  const D = mm(p.diameter, 220);
  return { D, R: D / 2, L: mm(p.length, 420), axis: Math.max(mm(p.axis, 180), D / 2 + 0.02) };
}

export function pumpDims(p: Params) {
  const Rc = mm(p.casing, 300) / 2;
  const Tc = Rc * 0.6;
  const xc0 = 0.22;
  const xc1 = xc0 + Tc;
  return {
    Rc, Tc, xc0, xc1,
    axis: Math.max(mm(p.axis, 180), Rc + 0.02),
    rs: mm(p.suction, 100) / 2,
    rd: mm(p.discharge, 80) / 2,
    xs: xc1 + 0.16, // suction flange face
    xn: xc0 + Tc / 2, // discharge nozzle centre
    zd: Rc + 0.14, // discharge flange face
  };
}

const base: ComponentDef = {
  type: 'mech.base',
  label: 'Base plate',
  pack: 'mech',
  category: 'Structure',
  kind: 'polygon',
  layer: 1,
  z: 0,
  zLabel: 'Underside level',
  dropSize: [1.4, 0.8],
  icon: '<rect x="3" y="13" width="18" height="5" rx="1"/><path d="M6 15.5h.01M18 15.5h.01" stroke-width="2.4"/>',
  defaults: { thickness: 30 },
  params: [{ key: 'thickness', label: 'Thickness', min: 6, max: 120, step: 1, unit: 'mm' }],
  summary: (e) => `${e.points ? polygonArea(e.points).toFixed(2) : '?'} m2, T ${num(e.params.thickness, 30)} mm`,
  build({ entity: e }) {
    const pts = e.points;
    if (!pts || pts.length < 3) return { parts: [] };
    const holes = holesOf(pts).map(([x, y]) => circlePts(x, y, 0.009, 14));
    return {
      parts: [{ name: 'Plate', geometry: extrudePlan(planShape(pts, holes), mm(e.params.thickness, 30)), material: 'steel' }],
      position: [0, e.z, 0],
      rotationY: 0,
    };
  },
  plan({ entity: e }) {
    const pts = e.points;
    if (!pts || pts.length < 3) return [];
    return [
      { t: 'poly', closed: true, pts, fill: 'var(--bc-p-faint)', stroke: INK, sw: 1 },
      ...holesOf(pts).map((h): PlanShape => ({ t: 'circle', c: h, r: 0.009, fill: 'var(--bc-p-paper)', stroke: INK, sw: 0.8 })),
    ];
  },
};

/** Bolt-hole centres near each corner of a small convex plate. */
function holesOf(pts: Vec2[]): Vec2[] {
  if (pts.length > 8 || polygonArea(pts) < 0.05) return [];
  const c = centroid(pts);
  return pts.map((p) => add(p, mul(norm(sub(c, p)), 0.045)));
}

const motor: ComponentDef = {
  type: 'mech.motor',
  label: 'Electric motor',
  pack: 'mech',
  category: 'Drives',
  kind: 'point',
  layer: 3,
  z: 0,
  zLabel: 'Base level',
  icon: '<rect x="3" y="8" width="13" height="8" rx="1"/><path d="M16 12h5M6 8v8M9 8v8M12 8v8"/>',
  defaults: { ...MOTOR_DEFAULTS },
  params: [
    { key: 'diameter', label: 'Frame diameter', min: 100, max: 500, step: 10, unit: 'mm' },
    { key: 'length', label: 'Length', min: 200, max: 900, step: 10, unit: 'mm' },
    { key: 'axis', label: 'Shaft height', min: 100, max: 400, step: 5, unit: 'mm' },
  ],
  summary: (e) => `D ${num(e.params.diameter, 220)} mm, L ${num(e.params.length, 420)} mm, shaft at ${num(e.params.axis, 180)} mm`,
  build({ entity: e }) {
    const { R, L, axis } = motorDims(e.params);
    const blue = '#2563eb';
    const finStep = (L - 0.2) / 8;
    const fins = merge(Array.from({ length: 9 }, (_, i) => cx(R + 0.008, R - 0.004, -L + 0.06 + i * finStep, -L + 0.068 + i * finStep, axis, 0, 32)));
    const feet = merge([
      boxMM(-L + 0.1, 0, -R * 0.9, -0.1, axis - R + 0.03, R * 0.9),
      boxMM(-L + 0.07, 0, -R - 0.05, -0.07, 0.025, -R * 0.55),
      boxMM(-L + 0.07, 0, R * 0.55, -0.07, 0.025, R + 0.05),
    ]);
    const parts: Part[] = [
      { name: 'Housing', geometry: cx(R, 0, -L, 0, axis), material: 'plastic', color: blue },
      { name: 'Cooling fins', geometry: fins, material: 'plastic', color: '#3b82f6', explode: [-0.12, 0, 0] },
      { name: 'Drive-end bell', geometry: cx(R * 1.03, 0, -0.035, 0, axis), material: 'plastic', color: '#1d4ed8', explode: [0.1, 0, 0] },
      { name: 'Fan cover', geometry: cx(R * 0.92, 0, -L - 0.08, -L, axis), material: 'darksteel', explode: [-0.28, 0, 0] },
      { name: 'Shaft', geometry: merge([cx(0.019, 0, 0, 0.09, axis, 0, 24), boxMM(0.03, axis + 0.017, -0.004, 0.08, axis + 0.023, 0.004)]), material: 'steel', explode: [0.28, 0, 0] },
      { name: 'Feet', geometry: feet, material: 'plastic', color: '#1e40af', explode: [0, -0.1, 0] },
      { name: 'Terminal box', geometry: boxMM(-L * 0.65, axis + R - 0.015, -0.07, -L * 0.3, axis + R + 0.09, 0.07), material: 'darksteel', explode: [0, 0.25, 0] },
    ];
    return { parts };
  },
  plan({ entity: e }) {
    const { R, L } = motorDims(e.params);
    const out: PlanShape[] = [box(-L, -R, 0, R, 'rgb(59 130 246 / 0.28)'), box(-L - 0.08, -R * 0.92, -L, R * 0.92, 'var(--bc-p-faint)'), box(-L * 0.65, -0.07, -L * 0.3, 0.07, 'rgb(59 130 246 / 0.5)'), { t: 'line', a: [0, 0], b: [0.09, 0], stroke: INK, sw: 2 }];
    for (let i = 0; i < 9; i++) out.push({ t: 'line', a: [-L + 0.064 + i * ((L - 0.2) / 8), -R], b: [-L + 0.064 + i * ((L - 0.2) / 8), R], stroke: 'var(--bc-p-line)', sw: 0.8 });
    return out;
  },
};

const pump: ComponentDef = {
  type: 'mech.pump',
  label: 'Centrifugal pump',
  pack: 'mech',
  category: 'Drives',
  kind: 'point',
  layer: 3,
  z: 0,
  zLabel: 'Base level',
  icon: '<circle cx="12" cy="13" r="5"/><path d="M12 8V4h5M3 13h4M12 13l3-2"/>',
  defaults: { ...PUMP_DEFAULTS },
  params: [
    { key: 'casing', label: 'Casing diameter', min: 160, max: 600, step: 10, unit: 'mm' },
    { key: 'suction', label: 'Suction pipe OD', min: 50, max: 250, step: 5, unit: 'mm' },
    { key: 'discharge', label: 'Discharge pipe OD', min: 40, max: 200, step: 5, unit: 'mm' },
    { key: 'axis', label: 'Shaft height', min: 100, max: 400, step: 5, unit: 'mm' },
  ],
  summary: (e) => `Casing ${num(e.params.casing, 300)} mm, suction ${num(e.params.suction, 100)}, discharge ${num(e.params.discharge, 80)} mm`,
  build({ entity: e }) {
    const d = pumpDims(e.params);
    const { Rc, xc0, xc1, axis, rs, rd, xs, xn, zd } = d;
    const wall = 0.005;
    const vanes = merge(Array.from({ length: 6 }, (_, k) => {
      const g = boxMM(xc0 + 0.02, 0, -0.003, xc1 - 0.02, Rc * 0.75, 0.003);
      g.rotateX((k * Math.PI) / 3);
      g.translate(0, axis, 0);
      return g;
    }));
    const parts: Part[] = [
      { name: 'Shaft', geometry: cx(0.018, 0, -0.08, 0.12, axis, 0, 24), material: 'steel', explode: [-0.2, 0, 0] },
      { name: 'Coupling', geometry: cx(0.045, 0, -0.1, 0.02, axis, 0, 28), material: 'plastic', color: '#f59e0b', explode: [-0.12, 0, 0] },
      { name: 'Bearing housing', geometry: cx(0.07, 0, 0, xc0, axis), material: 'darksteel', explode: [0, 0, 0] },
      { name: 'Pedestal', geometry: boxMM(0.03, 0, -0.07, 0.19, axis - 0.05, 0.07), material: 'darksteel', explode: [0, -0.12, 0] },
      { name: 'Impeller', geometry: merge([cx(Rc * 0.8, 0, xc0 + 0.015, xc1 - 0.015, axis, 0, 36), vanes]), material: 'brass', explode: [0.2, 0, 0] },
      { name: 'Casing', geometry: cx(Rc, 0, xc0, xc1, axis), material: 'plastic', color: '#16a34a', explode: [0.38, 0, 0] },
      { name: 'Suction nozzle', geometry: merge([cx(rs, rs - wall, xc1 - 0.01, xs, axis), cx(rs * FLANGE, rs - wall, xs - 0.02, xs, axis)]), material: 'steel', explode: [0.6, 0, 0] },
      { name: 'Discharge nozzle', geometry: merge([cz(rd, rd - wall, Rc * 0.7, zd, xn, axis), cz(rd * FLANGE, rd - wall, zd - 0.02, zd, xn, axis)]), material: 'steel', explode: [0, 0, 0.35] },
    ];
    return { parts };
  },
  plan({ entity: e }) {
    const { Rc, xc0, xc1, rs, rd, xs, xn, zd } = pumpDims(e.params);
    return [
      box(0.03, -0.07, xc0, 0.07, 'var(--bc-p-faint)'),
      box(xc0, -Rc, xc1, Rc, 'rgb(22 163 74 / 0.26)'),
      box(xc1, -rs, xs, rs, 'var(--bc-p-fill)'),
      box(xs - 0.02, -rs * FLANGE, xs, rs * FLANGE, 'var(--bc-p-fill)'),
      box(xn - rd, Rc * 0.7, xn + rd, zd, 'var(--bc-p-fill)'),
      box(xn - rd * FLANGE, zd - 0.02, xn + rd * FLANGE, zd, 'var(--bc-p-fill)'),
      box(-0.1, -0.045, 0.02, 0.045, 'rgb(245 158 11 / 0.34)'),
      { t: 'line', a: [-0.08, 0], b: [0.12, 0], stroke: INK, sw: 1.6 },
    ];
  },
};

const valve: ComponentDef = {
  type: 'mech.valve',
  label: 'Gate valve',
  pack: 'mech',
  category: 'Piping',
  kind: 'point',
  layer: 4,
  z: 0.2,
  zLabel: 'Axis level',
  icon: '<path d="M3 14h18M7 11l5 3-5 3zM17 11l-5 3 5 3zM12 14V6M9 6h6"/>',
  defaults: { diameter: 100 },
  params: [{ key: 'diameter', label: 'Pipe OD', min: 40, max: 300, step: 5, unit: 'mm' }],
  summary: (e) => `OD ${num(e.params.diameter, 100)} mm, length ${(num(e.params.diameter, 100) * 2.3).toFixed(0)} mm`,
  build({ entity: e }) {
    const D = mm(e.params.diameter, 100);
    const r = D / 2;
    const L = D * 2.3;
    const ft = 0.025;
    const wheel = (() => {
      const y = 4.0 * r;
      const t = new THREE.TorusGeometry(1.25 * r, 0.13 * r, 8, 32);
      t.rotateX(Math.PI / 2);
      t.translate(0, y, 0);
      return merge([t, boxMM(-1.25 * r, y - 0.05 * r, -0.05 * r, 1.25 * r, y + 0.05 * r, 0.05 * r), boxMM(-0.05 * r, y - 0.05 * r, -1.25 * r, 0.05 * r, y + 0.05 * r, 1.25 * r)]);
    })();
    return {
      parts: [
        { name: 'Body', geometry: cx(1.25 * r, 0, -L / 2 + ft, L / 2 - ft, 0, 0, 32), material: 'darksteel', explode: [0, 0, 0] },
        { name: 'Inlet flange', geometry: cx(FLANGE * r, 0, -L / 2, -L / 2 + ft, 0, 0, 32), material: 'steel', explode: [-0.14, 0, 0] },
        { name: 'Outlet flange', geometry: cx(FLANGE * r, 0, L / 2 - ft, L / 2, 0, 0, 32), material: 'steel', explode: [0.14, 0, 0] },
        { name: 'Bonnet', geometry: cylY(0.7 * r, 2.0 * r, 24), material: 'darksteel', explode: [0, 0.12, 0] },
        { name: 'Stem', geometry: shift(cylY(0.15 * r, 2.2 * r, 12), 0, 2.0 * r, 0), material: 'steel', explode: [0, 0.22, 0] },
        { name: 'Handwheel', geometry: wheel, material: 'plastic', color: '#dc2626', explode: [0, 0.34, 0] },
      ],
    };
  },
  plan({ entity: e }) {
    const D = mm(e.params.diameter, 100);
    const r = D / 2;
    const L = D * 2.3;
    return [
      box(-L / 2, -1.25 * r, L / 2, 1.25 * r, 'var(--bc-p-faint)'),
      box(-L / 2, -FLANGE * r, -L / 2 + 0.025, FLANGE * r, 'var(--bc-p-line)'),
      box(L / 2 - 0.025, -FLANGE * r, L / 2, FLANGE * r, 'var(--bc-p-line)'),
      { t: 'circle', c: [0, 0], r: 1.25 * r, stroke: '#dc2626', sw: 1.4, fill: 'rgba(220,38,38,0.08)' },
      { t: 'line', a: [-1.25 * r, 0], b: [1.25 * r, 0], stroke: '#dc2626', sw: 1 },
      { t: 'line', a: [0, -1.25 * r], b: [0, 1.25 * r], stroke: '#dc2626', sw: 1 },
    ];
  },
};

const pipe: ComponentDef = {
  type: 'mech.pipe',
  label: 'Pipe run',
  pack: 'mech',
  category: 'Piping',
  kind: 'linear',
  layer: 4,
  z: 0.2,
  zLabel: 'Axis level',
  dropLength: 1,
  chain: false,
  icon: '<path d="M3 10h18v4H3z"/><path d="M6 8v8M18 8v8"/>',
  defaults: { diameter: 100, wall: 4, flanged: true },
  params: [
    { key: 'diameter', label: 'Outside diameter', min: 20, max: 400, step: 5, unit: 'mm' },
    { key: 'wall', label: 'Wall thickness', min: 1, max: 20, step: 0.5, unit: 'mm' },
    { key: 'flanged', label: 'Flanged ends', type: 'bool' },
  ],
  summary: (e) => `OD ${num(e.params.diameter, 100)} mm, wall ${num(e.params.wall, 4)} mm, L ${e.points ? dist(e.points[0]!, e.points[1]!).toFixed(2) : '?'} m`,
  build({ entity: e }) {
    const f = frameOf(e.points);
    if (!f) return { parts: [] };
    const r = mm(e.params.diameter, 100) / 2;
    const rIn = Math.max(0.002, r - mm(e.params.wall, 4));
    const parts: Part[] = [{ name: 'Pipe', geometry: cx(r, rIn, 0, f.L), material: 'steel' }];
    if (e.params.flanged === true && f.L > 0.12) {
      parts.push(
        { name: 'Flange A', geometry: cx(r * FLANGE, rIn, 0, 0.022, 0, 0, 36), material: 'darksteel', explode: [-0.12, 0, 0] },
        { name: 'Flange B', geometry: cx(r * FLANGE, rIn, f.L - 0.022, f.L, 0, 0, 36), material: 'darksteel', explode: [0.12, 0, 0] },
      );
    }
    return { parts, position: [f.a[0], e.z, f.a[1]], rotationY: -f.angle };
  },
  plan({ entity: e }) {
    const f = frameOf(e.points);
    if (!f) return [];
    const w = Math.max(0.05, mm(e.params.diameter, 100));
    const P = (x: number, s: number): Vec2 => add(add(f.a, mul(f.dir, x)), mul(f.nrm, s));
    const out: PlanShape[] = [
      { t: 'poly', closed: true, pts: [P(0, -w / 2), P(f.L, -w / 2), P(f.L, w / 2), P(0, w / 2)], fill: 'var(--bc-p-fill)', stroke: INK, sw: 1 },
      { t: 'line', a: P(0, 0), b: P(f.L, 0), stroke: 'var(--bc-p-line)', sw: 0.8, dash: '6 3' },
    ];
    if (e.params.flanged === true && f.L > 0.12) {
      const fw = w * FLANGE;
      out.push({ t: 'line', a: P(0.011, -fw / 2), b: P(0.011, fw / 2), stroke: INK, sw: 1.6 }, { t: 'line', a: P(f.L - 0.011, -fw / 2), b: P(f.L - 0.011, fw / 2), stroke: INK, sw: 1.6 });
    }
    return out;
  },
};

const shaft: ComponentDef = {
  type: 'mech.shaft',
  label: 'Shaft',
  pack: 'mech',
  category: 'Rotating parts',
  kind: 'linear',
  layer: 4,
  z: 0.2,
  zLabel: 'Axis level',
  dropLength: 0.8,
  icon: '<path d="M2 12h20M5 9v6M19 9v6"/>',
  defaults: { diameter: 40 },
  params: [{ key: 'diameter', label: 'Diameter', min: 8, max: 200, step: 1, unit: 'mm' }],
  summary: (e) => `D ${num(e.params.diameter, 40)} mm, L ${e.points ? dist(e.points[0]!, e.points[1]!).toFixed(2) : '?'} m`,
  build({ entity: e }) {
    const f = frameOf(e.points);
    if (!f) return { parts: [] };
    const r = mm(e.params.diameter, 40) / 2;
    const L = f.L;
    const body = L > 0.4 ? merge([cx(r, 0, 0.08, L - 0.08, 0, 0, 32), cx(r * 0.8, 0, 0, 0.081, 0, 0, 32), cx(r * 0.8, 0, L - 0.081, L, 0, 0, 32)]) : cx(r, 0, 0, L, 0, 0, 32);
    return {
      parts: [
        { name: 'Shaft', geometry: body, material: 'steel' },
        { name: 'Key', geometry: boxMM(L / 2 - 0.03, r - 0.003, -0.004, L / 2 + 0.03, r + 0.005, 0.004), material: 'brass', explode: [0, 0.15, 0] },
      ],
      position: [f.a[0], e.z, f.a[1]],
      rotationY: -f.angle,
    };
  },
  plan({ entity: e }) {
    const f = frameOf(e.points);
    if (!f) return [];
    const w = Math.max(0.03, mm(e.params.diameter, 40));
    const P = (x: number, s: number): Vec2 => add(add(f.a, mul(f.dir, x)), mul(f.nrm, s));
    return [
      { t: 'poly', closed: true, pts: [P(0, -w / 2), P(f.L, -w / 2), P(f.L, w / 2), P(0, w / 2)], fill: 'var(--bc-p-fill)', stroke: INK, sw: 1 },
      { t: 'line', a: P(-0.02, 0), b: P(f.L + 0.02, 0), stroke: 'var(--bc-p-line)', sw: 0.8, dash: '8 3 2 3' },
    ];
  },
};

const bearing: ComponentDef = {
  type: 'mech.bearing',
  label: 'Pillow block bearing',
  pack: 'mech',
  category: 'Rotating parts',
  kind: 'point',
  layer: 3,
  z: 0,
  zLabel: 'Base level',
  icon: '<circle cx="12" cy="11" r="6"/><circle cx="12" cy="11" r="2.4"/><path d="M4 20h16"/>',
  defaults: { bore: 40 },
  params: [{ key: 'bore', label: 'Bore (shaft diameter)', min: 12, max: 120, step: 2, unit: 'mm' }],
  summary: (e) => `Bore ${num(e.params.bore, 40)} mm`,
  build({ entity: e }) {
    const { rIn, rOut, rH, hw, w, axis } = bearingDims(e.params);
    const rO = rIn + (rOut - rIn) * 0.72;
    const rI = rIn + (rOut - rIn) * 0.28;
    const br = (rO - rI) / 2;
    const rc = (rO + rI) / 2;
    const balls = merge(Array.from({ length: 9 }, (_, i) => {
      const a = (i / 9) * Math.PI * 2;
      return shift(new THREE.SphereGeometry(br, 12, 8), 0, axis + Math.cos(a) * rc, Math.sin(a) * rc);
    }));
    return {
      parts: [
        { name: 'Housing', geometry: merge([cx(rH, rOut - 0.0005, -hw / 2, hw / 2, axis, 0), boxMM(-hw / 2, 0, -rH * 2.1, hw / 2, axis - rH * 0.7, rH * 2.1)]), material: 'plastic', color: '#475569', explode: [-0.14, 0, 0] },
        { name: 'Outer ring', geometry: cx(rOut, rO, -w / 2, w / 2, axis, 0), material: 'steel', explode: [-0.07, 0, 0] },
        { name: 'Balls', geometry: balls, material: 'brass', explode: [0, 0, 0] },
        { name: 'Inner ring', geometry: cx(rI, rIn, -w / 2, w / 2, axis, 0), material: 'steel', explode: [0.07, 0, 0] },
      ],
    };
  },
  plan({ entity: e }) {
    const { rH, hw } = bearingDims(e.params);
    return [box(-hw / 2, -rH * 2.1, hw / 2, rH * 2.1, 'var(--bc-p-line)'), box(-hw / 2, -rH, hw / 2, rH, 'var(--bc-p-line)')];
  },
};

export function bearingDims(p: Params) {
  const bore = mm(p.bore, 40);
  const rIn = bore / 2;
  const rOut = bore;
  const w = Math.max(0.012, bore * 0.45);
  const rH = rOut * 1.3;
  return { rIn, rOut, rH, w, hw: w * 1.5, axis: rH * 1.15 + 0.02 };
}

/** Outline of a spur gear, counter-clockwise around the origin; a tooth is centred on angle 0. */
export function gearProfile(modulemm: number, teeth: number): Vec2[] {
  const m = modulemm / 1000;
  const rp = (m * teeth) / 2;
  const ra = rp + m;
  const rf = Math.max(0.002, rp - 1.25 * m);
  const pitch = (Math.PI * 2) / teeth;
  const pts: Vec2[] = [];
  for (let i = 0; i < teeth; i++) {
    const c = i * pitch;
    for (const [r, k] of [[rf, -0.3], [ra, -0.13], [ra, 0.13], [rf, 0.3]] as [number, number][]) pts.push([Math.cos(c + k * pitch) * r, Math.sin(c + k * pitch) * r]);
  }
  return pts;
}

const gear: ComponentDef = {
  type: 'mech.gear',
  label: 'Spur gear',
  pack: 'mech',
  category: 'Rotating parts',
  kind: 'point',
  layer: 3,
  z: 0.03,
  zLabel: 'Underside level',
  icon: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
  defaults: { module: 8, teeth: 24, thickness: 40, bore: 40 },
  params: [
    { key: 'module', label: 'Module', min: 1, max: 20, step: 0.5, unit: 'mm' },
    { key: 'teeth', label: 'Teeth', min: 8, max: 120, step: 1 },
    { key: 'thickness', label: 'Face width', min: 5, max: 200, step: 1, unit: 'mm' },
    { key: 'bore', label: 'Bore', min: 5, max: 120, step: 1, unit: 'mm' },
  ],
  summary: (e) => `m${num(e.params.module, 8)}, ${num(e.params.teeth, 24)} teeth, pitch D ${(num(e.params.module, 8) * num(e.params.teeth, 24)).toFixed(0)} mm`,
  build({ entity: e }) {
    const m = num(e.params.module, 8);
    const z = Math.max(8, Math.round(num(e.params.teeth, 24)));
    const t = mm(e.params.thickness, 40);
    const rb = Math.min(mm(e.params.bore, 40) / 2, (m * z) / 2000 - 1.25 * (m / 1000) - 0.004);
    const rBore = Math.max(0.003, rb);
    const body = extrudePlan(planShape(gearProfile(m, z), [circlePts(0, 0, rBore, 24)]), t);
    return {
      parts: [
        { name: 'Gear body', geometry: body, material: 'steel' },
        { name: 'Hub', geometry: hollowCyl(Math.min(rBore * 1.7, (m * z) / 2000 - 1.3 * (m / 1000)), rBore, t + 0.03, 32), material: 'darksteel', explode: [0, 0.16, 0] },
      ],
    };
  },
  plan({ entity: e }) {
    const m = num(e.params.module, 8);
    const z = Math.max(8, Math.round(num(e.params.teeth, 24)));
    return [
      { t: 'poly', closed: true, pts: gearProfile(m, z), fill: 'var(--bc-p-fill)', stroke: INK, sw: 1 },
      { t: 'circle', c: [0, 0], r: (m * z) / 2000, stroke: 'var(--bc-p-line)', sw: 0.8, dash: '6 3' },
      { t: 'circle', c: [0, 0], r: Math.max(0.003, mm(e.params.bore, 40) / 2), fill: 'var(--bc-p-paper)', stroke: INK, sw: 1 },
    ];
  },
};

const pumpSet: TemplateDef = {
  id: 'mech.pumpset',
  label: 'Pump set with piping',
  pack: 'mech',
  category: 'Templates',
  icon: '<rect x="2" y="9" width="8" height="6" rx="1"/><circle cx="15" cy="12" r="3"/><path d="M18 12h4M15 9V4"/>',
  size: [2.2, 1.2],
  create(api, at) {
    const x0 = at[0] - 0.4;
    const y0 = at[1] - 0.15;
    const top = 0.03;
    const d = pumpDims(PUMP_DEFAULTS);
    const axisZ = top + d.axis;
    const px = x0 + 0.17;
    const nx = px + d.xn;
    const yEnd = y0 + d.zd;
    const vLen = (80 / 1000) * 2.3;
    const ids: string[] = [];
    ids.push(api.add({ type: 'mech.base', name: 'Skid', points: rect(x0 - 0.62, y0 - 0.36, x0 + 0.72, y0 + 0.36) }).id);
    ids.push(api.add({ type: 'mech.motor', name: 'Motor', x: x0, y: y0, z: top }).id);
    ids.push(api.add({ type: 'mech.pump', name: 'Pump', x: px, y: y0, z: top }).id);
    ids.push(api.add({ type: 'mech.pipe', name: 'Suction pipe', points: [[px + d.xs, y0], [px + d.xs + 0.6, y0]], z: axisZ, params: { diameter: 100 } }).id);
    ids.push(api.add({ type: 'mech.pipe', name: 'Discharge pipe 1', points: [[nx, yEnd], [nx, yEnd + 0.2]], z: axisZ, params: { diameter: 80 } }).id);
    ids.push(api.add({ type: 'mech.valve', name: 'Isolation valve', x: nx, y: yEnd + 0.2 + vLen / 2, rotation: 90, z: axisZ, params: { diameter: 80 } }).id);
    ids.push(api.add({ type: 'mech.pipe', name: 'Discharge pipe 2', points: [[nx, yEnd + 0.2 + vLen], [nx, yEnd + 0.7 + vLen]], z: axisZ, params: { diameter: 80 } }).id);
    return ids;
  },
};

const gearPair: TemplateDef = {
  id: 'mech.gearpair',
  label: 'Gear pair on plate',
  pack: 'mech',
  category: 'Templates',
  icon: '<circle cx="8" cy="12" r="4"/><circle cx="17" cy="12" r="3"/>',
  size: [0.8, 0.5],
  create(api, at) {
    const mod = 8;
    const zA = 24;
    const zB = 36;
    const c = (mod * (zA + zB)) / 2000;
    const x0 = at[0] - c / 2;
    const phase = 360 / zB;
    const rotB = (((180 - 180 / zB) % phase) + phase) % phase;
    return [
      api.add({ type: 'mech.base', name: 'Plate', points: rect(x0 - 0.2, at[1] - 0.2, x0 + c + 0.26, at[1] + 0.2) }).id,
      api.add({ type: 'mech.gear', name: 'Pinion', x: x0, y: at[1], z: 0.03, params: { module: mod, teeth: zA } }).id,
      api.add({ type: 'mech.gear', name: 'Gear', x: x0 + c, y: at[1], z: 0.03, rotation: rotB, params: { module: mod, teeth: zB } }).id,
    ];
  },
};

export const mech: Pack = {
  id: 'mech',
  label: 'Mechanical',
  components: [base, motor, pump, valve, pipe, shaft, bearing, gear],
  templates: [pumpSet, gearPair],
};

export type { Entity };
