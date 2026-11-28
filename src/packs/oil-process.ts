/**
 * Process and mud-system equipment: storage tanks, the separator, the flare, mud tanks, shale shaker, mud pumps, the mud
 * gas separator, the well pad and flowlines. Idealised shapes for planning and teaching.
 */
import * as THREE from 'three';
import type { CalcRow, ComponentDef, ParamDef, PlanShape, Vec2 } from '../core/types';
import { polygonArea } from '../core/geom';
import { P_INK, P_LINE, boxC, circ, cyl, cylX, cylZ, domeShell, edgeBoxes, getter, ln, prop, rectPts, sph, tube, type PartSpec } from './props';
import { PAINT, gateValve, handrail, size, type G } from './oil-kit';
import { fmtInt } from './oil-math';
import { extrudePlan, merge, num, planShape, str } from './util';

const clampN = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const BBL = 6.28981;
const m3 = (v: number) => `${v < 10 ? v.toFixed(2) : fmtInt(v)} m³ (${fmtInt(v * BBL)} bbl)`;

/* ------------------------------------------------------------------------------------------------ storage tank */

const CONTENTS: Record<string, { label: string; color: string }> = {
  crude: { label: 'Crude oil', color: '#4a3320' },
  water: { label: 'Produced water', color: '#4b97dc' },
  diesel: { label: 'Diesel', color: '#d9a441' },
  fresh: { label: 'Fresh water', color: '#7fc4e8' },
  mud: { label: 'Drilling mud', color: '#8a7355' },
};

const TANK_DEFAULTS = { diameter: 8, height: 7, roof: 'cone', fill: 60, contents: 'crude', stairs: true, cutaway: false, dyke: false };

const tank = prop({
  type: 'oil.tank',
  label: 'Storage tank',
  pack: 'oil',
  category: 'Process and storage',
  icon: 'lucide:container',
  tags: ['tank', 'storage', 'crude', 'oil tank', 'diesel', 'water tank', 'stock tank', 'bund', 'dyke'],
  layer: 5,
  defaults: TANK_DEFAULTS,
  params: [
    { key: 'contents', label: 'Contents', type: 'select', options: Object.entries(CONTENTS).map(([value, c]) => ({ value, label: c.label })) },
    size('diameter', 'Diameter', 1.5, 30, 0.1, 'm'),
    size('height', 'Shell height', 2, 20, 0.1, 'm'),
    size('fill', 'Filled', 0, 100, 1, '%'),
    { key: 'roof', label: 'Roof', type: 'select', options: [{ value: 'cone', label: 'Cone roof' }, { value: 'dome', label: 'Dome roof' }, { value: 'flat', label: 'Flat roof' }, { value: 'floating', label: 'Open top, floating roof' }] },
    { key: 'stairs', label: 'Spiral stairs', type: 'bool' },
    { key: 'cutaway', label: 'See through the shell', type: 'bool', hint: 'Shows the liquid inside.' },
    { key: 'dyke', label: 'Containment wall (dyke)', type: 'bool', hint: 'A wall round the tank that holds the contents if it leaks.' },
  ] as ParamDef[],
  summary: (p) => `${p.n('diameter')} m x ${p.n('height')} m, ${CONTENTS[p.s('contents')]?.label.toLowerCase() ?? ''} ${p.n('fill')}%`,
  calc(e) {
    const p = getter(e, TANK_DEFAULTS);
    const D = p.n('diameter');
    const H = p.n('height');
    const V = Math.PI * (D / 2) ** 2 * H;
    const inside = V * (p.n('fill') / 100);
    const rows: CalcRow[] = [
      { label: 'Capacity', value: m3(V), note: 'Nominal, to the top of the shell. Working capacity is lower, because tanks are not filled to the brim.' },
      { label: 'Contents', value: m3(inside), note: `${CONTENTS[p.s('contents')]?.label ?? ''}, ${p.n('fill')}% full.` },
      { label: 'Room left', value: m3(V - inside) },
    ];
    if (p.b('dyke')) {
      const side = D + 8;
      const hd = 1.2;
      const hold = (side * side - Math.PI * (D / 2) ** 2) * hd;
      const need = V * 1.1;
      rows.push({ label: 'Dyke holds', value: m3(hold), note: `${(side).toFixed(1)} m square, ${hd} m high. A common rule is 110% of the tank (${m3(need)}).`, tone: hold >= need ? 'ok' : 'danger' });
    }
    return rows;
  },
  parts(p) {
    const D = p.n('diameter');
    const r = D / 2;
    const H = p.n('height');
    const roof = p.s('roof');
    const cut = p.b('cutaway');
    const fill = clampN(p.n('fill'), 0, 100) / 100;
    const c = CONTENTS[p.s('contents')] ?? CONTENTS.crude!;
    const y0 = 0.15;
    const parts: PartSpec[] = [
      { name: 'Foundation', material: 'concrete', g: [cyl(0, 0, 0, r + 0.35, y0, 40)], explode: [0, -0.5, 0] },
      { name: 'Tank shell', material: 'steel', color: PAINT.white, g: [cyl(0, y0, 0, r, H - y0, 48)], ...(cut ? { opacity: 0.2, noEdges: true } : {}), explode: [0, 0.2, 0] },
    ];
    if (cut && fill > 0) parts.push({ name: 'Contents', material: 'water', color: c.color, opacity: 0.8, noEdges: true, g: [cyl(0, y0 + 0.03, 0, r - 0.04, Math.max(0.01, fill * (H - y0) - 0.03), 40)], explode: [0, 0.1, 0] });
    // Roof
    const roofG: G[] = [];
    const fit: G[] = [];
    if (roof === 'cone') {
      roofG.push(cyl(0, H, 0, r, r * 0.12, 48, 0.2));
      fit.push(cyl(r * 0.5, H + r * 0.06, 0, 0.18, 0.35, 12), cyl(0, H + r * 0.12, 0, 0.4, 0.12, 14));
    } else if (roof === 'dome') {
      const d = domeShell(r, r * 0.25, r, 0.04, 40);
      d.translate(0, H, 0);
      roofG.push(d);
      fit.push(cyl(r * 0.45, H + r * 0.2, 0, 0.16, 0.3, 12));
    } else if (roof === 'flat') {
      roofG.push(cyl(0, H, 0, r, 0.1, 48));
      fit.push(cyl(r * 0.5, H + 0.1, 0, 0.18, 0.35, 12), cyl(-r * 0.3, H + 0.1, 0, 0.4, 0.1, 14));
    } else {
      // Open top: a floating roof sits on the liquid.
      const lvl = Math.max(y0 + 0.4, y0 + fill * (H - y0));
      roofG.push(cyl(0, lvl, 0, r - 0.12, 0.25, 40));
      fit.push(cyl(0, lvl + 0.25, 0, 0.35, 0.1, 14));
    }
    parts.push({ name: roof === 'floating' ? 'Floating roof' : 'Roof', material: 'steel', color: PAINT.grey, g: roofG, explode: [0, 1.2, 0] });
    if (fit.length) parts.push({ name: 'Roof vent and hatch', material: 'steel', color: PAINT.dark, g: fit, explode: [0, 1.6, 0] });
    if (roof === 'flat' || roof === 'floating') parts.push({ name: 'Roof handrail', material: 'steel', color: PAINT.yellow, g: ringRail(r, H, 1.0), explode: [0, 1.8, 0] });
    // Shell fittings
    const outletY = 0.5;
    const valve = gateValve(r + 1.0, outletY, 0, 'x', { len: 0.4, w: 0.22, wheel: 0.12 });
    parts.push(
      { name: 'Outlet pipe', material: 'steel', color: PAINT.grey, g: [cylX(r + 0.5, outletY, 0, 0.1, 1.0, 14), cylX(r + 1.6, outletY, 0, 0.1, 0.8, 14)], explode: [1, 0, 0] },
      { name: 'Outlet valve', material: 'steel', color: PAINT.light, g: valve.body, explode: [1, 0, 0] },
      { name: 'Outlet valve wheel', material: 'steel', color: PAINT.open, g: valve.wheel, explode: [1, 0.3, 0] },
      { name: 'Inlet pipe', material: 'steel', color: PAINT.grey, g: [cylX(-r - 0.4, Math.max(H - 0.8, 1), 0, 0.09, 0.8, 14)], explode: [-1, 0, 0] },
      { name: 'Manway', material: 'steel', color: PAINT.dark, g: [cylZ(0, 1.0, r + 0.08, 0.32, 0.16, 18), cylZ(0, 1.0, r + 0.2, 0.36, 0.05, 18)], explode: [0, 0, 1] },
    );
    // Level gauge on the far side: a pale strip with the liquid shown in colour.
    const gy0 = 0.45;
    const gH = Math.max(0.5, H - 0.9);
    parts.push({ name: 'Level gauge', material: 'plastic', g: [boxC(0, gy0 + gH / 2, -r - 0.05, 0.16, gH, 0.06), ...(fill > 0 ? [] : [])], explode: [0, 0, -0.6] });
    if (fill > 0) parts.push({ name: 'Level gauge liquid', material: 'water', color: c.color, opacity: 0.95, noEdges: true, g: [boxC(0, gy0 + (gH * fill) / 2, -r - 0.08, 0.1, gH * fill, 0.05)], explode: [0, 0, -0.6] });
    if (p.b('stairs')) parts.push(...spiralStairs(r, H));
    if (p.b('dyke')) {
      const side = D + 8;
      const pts = rectPts(side, side);
      parts.push({ name: 'Dyke wall', material: 'concrete', g: [...edgeBoxes(pts, { off: 0, thick: 0.3, y0: 0, y1: 1.2, ext: 0.6 }), boxC(0, 0.02, 0, side, 0.04, side)], opacity: 1, explode: [0, -0.3, 0] });
    }
    return parts;
  },
  plan(p) {
    const D = p.n('diameter');
    const r = D / 2;
    const shapes: PlanShape[] = [];
    if (p.b('dyke')) shapes.push({ t: 'poly', closed: true, pts: rectPts(D + 8, D + 8), fill: 'none', stroke: P_LINE, sw: 1, dash: '12 6' });
    shapes.push(
      circ(r, { fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1.4 }),
      circ(r * 0.35, { fill: 'none', stroke: P_LINE, sw: 0.8 }),
      ln([r, 0], [r + 1.6, 0], { stroke: P_INK, sw: 2 }),
      { t: 'text', p: [0, 0.2], text: (CONTENTS[p.s('contents')]?.label ?? 'TANK').toUpperCase(), size: Math.min(1, r / 5), fill: P_INK, bold: true },
      { t: 'text', p: [0, 0.2 + Math.min(1, r / 5) * 1.3], text: `${p.n('fill')}%`, size: Math.min(0.8, r / 6), fill: P_INK },
    );
    return shapes;
  },
});

