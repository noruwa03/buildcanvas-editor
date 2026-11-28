import * as THREE from 'three';
import type { ComponentDef, Pack, ParamDef, PlanShape } from '../core/types';
import { dist } from '../core/geom';
import { boxMM } from './util';
import { P_INK, P_LINE, boxC, circ, cyl, cylZ, domeShell, ln, mounted, openFrustum, prop, rad, rectPts, ring, sph, tube, type PartSpec } from './props';

const LIGHT = 'var(--bc-p-light)';
const lightRing = (r: number, o: { cx?: number; cy?: number } = {}): PlanShape => circ(r, { ...o, fill: 'var(--bc-p-paper)', stroke: LIGHT, sw: 1.2 });
const cross = (r: number, k = 0.7): PlanShape[] => [ln([-r * k, -r * k], [r * k, r * k], { stroke: LIGHT, sw: 1 }), ln([-r * k, r * k], [r * k, -r * k], { stroke: LIGHT, sw: 1 })];

const CEIL_Z = { z: 2.7, zLabel: 'Ceiling height' } as const;
const size = (key: string, label: string, min: number, max: number, step = 0.01, unit = 'm', group?: string): ParamDef => ({ key, label, min, max, step, unit, ...(group ? { group } : {}) });

/* ------------------------------------------------------------------------------------------------ lighting */

const lightFlush = prop({
  type: 'elec.light_flush',
  label: 'Ceiling light',
  pack: 'elec',
  category: 'Lighting',
  icon: 'lucide:lamp-ceiling',
  tags: ['lamp', 'light', 'bulb', 'flush', 'led panel'],
  layer: 7,
  ...CEIL_Z,
  defaults: { shape: 'round', size: 0.4 },
  params: [{ key: 'shape', label: 'Shape', type: 'select', options: [{ value: 'round', label: 'Round' }, { value: 'square', label: 'Square' }] }, size('size', 'Size', 0.1, 1.5, 0.01)],
  summary: (p) => `${p.s('shape')}, ${(p.n('size') * 1000).toFixed(0)} mm`,
  parts(p) {
    const r = p.n('size') / 2;
    const round = p.s('shape') === 'round';
    return [
      { name: 'Housing', material: 'plastic', g: round ? cyl(0, -0.06, 0, r, 0.06, 40) : boxMM(-r, -0.06, -r, r, 0, r) },
      { name: 'Diffuser', material: 'light', g: round ? cyl(0, -0.068, 0, r * 0.88, 0.01, 40) : boxMM(-r * 0.88, -0.068, -r * 0.88, r * 0.88, -0.058, r * 0.88) },
    ];
  },
  plan(p) {
    const r = p.n('size') / 2;
    return p.s('shape') === 'round' ? [lightRing(r), ...cross(r)] : [{ t: 'poly', closed: true, pts: rectPts(2 * r, 2 * r), fill: 'var(--bc-p-paper)', stroke: LIGHT, sw: 1.2 }, ...cross(r, 0.9)];
  },
});

const downlights = prop({
  type: 'elec.downlights',
  label: 'Downlights (spots)',
  pack: 'elec',
  category: 'Lighting',
  icon: 'lucide:lightbulb',
  tags: ['spot', 'recessed', 'pop', 'led', 'can light'],
  layer: 7,
  ...CEIL_Z,
  defaults: { cols: 3, rows: 2, spacing: 1.2, size: 0.1 },
  params: [
    { key: 'cols', label: 'Columns', min: 1, max: 12, step: 1 },
    { key: 'rows', label: 'Rows', min: 1, max: 12, step: 1 },
    size('spacing', 'Spacing', 0.3, 4, 0.05),
    size('size', 'Lamp diameter', 0.05, 0.3, 0.01),
  ],
  summary: (p) => `${p.n('cols') * p.n('rows')} lamps`,
  parts(p) {
    const c = Math.max(1, Math.round(p.n('cols')));
    const r = Math.max(1, Math.round(p.n('rows')));
    const sp = p.n('spacing');
    const rd = p.n('size') / 2;
    const trims: THREE.BufferGeometry[] = [];
    const lamps: THREE.BufferGeometry[] = [];
    for (let i = 0; i < c; i++) {
      for (let j = 0; j < r; j++) {
        const x = (i - (c - 1) / 2) * sp;
        const z = (j - (r - 1) / 2) * sp;
        trims.push(cyl(x, -0.012, z, rd * 1.15, 0.012, 20));
        lamps.push(cyl(x, -0.018, z, rd * 0.85, 0.008, 20));
      }
    }
    return [{ name: 'Trims', material: 'plastic', g: trims }, { name: 'Lamps', material: 'light', g: lamps }];
  },
  plan(p) {
    const c = Math.max(1, Math.round(p.n('cols')));
    const r = Math.max(1, Math.round(p.n('rows')));
    const sp = p.n('spacing');
    const rd = Math.max(0.06, p.n('size') / 2);
    const out: PlanShape[] = [];
    for (let i = 0; i < c; i++) for (let j = 0; j < r; j++) out.push(lightRing(rd, { cx: (i - (c - 1) / 2) * sp, cy: (j - (r - 1) / 2) * sp }));
    return out;
  },
});

