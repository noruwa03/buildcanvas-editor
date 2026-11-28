/**
 * The drilling site: the rig, the pipe rack, site cabins, the power generator and the pumpjack that lifts oil from a
 * producing well. Idealised shapes for planning and teaching.
 */
import type { CalcRow, ComponentDef, ParamDef, PlanShape } from '../core/types';
import { P_INK, P_LINE, boxC, circ, cyl, cylX, cylZ, getter, ln, prismXY, prop, rad, rectPts, tube, type PartSpec, type PropGet, type V3 } from './props';
import { PAINT, handrail, lift, size, type G } from './oil-kit';
import { fmtInt } from './oil-math';
import { hollowCyl, str } from './util';

/* ------------------------------------------------------------------------------------------------ drilling rig */

const RIG_DEFAULTS = { mast: 'derrick', mastHeight: 42, floorHeight: 8, block: 0.35, stairs: true };

/** Pipe stand lengths, in metres, and the mast height each needs (a rule of thumb: stand plus room for the top drive). */
const STANDS: { name: string; len: number }[] = [
  { name: 'Singles', len: 9.5 },
  { name: 'Doubles', len: 19 },
  { name: 'Triples', len: 28.5 },
  { name: 'Fourables', len: 38 },
];
const STAND_ROOM = 10;

function frameParts(kind: string, H: number, y0: number) {
  const derrick = kind !== 'mast';
  const bx = derrick ? 3.5 : 2.4;
  const bz = derrick ? 3.5 : 2.0;
  const tx = derrick ? 1.1 : 1.5;
  const tz = derrick ? 1.1 : 1.2;
  const n = Math.max(4, Math.round(H / 4.5));
  const corner = (t: number, sx: number, sz: number): V3 => [sx * (bx + (tx - bx) * t), y0 + H * t, sz * (bz + (tz - bz) * t)];
  const legs: G[] = [];
  const girts: G[] = [];
  const braces: G[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) legs.push(tube(corner(0, sx, sz), corner(1, sx, sz), 0.15, 8));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const open = !derrick;
    girts.push(tube(corner(t, -1, -1), corner(t, 1, -1), 0.07, 6), tube(corner(t, -1, -1), corner(t, -1, 1), 0.07, 6), tube(corner(t, 1, -1), corner(t, 1, 1), 0.07, 6));
    if (!open) girts.push(tube(corner(t, -1, 1), corner(t, 1, 1), 0.07, 6));
  }
  for (let i = 0; i < n; i++) {
    const t0 = i / n;
    const t1 = (i + 1) / n;
    const face = (a: [number, number], b: [number, number]) => {
      braces.push(tube(corner(t0, a[0], a[1]), corner(t1, b[0], b[1]), 0.045, 5), tube(corner(t0, b[0], b[1]), corner(t1, a[0], a[1]), 0.045, 5));
    };
    face([-1, -1], [1, -1]);
    face([-1, -1], [-1, 1]);
    face([1, -1], [1, 1]);
    if (derrick) face([-1, 1], [1, 1]);
  }
  return { legs, girts, braces };
}

