import * as THREE from 'three';
import type { ComponentDef, Pack, ParamDef, PlanShape, TemplateDef, Vec2 } from '../core/types';
import { dist } from '../core/geom';
import { boxMM, merge } from './util';
import { opening, outerWalls } from './arch';
import { P_INK, P_LINE, circ, cyl, cylX, cylZ, ln, mounted, ngon, prop, rectPts, ring, sph, tube, type PartSpec } from './props';

const WATER = 'var(--bc-p-water)';
const size = (key: string, label: string, min: number, max: number, step = 0.01, unit = 'm'): ParamDef => ({ key, label, min, max, step, unit });
const CER = '#f7f7f5';

/** Points of an axis-aligned ellipse, for a toilet bowl or a tub. */
const ellipse = (rx: number, ry: number, cx = 0, cy = 0, n = 28): Vec2[] => ngon(1, n).map(([x, y]) => [cx + x * rx, cy + y * ry] as Vec2);

/* ------------------------------------------------------------------------------------------------ bathroom */

const wc = prop({
  type: 'plumb.wc',
  label: 'Toilet (WC)',
  pack: 'plumb',
  category: 'Bathroom',
  icon: 'lucide:toilet',
  tags: ['wc', 'water closet', 'commode', 'bathroom', 'lavatory'],
  layer: 6,
  defaults: { width: 0.4, depth: 0.7 },
  params: [size('width', 'Width', 0.3, 0.6), size('depth', 'Depth', 0.5, 0.9)],
  parts(p) {
    const w = p.n('width');
    const d = p.n('depth');
    const b = -d / 2; // against the wall
    return [
      { name: 'Cistern', material: 'ceramic', g: boxMM(-w / 2, 0.28, b, w / 2, 0.8, b + 0.2) },
      { name: 'Flush button', material: 'chrome', g: cyl(0, 0.8, b + 0.1, 0.03, 0.015, 14) },
      { name: 'Bowl', material: 'ceramic', g: [sph(0, 0.27, b + 0.2 + (d - 0.2) * 0.46, w * 0.46, 0.2, (d - 0.2) * 0.5, 22, 12), boxMM(-w * 0.3, 0, b + 0.1, w * 0.3, 0.3, b + 0.38)] },
      { name: 'Seat', material: 'plastic', g: sph(0, 0.43, b + 0.2 + (d - 0.2) * 0.46, w * 0.5, 0.018, (d - 0.2) * 0.54, 22, 6) },
      { name: 'Lid', material: 'ceramic', g: sph(0, 0.455, b + 0.2 + (d - 0.2) * 0.46, w * 0.44, 0.012, (d - 0.2) * 0.48, 22, 6) },
    ];
  },
  plan(p) {
    const w = p.n('width');
    const d = p.n('depth');
    const b = -d / 2;
    return [
      { t: 'poly', closed: true, pts: rectPts(w * 0.9, 0.2, 0, b + 0.1), fill: 'var(--bc-p-paper)', stroke: P_INK, sw: 1 },
      { t: 'poly', closed: true, pts: ellipse(w * 0.5, (d - 0.2) * 0.52, 0, b + 0.2 + (d - 0.2) * 0.5), fill: 'var(--bc-p-paper)', stroke: P_INK, sw: 1 },
      { t: 'poly', closed: true, pts: ellipse(w * 0.3, (d - 0.2) * 0.3, 0, b + 0.2 + (d - 0.2) * 0.52), stroke: P_LINE, sw: 0.8 },
    ];
  },
});