const pendant = prop({
  type: 'elec.pendant',
  label: 'Pendant light',
  pack: 'elec',
  category: 'Lighting',
  icon: 'lucide:lamp',
  tags: ['hanging', 'shade', 'globe', 'lamp'],
  layer: 7,
  ...CEIL_Z,
  defaults: { drop: 0.9, size: 0.4, shade: 'dome' },
  params: [
    size('drop', 'Hanging length', 0.2, 2.5, 0.05),
    size('size', 'Shade diameter', 0.15, 1.2, 0.01),
    { key: 'shade', label: 'Shade', type: 'select', options: [{ value: 'dome', label: 'Dome' }, { value: 'cone', label: 'Cone' }, { value: 'globe', label: 'Globe' }] },
  ],
  parts(p) {
    const d = p.n('drop');
    const r = p.n('size') / 2;
    const shade = p.s('shade');
    const out: PartSpec[] = [
      { name: 'Canopy', material: 'plastic', g: cyl(0, -0.03, 0, 0.05, 0.03) },
      { name: 'Cord', material: 'darksteel', g: cyl(0, -d, 0, 0.006, d - 0.03, 8) },
    ];
    if (shade === 'globe') out.push({ name: 'Globe', material: 'light', opacity: 0.92, g: sph(0, -d - r, 0, r) });
    else {
      out.push({ name: 'Shade', material: 'brass', g: shade === 'cone' ? openFrustum(0, -d - r * 0.9, 0, r, r * 0.25, r * 0.9) : domeShell(r, r * 0.8, r, 0.008).translate(0, -d - r * 0.8, 0) });
      out.push({ name: 'Bulb', material: 'light', g: sph(0, -d - r * 0.55, 0, Math.min(0.06, r * 0.35)) });
    }
    return out;
  },
  plan(p) {
    const r = p.n('size') / 2;
    return [lightRing(r), circ(Math.max(0.03, r * 0.2), { fill: LIGHT, stroke: LIGHT })];
  },
});

const chandelier = prop({
  type: 'elec.chandelier',
  label: 'Chandelier',
  pack: 'elec',
  category: 'Lighting',
  icon: 'lucide:lamp-ceiling',
  tags: ['crystal', 'candle', 'luxury', 'hanging'],
  layer: 7,
  ...CEIL_Z,
  defaults: { diameter: 0.9, arms: 6, drop: 0.7 },
  params: [size('diameter', 'Diameter', 0.3, 2.5, 0.05), { key: 'arms', label: 'Arms', min: 3, max: 12, step: 1 }, size('drop', 'Hanging length', 0.2, 2, 0.05)],
  parts(p) {
    const R = p.n('diameter') / 2;
    const n = Math.max(3, Math.round(p.n('arms')));
    const d = p.n('drop');
    const y = -d;
    const arms: THREE.BufferGeometry[] = [];
    const candles: THREE.BufferGeometry[] = [];
    const flames: THREE.BufferGeometry[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const x = Math.cos(a) * R;
      const z = Math.sin(a) * R;
      arms.push(tube([0, y, 0], [x, y + 0.03, z], 0.01, 8));
      candles.push(cyl(x, y + 0.03, z, 0.014, 0.1, 10));
      flames.push(sph(x, y + 0.155, z, 0.017, 0.028, 0.017, 8, 6));
    }
    return [
      { name: 'Chain', material: 'brass', g: [cyl(0, -0.03, 0, 0.06, 0.03), cyl(0, y, 0, 0.007, d - 0.03, 8)] },
      { name: 'Frame', material: 'brass', g: [sph(0, y, 0, 0.06, 0.08, 0.06), ring(0, y + 0.03, 0, R, 0.01), ...arms] },
      { name: 'Candles', material: 'plastic', g: candles },
      { name: 'Lamps', material: 'light', g: flames },
    ];
  },
  plan(p) {
    const R = p.n('diameter') / 2;
    const n = Math.max(3, Math.round(p.n('arms')));
    return [lightRing(R), circ(0.06, { fill: LIGHT, stroke: LIGHT }), ...Array.from({ length: n }, (_, i): PlanShape => circ(0.04, { cx: Math.cos((i / n) * Math.PI * 2) * R, cy: Math.sin((i / n) * Math.PI * 2) * R, fill: LIGHT, stroke: LIGHT }))];
  },
});

const wallLight = mounted({
  type: 'elec.light_wall',
  label: 'Wall light',
  pack: 'elec',
  category: 'Lighting',
  icon: 'lucide:lamp-wall-down',
  tags: ['sconce', 'bracket light', 'lamp'],
  layer: 7,
  defaults: { mount: 1.9, width: 0.16 },
  params: [size('mount', 'Height above floor', 0.3, 3, 0.05)],
  width: (p) => p.n('width'),
  parts(p) {
    const y = p.n('mount');
    return [
      { name: 'Back plate', material: 'brass', g: boxMM(-0.04, y - 0.09, 0, 0.04, y + 0.09, 0.015) },
      { name: 'Shade', material: 'light', g: cyl(0, y - 0.1, 0.1, 0.075, 0.2, 20, 0.05) },
      { name: 'Arm', material: 'brass', g: cylZ(0, y, 0.05, 0.008, 0.08, 8) },
    ];
  },
  plan(p) {
    const w = p.n('width');
    return [{ t: 'poly', closed: true, pts: rectPts(0.08, 0.03, 0, 0.015), fill: 'var(--bc-p-paper)', stroke: LIGHT, sw: 1.2 }, circ(w / 2.4, { cy: w / 2.4 + 0.03, fill: 'var(--bc-p-paper)', stroke: LIGHT, sw: 1.2 })];
  },
});