function rigParts(p: PropGet): PartSpec[] {
  const H = p.n('mastHeight');
  const F = p.n('floorHeight');
  const kind = p.s('mast');
  const hole = 0.9;
  const T = 0.35;
  const parts: PartSpec[] = [];

  // Substructure: two box girders either side of the well with posts and braces, so the BOP can be seen between them.
  const sub: G[] = [];
  const subSteel: G[] = [];
  for (const z of [-3.6, 3.6]) {
    sub.push(boxC(0, 0.3, z, 12, 0.6, 1.2), boxC(0, F - T - 0.3, z, 12, 0.6, 1.2));
    for (const x of [-5.4, -1.8, 1.8, 5.4]) subSteel.push(tube([x, 0.6, z], [x, F - T - 0.6, z], 0.14, 8));
    for (const x of [-5.4, -1.8, 1.8]) subSteel.push(tube([x, 0.6, z], [x + 3.6, F - T - 0.6, z], 0.06, 5), tube([x + 3.6, 0.6, z], [x, F - T - 0.6, z], 0.06, 5));
  }
  for (const x of [-5.4, 0, 5.4]) sub.push(boxC(x, F - T - 0.3, 0, 0.5, 0.5, 7.2));
  parts.push({ name: 'Substructure', material: 'darksteel', color: PAINT.dark, g: [...sub, ...subSteel], explode: [0, -1.2, 0] });

  // Drill floor, with an opening round the well so the BOP stack shows from above.
  const slab = (x0: number, z0: number, x1: number, z1: number) => boxC((x0 + x1) / 2, F - T / 2, (z0 + z1) / 2, x1 - x0, T, z1 - z0);
  parts.push({ name: 'Drill floor', material: 'steel', color: PAINT.grey, g: [slab(-6, -4.5, 6, -hole), slab(-6, hole, 6, 4.5), slab(-6, -hole, -hole, hole), slab(hole, -hole, 6, hole)], explode: [0, 0.2, 0] });
  const rt = hollowCyl(1.0, 0.45, 0.3, 32);
  rt.translate(0, F, 0);
  parts.push({ name: 'Rotary table', material: 'darksteel', g: [rt], explode: [0, 0.8, 0] });

  // Derrick or mast.
  const fr = frameParts(kind, H, F);
  parts.push({ name: kind === 'mast' ? 'Mast legs' : 'Derrick legs', material: 'steel', color: PAINT.orange, g: fr.legs, explode: [0, 1.2, 0] });
  parts.push({ name: 'Cross girts', material: 'steel', color: PAINT.orange, g: fr.girts, explode: [0, 1.2, 0] });
  parts.push({ name: 'Bracing', material: 'steel', color: PAINT.orange, g: fr.braces, explode: [0, 1.2, 0] });
  const top = F + H;
  const sheaves: G[] = [];
  for (let i = -2; i <= 2; i++) sheaves.push(cylX(i * 0.4, top + 1.15, 0, 0.5, 0.16, 20));
  parts.push({ name: 'Crown block', material: 'darksteel', g: [boxC(0, top + 0.45, 0, 2.6, 0.9, 1.7), ...sheaves, boxC(0, top + 1.3, 0, 2.6, 0.12, 1.2)], explode: [0, 2.6, 0] });

  // Travelling block, top drive and the line between them.
  const yb = F + 3.7 + clampN(p.n('block'), 0, 1) * Math.max(1, H - 9);
  parts.push(
    { name: 'Travelling block', material: 'steel', color: PAINT.red, g: [boxC(0, yb + 0.5, 0, 1.5, 1.4, 0.8), cyl(0, yb - 0.4, 0, 0.18, 0.5, 14), ...[-0.45, 0, 0.45].map((x) => cylX(x, yb + 0.95, 0, 0.42, 0.13, 18))], explode: [0, 1.6, 0] },
    { name: 'Top drive', material: 'steel', color: PAINT.blue, g: [boxC(0, yb - 1.7, 0, 1.2, 2.4, 1.0), cylX(0.9, yb - 1.4, 0, 0.35, 0.9, 20), boxC(-0.55, yb - 0.55, 0, 0.2, 1.0, 0.2)], explode: [0, 1.4, 0] },
  );
  const lines: G[] = [];
  const topY = top + 1.15;
  for (const x of [-0.8, -0.4, 0, 0.4, 0.8]) lines.push(tube([x * 0.9, topY - 0.45, 0.04], [x * 0.9, yb + 1.0, 0.04], 0.022, 5));
  lines.push(tube([1.1, topY, 0], [3.2, F + 0.4, 3.0], 0.03, 5));
  parts.push({ name: 'Drilling line', material: 'darksteel', g: lines, explode: [0, 1.5, 0] });
  const stemLow = F + 0.35;
  const stemHigh = yb - 2.9;
  if (stemHigh - stemLow > 0.2) parts.push({ name: 'Drill pipe above the floor', material: 'steel', color: PAINT.grey, g: [tube([0, stemLow, 0], [0, stemHigh, 0], 0.07, 12)], explode: [0, 1.2, 0] });

  // The doghouse at the back of the floor, the stairs and catwalk, and the handrails.
  parts.push(
    { name: 'Doghouse', material: 'steel', color: PAINT.light, g: [boxC(-3.5, F + 1.3, -2.9, 3.6, 2.6, 2.6), boxC(-3.5, F + 2.65, -2.9, 3.9, 0.1, 2.9)], explode: [-1.2, 0.6, 0] },
    { name: 'Doghouse windows', material: 'glass', g: [boxC(-4.3, F + 1.5, -1.58, 1.0, 0.8, 0.04), boxC(-2.7, F + 1.5, -1.58, 1.0, 0.8, 0.04)], explode: [-1.2, 0.6, 0.3], nopick: true },
  );
  const drop = F - 0.9;
  const len = 13;
  const ang = Math.atan2(drop, len);
  parts.push({ name: 'Catwalk and V-door ramp', material: 'steel', color: PAINT.grey, g: [boxC(0, (F + 0.9) / 2 - 0.1, 4.5 + len / 2, 1.9, 0.2, Math.hypot(len, drop), 0, ang, 0), boxC(0, 0.45, 4.5 + len, 2.4, 0.9, 0.5)], explode: [0, 0, 2.5] });
  if (p.b('stairs')) {
    const steps: G[] = [];
    const rails: G[] = [];
    const n = Math.max(6, Math.ceil(F / 0.2));
    const z0 = 4.2;
    const z1 = 4.2 - (F * 0.85);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      steps.push(boxC(6.9, t * F, z0 + (z1 - z0) * t, 1.1, 0.06, (z0 - z1) / n + 0.04));
    }
    for (const x of [6.35, 7.45]) rails.push(tube([x, 1.0, z0], [x, F + 1.0, z1], 0.025, 6), tube([x, 0.5, z0], [x, F + 0.5, z1], 0.02, 5));
    parts.push({ name: 'Stairs', material: 'steel', color: PAINT.grey, g: steps, explode: [2, 0, 0] }, { name: 'Stair rails', material: 'steel', color: PAINT.yellow, g: rails, explode: [2, 0.3, 0] });
  }
  parts.push({ name: 'Floor handrails', material: 'steel', color: PAINT.yellow, g: handrail(-6, -4.5, 6, 4.5, F, { open: 's', post: 2.4 }), explode: [0, 0.8, 0] });
  return parts;
}

