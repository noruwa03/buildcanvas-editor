/**
 * Wellhead and pressure control: the Christmas tree, the blowout preventer (BOP) stack, the choke manifold and the
 * accumulator unit that closes the BOP. Idealised shapes for planning and teaching, not manufacturer drawings.
 */
import type { CalcRow, ComponentDef, Entity, ParamDef, PlanShape } from '../core/types';
import { P_INK, boxC, circ, cyl, cylX, cylZ, getter, ln, prop, rectPts, ring, sph, tube, type PartSpec, type PropGet } from './props';
import { PAINT, gateValve, type G } from './oil-kit';
import { fmtBar, fmtInt } from './oil-math';
import { num, str } from './util';

const openColor = (b: boolean) => (b ? PAINT.open : PAINT.closed);
const yesNo = (b: boolean) => (b ? 'open' : 'closed');

/* ------------------------------------------------------------------------------------------------ Christmas tree */

export const TREE_RATINGS: Record<string, { label: string; bar: number; k: number }> = {
  '2k': { label: '2,000 psi (138 bar)', bar: 138, k: 0.8 },
  '3k': { label: '3,000 psi (207 bar)', bar: 207, k: 0.9 },
  '5k': { label: '5,000 psi (345 bar)', bar: 345, k: 1 },
  '10k': { label: '10,000 psi (690 bar)', bar: 690, k: 1.2 },
  '15k': { label: '15,000 psi (1,034 bar)', bar: 1034, k: 1.4 },
};

/** Heights of the tree's stages from the casing head up, in metres, for a given size factor. */
export function treeLevels(k: number) {
  const hChh = 0.55 * k;
  const hThs = 0.55 * k;
  const hAd = 0.12 * k;
  const hV = 0.5 * k;
  const hX = 0.4 * k;
  const hCap = 0.22 * k;
  const yThs = hChh;
  const yAd = yThs + hThs;
  const yLmv = yAd + hAd;
  const yUmv = yLmv + hV;
  const yX = yUmv + hV;
  const ySw = yX + hX;
  const yCap = ySw + hV;
  return { hChh, hThs, hAd, hV, hX, hCap, yThs, yAd, yLmv, yUmv, yX, ySw, yCap, top: yCap + hCap + 0.34 * k };
}

const TREE_DEFAULTS = { rating: '5k', lmv: true, umv: true, wing: true, killWing: false, swab: false, actuated: true, choke: true, pressure: 120 };

const TREE_PARAMS: ParamDef[] = [
  { key: 'rating', label: 'Pressure rating', type: 'select', options: Object.entries(TREE_RATINGS).map(([value, r]) => ({ value, label: r.label })), hint: 'Sets the size of the whole tree. Higher ratings are bigger and heavier.' },
  { key: 'lmv', label: 'Lower master valve open', type: 'bool', group: 'Valves' },
  { key: 'umv', label: 'Upper master valve open', type: 'bool', group: 'Valves' },
  { key: 'wing', label: 'Production wing valve open', type: 'bool', group: 'Valves' },
  { key: 'killWing', label: 'Kill wing valve open', type: 'bool', group: 'Valves' },
  { key: 'swab', label: 'Swab valve open', type: 'bool', group: 'Valves', hint: 'Opened to run wireline tools down through the tree.' },
  { key: 'actuated', label: 'Hydraulic actuator on upper master', type: 'bool', group: 'Fittings', hint: 'A surface safety valve that shuts the well from a distance.' },
  { key: 'choke', label: 'Choke on production wing', type: 'bool', group: 'Fittings' },
  { key: 'pressure', label: 'Tubing pressure', group: 'Reading', min: 0, max: 1100, step: 1, unit: 'bar', hint: 'What the gauge on the cap reads. Checked against the rating.' },
];