const lampFloor = prop({
  type: 'elec.lamp_floor',
  label: 'Floor lamp',
  pack: 'elec',
  category: 'Lighting',
  icon: 'lucide:lamp-floor',
  tags: ['standing lamp', 'lamp'],
  layer: 7,
  defaults: { height: 1.6, shade: 0.4 },
  params: [size('height', 'Height', 0.8, 2.4, 0.05), size('shade', 'Shade diameter', 0.2, 0.8, 0.01)],
  parts(p) {
    const h = p.n('height');
    const r = p.n('shade') / 2;
    return [
      { name: 'Base', material: 'darksteel', g: cyl(0, 0, 0, 0.16, 0.03, 28) },
      { name: 'Pole', material: 'brass', g: cyl(0, 0.03, 0, 0.012, h - 0.33, 10) },
      { name: 'Shade', material: 'light', g: openFrustum(0, h - 0.3, 0, r, r * 0.75, 0.28, 0.008, 28) },
    ];
  },
  plan: (p) => [circ(Math.max(0.1, p.n('shade') / 2), { fill: 'var(--bc-p-paper)', stroke: LIGHT, sw: 1.2 }), circ(0.03, { fill: LIGHT, stroke: LIGHT })],
});

const lampTable = prop({
  type: 'elec.lamp_table',
  label: 'Table lamp',
  pack: 'elec',
  category: 'Lighting',
  icon: 'lucide:lamp-desk',
  tags: ['desk lamp', 'bedside lamp'],
  layer: 7,
  z: 0.75,
  zLabel: 'Table height',
  defaults: { height: 0.5, shade: 0.3 },
  params: [size('height', 'Height', 0.2, 0.9, 0.01), size('shade', 'Shade diameter', 0.12, 0.6, 0.01)],
  parts(p) {
    const h = p.n('height');
    const r = p.n('shade') / 2;
    return [
      { name: 'Base', material: 'ceramic', g: [cyl(0, 0, 0, 0.07, 0.02, 20), sph(0, h * 0.28, 0, 0.06, h * 0.22, 0.06)] },
      { name: 'Shade', material: 'light', g: openFrustum(0, h * 0.5, 0, r, r * 0.7, h * 0.5, 0.006, 24) },
    ];
  },
  plan: (p) => [circ(Math.max(0.08, p.n('shade') / 2), { fill: 'var(--bc-p-paper)', stroke: LIGHT, sw: 1.2 }), circ(0.025, { fill: LIGHT, stroke: LIGHT })],
});

/* ------------------------------------------------------------------------------------------------ fans and air */

const fan = prop({
  type: 'elec.fan',
  label: 'Ceiling fan',
  pack: 'elec',
  category: 'Fans and air',
  icon: 'lucide:fan',
  tags: ['fan', 'cooling', 'ventilation', 'blades'],
  layer: 7,
  ...CEIL_Z,
  defaults: { span: 1.2, blades: 4, rod: 0.25, light: true },
  params: [
    size('span', 'Blade span', 0.6, 1.8, 0.05, 'm'),
    { key: 'blades', label: 'Blades', min: 3, max: 6, step: 1 },
    size('rod', 'Down rod', 0.05, 0.9, 0.01),
    { key: 'light', label: 'Light kit', type: 'bool' },
  ],
  summary: (p) => `${Math.round(p.n('span') / 0.0254)}" span, ${p.n('blades')} blades`,
  parts(p) {
    const span = p.n('span');
    const n = Math.max(3, Math.round(p.n('blades')));
    const rod = p.n('rod');
    const yM = -0.04 - rod; // top of the motor
    const blades: THREE.BufferGeometry[] = [];
    const bl = span / 2 - 0.13;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const mid = 0.13 + bl / 2;
      const g = boxC(0, 0, 0, bl, 0.012, 0.15, 0, 0, rad(-6));
      g.translate(mid, yM - 0.12, 0);
      g.rotateY(a);
      blades.push(g);
    }
    const out: PartSpec[] = [
      { name: 'Mount', material: 'darksteel', g: [cyl(0, -0.04, 0, 0.06, 0.04, 24), cyl(0, yM, 0, 0.012, rod, 10)] },
      { name: 'Motor', material: 'darksteel', g: [cyl(0, yM - 0.1, 0, 0.11, 0.1, 28), cyl(0, yM - 0.04, 0, 0.07, 0.05, 28)] },
      { name: 'Blades', material: 'wood', g: blades },
    ];
    if (p.b('light')) out.push({ name: 'Light', material: 'light', g: [cyl(0, yM - 0.16, 0, 0.08, 0.05, 24, 0.12), sph(0, yM - 0.15, 0, 0.07, 0.04, 0.07)] });
    return out;
  },
  plan(p) {
    const R = p.n('span') / 2;
    const n = Math.max(3, Math.round(p.n('blades')));
    return [
      circ(R, { fill: 'none', stroke: P_LINE, sw: 0.8, dash: '4 3' }),
      ...Array.from({ length: n }, (_, i): PlanShape => ln([Math.cos((i / n) * Math.PI * 2) * 0.12, Math.sin((i / n) * Math.PI * 2) * 0.12], [Math.cos((i / n) * Math.PI * 2 + 0.2) * (R - 0.04), Math.sin((i / n) * Math.PI * 2 + 0.2) * (R - 0.04)], { stroke: P_INK, sw: 1.6 })),
      circ(0.1, { fill: 'var(--bc-p-paper)', stroke: P_INK, sw: 1 }),
    ];
  },
});