const clampN = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

const rig = prop({
  type: 'oil.rig',
  label: 'Drilling rig',
  pack: 'oil',
  category: 'Drilling site',
  icon: 'lucide:radio-tower',
  tags: ['rig', 'derrick', 'mast', 'drilling', 'drill floor', 'substructure', 'top drive', 'crown block', 'travelling block', 'land rig'],
  layer: 6,
  defaults: RIG_DEFAULTS,
  params: [
    { key: 'mast', label: 'Mast type', type: 'select', options: [{ value: 'derrick', label: 'Derrick (four-sided tower)' }, { value: 'mast', label: 'Mast (open at the front)' }] },
    size('mastHeight', 'Mast height', 25, 65, 1, 'm', { hint: 'Height above the drill floor. It decides how long a stand of pipe can be pulled.' }),
    size('floorHeight', 'Drill floor height', 4, 12, 0.5, 'm', { hint: 'The BOP stack stands under the floor, so this must clear it.' }),
    size('block', 'Travelling block position', 0, 1, 0.01, '', { hint: 'From the drill floor (0) up to the crown block (1).' }),
    { key: 'stairs', label: 'Stairs to the floor', type: 'bool' },
  ] as ParamDef[],
  summary: (p) => `${p.n('mastHeight')} m ${p.s('mast')}, floor ${p.n('floorHeight')} m`,
  calc(e) {
    const p = getter(e, RIG_DEFAULTS);
    const H = p.n('mastHeight');
    const fit = STANDS.filter((s) => s.len + STAND_ROOM <= H);
    const best = fit[fit.length - 1];
    const rows: CalcRow[] = [
      { label: 'Height to the crown block', value: `${(p.n('floorHeight') + H).toFixed(1)} m`, note: `Mast ${H} m above a floor ${p.n('floorHeight')} m high.` },
      { label: 'Longest stand that fits', value: best ? `${best.name}, about ${best.len} m` : 'None', note: `Rule of thumb: the mast must be ${STAND_ROOM} m taller than the stand, for the top drive and room to work. Idealised.`, ...(best ? {} : { tone: 'warn' as const }) },
      { label: 'Room under the floor', value: `${p.n('floorHeight').toFixed(1)} m`, note: 'For the BOP stack, the cellar and the choke and kill lines.' },
    ];
    return rows;
  },
  parts: (p) => rigParts(p),
  plan(p) {
    const kind = p.s('mast');
    const shapes: PlanShape[] = [
      { t: 'poly', closed: true, pts: rectPts(13, 9), fill: 'var(--bc-p-fill)', stroke: P_INK, sw: 1.2 },
      { t: 'poly', closed: true, pts: rectPts(12, 9), fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1 },
      { t: 'poly', closed: true, pts: rectPts(7, kind === 'mast' ? 4 : 7), fill: 'none', stroke: P_INK, sw: 1.6 },
      ln([-3.5, kind === 'mast' ? -2 : -3.5], [3.5, kind === 'mast' ? 2 : 3.5], { stroke: P_LINE, sw: 0.8 }),
      ln([3.5, kind === 'mast' ? -2 : -3.5], [-3.5, kind === 'mast' ? 2 : 3.5], { stroke: P_LINE, sw: 0.8 }),
      { t: 'poly', closed: true, pts: rectPts(3.6, 2.6, -3.5, -2.9), fill: 'var(--bc-p-paper)', stroke: P_INK, sw: 1 },
      circ(1.0, { fill: 'var(--bc-p-paper)', stroke: P_INK, sw: 1.4 }),
      circ(0.45, { fill: P_INK, stroke: P_INK, sw: 1 }),
      // the V-door ramp and catwalk
      { t: 'poly', closed: true, pts: rectPts(1.9, 13, 0, 4.5 + 6.5), fill: 'var(--bc-p-fill)', stroke: P_INK, sw: 1, dash: '8 5' },
      { t: 'text', p: [0, 11.2], text: 'CATWALK', size: 0.9, fill: P_LINE },
      { t: 'text', p: [-3.5, -2.7], text: 'DOGHOUSE', size: 0.55, fill: P_INK },
      { t: 'text', p: [0, -5.8], text: 'RIG', size: 1.3, fill: P_INK, bold: true },
    ];
    if (p.b('stairs')) shapes.push({ t: 'poly', closed: true, pts: rectPts(1.1, 6.8, 6.9, 0.8), fill: 'var(--bc-p-fill)', stroke: P_INK, sw: 1 });
    return shapes;
  },
});

/* ------------------------------------------------------------------------------------------------ pipe rack */