/** Posts and two rails round a circle at height y: a tank roof or a platform edge. */
function ringRail(r: number, y: number, h: number): G[] {
  const out: G[] = [];
  const n = Math.max(12, Math.round(r * 4));
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = ((i + 1) / n) * Math.PI * 2;
    const p0: [number, number, number] = [(r - 0.08) * Math.cos(a0), y, (r - 0.08) * Math.sin(a0)];
    const p1: [number, number, number] = [(r - 0.08) * Math.cos(a1), y, (r - 0.08) * Math.sin(a1)];
    out.push(cyl(p0[0], y, p0[2], 0.025, h, 6), tube([p0[0], y + h, p0[2]], [p1[0], y + h, p1[2]], 0.02, 5), tube([p0[0], y + h / 2, p0[2]], [p1[0], y + h / 2, p1[2]], 0.018, 5));
  }
  return out;
}

/** A stair that winds round the shell from the ground to the roof. */
function spiralStairs(r: number, H: number): PartSpec[] {
  const turns = clampN(H / 12, 0.4, 1);
  const total = turns * Math.PI * 2;
  const n = Math.round(clampN(H / 0.2, 8, 80));
  const R = r + 0.55;
  const steps: G[] = [];
  const rail: G[] = [];
  const a0 = Math.PI * 0.15;
  let prev: [number, number, number] | null = null;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const a = a0 + t * total;
    const y = 0.15 + t * (H - 0.15);
    steps.push(boxC(R * Math.cos(a), y, R * Math.sin(a), 0.8, 0.05, Math.max(0.2, (R * total) / n + 0.03), -a));
    const q: [number, number, number] = [(R + 0.4) * Math.cos(a), y + 1.0, (R + 0.4) * Math.sin(a)];
    if (prev) rail.push(tube(prev, q, 0.02, 5));
    if (i % 4 === 0) rail.push(cyl(q[0], y, q[2], 0.022, 1.0, 5));
    prev = q;
  }
  return [
    { name: 'Spiral stairs', material: 'steel', color: PAINT.grey, g: steps, explode: [1.2, 0, 1.2] },
    { name: 'Stair handrail', material: 'steel', color: PAINT.yellow, g: rail, explode: [1.2, 0.3, 1.2] },
  ];
}

/* ------------------------------------------------------------------------------------------------ separator */

const SEP_DEFAULTS = { diameter: 1.8, length: 6, phases: '3', liquid: 50, rate: 800, cutaway: false };

function segmentArea(r: number, h: number): number {
  const hh = clampN(h, 0, 2 * r);
  if (hh <= 0) return 0;
  if (hh >= 2 * r) return Math.PI * r * r;
  return r * r * Math.acos((r - hh) / r) - (r - hh) * Math.sqrt(2 * r * hh - hh * hh);
}