const acOutdoor = prop({
  type: 'elec.ac_outdoor',
  label: 'AC outdoor unit',
  pack: 'elec',
  category: 'Fans and air',
  icon: 'lucide:snowflake',
  tags: ['air conditioner', 'condenser', 'compressor', 'hvac'],
  layer: 6,
  defaults: { width: 0.85, depth: 0.35, height: 0.6 },
  params: [size('width', 'Width', 0.5, 1.4, 0.01), size('depth', 'Depth', 0.25, 0.8, 0.01), size('height', 'Height', 0.4, 1.2, 0.01)],
  parts(p) {
    const w = p.n('width');
    const d = p.n('depth');
    const h = p.n('height');
    const r = Math.min(w, h) * 0.38;
    return [
      { name: 'Casing', material: 'plastic', color: '#e6e9ee', g: boxMM(-w / 2, 0.06, -d / 2, w / 2, h, d / 2) },
      { name: 'Feet', material: 'darksteel', g: [boxMM(-w / 2 + 0.05, 0, -d / 2, -w / 2 + 0.12, 0.06, d / 2), boxMM(w / 2 - 0.12, 0, -d / 2, w / 2 - 0.05, 0.06, d / 2)] },
      { name: 'Fan grille', material: 'darksteel', g: [cylZ(0, 0.06 + (h - 0.06) / 2, d / 2 + 0.004, r, 0.01, 32), ring(0, 0.06 + (h - 0.06) / 2, d / 2 + 0.012, r * 0.6, 0.005, 28).rotateX(Math.PI / 2), ring(0, 0.06 + (h - 0.06) / 2, d / 2 + 0.012, r * 0.3, 0.005, 24).rotateX(Math.PI / 2)] },
    ];
  },
  plan: (p) => [{ t: 'poly', closed: true, pts: rectPts(p.n('width'), p.n('depth')), fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1 }, circ(Math.min(p.n('width'), p.n('depth') * 2) * 0.28, { cy: p.n('depth') * 0.1, fill: 'none', stroke: P_LINE, sw: 0.8 })],
});

const acSplit = mounted({
  type: 'elec.ac_split',
  label: 'Split AC (indoor unit)',
  pack: 'elec',
  category: 'Fans and air',
  icon: 'lucide:air-vent',
  tags: ['air conditioner', 'cooling', 'hvac', 'wall mounted'],
  layer: 7,
  defaults: { width: 0.9, mount: 2.0 },
  params: [size('width', 'Width', 0.6, 1.4, 0.01), size('mount', 'Height above floor', 1.6, 2.6, 0.05)],
  width: (p) => p.n('width'),
  parts(p) {
    const w = p.n('width');
    const y = p.n('mount');
    return [
      { name: 'Body', material: 'plastic', color: '#f1f3f6', g: boxMM(-w / 2, y, 0, w / 2, y + 0.29, 0.21) },
      { name: 'Louvre', material: 'plastic', color: '#d9dde3', g: boxMM(-w / 2 + 0.03, y - 0.02, 0.1, w / 2 - 0.03, y + 0.02, 0.22) },
      { name: 'Display', material: 'light', color: '#9be7ff', g: boxMM(w / 2 - 0.12, y + 0.18, 0.21, w / 2 - 0.05, y + 0.2, 0.215) },
    ];
  },
  plan: (p) => [{ t: 'poly', closed: true, pts: rectPts(p.n('width'), 0.21, 0, 0.105), fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1 }, ln([-p.n('width') / 3, 0.35], [p.n('width') / 3, 0.35], { dash: '3 3' })],
});

/* ------------------------------------------------------------------------------------------------ TV and media */

const inch = 0.0254;
const tvDims = (diag: number) => ({ w: diag * inch * 0.8716, h: diag * inch * 0.4902 });

function tvParts(diag: number, y0: number, zOff = 0): PartSpec[] {
  const { w, h } = tvDims(diag);
  return [
    { name: 'Screen', material: 'screen', g: boxMM(-w / 2 + 0.012, y0 + 0.012, zOff + 0.026, w / 2 - 0.012, y0 + h - 0.012, zOff + 0.03) },
    { name: 'Body', material: 'darksteel', g: boxMM(-w / 2, y0, zOff, w / 2, y0 + h, zOff + 0.026) },
  ];
}