const PIPES: Record<string, { label: string; od: number; kgm: number }> = {
  dp35: { label: 'Drill pipe, 3½ in', od: 88.9, kgm: 19.8 },
  dp5: { label: 'Drill pipe, 5 in', od: 127, kgm: 29 },
  dc8: { label: 'Drill collars, 8 in', od: 203.2, kgm: 219 },
  cas7: { label: 'Casing, 7 in', od: 177.8, kgm: 38.7 },
  cas958: { label: 'Casing, 9⅝ in', od: 244.5, kgm: 59.5 },
  tub: { label: 'Tubing, 2⅞ in', od: 73, kgm: 9.7 },
};

const RACK_DEFAULTS = { pipe: 'dp5', length: 9.5, base: 8, layers: 4 };

function rackLayout(p: PropGet) {
  const spec = PIPES[p.s('pipe')] ?? PIPES.dp5!;
  const od = spec.od / 1000;
  const base = Math.round(clampN(p.n('base'), 2, 14));
  const layers = Math.round(clampN(p.n('layers'), 1, 8));
  const rows: number[] = [];
  for (let j = 0; j < layers; j++) if (base - j >= 1) rows.push(base - j);
  const count = rows.reduce((a, b) => a + b, 0);
  return { spec, od, base, rows, count, width: base * od + 0.6, length: p.n('length') };
}

const pipeRack = prop({
  type: 'oil.pipe-rack',
  label: 'Pipe rack',
  pack: 'oil',
  category: 'Drilling site',
  icon: 'lucide:spool',
  tags: ['pipe rack', 'drill pipe', 'tubulars', 'casing', 'tubing', 'drill collars', 'stack'],
  layer: 5,
  defaults: RACK_DEFAULTS,
  params: [
    { key: 'pipe', label: 'Pipe', type: 'select', options: Object.entries(PIPES).map(([value, s]) => ({ value, label: s.label })) },
    size('length', 'Joint length', 6, 14, 0.05, 'm', { hint: 'A joint of drill pipe is about 9.5 m (31 ft), casing 12 m.' }),
    size('base', 'Pipes in the bottom layer', 2, 14, 1, ''),
    size('layers', 'Layers', 1, 8, 1, ''),
  ] as ParamDef[],
  summary: (p) => `${rackLayout(p).count} joints of ${rackLayout(p).spec.label.toLowerCase()}`,
  calc(e) {
    const p = getter(e, RACK_DEFAULTS);
    const L = rackLayout(p);
    const total = L.count * L.length;
    return [
      { label: 'Joints', value: fmtInt(L.count) },
      { label: 'Total length', value: `${fmtInt(total)} m`, note: `${L.count} joints of ${L.length.toFixed(2)} m.` },
      { label: 'Approximate weight', value: `${(total * L.spec.kgm / 1000).toFixed(1)} tonnes`, note: `At about ${L.spec.kgm} kg per metre, plain body. Idealised.` },
    ];
  },
  parts(p) {
    const L = rackLayout(p);
    const r = L.od / 2;
    const pipes: G[] = [];
    L.rows.forEach((n, j) => {
      for (let i = 0; i < n; i++) pipes.push(cylX(0, 0.42 + r + j * L.od * 0.866, (i - (n - 1) / 2) * L.od, r, L.length, 14));
    });
    const sleepers: G[] = [];
    const posts: G[] = [];
    for (const x of [-L.length / 2 + 0.7, 0, L.length / 2 - 0.7]) sleepers.push(boxC(x, 0.2, 0, 0.35, 0.4, L.width));
    const high = 0.42 + r + (L.rows.length - 1) * L.od * 0.866 + r;
    for (const x of [-L.length / 2 + 0.7, L.length / 2 - 0.7]) for (const z of [-L.width / 2 + 0.1, L.width / 2 - 0.1]) posts.push(cyl(x, 0.4, z, 0.04, Math.max(0.3, high - 0.3), 6));
    return [
      { name: 'Sleepers', material: 'wood', g: sleepers },
      { name: 'Stoppers', material: 'steel', color: PAINT.yellow, g: posts },
      { name: L.spec.label, material: 'steel', color: p.s('pipe') === 'dc8' ? PAINT.dark : PAINT.grey, g: pipes },
    ];
  },
  plan(p) {
    const L = rackLayout(p);
    const shapes: PlanShape[] = [{ t: 'poly', closed: true, pts: rectPts(L.length, L.width), fill: 'var(--bc-p-fill)', stroke: P_INK, sw: 1 }];
    for (let i = 0; i < L.base; i++) shapes.push(ln([-L.length / 2, (i - (L.base - 1) / 2) * L.od], [L.length / 2, (i - (L.base - 1) / 2) * L.od], { stroke: P_LINE, sw: 0.9 }));
    shapes.push({ t: 'text', p: [0, L.width / 2 + 0.7], text: 'PIPE RACK', size: 0.5, fill: P_INK });
    return shapes;
  },
});

/* ------------------------------------------------------------------------------------------------ cabin */