const basin = prop({
  type: 'plumb.basin',
  label: 'Wash basin',
  pack: 'plumb',
  category: 'Bathroom',
  icon: 'lucide:droplet',
  tags: ['sink', 'lavatory', 'hand wash', 'vanity', 'bathroom'],
  layer: 6,
  defaults: { style: 'pedestal', width: 0.55, depth: 0.45, height: 0.85 },
  params: [
    { key: 'style', label: 'Style', type: 'select', options: [{ value: 'pedestal', label: 'Pedestal' }, { value: 'vanity', label: 'Vanity unit' }, { value: 'wall', label: 'Wall hung' }] },
    size('width', 'Width', 0.35, 1.5),
    size('depth', 'Depth', 0.3, 0.7),
    size('height', 'Rim height', 0.6, 1.0),
  ],
  parts(p) {
    const w = p.n('width');
    const d = p.n('depth');
    const h = p.n('height');
    const b = -d / 2;
    const style = p.s('style');
    const out: PartSpec[] = [];
    if (style === 'vanity') {
      out.push({ name: 'Cabinet', material: 'wood', g: boxMM(-w / 2, 0.05, b, w / 2, h - 0.04, b + d) }, { name: 'Top', material: 'ceramic', g: boxMM(-w / 2 - 0.01, h - 0.04, b - 0.01, w / 2 + 0.01, h, b + d + 0.02) });
    } else {
      out.push({ name: 'Basin', material: 'ceramic', g: boxMM(-w / 2, h - 0.12, b, w / 2, h, b + d) });
      if (style === 'pedestal') out.push({ name: 'Pedestal', material: 'ceramic', g: [cyl(0, 0, b + d * 0.55, 0.08, h - 0.12, 20, 0.05), boxMM(-0.12, 0, b + d * 0.55 - 0.1, 0.12, 0.03, b + d * 0.55 + 0.1)] });
      else out.push({ name: 'Bracket', material: 'ceramic', g: boxMM(-w * 0.3, h - 0.3, b, w * 0.3, h - 0.12, b + 0.12) });
    }
    out.push(
      { name: 'Bowl', material: 'ceramic', color: '#e3e7eb', g: sph(0, h - 0.002, b + d * 0.55, w * 0.34, 0.012, d * 0.3, 20, 6) },
      { name: 'Tap', material: 'chrome', g: [cyl(0, h, b + 0.06, 0.018, 0.06, 12), tube([0, h + 0.06, b + 0.06], [0, h + 0.06, b + 0.17], 0.01, 8), cyl(0, h + 0.05, b + 0.17, 0.01, 0.02, 8)] },
    );
    return out;
  },
  plan(p) {
    const w = p.n('width');
    const d = p.n('depth');
    const b = -d / 2;
    return [
      { t: 'poly', closed: true, pts: rectPts(w, d, 0, 0), fill: 'var(--bc-p-paper)', stroke: P_INK, sw: 1 },
      { t: 'poly', closed: true, pts: ellipse(w * 0.36, d * 0.3, 0, b + d * 0.55), stroke: P_LINE, sw: 0.9 },
      circ(0.02, { cy: b + 0.06, fill: P_INK, stroke: P_INK }),
    ];
  },
});

const shower = prop({
  type: 'plumb.shower',
  label: 'Shower',
  pack: 'plumb',
  category: 'Bathroom',
  icon: 'lucide:shower-head',
  tags: ['shower cubicle', 'tray', 'bathroom', 'wet room'],
  layer: 6,
  defaults: { width: 0.9, depth: 0.9, screen: true },
  params: [size('width', 'Width', 0.7, 1.8), size('depth', 'Depth', 0.7, 1.8), { key: 'screen', label: 'Glass screen', type: 'bool' }],
  parts(p) {
    const w = p.n('width');
    const d = p.n('depth');
    const out: PartSpec[] = [
      { name: 'Tray', material: 'ceramic', g: boxMM(-w / 2, 0, -d / 2, w / 2, 0.07, d / 2) },
      { name: 'Drain', material: 'chrome', g: cyl(0, 0.07, 0, 0.04, 0.005, 16) },
      { name: 'Shower head', material: 'chrome', g: [tube([0, 0.9, -d / 2 + 0.04], [0, 2.0, -d / 2 + 0.04], 0.012, 8), tube([0, 2.0, -d / 2 + 0.04], [0, 2.0, -d / 2 + 0.2], 0.012, 8), cyl(0, 1.97, -d / 2 + 0.2, 0.09, 0.02, 20)] },
    ];
    if (p.b('screen')) {
      out.push(
        { name: 'Glass', material: 'glass', g: [boxMM(-w / 2, 0.07, d / 2 - 0.008, w / 2, 1.95, d / 2), boxMM(w / 2 - 0.008, 0.07, -d / 2, w / 2, 1.95, d / 2)] },
        { name: 'Frame', material: 'chrome', g: [boxMM(-w / 2, 0.07, d / 2 - 0.015, -w / 2 + 0.02, 1.97, d / 2), boxMM(w / 2 - 0.02, 0.07, d / 2 - 0.02, w / 2, 1.97, d / 2), boxMM(-w / 2, 1.95, d / 2 - 0.015, w / 2, 1.97, d / 2), boxMM(w / 2 - 0.015, 1.95, -d / 2, w / 2, 1.97, d / 2)] },
      );
    }
    return out;
  },
  plan(p) {
    const w = p.n('width');
    const d = p.n('depth');
    return [
      { t: 'poly', closed: true, pts: rectPts(w, d), fill: 'var(--bc-p-glass)', stroke: P_INK, sw: 1 },
      circ(0.04, { fill: 'none', stroke: P_INK, sw: 1 }),
      ln([-w / 2, -d / 2], [w / 2, d / 2], { stroke: P_LINE, sw: 0.6, dash: '3 3' }),
      ...(p.b('screen') ? [ln([-w / 2, d / 2], [w / 2, d / 2], { stroke: P_INK, sw: 2 }), ln([w / 2, -d / 2], [w / 2, d / 2], { stroke: P_INK, sw: 2 })] : []),
    ];
  },
});

