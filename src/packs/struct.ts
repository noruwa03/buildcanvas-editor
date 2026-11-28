import * as THREE from 'three';
import type { ComponentDef, Pack, Part, PlanShape, TemplateDef, Vec2 } from '../core/types';
import { add, dist, mul } from '../core/geom';
import { alongX, boxMM, circlePts, cylY, extrudeAlongX, extrudePlan, frameOf, hollowCyl, iPoints, iShape, member, merge, mm, num, planShape, shift, str } from './util';

const INK = 'var(--bc-p-ink)';
const SECTIONS = [
  { value: 'h-steel', label: 'Steel H-section' },
  { value: 'rect', label: 'Concrete, rectangular' },
  { value: 'round', label: 'Concrete, round' },
];

const flangeT = (d: number) => Math.min(0.04, Math.max(0.008, d * 0.06));
const webT = (d: number) => Math.min(0.025, Math.max(0.006, d * 0.04));

const column: ComponentDef = {
  type: 'struct.column',
  label: 'Column',
  pack: 'struct',
  category: 'Frame',
  kind: 'point',
  layer: 3,
  z: 0,
  zLabel: 'Base level',
  icon: '<rect x="9" y="3" width="6" height="15"/><path d="M5 21h14M7 18h10"/>',
  defaults: { section: 'h-steel', width: 250, depth: 250, height: 3 },
  params: [
    { key: 'section', label: 'Section', type: 'select', options: SECTIONS },
    { key: 'width', label: 'Width (round: diameter)', min: 100, max: 1000, step: 10, unit: 'mm' },
    { key: 'depth', label: 'Depth', min: 100, max: 1000, step: 10, unit: 'mm' },
    { key: 'height', label: 'Height', min: 0.5, max: 12, step: 0.1, unit: 'm' },
  ],
  summary: (e) => `${str(e.params.section, 'h-steel') === 'h-steel' ? 'H' : str(e.params.section, '') === 'round' ? 'Round' : 'Rect'} ${num(e.params.width, 250)} x ${num(e.params.depth, 250)} mm, H ${num(e.params.height, 3)} m`,
  build({ entity: e }) {
    const sec = str(e.params.section, 'h-steel');
    const w = mm(e.params.width, 250);
    const d = sec === 'round' ? w : mm(e.params.depth, 250);
    const h = num(e.params.height, 3);
    const parts: Part[] = [];
    if (sec === 'h-steel') {
      const plate = 0.02;
      const pw = w + 0.12;
      const pd = d + 0.12;
      const shaft = shift(extrudePlan(planShape(iPoints(d, w, flangeT(d), webT(d))), Math.max(0.1, h - plate)), 0, plate, 0);
      const bolts = merge(
        [-1, 1].flatMap((sx) => [-1, 1].map((sz) => shift(cylY(0.012, 0.07, 12), sx * (pw / 2 - 0.03), plate, sz * (pd / 2 - 0.03)))),
      );
      parts.push(
        { name: 'Shaft', geometry: shaft, material: 'steel', explode: [0, 0.7, 0] },
        { name: 'Base plate', geometry: boxMM(-pw / 2, 0, -pd / 2, pw / 2, plate, pd / 2), material: 'darksteel' },
        { name: 'Anchor bolts', geometry: bolts, material: 'brass', explode: [0, 0.25, 0] },
      );
    } else {
      const round = sec === 'round';
      const shaft = round ? cylY(w / 2, h, 40) : boxMM(-w / 2, 0, -d / 2, w / 2, h, d / 2);
      const cover = 0.04;
      const bars: THREE.BufferGeometry[] = [];
      const ties: THREE.BufferGeometry[] = [];
      const barLen = h + 0.35;
      if (round) {
        const rr = w / 2 - cover;
        for (const [bx, bz] of circlePts(0, 0, rr, 6)) bars.push(shift(cylY(0.008, barLen, 8), bx, 0, bz));
        for (let y = 0.1; y < h; y += 0.25) {
          const t = new THREE.TorusGeometry(rr, 0.004, 6, 28);
          t.rotateX(Math.PI / 2);
          t.translate(0, y, 0);
          ties.push(t);
        }
      } else {
        const hx = w / 2 - cover;
        const hz = d / 2 - cover;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) bars.push(shift(cylY(0.008, barLen, 8), sx * hx, 0, sz * hz));
        for (let y = 0.1; y < h; y += 0.25) {
          ties.push(boxMM(-hx, y, -hz, hx, y + 0.006, -hz + 0.006), boxMM(-hx, y, hz - 0.006, hx, y + 0.006, hz), boxMM(-hx, y, -hz, -hx + 0.006, y + 0.006, hz), boxMM(hx - 0.006, y, -hz, hx, y + 0.006, hz));
        }
      }
      parts.push(
        { name: 'Concrete', geometry: shaft, material: 'concrete' },
        { name: 'Vertical bars', geometry: merge(bars), material: 'darksteel', explode: [0, 0.5, 0] },
        { name: 'Ties', geometry: merge(ties), material: 'steel', explode: [0, 0.3, 0] },
      );
    }
    return { parts };
  },
  plan({ entity: e }) {
    const sec = str(e.params.section, 'h-steel');
    const w = mm(e.params.width, 250);
    const d = sec === 'round' ? w : mm(e.params.depth, 250);
    if (sec === 'h-steel') {
      return [
        { t: 'poly', closed: true, pts: [[-w / 2 - 0.06, -d / 2 - 0.06], [w / 2 + 0.06, -d / 2 - 0.06], [w / 2 + 0.06, d / 2 + 0.06], [-w / 2 - 0.06, d / 2 + 0.06]], stroke: 'var(--bc-p-line)', sw: 1, dash: '3 3' },
        { t: 'poly', closed: true, pts: iPoints(d, w, flangeT(d), webT(d)), fill: 'var(--bc-p-ink)', stroke: INK, sw: 1 },
      ];
    }
    if (sec === 'round') {
      return [
        { t: 'circle', c: [0, 0], r: w / 2, fill: 'var(--bc-p-faint)', stroke: INK, sw: 1 },
        { t: 'line', a: [-w / 2, 0], b: [w / 2, 0], stroke: 'var(--bc-p-line)', sw: 0.8 },
        { t: 'line', a: [0, -w / 2], b: [0, w / 2], stroke: 'var(--bc-p-line)', sw: 0.8 },
      ];
    }
    return [
      { t: 'poly', closed: true, pts: [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], fill: 'var(--bc-p-faint)', stroke: INK, sw: 1 },
      { t: 'line', a: [-w / 2, -d / 2], b: [w / 2, d / 2], stroke: 'var(--bc-p-line)', sw: 0.8 },
      { t: 'line', a: [-w / 2, d / 2], b: [w / 2, -d / 2], stroke: 'var(--bc-p-line)', sw: 0.8 },
    ];
  },
};