const USES: Record<string, string> = { office: 'OFFICE', companyman: 'COMPANY MAN', toolpusher: 'TOOLPUSHER', control: 'CONTROL ROOM', safety: 'SAFETY', lab: 'MUD LAB', store: 'STORE', welfare: 'WELFARE' };
const USE_LABELS: Record<string, string> = { office: 'Office', companyman: 'Company man', toolpusher: 'Toolpusher', control: 'Control room', safety: 'Safety', lab: 'Mud lab', store: 'Store', welfare: 'Welfare' };

const cabin = prop({
  type: 'oil.cabin',
  label: 'Site cabin',
  pack: 'oil',
  category: 'Drilling site',
  icon: 'lucide:warehouse',
  tags: ['cabin', 'portacabin', 'office', 'container', 'control room', 'toolpusher', 'company man', 'welfare', 'camp'],
  layer: 5,
  defaults: { use: 'office', length: 6, width: 2.5, height: 2.7, ac: true },
  params: [
    { key: 'use', label: 'Used as', type: 'select', options: Object.entries(USE_LABELS).map(([value, label]) => ({ value, label })) },
    size('length', 'Length', 3, 14, 0.1, 'm'),
    size('width', 'Width', 2, 4, 0.1, 'm'),
    size('height', 'Height', 2.2, 3.2, 0.05, 'm'),
    { key: 'ac', label: 'Air conditioner', type: 'bool' },
  ] as ParamDef[],
  summary: (p) => `${USE_LABELS[p.s('use')] ?? 'Cabin'}, ${p.n('length')} x ${p.n('width')} m`,
  parts(p) {
    const L = p.n('length');
    const W = p.n('width');
    const H = p.n('height');
    const y0 = 0.35;
    const windows: G[] = [];
    const n = Math.max(1, Math.floor((L - 2.4) / 1.8));
    const x0 = -L / 2 + 2.2;
    const step = n > 1 ? (L - 3.2) / (n - 1) : 0;
    for (let i = 0; i < n; i++) windows.push(boxC(x0 + i * step, y0 + H * 0.58, W / 2 + 0.02, 1.0, 0.7, 0.05));
    const parts: PartSpec[] = [
      { name: 'Skids', material: 'darksteel', g: [boxC(0, 0.17, -W / 2 + 0.3, L, 0.34, 0.2), boxC(0, 0.17, W / 2 - 0.3, L, 0.34, 0.2)], explode: [0, -0.4, 0] },
      { name: 'Cabin body', material: 'steel', color: PAINT.white, g: [boxC(0, y0 + H / 2, 0, L, H, W)], explode: [0, 0.2, 0] },
      { name: 'Roof', material: 'steel', color: PAINT.grey, g: [boxC(0, y0 + H + 0.05, 0, L + 0.12, 0.1, W + 0.12)], explode: [0, 1, 0] },
      { name: 'Door', material: 'steel', color: PAINT.blue, g: [boxC(-L / 2 + 0.9, y0 + 1.0, W / 2 + 0.03, 0.9, 2.0, 0.06)], explode: [0, 0.2, 0.4] },
      { name: 'Steps', material: 'steel', color: PAINT.grey, g: [boxC(-L / 2 + 0.9, y0 - 0.05, W / 2 + 0.55, 1.2, 0.08, 0.6), boxC(-L / 2 + 0.9, y0 - 0.2, W / 2 + 0.85, 1.2, 0.08, 0.3)], explode: [0, 0, 0.8] },
      { name: 'Windows', material: 'glass', g: windows, nopick: true, explode: [0, 0.2, 0.5] },
    ];
    if (p.b('ac')) parts.push({ name: 'Air conditioner', material: 'steel', color: PAINT.light, g: [boxC(L / 2 - 0.9, y0 + H + 0.4, 0, 1.0, 0.6, 0.8), cyl(L / 2 - 0.9, y0 + H + 0.7, 0, 0.28, 0.04, 20)], explode: [0, 1.4, 0] });
    return parts;
  },
  plan(p) {
    const L = p.n('length');
    const W = p.n('width');
    return [
      { t: 'poly', closed: true, pts: rectPts(L, W), fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1.2 },
      ln([-L / 2 + 0.45, W / 2], [-L / 2 + 1.35, W / 2], { stroke: 'var(--bc-p-paper)', sw: 3 }),
      { t: 'poly', closed: true, pts: rectPts(1.2, 0.6, -L / 2 + 0.9, W / 2 + 0.3), fill: 'var(--bc-p-fill)', stroke: P_INK, sw: 0.8 },
      { t: 'text', p: [0.4, 0.15], text: USES[p.s('use')] ?? 'CABIN', size: Math.min(0.5, (L - 2) / 9), fill: P_INK },
    ];
  },
});

/* ------------------------------------------------------------------------------------------------ generator */

const GEN_DEFAULTS = { kw: '500', fuelTank: true };
const GENS: Record<string, { label: string; len: number; kw: number }> = {
  '100': { label: '100 kW', len: 4.2, kw: 100 },
  '250': { label: '250 kW', len: 4.8, kw: 250 },
  '500': { label: '500 kW', len: 6.1, kw: 500 },
  '1000': { label: '1,000 kW', len: 7.2, kw: 1000 },
};