const bath = prop({
  type: 'plumb.bath',
  label: 'Bathtub',
  pack: 'plumb',
  category: 'Bathroom',
  icon: 'lucide:bath',
  tags: ['tub', 'bathroom', 'jacuzzi'],
  layer: 6,
  defaults: { width: 1.7, depth: 0.75, height: 0.55 },
  params: [size('width', 'Length', 1.2, 2.2), size('depth', 'Width', 0.6, 1.0), size('height', 'Height', 0.4, 0.7)],
  parts(p) {
    const w = p.n('width');
    const d = p.n('depth');
    const h = p.n('height');
    const t = 0.07;
    return [
      {
        name: 'Tub',
        material: 'ceramic',
        g: [boxMM(-w / 2, 0.1, -d / 2, w / 2, 0.1 + t, d / 2), boxMM(-w / 2, 0.1, -d / 2, w / 2, h, -d / 2 + t), boxMM(-w / 2, 0.1, d / 2 - t, w / 2, h, d / 2), boxMM(-w / 2, 0.1, -d / 2, -w / 2 + t, h, d / 2), boxMM(w / 2 - t, 0.1, -d / 2, w / 2, h, d / 2)],
      },
      { name: 'Feet', material: 'darksteel', g: [boxMM(-w / 2 + 0.05, 0, -d / 2 + 0.05, -w / 2 + 0.15, 0.1, -d / 2 + 0.15), boxMM(w / 2 - 0.15, 0, -d / 2 + 0.05, w / 2 - 0.05, 0.1, -d / 2 + 0.15), boxMM(-w / 2 + 0.05, 0, d / 2 - 0.15, -w / 2 + 0.15, 0.1, d / 2 - 0.05), boxMM(w / 2 - 0.15, 0, d / 2 - 0.15, w / 2 - 0.05, 0.1, d / 2 - 0.05)] },
      { name: 'Taps', material: 'chrome', g: [cyl(-w / 2 + 0.18, h, 0, 0.02, 0.05, 12), tube([-w / 2 + 0.18, h + 0.05, 0], [-w / 2 + 0.18 + 0.14, h + 0.05, 0], 0.012, 8), cyl(w / 2 - 0.15, 0.1 + t, 0, 0.035, 0.006, 14)] },
    ];
  },
  plan(p) {
    const w = p.n('width');
    const d = p.n('depth');
    return [{ t: 'poly', closed: true, pts: rectPts(w, d), fill: 'var(--bc-p-paper)', stroke: P_INK, sw: 1 }, { t: 'poly', closed: true, pts: ellipse(w / 2 - 0.1, d / 2 - 0.09, 0, 0), stroke: P_LINE, sw: 0.9 }, circ(0.03, { cx: w / 2 - 0.15, fill: 'none', stroke: P_INK })];
  },
});

/* ------------------------------------------------------------------------------------------------ kitchen and laundry */

const kitchenSink = prop({
  type: 'plumb.kitchen_sink',
  label: 'Kitchen sink unit',
  pack: 'plumb',
  category: 'Kitchen and laundry',
  icon: 'lucide:cooking-pot',
  tags: ['sink', 'kitchen', 'cabinet', 'counter', 'worktop'],
  layer: 6,
  defaults: { width: 1.5, depth: 0.6, height: 0.9, bowls: 2 },
  params: [size('width', 'Width', 0.8, 3), size('depth', 'Depth', 0.5, 0.9), size('height', 'Height', 0.8, 1.0), { key: 'bowls', label: 'Bowls', min: 1, max: 2, step: 1 }],
  parts(p) {
    const w = p.n('width');
    const d = p.n('depth');
    const h = p.n('height');
    const nb = Math.round(p.n('bowls'));
    const bw = Math.min(0.5, (w * 0.55) / nb);
    const bowls = Array.from({ length: nb }, (_, i) => boxMM(-w / 2 + 0.12 + i * (bw + 0.03), h, -d / 2 + 0.08, -w / 2 + 0.12 + i * (bw + 0.03) + bw, h + 0.004, d / 2 - 0.08));
    return [
      { name: 'Cabinet', material: 'wood', g: [boxMM(-w / 2, 0.08, -d / 2, w / 2, h - 0.04, d / 2 - 0.02), boxMM(-w / 2 + 0.03, 0, -d / 2 + 0.03, w / 2 - 0.03, 0.08, d / 2 - 0.06)] },
      { name: 'Worktop', material: 'floor', color: '#cfc9bd', g: boxMM(-w / 2 - 0.01, h - 0.04, -d / 2 - 0.01, w / 2 + 0.01, h, d / 2 + 0.02) },
      { name: 'Bowls', material: 'steel', color: '#b9c0ca', g: bowls },
      { name: 'Tap', material: 'chrome', g: [cyl(-w / 2 + 0.12 + bw + 0.015, h, -d / 2 + 0.04, 0.02, 0.2, 12), tube([-w / 2 + 0.12 + bw + 0.015, h + 0.2, -d / 2 + 0.04], [-w / 2 + 0.12 + bw + 0.015, h + 0.2, -d / 2 + 0.2], 0.012, 8)] },
    ];
  },
  plan(p) {
    const w = p.n('width');
    const d = p.n('depth');
    const nb = Math.round(p.n('bowls'));
    const bw = Math.min(0.5, (w * 0.55) / nb);
    return [
      { t: 'poly', closed: true, pts: rectPts(w, d), fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1 },
      ...Array.from({ length: nb }, (_, i): PlanShape => ({ t: 'poly', closed: true, pts: rectPts(bw, d - 0.16, -w / 2 + 0.12 + i * (bw + 0.03) + bw / 2, 0), fill: 'var(--bc-p-paper)', stroke: P_LINE, sw: 0.9 })),
    ];
  },
});