const beam: ComponentDef = {
  type: 'struct.beam',
  label: 'Beam',
  pack: 'struct',
  category: 'Frame',
  kind: 'linear',
  layer: 4,
  z: 3,
  zLabel: 'Top level',
  dropLength: 6,
  chain: false,
  icon: '<path d="M3 8h18v4H3z"/><path d="M3 12v6M21 12v6"/>',
  defaults: { section: 'i-steel', depth: 300, width: 150, trim: 0.125 },
  params: [
    { key: 'section', label: 'Section', type: 'select', options: [{ value: 'i-steel', label: 'Steel I-section' }, { value: 'rect', label: 'Concrete, rectangular' }] },
    { key: 'depth', label: 'Depth', min: 100, max: 1200, step: 10, unit: 'mm' },
    { key: 'width', label: 'Width', min: 60, max: 600, step: 10, unit: 'mm' },
    { key: 'trim', label: 'Trim at each end', min: 0, max: 1, step: 0.025, unit: 'm' },
  ],
  summary: (e) => `${str(e.params.section, 'i-steel') === 'i-steel' ? 'I' : 'Rect'} ${num(e.params.width, 150)} x ${num(e.params.depth, 300)} mm, L ${e.points ? dist(e.points[0]!, e.points[1]!).toFixed(2) : '?'} m`,
  build({ entity: e }) {
    const f = frameOf(e.points);
    if (!f) return { parts: [] };
    const d = mm(e.params.depth, 300);
    const w = mm(e.params.width, 150);
    const trim = f.L - 2 * num(e.params.trim, 0.125) > 0.2 ? num(e.params.trim, 0.125) : 0;
    const Lb = f.L - 2 * trim;
    const parts: Part[] = [];
    if (str(e.params.section, 'i-steel') === 'i-steel') {
      const g = shift(extrudeAlongX(iShape(d, w, flangeT(d), webT(d)), Lb), trim, -d / 2, 0);
      const plates = merge([
        boxMM(trim - 0.012, -d, -w / 2 - 0.03, trim, 0, w / 2 + 0.03),
        boxMM(f.L - trim, -d, -w / 2 - 0.03, f.L - trim + 0.012, 0, w / 2 + 0.03),
      ]);
      parts.push(
        { name: 'Beam', geometry: g, material: 'steel', explode: [0, 0.4, 0] },
        { name: 'End plates', geometry: plates, material: 'darksteel' },
      );
    } else {
      const cover = 0.035;
      const bars: THREE.BufferGeometry[] = [];
      for (const z of [-w / 2 + cover, 0, w / 2 - cover]) bars.push(shift(alongX(cylY(0.008, Lb - 0.06, 8)), trim + 0.03, -d + cover, z));
      for (const z of [-w / 2 + cover, w / 2 - cover]) bars.push(shift(alongX(cylY(0.008, Lb - 0.06, 8)), trim + 0.03, -cover, z));
      const stirrups: THREE.BufferGeometry[] = [];
      for (let x = trim + 0.1; x < f.L - trim - 0.05; x += 0.25) {
        const hz = w / 2 - cover;
        stirrups.push(boxMM(x, -d + cover, -hz, x + 0.006, -cover, -hz + 0.006), boxMM(x, -d + cover, hz - 0.006, x + 0.006, -cover, hz), boxMM(x, -d + cover, -hz, x + 0.006, -d + cover + 0.006, hz), boxMM(x, -cover - 0.006, -hz, x + 0.006, -cover, hz));
      }
      parts.push(
        { name: 'Concrete', geometry: boxMM(trim, -d, -w / 2, f.L - trim, 0, w / 2), material: 'concrete' },
        { name: 'Main bars', geometry: merge(bars), material: 'darksteel', explode: [0, 0.35, 0] },
        { name: 'Stirrups', geometry: merge(stirrups), material: 'steel', explode: [0, 0.6, 0] },
      );
    }
    return { parts, position: [f.a[0], e.z, f.a[1]], rotationY: -f.angle };
  },
  plan({ entity: e }) {
    const f = frameOf(e.points);
    if (!f) return [];
    const w = Math.max(0.12, mm(e.params.width, 150));
    const P = (x: number, s: number): Vec2 => add(add(f.a, mul(f.dir, x)), mul(f.nrm, s));
    return [
      { t: 'poly', closed: true, pts: [P(0, -w / 2), P(f.L, -w / 2), P(f.L, w / 2), P(0, w / 2)], fill: 'rgb(99 102 241 / 0.18)', stroke: '#4f46e5', sw: 1, dash: '6 3' },
      { t: 'line', a: P(0, 0), b: P(f.L, 0), stroke: '#4f46e5', sw: 0.8, dash: '2 3' },
    ];
  },
};