const generator = prop({
  type: 'oil.generator',
  label: 'Power generator',
  pack: 'oil',
  category: 'Drilling site',
  icon: 'lucide:zap',
  tags: ['generator', 'genset', 'power', 'diesel', 'electricity', 'engine'],
  layer: 5,
  defaults: GEN_DEFAULTS,
  params: [
    { key: 'kw', label: 'Rating', type: 'select', options: Object.entries(GENS).map(([value, g]) => ({ value, label: g.label })) },
    { key: 'fuelTank', label: 'Fuel tank under the skid', type: 'bool' },
  ] as ParamDef[],
  summary: (p) => `${GENS[p.s('kw')]?.label ?? '500 kW'} diesel generator`,
  calc(e) {
    const g = GENS[str(e.params.kw, '500')] ?? GENS['500']!;
    return [
      { label: 'Rated power', value: `${fmtInt(g.kw)} kW` },
      { label: 'Fuel at full load', value: `about ${fmtInt(g.kw * 0.27)} L per hour`, note: 'At roughly 0.27 litres of diesel per kWh. Idealised.' },
    ];
  },
  parts(p) {
    const g = GENS[p.s('kw')] ?? GENS['500']!;
    const L = g.len;
    const W = 2.4;
    const H = 2.2;
    const y0 = p.b('fuelTank') ? 0.55 : 0.3;
    const louvres: G[] = [];
    for (let i = 0; i < 6; i++) louvres.push(boxC(-L / 4 + i * 0.0, y0 + 0.5 + i * 0.22, W / 2 + 0.02, L * 0.42, 0.04, 0.04));
    const parts: PartSpec[] = [
      { name: 'Skid frame', material: 'darksteel', g: [boxC(0, 0.15, 0, L, 0.3, W), ...(p.b('fuelTank') ? [boxC(0, 0.42, 0, L - 0.4, 0.5, W - 0.4)] : [])], explode: [0, -0.4, 0] },
      { name: 'Canopy', material: 'steel', color: PAINT.green, g: [boxC(0, y0 + H / 2, 0, L, H, W)], explode: [0, 0.3, 0] },
      { name: 'Louvres', material: 'darksteel', g: louvres, explode: [0, 0.3, 0.4] },
      { name: 'Radiator', material: 'steel', color: PAINT.grey, g: [boxC(-L / 2 - 0.25, y0 + H / 2, 0, 0.5, H * 0.9, W * 0.9), cylX(-L / 2 - 0.55, y0 + H / 2, 0, H * 0.34, 0.08, 24)], explode: [-0.8, 0.3, 0] },
      { name: 'Exhaust silencer', material: 'steel', color: PAINT.dark, g: [cyl(L / 2 - 0.9, y0 + H, 0, 0.22, 1.0, 16), cyl(L / 2 - 0.9, y0 + H + 1.0, 0, 0.06, 0.8, 10)], explode: [0, 1.5, 0] },
      { name: 'Control door', material: 'steel', color: PAINT.light, g: [boxC(L / 2 - 0.45, y0 + 1.0, W / 2 + 0.03, 0.8, 1.7, 0.06)], explode: [0, 0.3, 0.4] },
    ];
    return parts;
  },
  plan(p) {
    const g = GENS[p.s('kw')] ?? GENS['500']!;
    return [
      { t: 'poly', closed: true, pts: rectPts(g.len, 2.4), fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1.2 },
      { t: 'poly', closed: true, pts: rectPts(0.5, 2.2, -g.len / 2 - 0.25, 0), fill: 'var(--bc-p-fill)', stroke: P_INK, sw: 1 },
      circ(0.22, { cx: g.len / 2 - 0.9, fill: 'var(--bc-p-paper)', stroke: P_INK, sw: 1 }),
      { t: 'text', p: [0, 0.15], text: `GEN ${g.kw} kW`, size: 0.4, fill: P_INK },
    ];
  },
});

/* ------------------------------------------------------------------------------------------------ pumpjack */

const JACK_DEFAULTS = { size: 'medium', crank: 90, spm: 6, motor: true };
const JACK_SCALE: Record<string, number> = { small: 0.75, medium: 1, large: 1.3 };

/** The four-bar linkage of a conventional unit: beam angle for a given crank angle. Lengths in metres, angles in radians. */
export function jackAngle(crank: number): { theta: number; ok: boolean } {
  const P: [number, number] = [-2.2, 4.4];
  const b = 1.9;
  const O: [number, number] = [-4.2, 1.35];
  const r = 0.72;
  const L = 3.0;
  const C: [number, number] = [O[0] + r * Math.cos(crank), O[1] + r * Math.sin(crank)];
  const f = (t: number) => Math.hypot(P[0] - b * Math.cos(t) - C[0], P[1] - b * Math.sin(t) - C[1]) - L;
  let lo = -0.9;
  let hi = 0.9;
  if (f(lo) * f(hi) > 0) return { theta: 0, ok: false };
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (f(lo) * f(mid) <= 0) hi = mid;
    else lo = mid;
  }
  return { theta: (lo + hi) / 2, ok: true };
}