function treeParts(p: PropGet): PartSpec[] {
  const R = TREE_RATINGS[p.s('rating')] ?? TREE_RATINGS['5k']!;
  const k = R.k;
  const L = treeLevels(k);
  const lmv = p.b('lmv');
  const umv = p.b('umv');
  const wing = p.b('wing');
  const kill = p.b('killWing');
  const swab = p.b('swab');
  const act = p.b('actuated');
  const parts: PartSpec[] = [];
  const flange = (y: number, r = 0.26 * k): G => cyl(0, y, 0, r, 0.07 * k, 24);
  const yMid = (y0: number, h: number) => y0 + h / 2;
  let lvl = 0;
  const up = (): [number, number, number] => [0, 0.16 * ++lvl, 0];

  // Casing head housing with a pair of side outlets.
  {
    const ym = L.hChh * 0.55;
    const valves = [-1, 1].map((s) => gateValve(s * 0.58 * k, ym, 0, 'x', { len: 0.22 * k, w: 0.12 * k, wheel: 0.07 * k }));
    parts.push(
      { name: 'Casing head housing', material: 'steel', color: PAINT.blue, g: [cyl(0, 0, 0, 0.19 * k, L.hChh, 24), flange(0), flange(L.hChh - 0.07 * k), cylX(0.32 * k, ym, 0, 0.045 * k, 0.26 * k, 12), cylX(-0.32 * k, ym, 0, 0.045 * k, 0.26 * k, 12)], explode: up() },
      { name: 'Casing head outlet valves', material: 'steel', color: PAINT.light, g: valves.flatMap((v) => v.body), explode: [0, 0.16 * lvl, 0] },
      { name: 'Casing head outlet handwheels', material: 'steel', color: PAINT.closed, g: valves.flatMap((v) => v.wheel), explode: [0, 0.16 * lvl + 0.3, 0] },
    );
  }
  // Tubing head spool, with outlets to the front and back.
  {
    const ym = L.yThs + L.hThs * 0.5;
    const valves = [-1, 1].map((s) => gateValve(0, ym, s * 0.56 * k, 'z', { len: 0.22 * k, w: 0.12 * k, wheel: 0.07 * k }));
    parts.push(
      { name: 'Tubing head spool', material: 'steel', color: PAINT.blue, g: [cyl(0, L.yThs, 0, 0.17 * k, L.hThs, 24), flange(L.yThs), flange(L.yAd - 0.07 * k), cylZ(0, ym, 0.3 * k, 0.045 * k, 0.26 * k, 12), cylZ(0, ym, -0.3 * k, 0.045 * k, 0.26 * k, 12)], explode: up() },
      { name: 'Tubing head outlet valves', material: 'steel', color: PAINT.light, g: valves.flatMap((v) => v.body), explode: [0, 0.16 * lvl, 0] },
    );
  }
  parts.push({ name: 'Tubing hanger adapter', material: 'darksteel', g: [cyl(0, L.yAd, 0, 0.22 * k, L.hAd, 24)], explode: up() });

  // Master valves, one above the other. The upper one can carry a hydraulic actuator in place of its handwheel.
  const lm = gateValve(0, yMid(L.yLmv, L.hV), 0, 'y', { len: L.hV, w: 0.3 * k, wheel: 0.15 * k });
  parts.push({ name: 'Lower master valve', material: 'steel', color: PAINT.light, g: lm.body, explode: up() });
  parts.push({ name: 'Lower master valve wheel', material: 'steel', color: openColor(lmv), g: lm.wheel, explode: [0, 0.16 * lvl, 0.35] });
  const um = gateValve(0, yMid(L.yUmv, L.hV), 0, 'y', { len: L.hV, w: 0.3 * k, wheel: 0.15 * k });
  parts.push({ name: 'Upper master valve', material: 'steel', color: PAINT.light, g: um.body, explode: up() });
  if (act) {
    const zc = 0.15 * k + 0.22 * k + 0.26 * k;
    const ya = yMid(L.yUmv, L.hV);
    parts.push({ name: 'Surface safety valve actuator', material: 'steel', color: openColor(umv), g: [cylZ(0, ya, zc, 0.12 * k, 0.5 * k, 20), sph(0, ya, zc + 0.25 * k, 0.12 * k, 0.12 * k, 0.07 * k, 14, 8)], explode: [0, 0.16 * lvl, 0.35] });
  } else parts.push({ name: 'Upper master valve wheel', material: 'steel', color: openColor(umv), g: um.wheel, explode: [0, 0.16 * lvl, 0.35] });

  // Flow cross with the production wing on +x (choke, flowline) and the kill wing on -x.
  const yx = yMid(L.yX, L.hX);
  parts.push({ name: 'Flow cross', material: 'steel', color: PAINT.blue, g: [boxC(0, yx, 0, 0.3 * k, L.hX, 0.3 * k), cylX(0.2 * k, yx, 0, 0.085 * k, 0.1 * k, 14), cylX(-0.2 * k, yx, 0, 0.085 * k, 0.1 * k, 14)], explode: up() });
  const pw = gateValve(0.47 * k, yx, 0, 'x', { len: 0.4 * k, w: 0.22 * k, wheel: 0.12 * k });
  parts.push({ name: 'Production wing valve', material: 'steel', color: PAINT.light, g: pw.body, explode: [0.4, 0.16 * lvl, 0] });
  parts.push({ name: 'Production wing wheel', material: 'steel', color: openColor(wing), g: pw.wheel, explode: [0.4, 0.16 * lvl + 0.25, 0] });
  let xEnd = 0.67 * k;
  if (p.b('choke')) {
    const xc = xEnd + 0.17 * k;
    parts.push({ name: 'Choke', material: 'steel', color: PAINT.yellow, g: [boxC(xc, yx, 0, 0.3 * k, 0.28 * k, 0.28 * k), cyl(xc, yx + 0.14 * k, 0, 0.07 * k, 0.28 * k, 14), cyl(xc, yx + 0.42 * k, 0, 0.12 * k, 0.03 * k, 20)], explode: [0.8, 0.16 * lvl, 0] });
    xEnd = xc + 0.15 * k;
  }
  parts.push({ name: 'Flowline connection', material: 'steel', color: PAINT.grey, g: [cylX((xEnd + 2 * k) / 2, yx, 0, 0.06 * k, 2 * k - xEnd, 14), cyl(xEnd + 0.6 * k, 0, 0, 0.03, yx, 6)], explode: [1.2, 0.16 * lvl, 0] });
  const kw = gateValve(-0.47 * k, yx, 0, 'x', { len: 0.4 * k, w: 0.22 * k, wheel: 0.12 * k });
  parts.push({ name: 'Kill wing valve', material: 'steel', color: PAINT.light, g: [...kw.body, cylX(-0.72 * k, yx, 0, 0.12 * k, 0.05 * k, 18)], explode: [-0.4, 0.16 * lvl, 0] });
  parts.push({ name: 'Kill wing wheel', material: 'steel', color: openColor(kill), g: kw.wheel, explode: [-0.4, 0.16 * lvl + 0.25, 0] });

  // Swab valve and the cap with its gauge.
  const sw = gateValve(0, yMid(L.ySw, L.hV), 0, 'y', { len: L.hV, w: 0.3 * k, wheel: 0.15 * k });
  parts.push({ name: 'Swab valve', material: 'steel', color: PAINT.light, g: sw.body, explode: up() });
  parts.push({ name: 'Swab valve wheel', material: 'steel', color: openColor(swab), g: sw.wheel, explode: [0, 0.16 * lvl, 0.35] });
  parts.push(
    { name: 'Tree cap', material: 'steel', color: PAINT.blue, g: [cyl(0, L.yCap, 0, 0.16 * k, L.hCap, 20), cyl(0, L.yCap + L.hCap, 0, 0.04 * k, 0.12 * k, 8)], explode: up() },
    { name: 'Pressure gauge', material: 'plastic', color: '#f4f2ee', g: [cylZ(0, L.yCap + L.hCap + 0.2 * k, 0.02, 0.085 * k, 0.05 * k, 22)], explode: [0, 0.16 * lvl + 0.3, 0.2] },
  );
  return parts;
}