const washer = prop({
  type: 'plumb.washer',
  label: 'Washing machine',
  pack: 'plumb',
  category: 'Kitchen and laundry',
  icon: 'lucide:washing-machine',
  tags: ['laundry', 'washer', 'dryer', 'appliance'],
  layer: 6,
  defaults: { width: 0.6, depth: 0.6, height: 0.85 },
  params: [size('width', 'Width', 0.5, 0.9), size('depth', 'Depth', 0.5, 0.8), size('height', 'Height', 0.7, 1.0)],
  parts(p) {
    const w = p.n('width');
    const d = p.n('depth');
    const h = p.n('height');
    const r = Math.min(w, h) * 0.34;
    const cy = h * 0.46;
    return [
      { name: 'Body', material: 'plastic', color: '#f1f3f6', g: boxMM(-w / 2, 0.02, -d / 2, w / 2, h, d / 2) },
      { name: 'Door ring', material: 'chrome', g: cylZ(0, cy, d / 2 + 0.01, r, 0.025, 32) },
      { name: 'Window', material: 'glass', g: cylZ(0, cy, d / 2 + 0.02, r * 0.8, 0.02, 32) },
      { name: 'Control panel', material: 'darksteel', g: boxMM(-w / 2 + 0.04, h - 0.1, d / 2, w / 2 - 0.04, h - 0.03, d / 2 + 0.008) },
    ];
  },
  plan: (p) => [{ t: 'poly', closed: true, pts: rectPts(p.n('width'), p.n('depth')), fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1 }, circ(Math.min(p.n('width'), p.n('depth')) * 0.3, { cy: p.n('depth') * 0.05, fill: 'none', stroke: P_LINE, sw: 0.9 })],
});

/* ------------------------------------------------------------------------------------------------ water supply */

const heater = mounted({
  type: 'plumb.heater',
  label: 'Water heater (geyser)',
  pack: 'plumb',
  category: 'Water supply',
  icon: 'lucide:heater',
  tags: ['geyser', 'boiler', 'hot water', 'calorifier'],
  layer: 7,
  defaults: { diameter: 0.38, height: 0.8, mount: 1.5 },
  params: [size('diameter', 'Diameter', 0.25, 0.6), size('height', 'Height', 0.5, 1.4), size('mount', 'Bottom edge height', 0.3, 2.2, 0.05)],
  summary: (p) => `${Math.round(Math.PI * (p.n('diameter') / 2) ** 2 * p.n('height') * 1000)} L`,
  width: (p) => p.n('diameter'),
  parts(p) {
    const r = p.n('diameter') / 2;
    const h = p.n('height');
    const y = p.n('mount');
    return [
      { name: 'Tank', material: 'plastic', color: '#eef0f3', g: [cyl(0, y, r + 0.03, r, h, 32), sph(0, y + h, r + 0.03, r, r * 0.35, r, 24, 8)] },
      { name: 'Bracket', material: 'darksteel', g: boxMM(-r * 0.6, y + h * 0.2, 0, r * 0.6, y + h * 0.2 + 0.08, 0.04) },
      { name: 'Pipes', material: 'chrome', g: [cyl(-r * 0.4, y - 0.12, r + 0.03, 0.012, 0.12, 8), cyl(r * 0.4, y - 0.12, r + 0.03, 0.012, 0.12, 8)] },
      { name: 'Indicator', material: 'light', color: '#ff7a45', g: cylZ(0, y + h * 0.5, r * 2 + 0.03, 0.02, 0.01, 12) },
    ];
  },
  plan: (p) => [circ(p.n('diameter') / 2, { cy: p.n('diameter') / 2 + 0.03, fill: 'var(--bc-p-paper)', stroke: P_INK, sw: 1 }), { t: 'text', p: [0, p.n('diameter') / 2 + 0.03], text: 'HW', size: 0.12, fill: P_INK }],
});

const litres = (d: number, h: number) => Math.PI * (d / 2) ** 2 * h * 1000;
const fmtL = (l: number) => `${Math.round(l).toLocaleString('en-US')} L`;