const footing: ComponentDef = {
  type: 'struct.footing',
  label: 'Pad footing',
  pack: 'struct',
  category: 'Foundations',
  kind: 'point',
  layer: 1,
  z: 0,
  zLabel: 'Top level',
  icon: '<path d="M4 20h16M6 16h12M10 16V5h4v11"/>',
  defaults: { width: 1.2, depth: 1.2, thickness: 0.45 },
  params: [
    { key: 'width', label: 'Width', min: 0.4, max: 6, step: 0.05, unit: 'm' },
    { key: 'depth', label: 'Depth', min: 0.4, max: 6, step: 0.05, unit: 'm' },
    { key: 'thickness', label: 'Thickness', min: 0.2, max: 2, step: 0.05, unit: 'm' },
  ],
  summary: (e) => `${num(e.params.width, 1.2)} x ${num(e.params.depth, 1.2)} m, T ${num(e.params.thickness, 0.45)} m`,
  build({ entity: e }) {
    const w = num(e.params.width, 1.2);
    const d = num(e.params.depth, 1.2);
    const t = num(e.params.thickness, 0.45);
    const bars: THREE.BufferGeometry[] = [];
    const y1 = -t + 0.06;
    const y2 = -t + 0.078;
    for (let x = -w / 2 + 0.1; x <= w / 2 - 0.09; x += 0.2) bars.push(boxMM(x - 0.007, y2 - 0.007, -d / 2 + 0.06, x + 0.007, y2 + 0.007, d / 2 - 0.06));
    for (let z = -d / 2 + 0.1; z <= d / 2 - 0.09; z += 0.2) bars.push(boxMM(-w / 2 + 0.06, y1 - 0.007, z - 0.007, w / 2 - 0.06, y1 + 0.007, z + 0.007));
    return {
      parts: [
        { name: 'Concrete pad', geometry: boxMM(-w / 2, -t, -d / 2, w / 2, 0, d / 2), material: 'concrete' },
        { name: 'Reinforcement mat', geometry: merge(bars), material: 'darksteel', explode: [0, 0.6, 0] },
      ],
    };
  },
  plan({ entity: e }) {
    const w = num(e.params.width, 1.2);
    const d = num(e.params.depth, 1.2);
    return [
      { t: 'poly', closed: true, pts: [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], fill: 'var(--bc-p-fill-2)', stroke: 'var(--bc-p-line)', sw: 1, dash: '5 3' },
      { t: 'line', a: [-w / 2, -d / 2], b: [w / 2, d / 2], stroke: 'var(--bc-p-line)', sw: 0.8 },
      { t: 'line', a: [-w / 2, d / 2], b: [w / 2, -d / 2], stroke: 'var(--bc-p-line)', sw: 0.8 },
    ];
  },
};