const separator = prop({
  type: 'oil.separator',
  label: 'Separator',
  pack: 'oil',
  category: 'Process and storage',
  icon: 'lucide:cylinder',
  tags: ['separator', 'vessel', 'three phase', '3-phase', 'oil gas water', 'production', 'inlet separator', 'knockout'],
  layer: 5,
  defaults: SEP_DEFAULTS,
  params: [
    { key: 'phases', label: 'Separates', type: 'select', options: [{ value: '2', label: 'Gas and liquid (two phase)' }, { value: '3', label: 'Gas, oil and water (three phase)' }] },
    size('diameter', 'Diameter', 0.6, 3.5, 0.05, 'm'),
    size('length', 'Length, shell', 2, 14, 0.1, 'm'),
    size('liquid', 'Liquid level', 20, 80, 1, '% of diameter'),
    size('rate', 'Liquid flow in', 50, 8000, 10, 'm³/day', { hint: 'Used to work out how long the liquid stays in the vessel.' }),
    { key: 'cutaway', label: 'See through the shell', type: 'bool', hint: 'Shows the liquid layers, the weir and the mist pad.' },
  ] as ParamDef[],
  summary: (p) => `${p.s('phases') === '3' ? 'Three phase' : 'Two phase'}, ${p.n('diameter')} x ${p.n('length')} m`,
  calc(e) {
    const p = getter(e, SEP_DEFAULTS);
    const r = p.n('diameter') / 2;
    const L = p.n('length');
    const V = Math.PI * r * r * L + (2 * Math.PI * r ** 3) / 3;
    const liq = segmentArea(r, (p.n('liquid') / 100) * 2 * r) * L;
    const q = p.n('rate') / 1440;
    const t = q > 0 ? liq / q : Infinity;
    const rows: CalcRow[] = [
      { label: 'Vessel volume', value: m3(V), note: 'Shell and two 2:1 elliptical heads.' },
      { label: 'Liquid volume', value: m3(liq), note: `At ${p.n('liquid')}% of the diameter, shell only.` },
      { label: 'Time in the vessel', value: Number.isFinite(t) ? `${t.toFixed(1)} min` : 'No flow', note: `At ${fmtInt(p.n('rate'))} m³/day. A few minutes is typical for light oil, and longer for heavy oil. Idealised.`, tone: t >= 3 ? 'ok' : 'warn' },
    ];
    return rows;
  },
  parts(p) {
    const D = p.n('diameter');
    const r = D / 2;
    const L = p.n('length');
    const cut = p.b('cutaway');
    const three = p.s('phases') === '3';
    const yc = 0.75 + r;
    const hl = (p.n('liquid') / 100) * D;
    const parts: PartSpec[] = [];
    const shell: G[] = [cylX(0, yc, 0, r, L, 36), sph(L / 2, yc, 0, r / 2, r, r, 24, 12), sph(-L / 2, yc, 0, r / 2, r, r, 24, 12)];
    parts.push({ name: 'Vessel shell', material: 'steel', color: PAINT.white, g: shell, ...(cut ? { opacity: 0.2, noEdges: true } : {}), explode: [0, 0.4, 0] });
    parts.push({ name: 'Saddles', material: 'darksteel', g: [-L / 3, L / 3].flatMap((x) => [boxC(x, (yc - r * 0.75) / 2, 0, 0.35, yc - r * 0.75, D * 0.62), boxC(x, 0.04, 0, 0.7, 0.08, D * 0.75)]), explode: [0, -0.5, 0] });
    // Nozzles
    const top = yc + r;
    const gasX = L / 2 - 0.7;
    const cv = gateValve(gasX, top + 0.9, 0, 'y', { len: 0.4, w: 0.2, wheel: 0.1 });
    parts.push(
      { name: 'Inlet nozzle', material: 'steel', color: PAINT.grey, g: [cyl(-L / 2 + 0.7, top - 0.1, 0, 0.1, 0.7, 14), cyl(-L / 2 + 0.7, top + 0.6, 0, 0.16, 0.05, 16)], explode: [-0.4, 0.8, 0] },
      { name: 'Gas outlet', material: 'steel', color: PAINT.grey, g: [cyl(gasX, top - 0.1, 0, 0.1, 0.8, 14), cyl(gasX, top + 1.2, 0, 0.1, 0.5, 14)], explode: [0.4, 0.9, 0] },
      { name: 'Gas pressure control valve', material: 'steel', color: PAINT.light, g: cv.body, explode: [0.4, 0.9, 0] },
      { name: 'Gas valve wheel', material: 'steel', color: PAINT.open, g: cv.wheel, explode: [0.4, 1.1, 0] },
      { name: 'Relief valve', material: 'steel', color: PAINT.red, g: [cyl(0, top - 0.1, 0, 0.08, 0.5, 12), cyl(0, top + 0.4, 0, 0.12, 0.3, 14), cyl(0.18, top + 0.55, 0, 0.05, 0.5, 8)], explode: [0, 1.2, 0] },
      { name: 'Oil outlet', material: 'steel', color: PAINT.grey, g: [cyl(L / 2 - 0.5, 0.3, 0, 0.09, yc - r - 0.3 + 0.05, 14), cylX(L / 2 - 0.2, 0.3, 0, 0.09, 0.7, 14)], explode: [0.5, -0.3, 0] },
      { name: 'Manway', material: 'steel', color: PAINT.dark, g: [cylX(-L / 2 - r / 2 - 0.06, yc, 0, 0.25, 0.1, 18)], explode: [-0.8, 0, 0] },
      { name: 'Level sight glass', material: 'glass', g: [cyl(L / 4, yc - r * 0.7, r + 0.35, 0.03, r * 1.4, 8)], nopick: true, explode: [0, 0, 0.6] },
      { name: 'Sight glass connections', material: 'steel', color: PAINT.dark, g: [cylZ(L / 4, yc - r * 0.65, r + 0.15, 0.025, 0.4, 8), cylZ(L / 4, yc + r * 0.65, r + 0.15, 0.025, 0.4, 8)], explode: [0, 0, 0.6] },
      { name: 'Pressure gauge', material: 'plastic', g: [cylZ(L / 2 - 1.3, top + 0.55, 0.0, 0.09, 0.05, 20), cyl(L / 2 - 1.3, top - 0.05, 0, 0.025, 0.5, 8)], explode: [0, 1.3, 0] },
    );
    if (three) parts.push({ name: 'Water outlet', material: 'steel', color: PAINT.blue, g: [cyl(-L / 6, 0.3, 0, 0.09, yc - r - 0.3 + 0.05, 14), cylX(-L / 6 + 0.35, 0.3, 0, 0.09, 0.7, 14)], explode: [0, -0.3, 0.4] });
    if (cut) {
      // Inside: liquid layers, a weir that holds the oil back, an inlet diverter and a mist pad.
      const water = three ? Math.min(hl * 0.45, hl - 0.05) : 0;
      const liquidSeg = (h: number, x0: number, x1: number): G | null => {
        if (h <= 0.02) return null;
        const pts: Vec2[] = [];
        const hh = Math.min(h, D - 0.01);
        const a0 = Math.acos((r - hh) / r);
        const n = 22;
        for (let i = 0; i <= n; i++) {
          const a = -a0 + (2 * a0 * i) / n;
          pts.push([r * Math.sin(a), -r * Math.cos(a)]);
        }
        const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
        const g = new THREE.ExtrudeGeometry(shape, { depth: x1 - x0, bevelEnabled: false, curveSegments: 12 });
        g.rotateY(Math.PI / 2);
        g.translate(x0, yc, 0);
        return g;
      };
      const oilG = liquidSeg(hl, -L / 2 + 0.2, L / 2 - 0.7);
      const watG = liquidSeg(water, -L / 2 + 0.2, L / 2 - 0.7);
      if (oilG) parts.push({ name: 'Oil layer', material: 'water', color: '#5b3a1e', opacity: 0.75, noEdges: true, g: [oilG], explode: [0, 0.2, 0] });
      if (watG) parts.push({ name: 'Water layer', material: 'water', color: '#4b97dc', opacity: 0.8, noEdges: true, g: [watG], explode: [0, 0.1, 0] });
      parts.push(
        { name: 'Weir plate', material: 'darksteel', g: [boxC(L / 2 - 0.9, yc - r + (hl * 0.9) / 2, 0, 0.05, hl * 0.9, D * 0.9)], explode: [0.3, 0.2, 0] },
        { name: 'Inlet diverter', material: 'darksteel', g: [boxC(-L / 2 + 0.95, yc + r * 0.3, 0, 0.05, r * 0.8, D * 0.6)], explode: [-0.3, 0.2, 0] },
        { name: 'Mist pad', material: 'steel', color: PAINT.yellow, g: [boxC(L / 2 - 1.5, yc + r * 0.55, 0, 0.5, r * 0.3, D * 0.7)], explode: [0, 0.8, 0] },
      );
    }
    return parts;
  },
  plan(p) {
    const D = p.n('diameter');
    const L = p.n('length');
    return [
      { t: 'poly', closed: true, pts: rectPts(L, D), fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1.3 },
      { t: 'circle', c: [-L / 2, 0], r: D / 2, fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1.3 },
      { t: 'circle', c: [L / 2, 0], r: D / 2, fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1.3 },
      { t: 'poly', closed: true, pts: rectPts(L, D * 0.92), fill: 'var(--bc-p-fill-2)', stroke: 'none', sw: 0 },
      ln([-L / 3, -D / 2], [-L / 3, D / 2], { stroke: P_LINE, sw: 0.8 }), ln([L / 3, -D / 2], [L / 3, D / 2], { stroke: P_LINE, sw: 0.8 }),
      { t: 'text', p: [0, 0.15], text: p.s('phases') === '3' ? 'SEPARATOR' : 'SEPARATOR (2-PH)', size: Math.min(0.6, D / 4), fill: P_INK, bold: true },
    ];
  },
});

/* ------------------------------------------------------------------------------------------------ flare */

const FLARE_DEFAULTS = { kind: 'stack', height: 30, lit: true, flame: 6, exclusion: 50 };