const tv = prop({
  type: 'elec.tv',
  label: 'TV on a unit',
  pack: 'elec',
  category: 'TV and media',
  icon: 'lucide:tv',
  tags: ['television', 'screen', 'tv stand', 'entertainment', 'media console'],
  layer: 6,
  defaults: { size: 55, base: 'unit' },
  params: [
    { key: 'size', label: 'Screen size', min: 20, max: 100, step: 1, unit: 'in', hint: 'Measured corner to corner.' },
    { key: 'base', label: 'Stand', type: 'select', options: [{ value: 'unit', label: 'TV unit (cabinet)' }, { value: 'stand', label: 'Table stand' }] },
  ],
  summary: (p) => `${p.n('size')}" ${p.s('base') === 'unit' ? 'on a unit' : 'on a stand'}`,
  parts(p) {
    const diag = p.n('size');
    const { w } = tvDims(diag);
    if (p.s('base') === 'stand') {
      const y0 = 0.1;
      return [...tvParts(diag, y0, -0.03), { name: 'Feet', material: 'darksteel', g: [boxMM(-w * 0.4, 0, -0.1, -w * 0.4 + 0.1, y0, 0.08), boxMM(w * 0.4 - 0.1, 0, -0.1, w * 0.4, y0, 0.08)] }];
    }
    const cw = Math.max(1.2, w + 0.45);
    const ch = 0.45;
    const cd = 0.42;
    const y0 = ch + 0.06;
    return [
      ...tvParts(diag, y0, -0.05),
      { name: 'Stand', material: 'darksteel', g: [boxMM(-0.14, ch, -0.1, 0.14, ch + 0.03, 0.05), boxMM(-0.04, ch + 0.03, -0.08, 0.04, y0, -0.02)] },
      { name: 'Cabinet', material: 'wood', g: [boxMM(-cw / 2, 0.06, -cd / 2, cw / 2, ch, cd / 2), boxMM(-cw / 2, 0, -cd / 2 + 0.04, -cw / 2 + 0.05, 0.06, cd / 2 - 0.04), boxMM(cw / 2 - 0.05, 0, -cd / 2 + 0.04, cw / 2, 0.06, cd / 2 - 0.04)] },
      { name: 'Handles', material: 'brass', g: [boxMM(-cw / 4 - 0.07, ch - 0.1, cd / 2, -cw / 4 + 0.07, ch - 0.09, cd / 2 + 0.02), boxMM(cw / 4 - 0.07, ch - 0.1, cd / 2, cw / 4 + 0.07, ch - 0.09, cd / 2 + 0.02)] },
    ];
  },
  plan(p) {
    const { w } = tvDims(p.n('size'));
    if (p.s('base') === 'stand') return [{ t: 'poly', closed: true, pts: rectPts(w, 0.2), fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1 }];
    const cw = Math.max(1.2, w + 0.45);
    return [{ t: 'poly', closed: true, pts: rectPts(cw, 0.42), fill: 'var(--bc-p-warm)', stroke: P_INK, sw: 1 }, { t: 'poly', closed: true, pts: rectPts(w, 0.05, 0, -0.1), fill: P_INK, stroke: P_INK, sw: 1 }];
  },
});

const tvWall = mounted({
  type: 'elec.tv_wall',
  label: 'TV (wall mounted)',
  pack: 'elec',
  category: 'TV and media',
  icon: 'lucide:tv-minimal',
  tags: ['television', 'screen', 'bracket', 'wall tv'],
  layer: 7,
  defaults: { size: 55, mount: 0.9 },
  params: [{ key: 'size', label: 'Screen size', min: 20, max: 100, step: 1, unit: 'in' }, size('mount', 'Bottom edge height', 0.3, 2, 0.05)],
  width: (p) => tvDims(p.n('size')).w,
  parts(p) {
    const y0 = p.n('mount');
    const { w, h } = tvDims(p.n('size'));
    return [
      ...tvParts(p.n('size'), y0, 0.03),
      { name: 'Bracket', material: 'darksteel', g: [boxMM(-0.12, y0 + h / 2 - 0.08, 0, 0.12, y0 + h / 2 + 0.08, 0.03), boxMM(-w / 4, y0 + h / 2 - 0.01, 0, w / 4, y0 + h / 2 + 0.01, 0.03)] },
    ];
  },
  plan: (p) => [{ t: 'poly', closed: true, pts: rectPts(tvDims(p.n('size')).w, 0.06, 0, 0.03), fill: P_INK, stroke: P_INK, sw: 1 }],
});

/* ------------------------------------------------------------------------------------------------ power and wiring */

const socket = mounted({
  type: 'elec.socket',
  label: 'Socket outlet',
  pack: 'elec',
  category: 'Power and wiring',
  icon: 'lucide:plug-zap',
  tags: ['plug', 'outlet', 'power point', '13a'],
  layer: 7,
  defaults: { gang: 1, mount: 0.35 },
  params: [{ key: 'gang', label: 'Gangs', min: 1, max: 3, step: 1 }, size('mount', 'Height above floor', 0.1, 1.6, 0.05)],
  width: (p) => 0.086 + 0.06 * (Math.round(p.n('gang')) - 1),
  parts(p) {
    const g = Math.max(1, Math.round(p.n('gang')));
    const w = 0.086 + 0.06 * (g - 1);
    const y = p.n('mount');
    const slots: THREE.BufferGeometry[] = [];
    for (let i = 0; i < g; i++) {
      const cx = (i - (g - 1) / 2) * 0.06 * 1.0;
      slots.push(boxMM(cx - 0.004, y + 0.01, 0.0125, cx + 0.004, y + 0.026, 0.0135), boxMM(cx - 0.016, y - 0.012, 0.0125, cx - 0.008, y + 0.002, 0.0135), boxMM(cx + 0.008, y - 0.012, 0.0125, cx + 0.016, y + 0.002, 0.0135));
    }
    return [{ name: 'Plate', material: 'plastic', g: boxMM(-w / 2, y - 0.043, 0, w / 2, y + 0.043, 0.012) }, { name: 'Sockets', material: 'darksteel', g: slots }];
  },
  plan(p) {
    const g = Math.max(1, Math.round(p.n('gang')));
    const w = 0.086 + 0.06 * (g - 1);
    return [{ t: 'poly', closed: true, pts: rectPts(w, 0.05, 0, 0.025), fill: 'var(--bc-p-paper)', stroke: P_INK, sw: 1 }, circ(0.05, { cy: 0.075, fill: 'none', stroke: P_INK, sw: 1 })];
  },
});