const tank = prop({
  type: 'plumb.tank',
  label: 'Water tank',
  pack: 'plumb',
  category: 'Water supply',
  icon: 'lucide:cylinder',
  tags: ['storage tank', 'reservoir', 'gtank', 'geepee', 'poly tank', 'cistern'],
  layer: 6,
  defaults: { diameter: 1.4, height: 1.8 },
  params: [size('diameter', 'Diameter', 0.5, 4), size('height', 'Height', 0.5, 4)],
  summary: (p) => fmtL(litres(p.n('diameter'), p.n('height'))),
  calc: (e) => {
    const d = typeof e.params.diameter === 'number' ? e.params.diameter : 1.4;
    const h = typeof e.params.height === 'number' ? e.params.height : 1.8;
    return [{ label: 'Capacity', value: fmtL(litres(d, h)), note: 'Full to the brim. Usable volume is a little less.' }];
  },
  parts(p) {
    const r = p.n('diameter') / 2;
    const h = p.n('height');
    const ribs: THREE.BufferGeometry[] = [];
    for (let y = 0.35; y < h - 0.2; y += 0.4) ribs.push(ring(0, y, 0, r + 0.004, 0.012, 40));
    return [
      { name: 'Shell', material: 'plastic', color: '#2d6aa3', g: [cyl(0, 0, 0, r, h, 40), cyl(0, h, 0, r * 0.82, 0.05, 40)] },
      { name: 'Ribs', material: 'plastic', color: '#245a8d', g: ribs },
      { name: 'Lid', material: 'plastic', color: '#1f4f7c', g: [cyl(0, h + 0.05, 0, r * 0.35, 0.05, 28)] },
      { name: 'Outlet', material: 'chrome', g: [cylX(r + 0.08, 0.2, 0, 0.03, 0.2, 14), cyl(r + 0.18, 0.2, 0, 0.04, 0.05, 12)] },
    ];
  },
  plan: (p) => [circ(p.n('diameter') / 2, { fill: WATER, stroke: P_INK, sw: 1.2 }), circ(p.n('diameter') * 0.18, { fill: 'none', stroke: P_LINE, sw: 0.8 })],
});

const tankStand = prop({
  type: 'plumb.tank_stand',
  label: 'Overhead tank on stand',
  pack: 'plumb',
  category: 'Water supply',
  icon: 'lucide:container',
  tags: ['water tower', 'elevated tank', 'gtank stand', 'overhead tank', 'tank stand'],
  layer: 6,
  defaults: { diameter: 1.4, height: 1.6, stand: 3 },
  params: [size('diameter', 'Tank diameter', 0.6, 3), size('height', 'Tank height', 0.6, 3), size('stand', 'Stand height', 1, 10, 0.1)],
  summary: (p) => `${fmtL(litres(p.n('diameter'), p.n('height')))} at ${p.n('stand')} m`,
  calc: (e) => {
    const d = typeof e.params.diameter === 'number' ? e.params.diameter : 1.4;
    const h = typeof e.params.height === 'number' ? e.params.height : 1.6;
    const s = typeof e.params.stand === 'number' ? e.params.stand : 3;
    return [
      { label: 'Capacity', value: fmtL(litres(d, h)) },
      { label: 'Supply pressure', value: `${(s * 0.0981).toFixed(2)} bar`, note: 'From height alone: about 0.1 bar for each metre of stand, before pipe losses.', ...(s < 5 ? { tone: 'warn' as const } : {}) },
    ];
  },
  parts(p) {
    const r = p.n('diameter') / 2;
    const h = p.n('height');
    const s = p.n('stand');
    const a = r * 0.78; // legs sit just inside the tank footprint
    const legs: THREE.BufferGeometry[] = [];
    const braces: THREE.BufferGeometry[] = [];
    const corners: [number, number][] = [[-a, -a], [a, -a], [a, a], [-a, a]];
    for (const [x, z] of corners) legs.push(boxMM(x - 0.05, 0, z - 0.05, x + 0.05, s, z + 0.05));
    const levels = Math.max(1, Math.floor(s / 1.5));
    for (let k = 0; k < levels; k++) {
      const y0 = (k * s) / levels;
      const y1 = ((k + 1) * s) / levels;
      for (let i = 0; i < 4; i++) {
        const [x0, z0] = corners[i]!;
        const [x1, z1] = corners[(i + 1) % 4]!;
        braces.push(tube([x0, y0, z0], [x1, y1, z1], 0.014, 6), tube([x1, y0, z1], [x0, y1, z0], 0.014, 6));
      }
    }
    const ribs: THREE.BufferGeometry[] = [];
    for (let y = 0.3; y < h - 0.2; y += 0.4) ribs.push(ring(0, s + 0.06 + y, 0, r + 0.004, 0.012, 40));
    return [
      { name: 'Stand legs', material: 'darksteel', g: legs },
      { name: 'Bracing', material: 'darksteel', g: braces },
      { name: 'Platform', material: 'steel', g: boxMM(-r - 0.08, s, -r - 0.08, r + 0.08, s + 0.06, r + 0.08) },
      { name: 'Shell', material: 'plastic', color: '#2d6aa3', g: [cyl(0, s + 0.06, 0, r, h, 40), cyl(0, s + 0.06 + h, 0, r * 0.82, 0.05, 40)] },
      { name: 'Ribs', material: 'plastic', color: '#245a8d', g: ribs },
      { name: 'Lid', material: 'plastic', color: '#1f4f7c', g: cyl(0, s + 0.11 + h, 0, r * 0.35, 0.05, 28) },
      { name: 'Down pipe', material: 'chrome', g: [cyl(r * 0.55, 0, r * 0.55, 0.025, s + 0.2, 10)] },
    ];
  },
  plan: (p) => {
    const r = p.n('diameter') / 2;
    const a = r * 0.78;
    return [circ(r, { fill: WATER, stroke: P_INK, sw: 1.2 }), ...[[-a, -a], [a, -a], [a, a], [-a, a]].map(([x, y]): PlanShape => ({ t: 'poly', closed: true, pts: rectPts(0.1, 0.1, x, y), fill: P_INK, stroke: P_INK, sw: 1 })), circ(r * 0.3, { fill: 'none', stroke: P_LINE, sw: 0.8 })];
  },
});