const flare = prop({
  type: 'oil.flare',
  label: 'Flare',
  pack: 'oil',
  category: 'Process and storage',
  icon: 'lucide:flame',
  tags: ['flare', 'flare stack', 'burn pit', 'ground flare', 'gas', 'vent', 'burn'],
  layer: 6,
  defaults: FLARE_DEFAULTS,
  params: [
    { key: 'kind', label: 'Type', type: 'select', options: [{ value: 'stack', label: 'Flare stack (guyed)' }, { value: 'pit', label: 'Burn pit (ground flare)' }] },
    size('height', 'Stack height', 8, 80, 1, 'm', { when: (p) => p.kind !== 'pit' }),
    { key: 'lit', label: 'Burning', type: 'bool' },
    size('flame', 'Flame height', 1, 30, 0.5, 'm', { when: (p) => p.lit !== false }),
    size('exclusion', 'Exclusion zone drawn', 0, 300, 5, 'm', { hint: 'A marker only. Set the real distance from a heat radiation study. 0 draws no ring.' }),
  ] as ParamDef[],
  summary: (p) => `${p.s('kind') === 'pit' ? 'Burn pit' : `${p.n('height')} m stack`}, ${p.b('lit') ? 'burning' : 'not burning'}`,
  calc(e) {
    const p = getter(e, FLARE_DEFAULTS);
    return [
      { label: 'Exclusion zone drawn', value: p.n('exclusion') > 0 ? `${p.n('exclusion')} m radius` : 'Not drawn', note: 'The safe distance depends on the heat released and is worked out to a recognised standard, such as API 521. This circle is a marker, not a result.', tone: 'warn' },
      ...(p.b('lit') ? [{ label: 'Flame height', value: `${p.n('flame')} m`, note: 'Drawn size, not calculated.' } as CalcRow] : []),
    ];
  },
  parts(p) {
    const pit = p.s('kind') === 'pit';
    const H = p.n('height');
    const lit = p.b('lit');
    const fh = p.n('flame');
    const parts: PartSpec[] = [];
    if (!pit) {
      parts.push(
        { name: 'Foundation', material: 'concrete', g: [cyl(0, 0, 0, 1.3, 0.5, 24)], explode: [0, -0.4, 0] },
        { name: 'Stack', material: 'steel', color: PAINT.grey, g: [cyl(0, 0.5, 0, 0.3, H, 16, 0.22)], explode: [0, 0.5, 0] },
      );
      const guys: G[] = [];
      const anchors: G[] = [];
      for (const a of [Math.PI / 2, Math.PI / 2 + (Math.PI * 2) / 3, Math.PI / 2 + (Math.PI * 4) / 3]) {
        const R = H * 0.6;
        guys.push(tube([0, 0.5 + H * 0.78, 0], [R * Math.cos(a), 0.1, R * Math.sin(a)], 0.018, 5), tube([0, 0.5 + H * 0.45, 0], [R * 0.55 * Math.cos(a), 0.1, R * 0.55 * Math.sin(a)], 0.015, 5));
        anchors.push(cyl(R * Math.cos(a), 0, R * Math.sin(a), 0.4, 0.3, 10), cyl(R * 0.55 * Math.cos(a), 0, R * 0.55 * Math.sin(a), 0.3, 0.25, 10));
      }
      parts.push({ name: 'Guy wires', material: 'darksteel', g: guys, explode: [0, 0.3, 0] }, { name: 'Guy anchors', material: 'concrete', g: anchors, explode: [0, -0.4, 0] });
      parts.push(
        { name: 'Flare tip', material: 'steel', color: PAINT.dark, g: [cyl(0, 0.5 + H, 0, 0.24, 1.0, 16, 0.3), cyl(0.45, 0.5 + H - 0.3, 0, 0.04, 1.2, 6)], explode: [0, 1.2, 0] },
        { name: 'Aviation light', material: 'light', color: '#ff3b30', g: [sph(0, 0.5 + H + 1.15, 0, 0.12, 0.12, 0.12, 10, 6)], noEdges: true, explode: [0, 1.5, 0] },
      );
      if (lit) {
        const yTip = 0.5 + H + 1.0;
        const f1 = new THREE.ConeGeometry(fh * 0.14, fh, 16);
        f1.translate(0, yTip + fh / 2 - 0.1, 0);
        const f2 = new THREE.ConeGeometry(fh * 0.08, fh * 0.65, 14);
        f2.translate(0, yTip + fh * 0.325 - 0.1, 0);
        parts.push(
          { name: 'Flame', material: 'light', color: '#ff7a1a', opacity: 0.72, noEdges: true, nopick: true, g: [f1], explode: [0, 1.8, 0] },
          { name: 'Flame core', material: 'light', color: '#ffd24a', opacity: 0.9, noEdges: true, nopick: true, g: [f2], explode: [0, 1.8, 0] },
        );
      }
    } else {
      // A ground flare: a lined pit behind a berm, with the burner pipe across the middle.
      const pts = rectPts(7, 4.5);
      parts.push(
        { name: 'Pit floor', material: 'concrete', g: [boxC(0, 0.04, 0, 7, 0.08, 4.5)], explode: [0, -0.3, 0] },
        { name: 'Pit berm', material: 'soil', g: edgeBoxes(pts, { off: 0, thick: 0.9, y0: 0, y1: 1.4, ext: 1.8 }), explode: [0, 0, 0] },
        { name: 'Burner pipe', material: 'steel', color: PAINT.dark, g: [tube([-3.2, 0.5, 0], [3.2, 0.5, 0], 0.12, 10), ...[-2, -0.7, 0.7, 2].map((x) => cyl(x, 0.5, 0, 0.09, 0.4, 8)), cylX(-4.2, 0.5, 0, 0.12, 2.2, 10)], explode: [0, 0.6, 0] },
      );
      if (lit) {
        const flames: G[] = [];
        for (const x of [-2, -0.7, 0.7, 2]) {
          const c = new THREE.ConeGeometry(fh * 0.11, fh * 0.6, 12);
          c.translate(x, 0.9 + fh * 0.3, 0);
          flames.push(c);
        }
        parts.push({ name: 'Flame', material: 'light', color: '#ff7a1a', opacity: 0.72, noEdges: true, nopick: true, g: flames, explode: [0, 1.2, 0] });
      }
    }
    return parts;
  },
  plan(p) {
    const pit = p.s('kind') === 'pit';
    const ex = p.n('exclusion');
    const shapes: PlanShape[] = ex > 0 ? [circ(ex, { fill: 'none', stroke: 'var(--bc-p-hot)', sw: 1, dash: '14 8', far: true })] : [];
    if (pit) shapes.push({ t: 'poly', closed: true, pts: rectPts(7, 4.5), fill: 'var(--bc-p-fill)', stroke: P_INK, sw: 1.3 }, ln([-4.2, 0], [-3.2, 0], { stroke: P_INK, sw: 2.4 }));
    else {
      const R = p.n('height') * 0.6;
      for (const a of [Math.PI / 2, Math.PI / 2 + (Math.PI * 2) / 3, Math.PI / 2 + (Math.PI * 4) / 3]) shapes.push(ln([0, 0], [R * Math.cos(a), R * Math.sin(a)], { stroke: P_LINE, sw: 0.7, dash: '4 4' }));
      shapes.push(circ(1.3, { fill: 'var(--bc-p-fill)', stroke: P_INK, sw: 1.2 }));
    }
    const s: PlanShape[] = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      s.push(ln([Math.cos(a) * 0.4, Math.sin(a) * 0.4], [Math.cos(a) * 1.0, Math.sin(a) * 1.0], { stroke: 'var(--bc-p-hot)', sw: 1.6 }));
    }
    shapes.push(...s, circ(0.35, { fill: 'var(--bc-p-hot)', stroke: P_INK, sw: 1 }), { t: 'text', p: [0, -1.9], text: pit ? 'BURN PIT' : 'FLARE', size: 0.8, fill: P_INK, bold: true });
    return shapes;
  },
});

/* ------------------------------------------------------------------------------------------------ mud tank */

const MUDTANK_DEFAULTS = { length: 12, width: 3, height: 2.4, compartments: 3, fill: 70, cutaway: false };