function treeState(p: PropGet) {
  const master = p.b('lmv') && p.b('umv');
  const flowing = master && p.b('wing') && !p.b('swab');
  const open = [p.b('lmv'), p.b('umv'), p.b('wing'), p.b('killWing'), p.b('swab')].filter(Boolean).length;
  return { master, flowing, open };
}

const tree = prop({
  type: 'oil.tree',
  label: 'Christmas tree',
  pack: 'oil',
  category: 'Wellhead and pressure control',
  icon: 'lucide:tree-pine',
  tags: ['wellhead', 'christmas tree', 'xmas tree', 'valves', 'master valve', 'wing valve', 'swab valve', 'choke', 'production', 'completion', 'surface safety valve'],
  layer: 6,
  defaults: TREE_DEFAULTS,
  params: TREE_PARAMS,
  summary: (p) => `${TREE_RATINGS[p.s('rating')]?.label ?? '5,000 psi'}, ${treeState(p).flowing ? 'flowing' : 'shut in'}`,
  calc(e: Entity) {
    const p = getter(e, TREE_DEFAULTS);
    const R = TREE_RATINGS[p.s('rating')] ?? TREE_RATINGS['5k']!;
    const st = treeState(p);
    const rows: CalcRow[] = [
      { label: 'Working pressure', value: R.label },
      { label: 'Height above the casing head', value: `${treeLevels(R.k).top.toFixed(1)} m` },
    ];
    let why = 'Both master valves and the wing valve are open and the swab valve is shut: the well can flow to the flowline.';
    let tone: CalcRow['tone'] = 'ok';
    if (!st.flowing) {
      tone = undefined;
      if (!p.b('lmv') || !p.b('umv')) why = 'A master valve is shut, which isolates the well below the tree.';
      else if (!p.b('wing')) why = 'The production wing valve is shut. Pressure is held under it.';
      else why = 'The swab valve is open. It is for wireline work only, with a lubricator fitted on top.';
      if (p.b('swab')) tone = 'warn';
    }
    rows.push({ label: 'Flow path', value: st.flowing ? 'Open, can flow' : 'Shut in', note: why, ...(tone ? { tone } : {}) });
    rows.push({ label: 'Valves open', value: `${st.open} of 5`, note: `Lower master ${yesNo(p.b('lmv'))}, upper master ${yesNo(p.b('umv'))}, production wing ${yesNo(p.b('wing'))}, kill wing ${yesNo(p.b('killWing'))}, swab ${yesNo(p.b('swab'))}.` });
    const pr = p.n('pressure');
    const ratio = pr / R.bar;
    rows.push({ label: 'Gauge reading', value: fmtBar(pr), note: ratio > 1 ? 'Above the working pressure. Do not exceed the rating.' : ratio > 0.8 ? 'Above 80% of the rating.' : `${(ratio * 100).toFixed(0)}% of the working pressure.`, ...(ratio > 1 ? { tone: 'danger' as const } : ratio > 0.8 ? { tone: 'warn' as const } : { tone: 'ok' as const }) });
    return rows;
  },
  parts: (p) => treeParts(p),
  plan(p) {
    const k = (TREE_RATINGS[p.s('rating')] ?? TREE_RATINGS['5k']!).k;
    const wing = p.b('wing');
    return [
      { t: 'poly', closed: true, pts: rectPts(0.4 * k, 0.22 * k, 0.47 * k, 0), fill: wing ? 'var(--bc-p-fill-2)' : 'var(--bc-p-fill)', stroke: P_INK, sw: 1 },
      { t: 'poly', closed: true, pts: rectPts(0.4 * k, 0.22 * k, -0.47 * k, 0), fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1 },
      ln([0.67 * k, 0], [2 * k, 0], { stroke: P_INK, sw: 2.6 }),
      { t: 'poly', closed: true, pts: [[1.7 * k, -0.14 * k], [2 * k, 0], [1.7 * k, 0.14 * k]], fill: P_INK, stroke: P_INK, sw: 1 },
      circ(0.3 * k, { fill: 'var(--bc-p-paper)', stroke: P_INK, sw: 1.4 }),
      circ(0.11 * k, { fill: P_INK, stroke: P_INK, sw: 1 }),
      { t: 'text', p: [0.2 * k, 0.55 * k], text: 'TREE', size: 0.24 * k, fill: P_INK, bold: true },
    ];
  },
});