/** Stroke of the polished rod for the linkage above: the horsehead radius times the beam's swing. */
export function jackStroke(): number {
  let lo = Infinity;
  let hi = -Infinity;
  for (let d = 0; d < 360; d += 2) {
    const t = jackAngle(rad(d)).theta;
    lo = Math.min(lo, t);
    hi = Math.max(hi, t);
  }
  return 2.2 * (hi - lo);
}

const pumpjack = prop({
  type: 'oil.pumpjack',
  label: 'Pumpjack',
  pack: 'oil',
  category: 'Production',
  icon: 'lucide:hammer',
  tags: ['pumpjack', 'beam pump', 'nodding donkey', 'artificial lift', 'rod pump', 'producing well', 'walking beam', 'sucker rod'],
  layer: 6,
  defaults: JACK_DEFAULTS,
  params: [
    { key: 'size', label: 'Unit size', type: 'select', options: [{ value: 'small', label: 'Small' }, { value: 'medium', label: 'Medium' }, { value: 'large', label: 'Large' }] },
    size('crank', 'Crank angle', 0, 360, 1, '°', { hint: 'Turn the crank to pose the beam, or set where it stops.' }),
    size('spm', 'Strokes per minute', 2, 12, 0.5, '/min'),
    { key: 'motor', label: 'Electric motor and belts', type: 'bool' },
  ] as ParamDef[],
  summary: (p) => `${p.s('size')} unit, ${p.n('spm')} strokes per minute`,
  calc(e) {
    const p = getter(e, JACK_DEFAULTS);
    const s = JACK_SCALE[p.s('size')] ?? 1;
    const stroke = jackStroke() * s;
    return [
      { label: 'Stroke length', value: `${stroke.toFixed(2)} m (${(stroke * 39.37).toFixed(0)} in)`, note: 'How far the polished rod travels, worked out from the beam and crank. Idealised.' },
      { label: 'Strokes per day', value: fmtInt(p.n('spm') * 60 * 24), note: `At ${p.n('spm')} strokes per minute.` },
      { label: 'Rod speed, average', value: `${(2 * stroke * p.n('spm') / 60).toFixed(2)} m/s` },
    ];
  },
  parts(p) {
    const s = JACK_SCALE[p.s('size')] ?? 1;
    const phi = rad(p.n('crank'));
    const { theta } = jackAngle(phi);
    const P: [number, number] = [-2.2, 4.4];
    const a = 2.2;
    const b = 1.9;
    const O: [number, number] = [-4.2, 1.35];
    const r = 0.72;
    const R: [number, number] = [P[0] - b * Math.cos(theta), P[1] - b * Math.sin(theta)];
    const C: [number, number] = [O[0] + r * Math.cos(phi), O[1] + r * Math.sin(phi)];
    const yCar = P[1] - 2.2 + a * theta;
    const g = (list: G[]) => lift(list, s);
    const ux = Math.cos(theta);
    const uy = Math.sin(theta);

    // Horsehead: a wedge round the pivot whose arc passes through the line the rod hangs on.
    const wedge: [number, number][] = [[0, 0]];
    for (let i = 0; i <= 8; i++) {
      const t = theta - 0.55 + (1.1 * i) / 8;
      wedge.push([a * Math.cos(t), a * Math.sin(t)]);
    }
    const horse = prismXY(wedge.map(([x, y]): [number, number] => [P[0] + x, P[1] + y]), -0.16, 0.16);

    const beam = boxC(P[0] + ((a - b) / 2) * ux, P[1] + ((a - b) / 2) * uy, 0, a + b, 0.38, 0.42, 0, 0, theta);
    const base: G[] = [boxC(-3.0, 0.12, 0.8, 6.4, 0.24, 0.26), boxC(-3.0, 0.12, -0.8, 6.4, 0.24, 0.26)];
    for (const x of [-0.3, -1.6, -3.1, -4.8, -5.8]) base.push(boxC(x, 0.12, 0, 0.22, 0.2, 1.8));
    const post: G[] = [];
    for (const z of [-0.85, 0.85]) post.push(tube([-1.2, 0.24, z], [P[0], P[1] - 0.1, z * 0.35], 0.085, 8), tube([-3.2, 0.24, z], [P[0], P[1] - 0.1, z * 0.35], 0.085, 8));
    post.push(tube([-1.2, 1.6, -0.85], [-1.2, 1.6, 0.85], 0.05, 6), tube([-3.2, 1.6, -0.85], [-3.2, 1.6, 0.85], 0.05, 6));
    const parts: PartSpec[] = [
      { name: 'Base skid', material: 'darksteel', g: g(base), explode: [0, -0.3, 0] },
      { name: 'Samson post', material: 'steel', color: PAINT.blue, g: g(post), explode: [0, 0.3, 0] },
      { name: 'Centre bearing', material: 'darksteel', g: g([cylZ(P[0], P[1], 0, 0.15, 0.9, 18)]), explode: [0, 0.6, 0] },
      { name: 'Walking beam', material: 'steel', color: PAINT.blue, g: g([beam]), explode: [0, 0.9, 0] },
      { name: 'Horsehead', material: 'steel', color: PAINT.blue, g: g([horse]), explode: [0.5, 1.0, 0] },
      { name: 'Bridle and carrier bar', material: 'darksteel', g: g([tube([0, P[1], -0.12], [0, yCar, -0.12], 0.02, 5), tube([0, P[1], 0.12], [0, yCar, 0.12], 0.02, 5), boxC(0, yCar, 0, 0.12, 0.1, 0.5)]), explode: [0.5, 1.0, 0] },
      { name: 'Polished rod', material: 'chrome', g: g([tube([0, yCar, 0], [0, 1.2, 0], 0.028, 8)]), explode: [0.5, 0.6, 0] },
      { name: 'Wellhead', material: 'steel', color: PAINT.grey, g: g([cyl(0, 0, 0, 0.12, 1.05, 16), cyl(0, 1.0, 0, 0.07, 0.25, 12), cylX(0.45, 0.55, 0, 0.045, 0.9, 10), cyl(0, 0, 0, 0.2, 0.06, 18)]), explode: [0.5, 0, 0] },
      { name: 'Equalizer', material: 'darksteel', g: g([tube([R[0], R[1], -0.5], [R[0], R[1], 0.5], 0.06, 8)]), explode: [-0.5, 0.9, 0] },
      { name: 'Pitman arms', material: 'steel', color: PAINT.grey, g: g([tube([R[0], R[1], -0.5], [C[0], C[1], -0.5], 0.06, 8), tube([R[0], R[1], 0.5], [C[0], C[1], 0.5], 0.06, 8)]), explode: [-0.6, 0.7, 0] },
      { name: 'Gearbox', material: 'steel', color: PAINT.blue, g: g([boxC(O[0], O[1] - 0.15, 0, 1.3, 1.5, 0.7), boxC(O[0], 0.15, 0, 1.6, 0.3, 1.1)]), explode: [-0.4, 0, 0] },
    ];
    const crank: G[] = [];
    const weights: G[] = [];
    const far: [number, number] = [O[0] - 1.0 * Math.cos(phi), O[1] - 1.0 * Math.sin(phi)];
    for (const z of [-0.5, 0.5]) {
      crank.push(tube([O[0], O[1], z], [C[0], C[1], z], 0.09, 8), tube([O[0], O[1], z], [far[0], far[1], z], 0.09, 8), cylZ(C[0], C[1], z, 0.1, 0.16, 12));
      weights.push(cylZ(far[0], far[1], z, 0.5, 0.13, 22));
    }
    parts.push({ name: 'Crank arms', material: 'steel', color: PAINT.grey, g: g(crank), explode: [-0.4, 0.2, 0.5] }, { name: 'Counterweights', material: 'darksteel', g: g(weights), explode: [-0.4, 0.2, 0.9] });
    if (p.b('motor')) {
      const mx = O[0] - 1.9;
      const belts = [-0.1, 0.1].map((z) => tube([O[0], O[1] + 0.0, z - 0.7], [mx, 0.95, z - 0.7], 0.012, 4));
      parts.push(
        { name: 'Electric motor', material: 'steel', color: PAINT.green, g: g([boxC(mx, 0.7, 0, 0.95, 0.55, 0.5), cylZ(mx, 0.95, 0, 0.14, 0.8, 14), boxC(mx, 0.3, 0, 1.3, 0.12, 0.9)]), explode: [-1, 0, 0] },
        { name: 'Belts and guard', material: 'steel', color: PAINT.yellow, g: g([...belts, boxC((O[0] + mx) / 2, 1.05, -0.72, Math.abs(O[0] - mx) + 0.3, 0.5, 0.08)]), explode: [-0.7, 0.3, 0] },
      );
    }
    return parts;
  },
  plan(p) {
    const s = JACK_SCALE[p.s('size')] ?? 1;
    return [
      { t: 'poly', closed: true, pts: [[-6.2 * s, -0.95 * s], [0.2 * s, -0.95 * s], [0.2 * s, 0.95 * s], [-6.2 * s, 0.95 * s]], fill: 'var(--bc-p-fill)', stroke: P_INK, sw: 1.2 },
      { t: 'poly', closed: true, pts: [[-2.9 * s, -0.25 * s], [0.0, -0.2 * s], [0.0, 0.2 * s], [-2.9 * s, 0.25 * s]], fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1 },
      circ(0.55 * s, { cx: -4.2 * s, fill: 'var(--bc-p-paper)', stroke: P_INK, sw: 1.1 }),
      { t: 'poly', closed: true, pts: rectPts(0.9 * s, 0.5 * s, -6.1 * s, 0), fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1 },
      circ(0.12, { fill: P_INK, stroke: P_INK, sw: 1 }),
      { t: 'text', p: [-3 * s, 1.6 * s], text: 'PUMPJACK', size: 0.5, fill: P_INK, bold: true },
    ];
  },
});

export const rigComponents: ComponentDef[] = [rig, pipeRack, cabin, generator, pumpjack];