const borehole = prop({
  type: 'plumb.borehole',
  label: 'Borehole',
  pack: 'plumb',
  category: 'Water supply',
  icon: 'lucide:drill',
  tags: ['well', 'water well', 'pump', 'wellhead', 'groundwater'],
  layer: 6,
  defaults: { depth: 60, casing: 150, apron: 1.2 },
  params: [
    { key: 'depth', label: 'Depth', min: 5, max: 300, step: 1, unit: 'm', hint: 'Only the top few metres are drawn below ground.' },
    { key: 'casing', label: 'Casing diameter', min: 100, max: 300, step: 5, unit: 'mm' },
    size('apron', 'Apron size', 0.6, 3, 0.05),
  ],
  summary: (p) => `${p.n('depth')} m deep, ${p.n('casing')} mm casing`,
  calc: (e) => [{ label: 'Drilled depth', value: `${typeof e.params.depth === 'number' ? e.params.depth : 60} m`, note: 'The drawing shows only the top 8 m of casing.' }],
  parts(p) {
    const r = p.n('casing') / 2000;
    const a = p.n('apron');
    const below = Math.min(p.n('depth'), 8);
    return [
      { name: 'Apron', material: 'concrete', g: boxMM(-a / 2, 0, -a / 2, a / 2, 0.1, a / 2) },
      { name: 'Casing', material: 'steel', g: [cyl(0, 0.1, 0, r, 0.7, 24), cyl(0, 0.8, 0, r * 1.25, 0.04, 24)] },
      { name: 'Outlet pipe', material: 'chrome', g: tube([0, 0.6, 0], [r + 0.35, 0.6, 0], 0.025, 10) },
      { name: 'Gate valve', material: 'brass', g: [cylX(r + 0.2, 0.6, 0, 0.045, 0.1, 16), cyl(r + 0.2, 0.6, 0, 0.012, 0.16, 8), cyl(r + 0.2, 0.76, 0, 0.07, 0.012, 16)] },
      { name: 'Gauge', material: 'brass', g: [cyl(-r - 0.05, 0.5, 0, 0.012, 0.15, 8), cylZ(-r - 0.05, 0.68, 0.01, 0.045, 0.03, 16)] },
      { name: 'Casing below ground', material: 'steel', opacity: 0.35, nopick: true, noEdges: true, g: cyl(0, -below, 0, r, below, 20) },
    ];
  },
  plan: (p) => [{ t: 'poly', closed: true, pts: rectPts(p.n('apron'), p.n('apron')), fill: 'var(--bc-p-fill)', stroke: P_INK, sw: 1 }, circ(p.n('casing') / 2000, { fill: WATER, stroke: P_INK, sw: 1.2 }), { t: 'text', p: [0, p.n('apron') / 2 + 0.2], text: 'BH', size: 0.2, fill: P_INK }],
});

const outdoorTap = prop({
  type: 'plumb.tap',
  label: 'Outdoor tap',
  pack: 'plumb',
  category: 'Water supply',
  icon: 'lucide:droplets',
  tags: ['standpipe', 'garden tap', 'faucet', 'hose'],
  layer: 6,
  defaults: { height: 0.7 },
  params: [size('height', 'Height', 0.4, 1.2)],
  parts(p) {
    const h = p.n('height');
    return [
      { name: 'Base', material: 'concrete', g: boxMM(-0.2, 0, -0.2, 0.2, 0.06, 0.2) },
      { name: 'Standpipe', material: 'steel', g: cyl(0, 0.06, 0, 0.025, h - 0.06, 14) },
      { name: 'Tap', material: 'chrome', g: [tube([0, h - 0.05, 0], [0, h - 0.05, 0.1], 0.015, 8), cyl(0, h - 0.04, 0.1, 0.012, -0.04, 8), cyl(0, h, 0, 0.012, 0.05, 8)] },
    ];
  },
  plan: () => [circ(0.1, { fill: WATER, stroke: P_INK, sw: 1 }), ln([0, -0.06], [0, 0.06], { stroke: P_INK, sw: 1 })],
});