const mudTank = prop({
  type: 'oil.mudtank',
  label: 'Mud tank (pit)',
  pack: 'oil',
  category: 'Mud system',
  icon: 'lucide:waves-horizontal',
  tags: ['mud tank', 'mud pit', 'active system', 'drilling fluid', 'agitator', 'mixer', 'suction pit', 'reserve pit'],
  layer: 5,
  defaults: MUDTANK_DEFAULTS,
  params: [
    size('length', 'Length', 4, 24, 0.5, 'm'),
    size('width', 'Width', 2, 4, 0.1, 'm'),
    size('height', 'Height', 1.5, 3.5, 0.1, 'm'),
    size('compartments', 'Compartments', 1, 6, 1, ''),
    size('fill', 'Mud level', 0, 100, 1, '%'),
    { key: 'cutaway', label: 'See through the walls', type: 'bool', hint: 'Shows the mud, the baffles and the agitator shafts.' },
  ] as ParamDef[],
  summary: (p) => `${p.n('length')} x ${p.n('width')} x ${p.n('height')} m, ${p.n('compartments')} compartments`,
  calc(e) {
    const p = getter(e, MUDTANK_DEFAULTS);
    const V = p.n('length') * p.n('width') * p.n('height');
    return [
      { label: 'Capacity', value: m3(V) },
      { label: 'Mud in the tank', value: m3(V * p.n('fill') / 100), note: `${p.n('fill')}% full. A change in the total mud volume is how a kick shows up as a pit gain.` },
    ];
  },
  parts(p) {
    const L = p.n('length');
    const W = p.n('width');
    const H = p.n('height');
    const n = Math.round(clampN(p.n('compartments'), 1, 6));
    const cut = p.b('cutaway');
    const fill = clampN(p.n('fill'), 0, 100) / 100;
    const y0 = 0.3;
    const cw = (L - 0.2) / n;
    const parts: PartSpec[] = [
      { name: 'Skid', material: 'darksteel', g: [boxC(0, 0.15, -W / 2 + 0.25, L, 0.3, 0.3), boxC(0, 0.15, W / 2 - 0.25, L, 0.3, 0.3), ...Array.from({ length: 5 }, (_, i) => boxC(-L / 2 + 0.3 + (i * (L - 0.6)) / 4, 0.15, 0, 0.25, 0.28, W))], explode: [0, -0.4, 0] },
      { name: 'Tank body', material: 'steel', color: PAINT.grey, g: [boxC(0, y0 + H / 2, 0, L, H, W)], ...(cut ? { opacity: 0.2, noEdges: true } : {}), explode: [0, 0.2, 0] },
      { name: 'Deck', material: 'steel', color: PAINT.dark, g: [boxC(0, y0 + H + 0.03, 0, L + 0.04, 0.06, W + 0.04)], ...(cut ? { opacity: 0.25 } : {}), explode: [0, 0.8, 0] },
    ];
    const hatches: G[] = [];
    const motors: G[] = [];
    const shafts: G[] = [];
    const blades: G[] = [];
    const baffles: G[] = [];
    for (let i = 0; i < n; i++) {
      const cx = -L / 2 + 0.1 + cw * (i + 0.5);
      hatches.push(boxC(cx + cw * 0.28, y0 + H + 0.1, W * 0.28, 0.6, 0.08, 0.6));
      motors.push(cyl(cx, y0 + H + 0.06, 0, 0.22, 0.5, 14), boxC(cx, y0 + H + 0.65, 0, 0.5, 0.35, 0.4));
      shafts.push(tube([cx, y0 + H, 0], [cx, y0 + 0.4, 0], 0.03, 6));
      blades.push(boxC(cx, y0 + 0.4, 0, 0.9, 0.04, 0.16), boxC(cx, y0 + 0.4, 0, 0.16, 0.04, 0.9));
      if (i > 0) baffles.push(boxC(-L / 2 + 0.1 + cw * i, y0 + H * 0.45, 0, 0.05, H * 0.9, W - 0.1));
    }
    parts.push(
      { name: 'Hatches', material: 'steel', color: PAINT.yellow, g: hatches, explode: [0, 1.2, 0] },
      { name: 'Agitator motors', material: 'steel', color: PAINT.blue, g: motors, explode: [0, 1.6, 0] },
      { name: 'Handrails', material: 'steel', color: PAINT.yellow, g: handrail(-L / 2, -W / 2, L / 2, W / 2, y0 + H + 0.06, { post: 2.2 }), explode: [0, 1.4, 0] },
    );
    if (cut) {
      parts.push(
        { name: 'Agitator shafts', material: 'steel', color: PAINT.grey, g: shafts, explode: [0, 0.6, 0] },
        { name: 'Agitator blades', material: 'steel', color: PAINT.grey, g: blades, explode: [0, 0.4, 0] },
        { name: 'Baffles', material: 'steel', color: PAINT.dark, g: baffles, opacity: 0.85, explode: [0, 0.2, 0] },
      );
      if (fill > 0) parts.push({ name: 'Mud', material: 'water', color: '#8a7355', opacity: 0.85, noEdges: true, g: [boxC(0, y0 + (H * fill) / 2, 0, L - 0.12, H * fill, W - 0.12)], explode: [0, 0.1, 0] });
    }
    // Suction line along the near side with a valve at each compartment.
    const valves = Array.from({ length: n }, (_, i) => gateValve(-L / 2 + 0.1 + cw * (i + 0.5), 0.6, -W / 2 - 0.5, 'z', { len: 0.3, w: 0.18, wheel: 0.1 }));
    parts.push(
      { name: 'Suction header', material: 'steel', color: PAINT.red, g: [cylX(0, 0.6, -W / 2 - 0.5, 0.09, L - 0.4, 12), ...Array.from({ length: n }, (_, i) => cylZ(-L / 2 + 0.1 + cw * (i + 0.5), 0.6, -W / 2 - 0.2, 0.07, 0.5, 10))], explode: [0, 0, -0.8] },
      { name: 'Suction valves', material: 'steel', color: PAINT.light, g: valves.flatMap((v) => v.body), explode: [0, 0, -0.8] },
      { name: 'Suction valve wheels', material: 'steel', color: PAINT.open, g: valves.flatMap((v) => v.wheel), explode: [0, 0.2, -0.8] },
    );
    return parts;
  },
  plan(p) {
    const L = p.n('length');
    const W = p.n('width');
    const n = Math.round(clampN(p.n('compartments'), 1, 6));
    const cw = (L - 0.2) / n;
    const shapes: PlanShape[] = [{ t: 'poly', closed: true, pts: rectPts(L, W), fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1.3 }];
    for (let i = 0; i < n; i++) {
      const cx = -L / 2 + 0.1 + cw * (i + 0.5);
      shapes.push(circ(0.25, { cx, fill: 'var(--bc-p-paper)', stroke: P_INK, sw: 1 }), ln([cx - 0.35, 0], [cx + 0.35, 0], { stroke: P_LINE, sw: 0.8 }), ln([cx, -0.35], [cx, 0.35], { stroke: P_LINE, sw: 0.8 }));
      if (i > 0) shapes.push(ln([-L / 2 + 0.1 + cw * i, -W / 2], [-L / 2 + 0.1 + cw * i, W / 2], { stroke: P_INK, sw: 1.1 }));
    }
    shapes.push({ t: 'text', p: [0, W / 2 + 0.8], text: 'MUD TANK', size: 0.55, fill: P_INK, bold: true });
    return shapes;
  },
});

/* ------------------------------------------------------------------------------------------------ shale shaker */

const SHAKER_DEFAULTS = { decks: '2' };

const shaker = prop({
  type: 'oil.shaker',
  label: 'Shale shaker',
  pack: 'oil',
  category: 'Mud system',
  icon: 'lucide:grid-3x3',
  tags: ['shaker', 'shale shaker', 'screen', 'cuttings', 'solids control', 'possum belly', 'flowline'],
  layer: 6,
  z: 0,
  zLabel: 'Base level',
  defaults: SHAKER_DEFAULTS,
  params: [{ key: 'decks', label: 'Screen decks', type: 'select', options: [{ value: '1', label: 'One' }, { value: '2', label: 'Two' }, { value: '3', label: 'Three' }] }],
  summary: (p) => `${p.s('decks')} deck shaker`,
  calc: () => [{ label: 'What it does', value: 'Takes cuttings out of the mud', note: 'Mud from the well flows over vibrating screens. The mud drops through into the tank. The rock cuttings are carried off the end.' }],
  parts(p) {
    const decks = Number(p.s('decks')) || 2;
    const screens: G[] = [];
    for (let i = 0; i < decks; i++) screens.push(boxC(0.15, 0.78 + i * 0.22, 0, 2.3, 0.04, 1.6, 0, 0, -0.07));
    return [
      { name: 'Skid', material: 'darksteel', g: [boxC(0, 0.08, 0, 3.8, 0.16, 2.1)], explode: [0, -0.3, 0] },
      { name: 'Possum belly', material: 'steel', color: PAINT.light, g: [boxC(-1.95, 0.55, 0, 1.0, 0.7, 1.8), cylX(-2.8, 0.7, 0, 0.17, 0.7, 14), cylX(-3.2, 0.7, 0, 0.22, 0.06, 16)], explode: [-0.8, 0.2, 0] },
      { name: 'Basket', material: 'steel', color: PAINT.blue, g: [boxC(0.1, 0.5, -0.92, 2.9, 0.7, 0.08), boxC(0.1, 0.5, 0.92, 2.9, 0.7, 0.08), boxC(-1.3, 0.5, 0, 0.08, 0.7, 1.8), boxC(1.5, 0.35, 0, 0.08, 0.4, 1.8)], explode: [0, 0.6, 0] },
      { name: 'Screens', material: 'steel', color: PAINT.grey, g: screens, explode: [0, 0.9, 0] },
      { name: 'Vibrator motors', material: 'steel', color: PAINT.green, g: [cylZ(-0.2, 1.25, 0, 0.18, 1.6, 16), boxC(-0.2, 1.1, 0, 0.16, 0.12, 2.0)], explode: [0, 1.4, 0] },
      { name: 'Discharge lip', material: 'steel', color: PAINT.light, g: [boxC(1.85, 0.5, 0, 0.5, 0.05, 1.7, 0, 0, -0.35)], explode: [0.8, 0.5, 0] },
      { name: 'Springs', material: 'rubber', g: [-1.1, 1.1].flatMap((x) => [-0.8, 0.8].map((z) => cyl(x, 0.16, z, 0.1, 0.2, 10))), explode: [0, 0.1, 0] },
    ];
  },
  plan() {
    return [
      { t: 'poly', closed: true, pts: rectPts(3.8, 2.1), fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1.2 },
      { t: 'poly', closed: true, pts: rectPts(2.9, 1.8, 0.1, 0), fill: 'var(--bc-p-paper)', stroke: P_INK, sw: 1 },
      ln([-1.0, -0.8], [-1.0, 0.8], { stroke: P_LINE, sw: 0.8 }), ln([0, -0.8], [0, 0.8], { stroke: P_LINE, sw: 0.8 }), ln([1.0, -0.8], [1.0, 0.8], { stroke: P_LINE, sw: 0.8 }),
      { t: 'text', p: [0, 1.7], text: 'SHAKER', size: 0.45, fill: P_INK, bold: true },
    ];
  },
});