/* ------------------------------------------------------------------------------------------------ blowout preventer */

export const BOP_RATINGS: Record<string, { label: string; bar: number; k: number }> = {
  '5k': { label: '5,000 psi (345 bar)', bar: 345, k: 1 },
  '10k': { label: '10,000 psi (690 bar)', bar: 690, k: 1.1 },
  '15k': { label: '15,000 psi (1,034 bar)', bar: 1034, k: 1.2 },
};

type BopKind = 'adapter' | 'drilling' | 'pipe' | 'blind' | 'annular' | 'nipple';
export interface BopItem {
  kind: BopKind;
  name: string;
  y0: number;
  h: number;
}

/** What the stack is made of, bottom to top, and how tall it is. Shared by the 3D build, the plan and the results. */
export function bopLayout(p: PropGet): { items: BopItem[]; height: number; k: number } {
  const k = (BOP_RATINGS[p.s('rating')] ?? BOP_RATINGS['5k']!).k;
  const items: BopItem[] = [];
  let y = 0;
  const push = (kind: BopKind, h: number, name: string) => {
    items.push({ kind, name, y0: y, h });
    y += h;
  };
  push('adapter', 0.55 * k, 'Casing head adapter');
  if (p.b('spool')) push('drilling', 0.8 * k, 'Drilling spool');
  const rams = p.s('rams');
  push('pipe', 0.95 * k, rams === '3' ? 'Lower pipe ram preventer' : 'Pipe ram preventer');
  if (rams === '2' || rams === '3') push('blind', 0.95 * k, 'Blind/shear ram preventer');
  if (rams === '3') push('pipe', 0.95 * k, 'Upper pipe ram preventer');
  if (p.b('annular')) push('annular', 1.6 * k, 'Annular preventer');
  push('nipple', 0.6 * k, 'Bell nipple');
  return { items, height: y, k };
}

const isClosed = (closed: string, kind: BopKind) => (closed === 'annular' && kind === 'annular') || (closed === 'pipe' && kind === 'pipe') || (closed === 'blind' && kind === 'blind');

const BOP_DEFAULTS = { rating: '5k', rams: '3', annular: true, spool: true, closed: 'none' };

const BOP_PARAMS: ParamDef[] = [
  { key: 'rating', label: 'Pressure rating', type: 'select', options: Object.entries(BOP_RATINGS).map(([value, r]) => ({ value, label: r.label })), hint: 'A 13⅝ in bore stack. Higher ratings are larger.' },
  { key: 'rams', label: 'Ram preventers', type: 'select', options: [{ value: '1', label: 'One (pipe ram)' }, { value: '2', label: 'Two (pipe, blind/shear)' }, { value: '3', label: 'Three (pipe, blind/shear, pipe)' }] },
  { key: 'annular', label: 'Annular preventer', type: 'bool' },
  { key: 'spool', label: 'Drilling spool with choke and kill lines', type: 'bool' },
  { key: 'closed', label: 'Shut in with', type: 'select', group: 'State', options: [{ value: 'none', label: 'Nothing, the well is open' }, { value: 'annular', label: 'Annular preventer' }, { value: 'pipe', label: 'Pipe rams' }, { value: 'blind', label: 'Blind/shear rams' }], hint: 'Closed preventers are shown red. This is how a kick is shut in.' },
];