const lightSwitch = mounted({
  type: 'elec.switch',
  label: 'Light switch',
  pack: 'elec',
  category: 'Power and wiring',
  icon: 'lucide:toggle-left',
  tags: ['switch', 'dimmer', 'rocker'],
  layer: 7,
  defaults: { gang: 1, mount: 1.2 },
  params: [{ key: 'gang', label: 'Gangs', min: 1, max: 4, step: 1 }, size('mount', 'Height above floor', 0.6, 1.6, 0.05)],
  width: (p) => 0.086 + 0.05 * (Math.round(p.n('gang')) - 1),
  parts(p) {
    const g = Math.max(1, Math.round(p.n('gang')));
    const w = 0.086 + 0.05 * (g - 1);
    const y = p.n('mount');
    const rockers = Array.from({ length: g }, (_, i) => boxC((i - (g - 1) / 2) * 0.05, y, 0.016, 0.03, 0.045, 0.008));
    return [{ name: 'Plate', material: 'plastic', g: boxMM(-w / 2, y - 0.043, 0, w / 2, y + 0.043, 0.012) }, { name: 'Rockers', material: 'plastic', color: '#dcdfe4', g: rockers }];
  },
  plan(p) {
    const g = Math.max(1, Math.round(p.n('gang')));
    const w = 0.086 + 0.05 * (g - 1);
    return [{ t: 'poly', closed: true, pts: rectPts(w, 0.05, 0, 0.025), fill: 'var(--bc-p-paper)', stroke: P_INK, sw: 1 }, ln([w / 2 - 0.02, 0.05], [w / 2 + 0.05, 0.14], { stroke: P_INK, sw: 1 })];
  },
});

const db = mounted({
  type: 'elec.db',
  label: 'Distribution board',
  pack: 'elec',
  category: 'Power and wiring',
  icon: 'lucide:circuit-board',
  tags: ['db', 'fuse box', 'consumer unit', 'breaker panel', 'mcb'],
  layer: 7,
  defaults: { ways: 12, mount: 1.5 },
  params: [{ key: 'ways', label: 'Ways (breakers)', min: 4, max: 48, step: 2 }, size('mount', 'Bottom edge height', 0.8, 2, 0.05)],
  summary: (p) => `${p.n('ways')}-way board`,
  width: (p) => 0.3 + Math.min(0.25, p.n('ways') * 0.005),
  parts(p) {
    const ways = Math.round(p.n('ways'));
    const w = 0.3 + Math.min(0.25, ways * 0.005);
    const h = 0.36 + Math.ceil(ways / 12) * 0.1;
    const y = p.n('mount');
    const rows = Math.ceil(ways / 12);
    const per = Math.ceil(ways / rows);
    const breakers: THREE.BufferGeometry[] = [];
    for (let r = 0; r < rows; r++) for (let i = 0; i < per && r * per + i < ways; i++) breakers.push(boxMM(-w / 2 + 0.04 + i * ((w - 0.08) / per), y + h - 0.12 - r * 0.08, 0.075, -w / 2 + 0.04 + i * ((w - 0.08) / per) + (w - 0.08) / per - 0.004, y + h - 0.07 - r * 0.08, 0.09));
    return [
      { name: 'Enclosure', material: 'plastic', color: '#e9ecef', g: boxMM(-w / 2, y, 0, w / 2, y + h, 0.08) },
      { name: 'Breakers', material: 'darksteel', g: breakers },
      { name: 'Main switch', material: 'rubber', color: '#c0392b', g: boxMM(-0.03, y + 0.04, 0.075, 0.03, y + 0.1, 0.095) },
    ];
  },
  plan: (p) => {
    const w = 0.3 + Math.min(0.25, p.n('ways') * 0.005);
    return [{ t: 'poly', closed: true, pts: rectPts(w, 0.08, 0, 0.04), fill: 'var(--bc-p-paper)', stroke: P_INK, sw: 1.2 }, { t: 'text', p: [0, 0.2], text: 'DB', size: 0.14, fill: P_INK }];
  },
});

const cctv = mounted({
  type: 'elec.cctv',
  label: 'CCTV camera',
  pack: 'elec',
  category: 'Power and wiring',
  icon: 'lucide:circuit-board',
  tags: ['camera', 'security', 'surveillance'],
  layer: 7,
  defaults: { mount: 2.6, width: 0.1 },
  params: [size('mount', 'Height above floor', 1.8, 5, 0.05)],
  width: (p) => p.n('width'),
  parts(p) {
    const y = p.n('mount');
    return [
      { name: 'Bracket', material: 'darksteel', g: [boxMM(-0.03, y - 0.03, 0, 0.03, y + 0.03, 0.02), cylZ(0, y, 0.07, 0.012, 0.1, 8)] },
      { name: 'Body', material: 'plastic', color: '#f2f3f5', g: cylZ(0, y - 0.02, 0.2, 0.04, 0.18, 20) },
      { name: 'Lens', material: 'screen', g: cylZ(0, y - 0.02, 0.295, 0.03, 0.012, 16) },
    ];
  },
  plan: (p) => [circ(0.05, { cy: 0.1, fill: 'var(--bc-p-paper)', stroke: P_INK, sw: 1 }), ln([0, 0.1], [-1.2, 2.2], { dash: '3 3', stroke: P_LINE }), ln([0, 0.1], [1.2, 2.2], { dash: '3 3', stroke: P_LINE }), ln([-1.2, 2.2], [1.2, 2.2], { dash: '3 3', stroke: P_LINE })],
});