/* ------------------------------------------------------------------------------------------------ pipes and drainage */

const SERVICES: Record<string, { color: string; plan: string; label: string }> = {
  cold: { color: '#3b82f6', plan: 'var(--bc-p-cold)', label: 'Cold water' },
  hot: { color: '#ef4444', plan: 'var(--bc-p-hot)', label: 'Hot water' },
  drain: { color: '#8b7355', plan: 'var(--bc-p-drain)', label: 'Drain / waste' },
  gas: { color: '#eab308', plan: 'var(--bc-p-light)', label: 'Gas' },
};

const pipe: ComponentDef = {
  type: 'plumb.pipe',
  label: 'Pipe run',
  pack: 'plumb',
  category: 'Pipes and drainage',
  kind: 'linear',
  layer: 6,
  chain: true,
  dropLength: 3,
  z: 0.3,
  zLabel: 'Height',
  icon: 'lucide:cable',
  tags: ['pipe', 'water pipe', 'drain', 'sewer', 'supply line', 'plumbing'],
  defaults: { service: 'cold', diameter: 25 },
  params: [
    { key: 'service', label: 'Carries', type: 'select', options: Object.entries(SERVICES).map(([value, s]) => ({ value, label: s.label })) },
    { key: 'diameter', label: 'Outside diameter', min: 10, max: 400, step: 1, unit: 'mm' },
  ],
  summary: (e) => `${e.points ? dist(e.points[0]!, e.points[1]!).toFixed(2) : '?'} m, ${typeof e.params.diameter === 'number' ? e.params.diameter : 25} mm`,
  build({ entity: e }) {
    const a = e.points?.[0];
    const b = e.points?.[1];
    if (!a || !b || dist(a, b) < 1e-4) return { parts: [] };
    const d = typeof e.params.diameter === 'number' ? e.params.diameter : 25;
    const r = d / 2000;
    const s = SERVICES[String(e.params.service)] ?? SERVICES.cold!;
    return {
      parts: [
        { name: 'Pipe', geometry: tube([a[0], 0, a[1]], [b[0], 0, b[1]], r, 12), material: 'plastic', color: s.color },
        { name: 'Joints', geometry: merge([sph(a[0], 0, a[1], r * 1.15, r * 1.15, r * 1.15, 10, 8), sph(b[0], 0, b[1], r * 1.15, r * 1.15, r * 1.15, 10, 8)]), material: 'plastic', color: s.color },
      ],
      position: [0, e.z, 0],
      rotationY: 0,
    };
  },
  plan({ entity: e }) {
    const a = e.points?.[0];
    const b = e.points?.[1];
    if (!a || !b) return [];
    const s = SERVICES[String(e.params.service)] ?? SERVICES.cold!;
    return [{ t: 'line', a, b, stroke: s.plan, sw: 2.2, ...(e.params.service === 'hot' ? { dash: '8 4' } : e.params.service === 'drain' ? { dash: '10 3 2 3' } : {}) }];
  },
};

const septic = prop({
  type: 'plumb.septic',
  label: 'Septic tank / soakaway',
  pack: 'plumb',
  category: 'Pipes and drainage',
  icon: 'lucide:container',
  tags: ['septic', 'soakaway', 'sewage', 'waste', 'cesspit', 'sewer tank'],
  layer: 5,
  defaults: { width: 2.4, depth: 1.8, tankDepth: 1.8 },
  params: [size('width', 'Length', 1, 8), size('depth', 'Width', 1, 5), size('tankDepth', 'Depth', 0.8, 4)],
  calc: (e) => {
    const w = typeof e.params.width === 'number' ? e.params.width : 2.4;
    const d = typeof e.params.depth === 'number' ? e.params.depth : 1.8;
    const t = typeof e.params.tankDepth === 'number' ? e.params.tankDepth : 1.8;
    return [{ label: 'Volume', value: fmtL(w * d * t * 1000) }];
  },
  parts(p) {
    const w = p.n('width');
    const d = p.n('depth');
    const t = p.n('tankDepth');
    return [
      { name: 'Tank (underground)', material: 'concrete', opacity: 0.3, noEdges: true, g: boxMM(-w / 2, -t, -d / 2, w / 2, -0.05, d / 2) },
      { name: 'Cover slab', material: 'concrete', g: boxMM(-w / 2, -0.05, -d / 2, w / 2, 0.02, d / 2) },
      { name: 'Manholes', material: 'darksteel', g: [cyl(-w / 4, 0.02, 0, 0.32, 0.05, 28), cyl(w / 4, 0.02, 0, 0.32, 0.05, 28)] },
      { name: 'Vent pipe', material: 'plastic', color: '#8b7355', g: cyl(w / 2 - 0.15, 0.02, -d / 2 + 0.15, 0.04, 1.2, 12) },
    ];
  },
  plan: (p) => [{ t: 'poly', closed: true, pts: rectPts(p.n('width'), p.n('depth')), fill: 'var(--bc-p-earth)', stroke: P_INK, sw: 1, dash: '6 3' }, circ(0.32, { cx: -p.n('width') / 4, fill: 'var(--bc-p-paper)', stroke: P_INK }), circ(0.32, { cx: p.n('width') / 4, fill: 'var(--bc-p-paper)', stroke: P_INK }), { t: 'text', p: [0, p.n('depth') / 2 - 0.25], text: 'SEPTIC', size: 0.2, fill: P_INK }],
});