function bopParts(p: PropGet): PartSpec[] {
  const { items, k } = bopLayout(p);
  const closed = p.s('closed');
  const parts: PartSpec[] = [];
  let n = 0;
  for (const it of items) {
    const ym = it.y0 + it.h / 2;
    const shut = isClosed(closed, it.kind);
    const lift: [number, number, number] = [0, 0.22 * ++n, 0];
    if (it.kind === 'adapter') {
      parts.push({ name: it.name, material: 'steel', color: PAINT.dark, g: [cyl(0, it.y0, 0, 0.42 * k, it.h, 28), cyl(0, it.y0, 0, 0.6 * k, 0.08 * k, 28), cyl(0, it.y0 + it.h - 0.08 * k, 0, 0.6 * k, 0.08 * k, 28)], explode: lift });
    } else if (it.kind === 'drilling') {
      const chokeV = gateValve(0.98 * k, ym, 0, 'x', { len: 0.45 * k, w: 0.24 * k, wheel: 0.14 * k });
      const killV = gateValve(-0.98 * k, ym, 0, 'x', { len: 0.45 * k, w: 0.24 * k, wheel: 0.14 * k });
      parts.push(
        { name: it.name, material: 'steel', color: PAINT.dark, g: [cyl(0, it.y0, 0, 0.45 * k, it.h, 28), cyl(0, it.y0, 0, 0.6 * k, 0.07 * k, 28), cyl(0, it.y0 + it.h - 0.07 * k, 0, 0.6 * k, 0.07 * k, 28), cylX(0.7 * k, ym, 0, 0.1 * k, 0.5 * k, 14), cylX(-0.7 * k, ym, 0, 0.1 * k, 0.5 * k, 14), cylX(1.5 * k, ym, 0, 0.1 * k, 0.7 * k, 14), cylX(-1.5 * k, ym, 0, 0.1 * k, 0.7 * k, 14)], explode: lift },
        { name: 'Choke line valve (HCR)', material: 'steel', color: PAINT.light, g: chokeV.body, explode: [0.5, lift[1], 0] },
        { name: 'Kill line valve', material: 'steel', color: PAINT.light, g: killV.body, explode: [-0.5, lift[1], 0] },
        { name: 'Choke and kill line wheels', material: 'steel', color: PAINT.closed, g: [...chokeV.wheel, ...killV.wheel], explode: [0, lift[1] + 0.3, 0] },
      );
    } else if (it.kind === 'pipe' || it.kind === 'blind') {
      const body = it.kind === 'pipe' ? PAINT.blue : '#7b2d26';
      const bx = 0.525 * k;
      const op: G[] = [];
      const bonnet: G[] = [];
      for (const s of [-1, 1]) {
        bonnet.push(cylX(s * (bx + 0.18 * k), ym, 0, 0.34 * k, 0.36 * k, 24));
        op.push(cylX(s * (bx + 0.36 * k + 0.4 * k), ym, 0, 0.21 * k, 0.8 * k, 22), sph(s * (bx + 0.36 * k + 0.8 * k), ym, 0, 0.21 * k, 0.21 * k, 0.12 * k, 14, 8));
      }
      parts.push(
        { name: it.name, material: 'steel', color: body, g: [boxC(0, ym, 0, 1.05 * k, it.h, 0.95 * k), cyl(0, it.y0, 0, 0.5 * k, 0.05 * k, 24), cyl(0, it.y0 + it.h - 0.05 * k, 0, 0.5 * k, 0.05 * k, 24), ...bonnet], explode: lift },
        { name: `${it.name} operators`, material: 'steel', color: shut ? PAINT.closed : PAINT.open, g: op, explode: [0, lift[1], 0.5] },
      );
    } else if (it.kind === 'annular') {
      const ring1 = ring(0, it.y0 + 0.45 * k, 0, 0.64 * k, 0.045 * k, 28);
      parts.push(
        { name: it.name, material: 'steel', color: PAINT.blue, g: [cyl(0, it.y0, 0, 0.62 * k, 0.9 * k, 30), cyl(0, it.y0 + 0.9 * k, 0, 0.62 * k, 0.45 * k, 30, 0.42 * k), cyl(0, it.y0 + 1.35 * k, 0, 0.42 * k, 0.25 * k, 24), cyl(0, it.y0, 0, 0.7 * k, 0.07 * k, 30)], explode: lift },
        { name: 'Annular closing indicator', material: 'steel', color: shut ? PAINT.closed : PAINT.open, g: [ring1], explode: [0, lift[1] + 0.2, 0] },
      );
    } else {
      parts.push({ name: it.name, material: 'steel', color: PAINT.grey, g: [cyl(0, it.y0, 0, 0.34 * k, 0.35 * k, 24), cyl(0, it.y0 + 0.35 * k, 0, 0.34 * k, 0.25 * k, 24, 0.55 * k), cylZ(0, it.y0 + 0.22 * k, 0.75 * k, 0.2 * k, 1.1 * k, 18), cylZ(0, it.y0 + 0.22 * k, 1.33 * k, 0.26 * k, 0.06 * k, 20)], explode: lift });
    }
  }
  return parts;
}