/* ------------------------------------------------------------------------------------------------ mud pump */

const PUMP_DEFAULTS = { liner: '152', stroke: '356', spm: 80, eff: 95, rating: '345' };

export function pumpOutput(linerMm: number, strokeMm: number, spm: number, effPct: number) {
  const d = linerMm / 1000;
  const L = strokeMm / 1000;
  const perStroke = 3 * (Math.PI / 4) * d * d * L * (effPct / 100);
  return { perStroke, flow: perStroke * spm };
}

const mudPump = prop({
  type: 'oil.mudpump',
  label: 'Mud pump',
  pack: 'oil',
  category: 'Mud system',
  icon: 'lucide:cog',
  tags: ['mud pump', 'triplex', 'pump', 'circulating', 'standpipe', 'pulsation dampener', 'slow circulating rate'],
  layer: 6,
  defaults: PUMP_DEFAULTS,
  params: [
    { key: 'liner', label: 'Liner diameter', type: 'select', options: [{ value: '127', label: '5 in (127 mm)' }, { value: '152', label: '6 in (152 mm)' }, { value: '165', label: '6½ in (165 mm)' }, { value: '178', label: '7 in (178 mm)' }, { value: '190', label: '7½ in (190 mm)' }] },
    { key: 'stroke', label: 'Stroke length', type: 'select', options: [{ value: '305', label: '12 in (305 mm)' }, { value: '356', label: '14 in (356 mm)' }, { value: '406', label: '16 in (406 mm)' }, { value: '457', label: '18 in (457 mm)' }] },
    size('spm', 'Strokes per minute', 5, 130, 1, '/min', { hint: 'Slow pump rate for killing a well is often 20 to 40 strokes per minute.' }),
    size('eff', 'Volumetric efficiency', 80, 100, 1, '%'),
    { key: 'rating', label: 'Pressure rating', type: 'select', options: [{ value: '207', label: '3,000 psi (207 bar)' }, { value: '345', label: '5,000 psi (345 bar)' }, { value: '517', label: '7,500 psi (517 bar)' }] },
  ] as ParamDef[],
  summary: (p) => `${Math.round(Number(p.s('liner')) / 25.4 * 10) / 10} in liner, ${p.n('spm')} strokes per minute`,
  calc(e) {
    const p = getter(e, PUMP_DEFAULTS);
    const o = pumpOutput(Number(p.s('liner')), Number(p.s('stroke')), p.n('spm'), p.n('eff'));
    const bar = Number(p.s('rating'));
    const kw = (o.flow / 60) * bar * 1e5 / 1000;
    return [
      { label: 'Output per stroke', value: `${(o.perStroke * 1000).toFixed(1)} L`, note: 'Three pistons, liner area times stroke, times the efficiency.' },
      { label: 'Flow', value: `${fmtInt(o.flow * 1000)} L/min (${fmtInt(o.flow * 264.172)} gpm)` },
      { label: 'Hydraulic power at the rating', value: `${fmtInt(kw)} kW (${fmtInt(kw * 1.341)} hp)`, note: 'Flow times the rated pressure. The pump will not reach it when the flow is high. Idealised.' },
    ];
  },
  parts(p) {
    const bar = Number(p.s('rating'));
    const big = bar > 400 ? 1.12 : bar < 250 ? 0.94 : 1;
    const zs = [-0.55, 0, 0.55];
    return [
      { name: 'Skid', material: 'darksteel', g: [boxC(0, 0.12, -1.0, 6.2, 0.24, 0.3), boxC(0, 0.12, 1.0, 6.2, 0.24, 0.3), ...[-2.8, -1.0, 1.4, 2.8].map((x) => boxC(x, 0.12, 0, 0.3, 0.2, 2.2))], explode: [0, -0.4, 0] },
      { name: 'Power end', material: 'steel', color: PAINT.red, g: [boxC(-0.3, 0.95, 0, 2.2 * big, 1.3 * big, 1.9), boxC(-0.3, 1.75, 0, 2.0 * big, 0.3, 1.7)], explode: [-0.3, 0.4, 0] },
      { name: 'Fluid end', material: 'steel', color: PAINT.dark, g: [boxC(1.55, 0.85, 0, 1.0 * big, 0.95 * big, 1.85), ...zs.map((z) => cylX(2.25, 0.85, z, 0.17, 0.5, 16))], explode: [0.7, 0.3, 0] },
      { name: 'Liner caps', material: 'steel', color: PAINT.grey, g: zs.map((z) => cylX(2.55, 0.85, z, 0.2, 0.08, 16)), explode: [1.0, 0.3, 0] },
      { name: 'Discharge manifold', material: 'steel', color: PAINT.red, g: [cylZ(1.6, 1.55, 0, 0.12, 2.2, 14), ...zs.map((z) => cyl(1.6, 1.25, z, 0.09, 0.35, 10)), cylX(2.3, 1.55, 1.1, 0.12, 1.4, 14)], explode: [0.4, 1.0, 0] },
      { name: 'Suction manifold', material: 'steel', color: PAINT.blue, g: [cylZ(1.6, 0.4, 0, 0.14, 2.2, 14), ...zs.map((z) => cyl(1.6, 0.4, z, 0.1, 0.45, 10)), cylX(2.3, 0.4, -1.1, 0.14, 1.4, 14)], explode: [0.4, -0.2, 0] },
      { name: 'Pulsation dampener', material: 'steel', color: PAINT.yellow, g: [cyl(1.6, 1.55, 0.95, 0.3, 0.7, 20), sph(1.6, 2.25, 0.95, 0.3, 0.3, 0.3, 18, 10)], explode: [0.3, 1.6, 0] },
      { name: 'Relief valve', material: 'steel', color: PAINT.closed, g: [cyl(1.6, 1.55, -0.95, 0.07, 0.5, 10), cyl(1.6, 2.05, -0.95, 0.12, 0.3, 14)], explode: [0, 1.3, 0] },
      { name: 'Pressure gauge', material: 'plastic', g: [cylZ(1.1, 1.85, 0.0, 0.09, 0.05, 20), cyl(1.1, 1.55, 0, 0.025, 0.3, 8)], explode: [0, 1.5, 0] },
      { name: 'Electric motor', material: 'steel', color: PAINT.green, g: [boxC(-2.55, 0.85, 0, 1.4, 1.1, 1.2), cylX(-1.7, 0.85, 0, 0.3, 0.5, 18), cylX(-3.4, 0.85, 0, 0.35, 0.3, 18)], explode: [-1.0, 0.2, 0] },
      { name: 'Coupling guard', material: 'steel', color: PAINT.yellow, g: [boxC(-1.7, 0.9, 0, 0.5, 0.7, 0.9)], explode: [-0.5, 0.5, 0] },
    ];
  },
  plan() {
    return [
      { t: 'poly', closed: true, pts: rectPts(6.2, 2.2), fill: 'var(--bc-p-fill)', stroke: P_INK, sw: 1.2 },
      { t: 'poly', closed: true, pts: rectPts(2.2, 1.9, -0.3, 0), fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1 },
      { t: 'poly', closed: true, pts: rectPts(1.0, 1.85, 1.55, 0), fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1 },
      { t: 'poly', closed: true, pts: rectPts(1.4, 1.2, -2.55, 0), fill: 'var(--bc-p-paper)', stroke: P_INK, sw: 1 },
      circ(0.3, { cx: 1.6, cy: 0.95, fill: 'var(--bc-p-paper)', stroke: P_INK, sw: 1 }),
      { t: 'text', p: [0, 1.7], text: 'MUD PUMP', size: 0.45, fill: P_INK, bold: true },
    ];
  },
});

/* ------------------------------------------------------------------------------------------------ mud gas separator */

const MGS_DEFAULTS = { diameter: 0.9, height: 5.5, seal: 3.5, ventHeight: 14, mud: 1200, cutaway: false };