const conduit: ComponentDef = {
  type: 'elec.conduit',
  label: 'Cable / conduit run',
  pack: 'elec',
  category: 'Power and wiring',
  kind: 'linear',
  layer: 6,
  chain: true,
  dropLength: 3,
  z: 2.6,
  zLabel: 'Height',
  icon: 'lucide:cable',
  tags: ['wire', 'wiring', 'cable', 'trunking', 'pipe'],
  defaults: { diameter: 25 },
  params: [{ key: 'diameter', label: 'Diameter', min: 10, max: 150, step: 1, unit: 'mm' }],
  summary: (e) => `${e.points ? dist(e.points[0]!, e.points[1]!).toFixed(2) : '?'} m, ${typeof e.params.diameter === 'number' ? e.params.diameter : 25} mm`,
  build({ entity: e }) {
    const a = e.points?.[0];
    const b = e.points?.[1];
    if (!a || !b || dist(a, b) < 1e-4) return { parts: [] };
    const d = typeof e.params.diameter === 'number' ? e.params.diameter : 25;
    return { parts: [{ name: 'Conduit', geometry: tube([a[0], 0, a[1]], [b[0], 0, b[1]], d / 2000, 10), material: 'plastic', color: '#e8e0d0' }], position: [0, e.z, 0], rotationY: 0 };
  },
  plan({ entity: e }) {
    const a = e.points?.[0];
    const b = e.points?.[1];
    if (!a || !b) return [];
    return [{ t: 'line', a, b, stroke: LIGHT, sw: 1.6, dash: '8 3 2 3' }];
  },
};

/* ------------------------------------------------------------------------------------------------ backup power and solar */

const generator = prop({
  type: 'elec.generator',
  label: 'Generator set',
  pack: 'elec',
  category: 'Backup and solar',
  icon: 'lucide:zap',
  tags: ['gen', 'diesel generator', 'standby', 'power plant', 'kva', 'backup power'],
  layer: 6,
  defaults: { width: 1.9, depth: 0.8, height: 1.15, rating: 20 },
  params: [size('width', 'Length', 0.8, 6, 0.05), size('depth', 'Width', 0.5, 2.5, 0.05), size('height', 'Height', 0.6, 2.4, 0.05), { key: 'rating', label: 'Rating', min: 2, max: 2000, step: 1, unit: 'kVA' }],
  summary: (p) => `${p.n('rating')} kVA`,
  parts(p) {
    const w = p.n('width');
    const d = p.n('depth');
    const h = p.n('height');
    return [
      { name: 'Base frame', material: 'darksteel', g: boxMM(-w / 2, 0, -d / 2, w / 2, 0.14, d / 2) },
      { name: 'Canopy', material: 'steel', color: '#3f7d5a', g: boxMM(-w / 2 + 0.02, 0.14, -d / 2 + 0.02, w / 2 - 0.02, h, d / 2 - 0.02) },
      { name: 'Doors', material: 'darksteel', g: [boxMM(-w / 4, 0.25, d / 2 - 0.02, w / 4, h * 0.7, d / 2), boxMM(w / 2 - 0.3, 0.2, d / 2 - 0.02, w / 2 - 0.05, h * 0.5, d / 2 - 0.005)] },
      { name: 'Exhaust', material: 'darksteel', g: [cyl(-w / 2 + 0.2, h, 0, 0.07, 0.35, 16), cyl(-w / 2 + 0.2, h + 0.35, 0, 0.04, 0.25, 12)] },
    ];
  },
  plan: (p) => [{ t: 'poly', closed: true, pts: rectPts(p.n('width'), p.n('depth')), fill: 'var(--bc-p-fill)', stroke: P_INK, sw: 1.4 }, { t: 'text', p: [0, 0], text: `GEN ${p.n('rating')} kVA`, size: Math.min(0.22, p.n('depth') * 0.3), fill: P_INK }],
});