const bop = prop({
  type: 'oil.bop',
  label: 'BOP stack',
  pack: 'oil',
  category: 'Wellhead and pressure control',
  icon: 'lucide:shield-check',
  tags: ['bop', 'blowout preventer', 'annular', 'ram', 'pipe ram', 'blind ram', 'shear ram', 'kick', 'well control', 'drilling spool', 'choke line', 'kill line'],
  layer: 6,
  defaults: BOP_DEFAULTS,
  params: BOP_PARAMS,
  summary: (p) => `${BOP_RATINGS[p.s('rating')]?.label ?? ''}, ${bopLayout(p).height.toFixed(1)} m tall${p.s('closed') !== 'none' ? ', shut in' : ''}`,
  calc(e, ctx) {
    const p = getter(e, BOP_DEFAULTS);
    const R = BOP_RATINGS[p.s('rating')] ?? BOP_RATINGS['5k']!;
    const lay = bopLayout(p);
    const closed = p.s('closed');
    const rows: CalcRow[] = [
      { label: 'Working pressure', value: R.label },
      { label: 'Bore', value: '13⅝ in (346 mm)' },
      { label: 'Stack height', value: `${lay.height.toFixed(1)} m` },
    ];
    const what: Record<string, string> = {
      none: 'Nothing is closed. The well is open and drilling can go on.',
      annular: 'The annular preventer squeezes a rubber element round whatever is in the hole, drill pipe or open hole.',
      pipe: 'The pipe rams close round the drill pipe. They seal on the pipe body, not on a tool joint.',
      blind: 'The blind/shear rams cut the pipe and seal the hole. It is a last resort.',
    };
    rows.push({ label: 'Shut in with', value: closed === 'none' ? 'Nothing, open' : { annular: 'Annular preventer', pipe: 'Pipe rams', blind: 'Blind/shear rams' }[closed] ?? closed, note: what[closed] ?? '', ...(closed === 'none' ? {} : { tone: 'warn' as const }) });
    if (closed === 'pipe' && !lay.items.some((i) => i.kind === 'pipe')) rows.push({ label: 'Warning', value: 'No pipe rams', tone: 'danger' });
    // How the stack sits under the rig, when there is a rig on the same spot.
    const rig = (ctx.list?.() ?? []).find((o) => o.type === 'oil.rig' && !o.hidden && Math.hypot(o.x - e.x, o.y - e.y) < 1.5);
    if (rig) {
      const fh = num(rig.params.floorHeight, 8);
      const room = fh - lay.height;
      rows.push({ label: 'Under the rig floor', value: room >= 0.3 ? `Fits, ${room.toFixed(1)} m spare` : room >= 0 ? 'Fits, very tight' : `${(-room).toFixed(1)} m too tall`, note: `Rig floor is ${fh.toFixed(1)} m above the ground.`, tone: room >= 0.3 ? 'ok' : room >= 0 ? 'warn' : 'danger' });
    }
    return rows;
  },
  parts: (p) => bopParts(p),
  plan(p) {
    const { items, k } = bopLayout(p);
    const closed = p.s('closed');
    const shapes: PlanShape[] = [];
    const ramItem = items.find((i) => i.kind === 'pipe' || i.kind === 'blind');
    if (ramItem) {
      shapes.push({ t: 'poly', closed: true, pts: rectPts(2.1 * k + 1.2 * k, 0.9 * k), fill: 'var(--bc-p-fill)', stroke: P_INK, sw: 1 }, { t: 'poly', closed: true, pts: rectPts(1.05 * k, 0.95 * k), fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1.2 });
    }
    if (p.b('spool')) shapes.push(ln([-1.85 * k, 0], [-0.6 * k, 0], { stroke: P_INK, sw: 2.2 }), ln([0.6 * k, 0], [1.85 * k, 0], { stroke: P_INK, sw: 2.2 }), { t: 'text', p: [1.95 * k, 0.08 * k], text: 'C', size: 0.3 * k, anchor: 'start', fill: P_INK, bold: true }, { t: 'text', p: [-1.95 * k, 0.08 * k], text: 'K', size: 0.3 * k, anchor: 'end', fill: P_INK, bold: true });
    if (p.b('annular')) shapes.push(circ(0.62 * k, { fill: closed === 'annular' ? 'var(--bc-p-hot)' : 'var(--bc-p-paper)', stroke: P_INK, sw: 1.4 }));
    else shapes.push(circ(0.42 * k, { fill: 'var(--bc-p-paper)', stroke: P_INK, sw: 1.4 }));
    shapes.push(circ(0.17 * k, { fill: P_INK, stroke: P_INK, sw: 1 }), { t: 'text', p: [0, 1.05 * k], text: 'BOP', size: 0.34 * k, fill: P_INK, bold: true });
    return shapes;
  },
});

/* ------------------------------------------------------------------------------------------------ choke manifold */