const mudGasSeparator = prop({
  type: 'oil.mgs',
  label: 'Mud gas separator',
  pack: 'oil',
  category: 'Mud system',
  icon: 'lucide:air-vent',
  tags: ['mud gas separator', 'poor boy', 'degasser', 'gas buster', 'vent line', 'mud seal', 'kick', 'well control'],
  layer: 6,
  defaults: MGS_DEFAULTS,
  params: [
    size('diameter', 'Vessel diameter', 0.5, 1.6, 0.05, 'm'),
    size('height', 'Vessel height', 3, 9, 0.1, 'm'),
    size('seal', 'Mud seal leg', 1.5, 8, 0.1, 'm', { hint: 'The vertical drop of the U-shaped outlet. Mud in it stops gas from escaping out of the bottom.' }),
    size('ventHeight', 'Vent line height', 6, 30, 1, 'm'),
    size('mud', 'Mud density', 800, 2400, 10, 'kg/m³', { hint: 'Used to work out the pressure the mud seal can hold back.' }),
    { key: 'cutaway', label: 'See through the shell', type: 'bool', hint: 'Shows the baffle plates the mud runs down.' },
  ] as ParamDef[],
  summary: (p) => `${p.n('diameter')} m x ${p.n('height')} m, seal ${p.n('seal')} m`,
  calc(e) {
    const p = getter(e, MGS_DEFAULTS);
    const seal = (p.n('mud') * 9.80665 * p.n('seal')) / 1e5;
    return [
      { label: 'Mud seal pressure', value: `${seal.toFixed(2)} bar (${(seal * 14.5038).toFixed(1)} psi)`, note: 'Gas can blow the seal out of the bottom if the pressure in the vessel goes above this. A long, narrow or restricted vent line raises it. Keep the vent line short and wide. Idealised.', tone: seal >= 0.3 ? 'ok' : 'warn' },
      { label: 'Vent outlet height', value: `${p.n('ventHeight')} m`, note: 'Gas is vented well above the rig floor and away from ignition sources.' },
    ];
  },
  parts(p) {
    const D = p.n('diameter');
    const r = D / 2;
    const Hv = p.n('height');
    const seal = p.n('seal');
    const vy = seal + 0.6;
    const vent = p.n('ventHeight');
    const cut = p.b('cutaway');
    const parts: PartSpec[] = [
      { name: 'Stand', material: 'darksteel', g: [-1, 1].flatMap((sx) => [-1, 1].map((sz) => cyl(sx * (r + 0.1), 0, sz * (r + 0.1), 0.06, vy, 8))).concat([boxC(0, 0.05, 0, r * 2 + 1.2, 0.1, r * 2 + 1.2)]), explode: [0, -0.4, 0] },
      { name: 'Vessel', material: 'steel', color: PAINT.light, g: [cyl(0, vy, 0, r, Hv, 32), sph(0, vy + Hv, 0, r, r * 0.45, r, 24, 10), sph(0, vy, 0, r, r * 0.4, r, 24, 10)], ...(cut ? { opacity: 0.22, noEdges: true } : {}), explode: [0, 0.3, 0] },
      { name: 'Inlet from the choke manifold', material: 'steel', color: PAINT.red, g: [cylX(-r - 0.9, vy + Hv * 0.38, 0, 0.1, 1.8, 14), cylX(-r - 1.8, vy + Hv * 0.38, 0, 0.14, 0.06, 18)], explode: [-0.8, 0.3, 0] },
      { name: 'Vent line', material: 'steel', color: PAINT.orange, g: [cyl(0, vy + Hv + r * 0.45, 0, 0.1, vent - (vy + Hv + r * 0.45), 12), cyl(0, vent, 0, 0.14, 0.12, 14)], explode: [0, 1.0, 0] },
      { name: 'Vent line support', material: 'darksteel', g: [tube([0, vent * 0.55, 0], [1.4, 0.1, 0.8], 0.02, 5), tube([0, vent * 0.55, 0], [-1.0, 0.1, 1.2], 0.02, 5)], explode: [0, 0.5, 0] },
      { name: 'Mud seal outlet', material: 'steel', color: PAINT.blue, g: [cyl(0, 0.4, 0, 0.1, vy - r * 0.4 - 0.4, 14), cylX(0.6, 0.4, 0, 0.1, 1.2, 14), cyl(1.2, 0.4, 0, 0.1, 0.9, 14), cylX(2.0, 1.3, 0, 0.1, 1.6, 14), sph(0, 0.4, 0, 0.14, 0.14, 0.14, 10, 8), sph(1.2, 0.4, 0, 0.14, 0.14, 0.14, 10, 8)], explode: [0.6, -0.2, 0] },
      { name: 'Access hatch', material: 'steel', color: PAINT.dark, g: [cylZ(0, vy + Hv * 0.7, r + 0.05, 0.2, 0.1, 16)], explode: [0, 0.3, 0.6] },
    ];
    if (cut) {
      const plates: G[] = [];
      const n = Math.max(3, Math.floor(Hv / 0.7));
      for (let i = 0; i < n; i++) {
        const y = vy + 0.5 + (i * (Hv - 0.8)) / Math.max(1, n - 1);
        plates.push(boxC((i % 2 ? 1 : -1) * r * 0.2, y, 0, r * 1.5, 0.04, D * 0.85, 0, 0, (i % 2 ? 1 : -1) * 0.12));
      }
      parts.push({ name: 'Baffle plates', material: 'steel', color: PAINT.dark, g: plates, explode: [0, 0.2, 0] });
    }
    return parts;
  },
  plan(p) {
    const D = p.n('diameter');
    return [
      circ(D / 2, { fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1.3 }),
      circ(D / 2 * 0.3, { fill: 'none', stroke: P_LINE, sw: 0.8 }),
      ln([-D / 2, 0], [-D / 2 - 1.8, 0], { stroke: P_INK, sw: 2.2 }),
      ln([0, D / 2], [0, D / 2 + 0.01], { stroke: P_INK, sw: 1 }),
      ln([0, 0], [2.0, 0], { stroke: P_INK, sw: 2, dash: '6 3' }),
      { t: 'text', p: [0, D / 2 + 0.9], text: 'MUD GAS SEPARATOR', size: 0.42, fill: P_INK, bold: true },
    ];
  },
});

/* ------------------------------------------------------------------------------------------------ well pad */

const PAD_SURFACES: Record<string, { label: string; color: string }> = {
  gravel: { label: 'Gravel', color: '#a39e91' },
  concrete: { label: 'Concrete', color: '#b7b4ad' },
  sand: { label: 'Compacted sand', color: '#c9b78f' },
  asphalt: { label: 'Asphalt', color: '#4d5057' },
};