const solar = prop({
  type: 'elec.solar',
  label: 'Solar panel array',
  pack: 'elec',
  category: 'Backup and solar',
  icon: 'lucide:solar-panel',
  tags: ['pv', 'photovoltaic', 'solar', 'renewable', 'panels', 'inverter'],
  layer: 6,
  defaults: { cols: 3, rows: 2, tilt: 15, panelW: 1.05, panelL: 1.75 },
  params: [
    { key: 'cols', label: 'Panels across', min: 1, max: 20, step: 1 },
    { key: 'rows', label: 'Rows', min: 1, max: 10, step: 1 },
    { key: 'tilt', label: 'Tilt', min: 0, max: 60, step: 1, unit: '°', hint: 'Panels lean to face the front (the bottom of the plan).' },
    size('panelW', 'Panel width', 0.6, 1.5, 0.01),
    size('panelL', 'Panel length', 0.8, 2.4, 0.01),
  ],
  summary: (p) => `${p.n('cols') * p.n('rows')} panels, ${p.n('tilt')}° tilt`,
  parts(p) {
    const c = Math.max(1, Math.round(p.n('cols')));
    const r = Math.max(1, Math.round(p.n('rows')));
    const pw = p.n('panelW');
    const pl = p.n('panelL');
    const t = rad(p.n('tilt'));
    const pitch = pl * (Math.cos(t) + 1.5 * Math.sin(t)) + 0.05;
    const cells: THREE.BufferGeometry[] = [];
    const frames: THREE.BufferGeometry[] = [];
    const legs: THREE.BufferGeometry[] = [];
    for (let j = 0; j < r; j++) {
      const zc = (j - (r - 1) / 2) * pitch;
      for (let i = 0; i < c; i++) {
        const xc = (i - (c - 1) / 2) * (pw + 0.03);
        const lift = 0.12 + (pl / 2) * Math.sin(t);
        const cell = boxC(0, 0, 0, pw - 0.04, 0.012, pl - 0.04);
        const frame = [boxC(0, 0, -(pl - 0.02) / 2, pw, 0.035, 0.04), boxC(0, 0, (pl - 0.02) / 2, pw, 0.035, 0.04), boxC(-(pw - 0.02) / 2, 0, 0, 0.04, 0.035, pl), boxC((pw - 0.02) / 2, 0, 0, 0.04, 0.035, pl)];
        for (const g of [cell, ...frame]) {
          g.rotateX(t);
          g.translate(xc, lift, zc);
        }
        cells.push(cell);
        frames.push(...frame);
        const yBack = lift + (pl / 2) * Math.sin(t);
        const zBack = zc - (pl / 2) * Math.cos(t);
        const zFront = zc + (pl / 2) * Math.cos(t);
        legs.push(tube([xc - pw / 3, 0, zBack], [xc - pw / 3, yBack, zBack], 0.02, 6), tube([xc + pw / 3, 0, zBack], [xc + pw / 3, yBack, zBack], 0.02, 6), tube([xc - pw / 3, 0, zFront], [xc - pw / 3, lift - (pl / 2) * Math.sin(t), zFront], 0.02, 6), tube([xc + pw / 3, 0, zFront], [xc + pw / 3, lift - (pl / 2) * Math.sin(t), zFront], 0.02, 6));
      }
    }
    return [{ name: 'Cells', material: 'screen', color: '#1b2f6b', g: cells }, { name: 'Frames', material: 'steel', color: '#c9ced6', g: frames }, { name: 'Mounts', material: 'darksteel', g: legs }];
  },
  plan(p) {
    const c = Math.max(1, Math.round(p.n('cols')));
    const r = Math.max(1, Math.round(p.n('rows')));
    const pw = p.n('panelW');
    const pl = p.n('panelL');
    const t = rad(p.n('tilt'));
    const pitch = pl * (Math.cos(t) + 1.5 * Math.sin(t)) + 0.05;
    const out: PlanShape[] = [];
    for (let j = 0; j < r; j++) {
      for (let i = 0; i < c; i++) {
        const xc = (i - (c - 1) / 2) * (pw + 0.03);
        const zc = (j - (r - 1) / 2) * pitch;
        out.push({ t: 'poly', closed: true, pts: rectPts(pw, pl * Math.cos(t), xc, zc), fill: 'var(--bc-p-glass)', stroke: P_INK, sw: 0.9 });
      }
    }
    return out;
  },
});

const pole = prop({
  type: 'elec.pole',
  label: 'Utility pole',
  pack: 'elec',
  category: 'Backup and solar',
  icon: 'lucide:zap',
  tags: ['electric pole', 'power line', 'transmission', 'distribution', 'light pole'],
  layer: 6,
  defaults: { height: 9, arms: 1 },
  params: [size('height', 'Height', 4, 20, 0.5), { key: 'arms', label: 'Cross-arms', min: 0, max: 3, step: 1 }],
  parts(p) {
    const h = p.n('height');
    const arms = Math.round(p.n('arms'));
    const out: PartSpec[] = [{ name: 'Pole', material: 'concrete', color: '#a79e92', g: cyl(0, 0, 0, 0.16, h, 16, 0.11) }];
    const ins: THREE.BufferGeometry[] = [];
    const bars: THREE.BufferGeometry[] = [];
    for (let i = 0; i < arms; i++) {
      const y = h - 0.35 - i * 0.9;
      bars.push(boxMM(-0.9, y, -0.05, 0.9, y + 0.1, 0.05));
      for (const x of [-0.75, 0, 0.75]) ins.push(cyl(x, y + 0.1, 0, 0.04, 0.16, 10));
    }
    if (bars.length) out.push({ name: 'Cross-arms', material: 'wood', g: bars }, { name: 'Insulators', material: 'ceramic', color: '#7a4a2e', g: ins });
    return out;
  },
  plan: (p) => [circ(0.14, { fill: 'var(--bc-p-fill)', stroke: P_INK, sw: 1.2 }), ...(p.n('arms') > 0 ? [ln([-0.9, 0], [0.9, 0], { stroke: P_INK, sw: 1.4 })] : [])],
});

export const elec: Pack = {
  id: 'elec',
  label: 'Electrical',
  components: [lightFlush, downlights, pendant, chandelier, wallLight, lampFloor, lampTable, fan, acOutdoor, acSplit, tv, tvWall, socket, lightSwitch, db, cctv, conduit, generator, solar, pole],
};