const chokeManifold = prop({
  type: 'oil.choke',
  label: 'Choke manifold',
  pack: 'oil',
  category: 'Wellhead and pressure control',
  icon: 'lucide:gauge',
  tags: ['choke', 'manifold', 'kill', 'well control', 'back pressure', 'kick', 'circulate'],
  layer: 6,
  defaults: { rating: '5k' },
  params: [{ key: 'rating', label: 'Pressure rating', type: 'select', options: Object.entries(BOP_RATINGS).map(([value, r]) => ({ value, label: r.label })) }],
  summary: (p) => `${BOP_RATINGS[p.s('rating')]?.label ?? ''}, manual and hydraulic choke`,
  calc: (e) => [
    { label: 'Working pressure', value: (BOP_RATINGS[str(e.params.rating, '5k')] ?? BOP_RATINGS['5k']!).label },
    { label: 'What it does', value: 'Holds back-pressure', note: 'While a kick is circulated out, the choke is opened or closed to keep the drill pipe pressure on the schedule. The flow goes on to the mud gas separator or the flare.' },
  ],
  parts(p) {
    const k = (BOP_RATINGS[p.s('rating')] ?? BOP_RATINGS['5k']!).k;
    const y = 0.65;
    const r = 0.075 * k;
    const lines = [-0.8, 0, 0.8];
    const pipes: G[] = [];
    const valves: G[] = [];
    const wheels: G[] = [];
    const chokes: G[] = [];
    // Inlet header at -x, outlet header at +x, three legs across: manual choke, bypass, hydraulic choke.
    pipes.push(tube([-1.5, y, -0.8], [-1.5, y, 0.8], r, 10), tube([1.5, y, -0.8], [1.5, y, 0.8], r, 10), tube([-2.1, y, 0], [-1.5, y, 0], r, 10), tube([1.5, y, 0], [2.1, y, 0], r, 10));
    for (const z of lines) {
      pipes.push(tube([-1.5, y, z], [1.5, y, z], r, 10));
      for (const x of [-0.95, 0.95]) {
        const v = gateValve(x, y, z, 'x', { len: 0.4 * k, w: 0.24 * k, wheel: 0.13 * k });
        valves.push(...v.body);
        wheels.push(...v.wheel);
      }
    }
    // Chokes sit on the outer legs.
    for (const z of [-0.8, 0.8]) chokes.push(boxC(0, y, z, 0.4 * k, 0.34 * k, 0.34 * k), cyl(0, y + 0.17 * k, z, 0.08 * k, 0.3 * k, 14));
    const manual = cyl(0, y + 0.47 * k, -0.8, 0.14 * k, 0.03 * k, 22);
    const hyd = cyl(0, y + 0.47 * k, 0.8, 0.1 * k, 0.45 * k, 20);
    return [
      { name: 'Skid', material: 'darksteel', g: [boxC(0, 0.08, 0, 4.4, 0.16, 2.2), boxC(0, 0.2, -1.0, 4.2, 0.08, 0.1), boxC(0, 0.2, 1.0, 4.2, 0.08, 0.1)] },
      { name: 'Manifold piping', material: 'steel', color: PAINT.red, g: pipes },
      { name: 'Gate valves', material: 'steel', color: PAINT.light, g: valves },
      { name: 'Valve wheels', material: 'steel', color: PAINT.open, g: wheels },
      { name: 'Choke bodies', material: 'steel', color: PAINT.yellow, g: chokes },
      { name: 'Manual choke wheel', material: 'steel', color: PAINT.closed, g: [manual] },
      { name: 'Hydraulic choke actuator', material: 'steel', color: PAINT.blue, g: [hyd] },
      { name: 'Pressure gauges', material: 'plastic', g: [cylZ(-1.5, y + 0.55, 0, 0.1, 0.05, 20), cyl(-1.5, y, 0, 0.03, 0.55, 8)] },
      { name: 'Inlet and outlet flanges', material: 'darksteel', g: [cylX(-2.1, y, 0, 0.18 * k, 0.08, 20), cylX(2.1, y, 0, 0.18 * k, 0.08, 20)] },
    ];
  },
  plan(p) {
    void p;
    return [
      { t: 'poly', closed: true, pts: rectPts(4.4, 2.2), fill: 'var(--bc-p-fill)', stroke: P_INK, sw: 1.2 },
      ln([-2.1, 0], [-1.5, 0], { stroke: P_INK, sw: 2 }), ln([1.5, 0], [2.1, 0], { stroke: P_INK, sw: 2 }),
      ln([-1.5, -0.8], [-1.5, 0.8], { stroke: P_INK, sw: 2 }), ln([1.5, -0.8], [1.5, 0.8], { stroke: P_INK, sw: 2 }),
      ln([-1.5, -0.8], [1.5, -0.8], { stroke: P_INK, sw: 2 }), ln([-1.5, 0], [1.5, 0], { stroke: P_INK, sw: 2 }), ln([-1.5, 0.8], [1.5, 0.8], { stroke: P_INK, sw: 2 }),
      circ(0.2, { cx: 0, cy: -0.8, fill: 'var(--bc-p-paper)', stroke: P_INK, sw: 1.2 }), circ(0.2, { cx: 0, cy: 0.8, fill: 'var(--bc-p-paper)', stroke: P_INK, sw: 1.2 }),
      { t: 'text', p: [0, 1.7], text: 'CHOKE MANIFOLD', size: 0.34, fill: P_INK, bold: true },
    ];
  },
});

/* ------------------------------------------------------------------------------------------------ accumulator unit */

const BOTTLE_L = 40;