/** Node layout of a pitched Pratt truss: bottom and top chord node positions in the truss plane. */
export function trussLayout(L: number, rise: number, panels: number, s: number) {
  const n = Math.max(2, Math.round(panels / 2) * 2);
  const top: Vec2[] = [];
  const bot: Vec2[] = [];
  for (let i = 0; i <= n; i++) {
    const x = (L * i) / n;
    top.push([x, s / 2 + rise * (1 - Math.abs((2 * x) / L - 1))]);
    bot.push([x, s / 2]);
  }
  return { n, top, bot };
}

const truss: ComponentDef = {
  type: 'struct.truss',
  label: 'Roof truss',
  pack: 'struct',
  category: 'Roof',
  kind: 'linear',
  layer: 5,
  z: 3,
  zLabel: 'Bearing level',
  dropLength: 6,
  icon: '<path d="M3 17h18L12 6 3 17z"/><path d="M8 17l4-11 4 11M12 6v11"/>',
  defaults: { rise: 1.2, panels: 8, chord: 80, web: 50 },
  params: [
    { key: 'rise', label: 'Rise at centre', min: 0.3, max: 4, step: 0.05, unit: 'm' },
    { key: 'panels', label: 'Panels (even)', min: 2, max: 16, step: 2 },
    { key: 'chord', label: 'Chord section', min: 40, max: 200, step: 5, unit: 'mm' },
    { key: 'web', label: 'Web section', min: 30, max: 150, step: 5, unit: 'mm' },
  ],
  summary: (e) => `Span ${e.points ? dist(e.points[0]!, e.points[1]!).toFixed(2) : '?'} m, rise ${num(e.params.rise, 1.2)} m, ${num(e.params.panels, 8)} panels`,
  build({ entity: e }) {
    const f = frameOf(e.points);
    if (!f) return { parts: [] };
    const s = mm(e.params.chord, 80);
    const ws = mm(e.params.web, 50);
    const { n, top, bot } = trussLayout(f.L, num(e.params.rise, 1.2), num(e.params.panels, 8), s);
    const v = (p: Vec2) => new THREE.Vector3(p[0], p[1], 0);
    const topChord = merge(Array.from({ length: n }, (_, i) => member(v(top[i]!), v(top[i + 1]!), s, s)));
    const botChord = member(v(bot[0]!), v(bot[n]!), s, s);
    const verticals: THREE.BufferGeometry[] = [];
    const diagonals: THREE.BufferGeometry[] = [];
    const half = n / 2;
    for (let i = 1; i < n; i++) verticals.push(member(v(bot[i]!), v(top[i]!), ws, ws));
    for (let i = 1; i < half; i++) diagonals.push(member(v(top[i]!), v(bot[i + 1]!), ws, ws));
    for (let i = half + 1; i < n; i++) diagonals.push(member(v(top[i]!), v(bot[i - 1]!), ws, ws));
    const plates: THREE.BufferGeometry[] = [];
    const t = 0.008;
    for (const p of [...top.slice(1, n), ...bot]) for (const side of [-1, 1]) plates.push(boxMM(p[0] - 0.07, p[1] - 0.07, side * (s / 2 + t / 2) - t / 2, p[0] + 0.07, p[1] + 0.07, side * (s / 2 + t / 2) + t / 2));
    return {
      parts: [
        { name: 'Top chord', geometry: topChord, material: 'steel', explode: [0, 0.5, 0] },
        { name: 'Bottom chord', geometry: botChord, material: 'steel', explode: [0, -0.3, 0] },
        { name: 'Verticals', geometry: merge(verticals), material: 'darksteel', explode: [0, 0, 0] },
        { name: 'Diagonals', geometry: merge(diagonals), material: 'darksteel', explode: [0, 0, 0.5] },
        { name: 'Gusset plates', geometry: merge(plates), material: 'brass', explode: [0, 0, -0.5] },
      ],
      position: [f.a[0], e.z, f.a[1]],
      rotationY: -f.angle,
    };
  },
  plan({ entity: e }) {
    const f = frameOf(e.points);
    if (!f) return [];
    const s = Math.max(0.1, mm(e.params.chord, 80));
    const n = Math.max(2, Math.round(num(e.params.panels, 8) / 2) * 2);
    const P = (x: number, k: number): Vec2 => add(add(f.a, mul(f.dir, x)), mul(f.nrm, k));
    const out: PlanShape[] = [{ t: 'poly', closed: true, pts: [P(0, -s / 2), P(f.L, -s / 2), P(f.L, s / 2), P(0, s / 2)], fill: 'rgb(245 158 11 / 0.2)', stroke: '#b45309', sw: 1 }];
    for (let i = 0; i <= n; i++) out.push({ t: 'line', a: P((f.L * i) / n, -s), b: P((f.L * i) / n, s), stroke: '#b45309', sw: 0.8 });
    return out;
  },
};