const pad: ComponentDef = {
  type: 'oil.pad',
  label: 'Well pad (lease)',
  pack: 'oil',
  category: 'Drilling site',
  kind: 'polygon',
  layer: 2,
  dropSize: [90, 70],
  icon: 'lucide:square-dashed',
  tags: ['pad', 'well pad', 'lease', 'location', 'drilling pad', 'gravel', 'berm', 'bund', 'containment'],
  defaults: { surface: 'gravel', thickness: 0.06, berm: true, bermHeight: 0.8, bermWidth: 1.4 },
  params: [
    { key: 'surface', label: 'Surface', type: 'select', options: Object.entries(PAD_SURFACES).map(([value, s]) => ({ value, label: s.label })) },
    { key: 'thickness', label: 'Thickness', min: 0.02, max: 0.5, step: 0.01, unit: 'm' },
    { key: 'berm', label: 'Berm round the edge', type: 'bool', hint: 'A raised edge that keeps spills on the pad.' },
    { key: 'bermHeight', label: 'Berm height', min: 0.2, max: 2, step: 0.05, unit: 'm', when: (p) => p.berm !== false },
    { key: 'bermWidth', label: 'Berm width', min: 0.4, max: 4, step: 0.1, unit: 'm', when: (p) => p.berm !== false },
  ],
  summary: (e) => `${e.points ? fmtInt(polygonArea(e.points)) : '?'} m2, ${PAD_SURFACES[str(e.params.surface, 'gravel')]?.label.toLowerCase() ?? ''}`,
  calc(e) {
    if (!e.points || e.points.length < 3) return [];
    const area = polygonArea(e.points);
    let per = 0;
    for (let i = 0; i < e.points.length; i++) {
      const a = e.points[i]!;
      const b = e.points[(i + 1) % e.points.length]!;
      per += Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    const rows: CalcRow[] = [{ label: 'Area', value: `${fmtInt(area)} m² (${(area / 10000).toFixed(2)} ha)` }, { label: 'Edge length', value: `${fmtInt(per)} m` }];
    if (e.params.berm !== false) {
      const hb = num(e.params.bermHeight, 0.8);
      rows.push({ label: 'Spill containment', value: m3(area * hb * 0.9), note: `The pad area times the berm height, less 10% for equipment standing on it. Idealised.` });
    }
    return rows;
  },
  build({ entity: e }) {
    if (!e.points || e.points.length < 3) return { parts: [] };
    const s = PAD_SURFACES[str(e.params.surface, 'gravel')] ?? PAD_SURFACES.gravel!;
    const t = num(e.params.thickness, 0.06);
    const shape = planShape(e.points);
    const parts: PartSpec[] = [{ name: 'Pad surface', material: 'concrete', color: s.color, g: [extrudePlan(shape, t)] }];
    if (e.params.berm !== false) {
      const bw = num(e.params.bermWidth, 1.4);
      parts.push({ name: 'Berm', material: 'soil', g: edgeBoxes(e.points, { off: 0, thick: bw, y0: 0, y1: num(e.params.bermHeight, 0.8), ext: bw * 2 }) });
    }
    return { parts: parts.map((q) => ({ name: q.name, material: q.material, geometry: merge(Array.isArray(q.g) ? q.g : [q.g]), ...(q.color ? { color: q.color } : {}), explode: [0, 0.2, 0] as [number, number, number] })), position: [0, e.z, 0], rotationY: 0 };
  },
  plan({ entity: e }) {
    if (!e.points || e.points.length < 3) return [];
    // The caption sits in the top left corner, out of the way of the rig and the well in the middle.
    const x0 = Math.min(...e.points.map((q) => q[0]));
    const y0 = Math.min(...e.points.map((q) => q[1]));
    return [
      { t: 'poly', closed: true, pts: e.points, fill: 'var(--bc-p-fill)', stroke: P_INK, sw: 1.2, dash: '16 8' },
      { t: 'text', p: [x0 + 2, y0 + 4], text: 'WELL PAD', size: 2.2, fill: P_LINE, anchor: 'start' },
    ];
  },
};

/* ------------------------------------------------------------------------------------------------ flowline */

export const SERVICES: Record<string, { label: string; color: string; plan: string }> = {
  oil: { label: 'Oil', color: '#7a4a21', plan: '#b36a2c' },
  gas: { label: 'Gas', color: '#d9a400', plan: '#c99700' },
  water: { label: 'Produced water', color: '#2f80d1', plan: '#2f80d1' },
  mud: { label: 'Drilling mud', color: '#8a8374', plan: '#8a8374' },
  kill: { label: 'Choke and kill line', color: '#c0392b', plan: '#d6453a' },
  flare: { label: 'Flare and vent', color: '#e8590c', plan: '#e8590c' },
  fuel: { label: 'Diesel', color: '#2f9e44', plan: '#2f9e44' },
};

function arrowCone(a: [number, number, number], b: [number, number, number], r: number): G {
  const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const L = dir.length();
  const g = new THREE.ConeGeometry(r, r * 2.4, 10);
  if (L > 1e-9) g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return g;
}

const flowline: ComponentDef = {
  type: 'oil.flowline',
  label: 'Flowline / pipe',
  pack: 'oil',
  category: 'Pipes and flowlines',
  kind: 'linear',
  layer: 6,
  chain: true,
  dropLength: 8,
  z: 0.5,
  zLabel: 'Height',
  icon: 'lucide:cable',
  tags: ['flowline', 'pipeline', 'pipe', 'oil line', 'gas line', 'choke line', 'kill line', 'flare line', 'mud line', 'manifold'],
  defaults: { service: 'oil', diameter: 150, burial: 0 },
  params: [
    { key: 'service', label: 'Carries', type: 'select', options: Object.entries(SERVICES).map(([value, s]) => ({ value, label: s.label })) },
    { key: 'diameter', label: 'Outside diameter', min: 25, max: 900, step: 1, unit: 'mm' },
    { key: 'burial', label: 'Buried at depth', min: 0, max: 4, step: 0.1, unit: 'm', hint: 'Zero keeps it above ground, on supports, at the height above.' },
  ],
  summary: (e) => {
    const a = e.points?.[0];
    const b = e.points?.[1];
    return `${a && b ? Math.hypot(b[0] - a[0], b[1] - a[1]).toFixed(1) : '?'} m, ${num(e.params.diameter, 150)} mm ${SERVICES[str(e.params.service, 'oil')]?.label.toLowerCase() ?? ''}`;
  },
  calc(e) {
    const a = e.points?.[0];
    const b = e.points?.[1];
    if (!a || !b) return [];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const d = num(e.params.diameter, 150) / 1000;
    const wall = Math.max(0.003, d * 0.04);
    const bore = Math.max(0, d - 2 * wall);
    const vol = (Math.PI / 4) * bore * bore * L;
    return [
      { label: 'Length', value: `${L.toFixed(1)} m` },
      { label: 'Volume inside', value: m3(vol), note: 'Taking the wall as 4% of the diameter. Idealised.' },
    ];
  },
  build({ entity: e }) {
    const a = e.points?.[0];
    const b = e.points?.[1];
    if (!a || !b || Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-4) return { parts: [] };
    const s = SERVICES[str(e.params.service, 'oil')] ?? SERVICES.oil!;
    const r = num(e.params.diameter, 150) / 2000;
    const buried = num(e.params.burial, 0) > 0.01;
    const y = buried ? -num(e.params.burial, 0) : e.z;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const pa: [number, number, number] = [a[0], 0, a[1]];
    const pb: [number, number, number] = [b[0], 0, b[1]];
    const parts: { name: string; geometry: G; material: 'steel'; color?: string; opacity?: number; noEdges?: boolean; explode?: [number, number, number] }[] = [
      { name: 'Pipe', geometry: tube(pa, pb, r, 14), material: 'steel', color: s.color, ...(buried ? { opacity: 0.7, noEdges: true } : {}) },
      { name: 'Joints', geometry: merge([sph(a[0], 0, a[1], r * 1.14, r * 1.14, r * 1.14, 12, 8), sph(b[0], 0, b[1], r * 1.14, r * 1.14, r * 1.14, 12, 8)]), material: 'steel', color: s.color },
      { name: 'Flow direction', geometry: arrowCone([a[0] + (b[0] - a[0]) * 0.46, 0, a[1] + (b[1] - a[1]) * 0.46], [a[0] + (b[0] - a[0]) * 0.54, 0, a[1] + (b[1] - a[1]) * 0.54], Math.max(r * 1.5, 0.05)), material: 'steel', color: '#f4f2ee' },
    ];
    if (!buried && y > r + 0.05 && L > 2) {
      const n = Math.max(1, Math.floor(L / 4));
      const legs: G[] = [];
      for (let i = 0; i <= n; i++) {
        const t = n === 0 ? 0.5 : i / n;
        const x = a[0] + (b[0] - a[0]) * t;
        const z = a[1] + (b[1] - a[1]) * t;
        legs.push(cyl(x, -y, z, 0.05, y - r, 8), boxC(x, -y + 0.02, z, 0.4, 0.04, 0.4));
      }
      parts.push({ name: 'Supports', geometry: merge(legs), material: 'steel', color: '#5b6573' });
    }
    return { parts: parts.map((q) => ({ ...q, explode: [0, 0.1, 0] as [number, number, number] })), position: [0, y, 0], rotationY: 0 };
  },
  plan({ entity: e }) {
    const a = e.points?.[0];
    const b = e.points?.[1];
    if (!a || !b) return [];
    const s = SERVICES[str(e.params.service, 'oil')] ?? SERVICES.oil!;
    const buried = num(e.params.burial, 0) > 0.01;
    const d = num(e.params.diameter, 150);
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const shapes: PlanShape[] = [{ t: 'line', a, b, stroke: s.plan, sw: clampN(1.8 + d / 160, 2, 5), ...(buried ? { dash: '10 6' } : {}) }];
    if (L > 1) {
      const m: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const u: Vec2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      const k = Math.min(0.9, L * 0.12);
      shapes.push({ t: 'poly', closed: true, pts: [[m[0] + u[0] * k, m[1] + u[1] * k], [m[0] - u[0] * k * 0.6 - u[1] * k * 0.6, m[1] - u[1] * k * 0.6 + u[0] * k * 0.6], [m[0] - u[0] * k * 0.6 + u[1] * k * 0.6, m[1] - u[1] * k * 0.6 - u[0] * k * 0.6]], fill: s.plan, stroke: s.plan, sw: 1 });
    }
    return shapes;
  },
};

export const processComponents: ComponentDef[] = [tank, separator, flare, mudTank, shaker, mudPump, mudGasSeparator, pad, flowline];