const accumulator = prop({
  type: 'oil.accumulator',
  label: 'Accumulator unit',
  pack: 'oil',
  category: 'Wellhead and pressure control',
  icon: 'lucide:battery-charging',
  tags: ['accumulator', 'koomey', 'bop control', 'hydraulic', 'closing unit', 'bottles'],
  layer: 6,
  defaults: { bottles: '16' },
  params: [{ key: 'bottles', label: 'Accumulator bottles', type: 'select', options: ['8', '12', '16', '20', '24'].map((v) => ({ value: v, label: `${v} bottles` })), hint: 'Each holds 40 litres. They store the fluid that closes the BOP, so it can close with the power off.' }],
  summary: (p) => `${p.s('bottles')} bottles, ${Number(p.s('bottles')) * BOTTLE_L} L`,
  calc(e) {
    const n = Number(str(e.params.bottles, '16')) || 16;
    const total = n * BOTTLE_L;
    return [
      { label: 'Stored volume', value: `${fmtInt(total)} L`, note: `${n} bottles of ${BOTTLE_L} L.` },
      { label: 'Usable volume', value: `${fmtInt(total * 0.5)} L`, note: 'About half. With a 1,000 psi pre-charge and a 1,200 to 3,000 psi operating range, a bottle gives up 50% of its size. Idealised.' },
    ];
  },
  parts(p) {
    const n = Number(p.s('bottles')) || 16;
    const half = Math.ceil(n / 2);
    const bottles: G[] = [];
    const caps: G[] = [];
    const pitch = 0.42;
    const x0 = (-(half - 1) * pitch) / 2;
    for (const z of [-0.55, 0.55]) {
      for (let i = 0; i < half; i++) {
        const x = x0 + i * pitch;
        bottles.push(cyl(x, 0.25, z, 0.16, 1.6, 18));
        caps.push(sph(x, 1.85, z, 0.16, 0.12, 0.16, 14, 8), cyl(x, 0.2, z, 0.1, 0.05, 10));
      }
    }
    const W = Math.max(half * pitch + 0.6, 3.2);
    return [
      { name: 'Skid', material: 'darksteel', g: [boxC(0, 0.1, 0, W, 0.2, 2.0), boxC(0, 0.42, 0, 0.05, 0.05, 1.7)] },
      { name: 'Bottle racks', material: 'steel', color: PAINT.grey, g: [boxC(0, 0.9, -0.55, W - 0.2, 0.05, 0.05), boxC(0, 0.9, 0.55, W - 0.2, 0.05, 0.05), boxC(0, 1.55, -0.55, W - 0.2, 0.05, 0.05), boxC(0, 1.55, 0.55, W - 0.2, 0.05, 0.05)] },
      { name: 'Accumulator bottles', material: 'steel', color: PAINT.red, g: bottles },
      { name: 'Bottle domes', material: 'steel', color: PAINT.red, g: caps },
      { name: 'Fluid reservoir', material: 'steel', color: PAINT.grey, g: [boxC(-W / 2 + 0.7, 0.8, 0, 1.3, 1.1, 1.5)] },
      { name: 'Pumps and motors', material: 'steel', color: PAINT.green, g: [boxC(W / 2 - 0.9, 0.5, -0.5, 0.9, 0.55, 0.45), boxC(W / 2 - 0.9, 0.5, 0.5, 0.9, 0.55, 0.45), cylX(W / 2 - 1.6, 0.5, -0.5, 0.14, 0.4, 14), cylX(W / 2 - 1.6, 0.5, 0.5, 0.14, 0.4, 14)] },
      { name: 'Control panel', material: 'steel', color: PAINT.light, g: [boxC(0, 1.0, 1.08, 1.3, 0.8, 0.12), cylZ(-0.4, 1.0, 1.17, 0.07, 0.04, 14), cylZ(0, 1.0, 1.17, 0.07, 0.04, 14), cylZ(0.4, 1.0, 1.17, 0.07, 0.04, 14)] },
    ];
  },
  plan(p) {
    const n = Number(p.s('bottles')) || 16;
    const half = Math.ceil(n / 2);
    const pitch = 0.42;
    const W = Math.max(half * pitch + 0.6, 3.2);
    const x0 = (-(half - 1) * pitch) / 2;
    const shapes: PlanShape[] = [{ t: 'poly', closed: true, pts: rectPts(W, 2.0), fill: 'var(--bc-p-fill)', stroke: P_INK, sw: 1.2 }];
    for (const z of [-0.55, 0.55]) for (let i = 0; i < half; i++) shapes.push(circ(0.16, { cx: x0 + i * pitch, cy: z, fill: 'var(--bc-p-paper)', stroke: P_INK, sw: 0.9 }));
    shapes.push({ t: 'poly', closed: true, pts: rectPts(1.3, 1.5, -W / 2 + 0.7, 0), fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1 }, { t: 'text', p: [0, 1.45], text: 'ACCUMULATOR', size: 0.3, fill: P_INK, bold: true });
    return shapes;
  },
});

export const wellheadComponents: ComponentDef[] = [tree, bop, chokeManifold, accumulator];