const bay: TemplateDef = {
  id: 'struct.bay',
  label: 'Frame bay 6 x 4 m',
  pack: 'struct',
  category: 'Templates',
  icon: '<path d="M4 6h16M4 6v12M20 6v12M4 18h16"/>',
  size: [6, 4],
  create(api, at) {
    const w = 6;
    const d = 4;
    const x0 = at[0] - w / 2;
    const y0 = at[1] - d / 2;
    const c: Vec2[] = [[x0, y0], [x0 + w, y0], [x0 + w, y0 + d], [x0, y0 + d]];
    const ids: string[] = [];
    for (const p of c) ids.push(api.add({ type: 'struct.footing', x: p[0], y: p[1] }).id);
    for (const p of c) ids.push(api.add({ type: 'struct.column', x: p[0], y: p[1] }).id);
    c.forEach((p, i) => ids.push(api.add({ type: 'struct.beam', points: [p, c[(i + 1) % 4]!] }).id));
    return ids;
  },
};

const shed: TemplateDef = {
  id: 'struct.shed',
  label: 'Shed with trusses',
  pack: 'struct',
  category: 'Templates',
  icon: '<path d="M3 17h18L12 6 3 17z"/><path d="M5 17v3M19 17v3"/>',
  size: [6, 4],
  create(api, at) {
    const w = 6;
    const d = 4;
    const x0 = at[0] - w / 2;
    const y0 = at[1] - d / 2;
    const c: Vec2[] = [[x0, y0], [x0 + w, y0], [x0 + w, y0 + d], [x0, y0 + d]];
    const ids: string[] = [];
    for (const p of c) ids.push(api.add({ type: 'struct.footing', x: p[0], y: p[1] }).id);
    for (const p of c) ids.push(api.add({ type: 'struct.column', x: p[0], y: p[1] }).id);
    c.forEach((p, i) => ids.push(api.add({ type: 'struct.beam', points: [p, c[(i + 1) % 4]!] }).id));
    for (const x of [x0, x0 + w / 2, x0 + w]) ids.push(api.add({ type: 'struct.truss', points: [[x, y0], [x, y0 + d]], z: 3 }).id);
    return ids;
  },
};

export const struct: Pack = {
  id: 'struct',
  label: 'Structural',
  components: [column, beam, footing, truss],
  templates: [bay, shed],
};

// Re-exported so tests can reach the section helpers without duplicating them.
export { hollowCyl };