const manhole = prop({
  type: 'plumb.manhole',
  label: 'Manhole',
  pack: 'plumb',
  category: 'Pipes and drainage',
  icon: 'lucide:circle',
  tags: ['inspection chamber', 'cover', 'drain', 'sewer', 'gully'],
  layer: 5,
  defaults: { diameter: 0.6, shape: 'round' },
  params: [size('diameter', 'Size', 0.3, 1.5), { key: 'shape', label: 'Shape', type: 'select', options: [{ value: 'round', label: 'Round' }, { value: 'square', label: 'Square' }] }],
  parts(p) {
    const d = p.n('diameter');
    const r = d / 2;
    const round = p.s('shape') === 'round';
    return [
      { name: 'Frame', material: 'concrete', g: round ? cyl(0, 0, 0, r + 0.06, 0.04, 32) : boxMM(-r - 0.06, 0, -r - 0.06, r + 0.06, 0.04, r + 0.06) },
      { name: 'Cover', material: 'darksteel', g: round ? cyl(0, 0.04, 0, r, 0.015, 32) : boxMM(-r, 0.04, -r, r, 0.055, r) },
      { name: 'Shaft', material: 'concrete', opacity: 0.3, nopick: true, noEdges: true, g: round ? cyl(0, -1.2, 0, r * 0.9, 1.2, 24) : boxMM(-r * 0.9, -1.2, -r * 0.9, r * 0.9, 0, r * 0.9) },
    ];
  },
  plan(p) {
    const r = p.n('diameter') / 2;
    return [p.s('shape') === 'round' ? circ(r, { fill: 'var(--bc-p-paper)', stroke: P_INK, sw: 1.2 }) : { t: 'poly', closed: true, pts: rectPts(2 * r, 2 * r), fill: 'var(--bc-p-paper)', stroke: P_INK, sw: 1.2 }, ln([-r * 0.7, -r * 0.7], [r * 0.7, r * 0.7], { stroke: P_INK }), ln([-r * 0.7, r * 0.7], [r * 0.7, -r * 0.7], { stroke: P_INK })];
  },
});


const bathroom: TemplateDef = {
  id: 'plumb.bathroom',
  label: 'Bathroom 2.6 x 2.4 m',
  pack: 'plumb',
  category: 'Templates',
  icon: 'lucide:bath',
  size: [2.6, 2.4],
  create(api, at) {
    const level = api.levelAbove(0);
    const [w, d] = [2.6, 2.4];
    const x0 = at[0] - w / 2;
    const y0 = at[1] - d / 2;
    const ids: string[] = [api.add({ type: 'arch.slab', level, points: [[x0, y0], [x0 + w, y0], [x0 + w, y0 + d], [x0, y0 + d]], name: 'Floor' }).id];
    const [n, e, s, wst] = outerWalls(api, level, x0, y0, w, d);
    ids.push(n!.id, e!.id, s!.id, wst!.id);
    ids.push(opening(api, s!, 'arch.door', 0.9, 'Door', 0.8).id, opening(api, n!, 'arch.window', 1.7, 'Window', 0.6).id);
    // Everything stands against the north wall: shower in the corner, then the toilet, then the basin.
    ids.push(api.add({ type: 'plumb.shower', level, x: x0 + 0.55, y: y0 + 0.55, name: 'Shower' }).id);
    ids.push(api.add({ type: 'plumb.wc', level, x: x0 + 1.45, y: y0 + 0.5, name: 'Toilet' }).id);
    ids.push(api.add({ type: 'plumb.basin', level, x: x0 + 2.1, y: y0 + 0.35, name: 'Basin' }).id);
    return ids;
  },
};

export const plumb: Pack = {
  id: 'plumb',
  label: 'Plumbing and water',
  components: [wc, basin, shower, bath, kitchenSink, washer, heater, tank, tankStand, borehole, outdoorTap, pipe, septic, manhole],
  templates: [bathroom],
};
