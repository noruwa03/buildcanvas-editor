/**
 * The well: one component that holds the whole hole below the wellhead. Directional path, casing program with cement,
 * tubing, packers and perforations (or the drill string, its steerable assembly and a kick), drawn in 3D, in the plan, and
 * as a schematic, a vertical section and a survey table in the Well section pane.
 *
 * The well's rotation is the direction it is drilled in (0 is plan north), so the usual rotate handle steers it.
 * Everything here is idealised for planning and teaching.
 */
import * as THREE from 'three';
import type { CalcRow, ComponentDef, Ctx, Entity, Part, ParamDef, PlanShape, SceneSettings, SectionDef, SectionDrawing, SectionTable, Vec2 } from '../core/types';
import { centroid } from '../core/geom';
import { extrudePlan, merge, num, planShape, str } from './util';
import { P_FAINT, P_INK, P_LINE, circ, cyl, getter, inPoly, ln } from './props';
import {
  INFLUX_DENSITY, INFLUX_KINDS, PROFILES, STRATA, annulusSections, casingProgram, drillSizes, fmtBar, fmtDensity, fmtInt, fmtM, fmtMft, fmtVol, formationsOf, inch, mdAtTvd,
  pathStats, resolvePath, samplesBetween, stateAt, surveyOf, wellControl,
  type CasingProgram, type CasingSet, type CasingString, type DrillSizes, type Formation, type InfluxKind, type Path, type PathSpec, type PathStats, type Profile, type Station,
} from './oil-math';
import { ballAt, radialSpike, tubeAlong, widen } from './oil-geom';

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/* ------------------------------------------------------------------------------------------------ parameters */

export const WELL_DEFAULTS = {
  stage: 'completed',
  profile: 'build', td: 2800, kop: 600, bur: 3, hold: 35, dropMd: 1900,
  strings: '4', casingSet: 'standard', shoeCond: 60, shoeSurf: 600, shoeInt: 2000, shoeProd: 2750, toc: 1900, cement: true,
  zones: '1', packerMd: 2560, perfMd: 2600, perfLen: 40, perf2Md: 2690, perf2Len: 30,
  bitMd: 2200, bha: 'motor', kick: 'none', pitGain: 3, mud: 1200, sidpp: 20, sicp: 36, scr: 35, lot: 1700,
};

const m = (key: string, label: string, min: number, max: number, step: number, group: string, extra: Partial<ParamDef> = {}): ParamDef => ({ key, label, min, max, step, unit: 'm', group, ...extra });
const isDrilling = (p: Record<string, unknown>) => p.stage === 'drilling';
const isCompleted = (p: Record<string, unknown>) => p.stage !== 'drilling';
const notVertical = (p: Record<string, unknown>) => p.profile !== 'vertical';

const WELL_PARAMS: ParamDef[] = [
  { key: 'stage', label: 'State', group: 'Well', type: 'select', options: [{ value: 'completed', label: 'Completed (tubing and packers)' }, { value: 'drilling', label: 'Drilling (drill string in the hole)' }], hint: 'Rotate the well to point it: its rotation is the direction it is drilled, from plan north.' },
  { key: 'profile', label: 'Well path', group: 'Path', type: 'select', options: PROFILES },
  m('td', 'Total depth (measured)', 100, 9000, 10, 'Path', { hint: 'Measured along the hole, not straight down.' }),
  m('kop', 'Kick-off point', 0, 9000, 10, 'Path', { when: notVertical, hint: 'Measured depth where the hole starts to curve.' }),
  { key: 'bur', label: 'Build rate', group: 'Path', min: 0.5, max: 12, step: 0.1, unit: '°/30 m', when: notVertical, hint: 'How fast the angle changes. Above about 8°/30 m is hard on the pipe.' },
  { key: 'hold', label: 'Hold angle', group: 'Path', min: 5, max: 85, step: 1, unit: '°', when: (p) => p.profile === 'build' || p.profile === 'sbend', hint: 'Angle from vertical held after the build.' },
  m('dropMd', 'Start dropping at', 100, 9000, 10, 'Path', { when: (p) => p.profile === 'sbend', hint: 'Measured depth where the S-type starts to come back to vertical.' }),

  { key: 'strings', label: 'Casing strings', group: 'Casing', type: 'select', options: [{ value: '2', label: '2 (surface, production)' }, { value: '3', label: '3 (surface, intermediate, production)' }, { value: '4', label: '4 (conductor to production)' }] },
  { key: 'casingSet', label: 'Casing sizes', group: 'Casing', type: 'select', options: [{ value: 'standard', label: 'Standard (20, 13⅜, 9⅝, 7 in)' }, { value: 'slim', label: 'Slim (13⅜, 9⅝, 7, 4½ in)' }] },
  m('shoeCond', 'Conductor shoe', 10, 400, 5, 'Casing', { when: (p) => p.strings === '4', hint: 'Measured depth of the bottom of each string.' }),
  m('shoeSurf', 'Surface casing shoe', 50, 2000, 10, 'Casing'),
  m('shoeInt', 'Intermediate casing shoe', 200, 6000, 10, 'Casing', { when: (p) => p.strings !== '2' }),
  m('shoeProd', 'Production casing shoe', 200, 9000, 10, 'Casing'),
  m('toc', 'Cement top, production casing', 0, 9000, 10, 'Casing', { hint: 'Cannot be higher than 50 m above the shoe before it.' }),
  { key: 'cement', label: 'Show cement', group: 'Casing', type: 'bool' },

  { key: 'zones', label: 'Producing zones', group: 'Completion', type: 'select', options: [{ value: '1', label: 'One zone, one packer' }, { value: '2', label: 'Two zones, two packers' }], when: isCompleted },
  m('packerMd', 'Production packer', 50, 9000, 10, 'Completion', { when: isCompleted, hint: 'Measured depth. It is kept above the perforations.' }),
  m('perfMd', 'Perforations from', 100, 9000, 10, 'Completion', { when: isCompleted, hint: 'Top of the first producing zone.' }),
  m('perfLen', 'Perforated length', 2, 400, 1, 'Completion', { when: isCompleted }),
  m('perf2Md', 'Second zone from', 100, 9000, 10, 'Completion', { when: (p) => isCompleted(p) && p.zones === '2' }),
  m('perf2Len', 'Second zone length', 2, 400, 1, 'Completion', { when: (p) => isCompleted(p) && p.zones === '2' }),

  m('bitMd', 'Bit depth', 20, 9000, 10, 'Drilling', { when: isDrilling, hint: 'How far the hole has been drilled. Casing strings below the bit are not run yet.' }),
  { key: 'bha', label: 'Drilling assembly', group: 'Drilling', type: 'select', options: [{ value: 'motor', label: 'Steerable motor (bent housing, MWD)' }, { value: 'rotary', label: 'Rotary (collars and stabilisers)' }], when: isDrilling },

  { key: 'kick', label: 'Influx (kick)', group: 'Well control', type: 'select', options: INFLUX_KINDS, when: isDrilling, hint: 'Formation fluid that has entered the hole. Set the pressures below to see the kill numbers.' },
  { key: 'pitGain', label: 'Pit gain', group: 'Well control', min: 0.1, max: 40, step: 0.1, unit: 'm³', when: (p) => isDrilling(p) && p.kick !== 'none', hint: 'The volume of the influx.' },
  { key: 'mud', label: 'Mud density', group: 'Well control', min: 800, max: 2400, step: 10, unit: 'kg/m³', when: (p) => isDrilling(p) && p.kick !== 'none', hint: '1,200 kg/m³ is 10.0 ppg.' },
  { key: 'sidpp', label: 'Shut-in drill pipe pressure', group: 'Well control', min: 0, max: 200, step: 0.5, unit: 'bar', when: (p) => isDrilling(p) && p.kick !== 'none' },
  { key: 'sicp', label: 'Shut-in casing pressure', group: 'Well control', min: 0, max: 250, step: 0.5, unit: 'bar', when: (p) => isDrilling(p) && p.kick !== 'none' },
  { key: 'scr', label: 'Slow circulating pressure', group: 'Well control', min: 0, max: 150, step: 0.5, unit: 'bar', when: (p) => isDrilling(p) && p.kick !== 'none', hint: 'Pump pressure at the kill rate.' },
  { key: 'lot', label: 'Leak-off at last shoe', group: 'Well control', min: 1000, max: 2600, step: 10, unit: 'kg/m³', when: (p) => isDrilling(p) && p.kick !== 'none', hint: 'Equivalent mud density the last shoe held in the leak-off test.' },
];

/* ------------------------------------------------------------------------------------------------ resolved well */

export interface Perf {
  top: number;
  bottom: number;
}

export interface Well {
  path: Path;
  st: Station[];
  stats: PathStats;
  drilling: boolean;
  /** Measured depth drilled so far: TD for a completed well, the bit depth while drilling. */
  drilled: number;
  program: CasingProgram;
  /** Strings that are in the hole. While drilling, those with a shoe below the bit are not run yet. */
  run: CasingString[];
  /** Hole below the last casing shoe, mm, and what drills it. */
  sizes: DrillSizes;
  azimuth: number;
  scale: number;
  perfs: Perf[];
  packers: number[];
  /** Tubing strings: where each ends and how far it sits to the side of the hole's axis (as a share of the casing radius). */
  tubing: { end: number; side: number }[];
  bha: 'motor' | 'rotary';
  kick: 'none' | InfluxKind;
  /** Length of the drill collars above the motor or bit, m. */
  collarLen: number;
}

export function resolveWell(e: Entity, settings?: SceneSettings): Well {
  const g = getter(e, WELL_DEFAULTS);
  const spec: PathSpec = { profile: g.s('profile') as Profile, td: g.n('td'), kop: g.n('kop'), bur: g.n('bur'), hold: g.n('hold'), dropMd: g.n('dropMd') };
  const path = resolvePath(spec);
  const st = surveyOf(spec);
  const stats = pathStats(st, path);
  const count = (['2', '3', '4'].includes(g.s('strings')) ? Number(g.s('strings')) : 4) as 2 | 3 | 4;
  const shoes = count === 4 ? [g.n('shoeCond'), g.n('shoeSurf'), g.n('shoeInt'), g.n('shoeProd')] : count === 3 ? [g.n('shoeSurf'), g.n('shoeInt'), g.n('shoeProd')] : [g.n('shoeSurf'), g.n('shoeProd')];
  const program = casingProgram({ count, set: (g.s('casingSet') === 'slim' ? 'slim' : 'standard') as CasingSet, shoes, toc: g.n('toc'), td: path.td });
  const drilling = g.s('stage') === 'drilling';
  const drilled = drilling ? clamp(g.n('bitMd'), 10, path.td) : path.td;
  const run = program.strings.filter((s) => !drilling || s.shoe < drilled - 1);
  const last = run[run.length - 1];
  const sizes = last ? drillSizes(last.od) : { bit: program.strings[0]!.hole, pipe: 139.7, collar: 241.3 };

  // Producing zones and packers sit below the surface strings, above total depth, in order.
  const perfs: Perf[] = [];
  const packers: number[] = [];
  const tubing: Well['tubing'] = [];
  if (!drilling) {
    const aTop = clamp(g.n('perfMd'), 30, path.td - 3);
    const aBot = clamp(aTop + g.n('perfLen'), aTop + 1, path.td);
    perfs.push({ top: aTop, bottom: aBot });
    const dual = g.s('zones') === '2' && aBot + 12 < path.td - 3;
    packers.push(clamp(g.n('packerMd'), 15, aTop - 4));
    if (dual) {
      const bTop = clamp(g.n('perf2Md'), aBot + 10, path.td - 3);
      const bBot = clamp(bTop + g.n('perf2Len'), bTop + 1, path.td);
      perfs.push({ top: bTop, bottom: bBot });
      packers.push((aBot + bTop) / 2);
      tubing.push({ end: Math.min(path.td, bTop + 4), side: -0.5 }, { end: Math.min(path.td, aTop + 4), side: 0.5 });
    } else tubing.push({ end: Math.min(path.td, aTop + 4), side: 0 });
  }
  const kickKind = g.s('kick');
  return {
    path, st, stats, drilling, drilled, program, run, sizes,
    azimuth: ((e.rotation % 360) + 360) % 360,
    scale: clamp(settings?.wellScale ?? 30, 1, 200),
    perfs, packers, tubing,
    bha: g.s('bha') === 'rotary' ? 'rotary' : 'motor',
    kick: kickKind === 'gas' || kickKind === 'oil' || kickKind === 'water' ? kickKind : 'none',
    collarLen: 90,
  };
}

/** The annulus above the bit, and the kill numbers, for a well that is drilling with an influx. */
export function kickOf(e: Entity, w: Well) {
  const g = getter(e, WELL_DEFAULTS);
  if (!w.drilling || w.kick === 'none') return null;
  const last = w.run[w.run.length - 1];
  const lastShoe = last?.shoe ?? 0;
  const sections = annulusSections({ bitMd: w.drilled, lastShoe, casingId: last?.id ?? w.sizes.bit, sizes: w.sizes, collarLen: w.collarLen });
  const tvd = stateAt(w.st, w.drilled).tvd;
  const shoeTvd = last ? stateAt(w.st, last.shoe).tvd : 0;
  const result = wellControl({ mud: g.n('mud'), sidpp: g.n('sidpp'), sicp: g.n('sicp'), pitGain: g.n('pitGain'), scr: g.n('scr'), lot: g.n('lot'), tvd, shoeTvd, sections });
  return { result, tvd, shoeTvd, lastShoe, sections, mud: g.n('mud'), sidpp: g.n('sidpp'), sicp: g.n('sicp'), lot: g.n('lot') };
}

/* ------------------------------------------------------------------------------------------------ 3D */

/** More rings near the surface, where the drawn width changes quickly. */
function stretch(st: Station[], a: number, b: number): Station[] {
  const base = samplesBetween(st, a, b);
  const out: Station[] = [];
  for (let i = 0; i < base.length; i++) {
    const s = base[i]!;
    const p = out[out.length - 1];
    if (p && p.tvd < 130 && s.md - p.md > 12) {
      const n = Math.ceil((s.md - p.md) / 10);
      for (let k = 1; k < n; k++) out.push(stateAt(st, p.md + ((s.md - p.md) * k) / n));
    }
    out.push(s);
  }
  return out;
}

export const INFLUX_COLOR: Record<InfluxKind, string> = { gas: '#ff6b35', oil: '#2f9e44', water: '#339af0' };

export function buildWell(ctx: Ctx) {
  const e = ctx.entity;
  const w = resolveWell(e, ctx.settings);
  const S = w.scale;
  const W = (s: Station) => widen(s.tvd, S);
  const fl = Math.sqrt(S); // lengths of short features grow with the width, so a packer does not look like a coin
  const parts: Part[] = [];
  type Extra = Pick<Part, 'color' | 'opacity' | 'nopick' | 'noEdges' | 'explode'>;
  const add = (name: string, material: Part['material'], geometry: THREE.BufferGeometry | null, extra: Extra = {}) => {
    if (!geometry || (geometry.getAttribute('position')?.count ?? 0) < 3) return;
    parts.push({ name, material, geometry, ...extra });
  };
  const widest = w.program.strings[0]!;
  const R0 = (widest.hole / 2000) * S;
  const side = (k: number): [number, number, number] => [R0 * 1.6 * k, 0, 0];

  // The top of the hole: a cellar in the ground and the conductor standing out of it.
  add('Cellar', 'concrete', cyl(0, -1.4, 0, 1.1, 1.4, 28), { opacity: 0.45, noEdges: true, nopick: true });
  add('Wellhead stub', 'steel', cyl(0, 0, 0, widest.od / 2000, 0.6, 22));

  // Cement behind each string: inside the string above, then in the hole.
  const cement: THREE.BufferGeometry[] = [];
  w.run.forEach((c, i) => {
    const prev = i > 0 ? w.run[i - 1]! : null;
    const prevShoe = prev?.shoe ?? 0;
    if (prev && c.toc < prevShoe) cement.push(tubeAlong(stretch(w.st, c.toc, Math.min(prevShoe, c.shoe)), (s) => (prev.id / 2000) * W(s), { seg: 18 }));
    cement.push(tubeAlong(stretch(w.st, Math.max(c.toc, prevShoe), c.shoe), (s) => (c.hole / 2000) * W(s), { seg: 18 }));
  });
  if (getter(e, WELL_DEFAULTS).b('cement')) add('Cement', 'concrete', merge(cement), { color: '#a8a59c', opacity: 0.32, noEdges: true, explode: side(-1) });

  // Casing strings, nested, and a heavier ring at each shoe.
  w.run.forEach((c, i) => add(c.name, 'steel', tubeAlong(stretch(w.st, 0, c.shoe), (s) => (c.od / 2000) * W(s), { seg: 18 }), { opacity: 0.3, noEdges: true, explode: side(i + 1) }));
  add('Casing shoes', 'darksteel', merge(w.run.map((c) => tubeAlong(samplesBetween(w.st, Math.max(0, c.shoe - 1.2 * fl), c.shoe), (s) => (c.od / 2000) * 1.12 * W(s), { seg: 18, caps: 'bottom' }))));

  // Open hole below the last shoe.
  const lastShoe = w.run[w.run.length - 1]?.shoe ?? 0;
  if (w.drilled > lastShoe + 0.5) add('Open hole', 'soil', tubeAlong(stretch(w.st, lastShoe, w.drilled), (s) => (w.sizes.bit / 2000) * W(s), { seg: 18 }), { opacity: 0.38, noEdges: true, nopick: true });

  const prodId = (w.run[w.run.length - 1] ?? widest).id;
  const rId = (s: Station) => (prodId / 2000) * W(s);

  if (!w.drilling) {
    // Tubing, the packers that seal the annulus round it, and the perforations.
    const tOd = w.program.tubing;
    add('Tubing', 'steel', merge(w.tubing.map((t) => tubeAlong(stretch(w.st, 0, t.end), (s) => (tOd / 2000) * W(s), { seg: 12, dx: t.side * (prodId / 2000 - tOd / 2000) * 0.9 * W(stateAt(w.st, 1500)), caps: 'bottom' }))), { explode: side(-2) });
    // dx above is fixed at the deep scale; near the surface the strings sit closer together, which reads as a wellhead.
    const pk: THREE.BufferGeometry[] = [];
    const slips: THREE.BufferGeometry[] = [];
    for (const md of w.packers) {
      const L = 2.2 * fl;
      pk.push(tubeAlong(samplesBetween(w.st, md - L / 2, md + L / 2), (s) => rId(s) * 0.97, { seg: 18, caps: 'both' }));
      slips.push(tubeAlong(samplesBetween(w.st, md - L * 0.9, md - L / 2), (s) => rId(s) * 0.99, { seg: 18 }), tubeAlong(samplesBetween(w.st, md + L / 2, md + L * 0.9), (s) => rId(s) * 0.99, { seg: 18 }));
    }
    add('Packer elements', 'rubber', merge(pk), { explode: side(0.5) });
    add('Packer slips', 'darksteel', merge(slips));
    const spikes: THREE.BufferGeometry[] = [];
    for (const z of w.perfs) {
      const n = clamp(Math.round((z.bottom - z.top) / 2.5), 3, 22);
      for (let i = 0; i < n; i++) {
        const s = stateAt(w.st, z.top + ((z.bottom - z.top) * (i + 0.5)) / n);
        const k = W(s);
        for (const a of [0, 90, 180, 270]) spikes.push(radialSpike(s, a + (i % 2) * 45, (prodId / 2000) * 0.98 * k, (w.run[w.run.length - 1]?.hole ?? prodId * 1.3) / 2000 * 1.45 * k, (prodId / 2000) * 0.07 * k));
      }
    }
    add('Perforations', 'brass', merge(spikes), { color: '#ff9f1c' });
  } else {
    // The drill string: pipe, collars, and below them the motor, its tools and the bit.
    const D = w.sizes;
    const bitLen = 0.6 * fl;
    const motorLen = w.bha === 'motor' ? 9 : 0;
    const mwdLen = w.bha === 'motor' ? 3 : 0;
    const bitTop = Math.max(0, w.drilled - bitLen);
    const motorTop = Math.max(0, bitTop - motorLen);
    const mwdTop = Math.max(0, motorTop - mwdLen);
    const collarTop = Math.max(0, mwdTop - w.collarLen);
    const hole = (s: Station) => (D.bit / 2000) * W(s);
    add('Drill pipe', 'steel', tubeAlong(stretch(w.st, 0, collarTop), (s) => (D.pipe / 2000) * W(s), { seg: 12 }), { explode: side(-2) });
    add('Drill collars', 'darksteel', tubeAlong(stretch(w.st, collarTop, mwdTop), (s) => (D.collar / 2000) * W(s), { seg: 14 }));
    if (w.bha === 'motor') {
      add('MWD tool', 'plastic', tubeAlong(samplesBetween(w.st, mwdTop, motorTop), (s) => (D.collar / 2000) * 0.92 * W(s), { seg: 14 }), { color: '#f2b705' });
      add('Mud motor', 'plastic', tubeAlong(samplesBetween(w.st, motorTop, bitTop), (s) => (D.collar / 2000) * 0.95 * W(s), { seg: 14 }), { color: '#e8590c' });
      const bend = stateAt(w.st, motorTop + motorLen * 0.65);
      add('Bent housing', 'brass', tubeAlong(samplesBetween(w.st, bend.md - 0.7 * fl, bend.md + 0.7 * fl), (s) => (D.collar / 2000) * 1.18 * W(s), { seg: 14 }));
    }
    const stabs = [stateAt(w.st, Math.max(0, bitTop - (w.bha === 'motor' ? 0.3 * motorLen : 2 * fl))), stateAt(w.st, Math.max(0, collarTop + w.collarLen * 0.55))];
    add('Stabilisers', 'brass', merge(stabs.map((s) => tubeAlong(samplesBetween(w.st, s.md - 0.6 * fl, s.md + 0.6 * fl), (q) => hole(q) * 0.96, { seg: 14 }))));
    add('Bit', 'chrome', tubeAlong(samplesBetween(w.st, bitTop, w.drilled), (s) => hole(s) * (0.75 + 0.25 * clamp((s.md - bitTop) / Math.max(1e-6, w.drilled - bitTop), 0, 1)), { seg: 16, caps: 'bottom' }));
    const kick = kickOf(e, w);
    if (kick && w.kick !== 'none') {
      const top = Math.max(0, bitTop - kick.result.height);
      add(`Influx (${w.kick})`, 'water', tubeAlong(stretch(w.st, top, bitTop), (s) => hole(s) * 0.985, { seg: 16 }), { color: INFLUX_COLOR[w.kick], opacity: 0.62, noEdges: true });
    }
  }
  // A marker at the bottom of a completed hole.
  if (!w.drilling) add('Bottom of hole', 'light', ballAt(stateAt(w.st, w.path.td), Math.max(0.6, (w.sizes.bit / 2000) * W(stateAt(w.st, w.path.td)) * 1.1)), { color: '#ffb703', noEdges: true });
  return { parts };
}

/* ------------------------------------------------------------------------------------------------ plan */

const compass = (az: number) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(az / 45) % 8]!;

export function planWell(ctx: Ctx): PlanShape[] {
  const e = ctx.entity;
  const w = resolveWell(e, ctx.settings);
  const dep = w.stats.departure;
  const shapes: PlanShape[] = [
    circ(1.1, { fill: 'var(--bc-p-paper)', stroke: P_INK, sw: 1.4 }),
    circ(0.45, { fill: P_INK, stroke: P_INK, sw: 1 }),
    ln([-1.1, 0], [1.1, 0], { stroke: P_INK, sw: 1 }),
    ln([0, -1.1], [0, 1.1], { stroke: P_INK, sw: 1 }),
  ];
  if (dep > 2) {
    // Straight ahead is plan north before the entity is turned; the far shapes do not count when the plan is framed.
    shapes.push(
      { t: 'line', a: [0, -1.1], b: [0, -dep], stroke: P_LINE, sw: 1.4, dash: '10 6', far: true },
      { t: 'poly', closed: true, pts: [[0, -dep], [-1.4, -dep + 3.6], [1.4, -dep + 3.6]], fill: P_LINE, stroke: P_LINE, sw: 1, far: true },
    );
  }
  const name = e.name ?? 'Well';
  shapes.push({ t: 'text', p: [0, 2.2], text: name, size: 0.8, fill: P_INK, bold: true }, { t: 'text', p: [0, 3.2], text: dep > 2 ? `${fmtInt(dep)} m to ${compass(w.azimuth)}` : `${fmtInt(w.stats.td)} m`, size: 0.6 });
  return shapes;
}

/* ------------------------------------------------------------------------------------------------ results */

function calcWell(e: Entity, ctx: Ctx): CalcRow[] {
  const w = resolveWell(e, ctx.settings);
  const s = w.stats;
  const rows: CalcRow[] = [
    { label: 'Total depth (MD)', value: fmtMft(s.td) },
    { label: 'Vertical depth (TVD)', value: fmtMft(s.tvd) },
  ];
  if (s.departure > 0.5) {
    rows.push({ label: 'Departure', value: fmtMft(s.departure), note: `Horizontal distance from the wellhead to the bottom, towards ${w.azimuth.toFixed(0)}° (${compass(w.azimuth)}).` });
    rows.push({ label: 'Maximum angle', value: `${s.maxInc.toFixed(1)}° at ${fmtM(s.maxIncMd)}` });
    rows.push({ label: 'Maximum dogleg', value: `${s.maxDls.toFixed(2)}°/30 m`, ...(s.maxDls > 12 ? { tone: 'danger' as const, note: 'Very sharp. Casing and tools may not pass.' } : s.maxDls > 6 ? { tone: 'warn' as const, note: 'Sharp. Check that the casing and tools can pass.' } : {}) });
  }
  if (s.lateral > 1) rows.push({ label: 'Horizontal section', value: fmtM(s.lateral) });
  for (const c of w.run) rows.push({ label: c.name, value: `${inch(c.od)} to ${fmtM(c.shoe)}`, note: `Cement from ${fmtM(c.toc)}. Hole ${inch(c.hole)}.` });
  if (!w.drilling) {
    rows.push({ label: 'Tubing', value: `${inch(w.program.tubing)}${w.tubing.length > 1 ? ', two strings' : ''}`, note: `Ends at ${w.tubing.map((t) => fmtM(t.end)).join(' and ')}.` });
    rows.push({ label: w.packers.length > 1 ? 'Packers' : 'Packer', value: w.packers.map((p) => fmtM(p)).join(' and ') });
    rows.push({ label: 'Perforations', value: w.perfs.map((z) => `${fmtInt(z.top)} to ${fmtInt(z.bottom)} m`).join(', ') });
  } else {
    rows.push({ label: 'Bit depth', value: fmtMft(w.drilled), note: `${inch(w.sizes.bit)} hole, ${w.bha === 'motor' ? 'steerable motor' : 'rotary assembly'}.` });
    const k = kickOf(e, w);
    if (k) {
      const r = k.result;
      rows.push({ label: 'Mud pressure at the bit', value: fmtBar(r.hydrostatic) });
      rows.push({ label: 'Formation pressure', value: fmtBar(r.formation), note: 'Mud pressure plus the shut-in drill pipe pressure.' });
      rows.push({ label: 'Kill mud density', value: fmtDensity(r.killMud), note: `${(r.killMud - k.mud).toFixed(0)} kg/m³ heavier than the mud in the hole.`, ...(r.killMud > k.lot ? { tone: 'danger' as const } : {}) });
      rows.push({ label: 'Initial circulating pressure', value: fmtBar(r.icp), note: 'Shut-in drill pipe pressure plus the slow circulating pressure.' });
      rows.push({ label: 'Final circulating pressure', value: fmtBar(r.fcp) });
      rows.push({ label: 'Influx length', value: fmtM(r.height), note: `${fmtVol(num(e.params.pitGain, 3))} filling the annulus from the bottom up.` });
      if (r.influxDensity !== null && r.influxKind) rows.push({ label: 'Influx density (worked out)', value: fmtDensity(r.influxDensity), note: `Looks like ${r.influxKind}${r.influxKind !== w.kick ? `, not ${w.kick} as set` : ''}. Gas is lighter than 577 kg/m³, oil up to 923.`, tone: r.influxKind === 'gas' ? 'warn' : 'ok' });
      else rows.push({ label: 'Influx density (worked out)', value: 'Cannot be worked out', note: 'Needs a casing pressure above the drill pipe pressure and a pit gain.' });
      rows.push({ label: 'Max. annular pressure (MAASP)', value: fmtBar(r.maasp), note: 'Shut-in casing pressure above this would break the formation at the last shoe.', ...(k.sicp > r.maasp ? { tone: 'danger' as const } : {}) });
    }
  }
  rows.push({ label: 'Drawn width', value: `${w.scale}× true size`, note: 'Wells are drawn wider than real below 100 m. Change it in the scene settings.' });
  return rows;
}

/* ------------------------------------------------------------------------------------------------ section drawings */

const tint = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255} / ${a})`;
};
const FLUID = { gas: '#e8734a', oil: '#4aa35a', water: '#4b97dc' } as const;

const nice = (span: number, target = 6): number => {
  const raw = span / target;
  const p = 10 ** Math.floor(Math.log10(Math.max(raw, 1e-9)));
  const f = raw / p;
  return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p;
};

/** Push labels apart so that none overlap, keeping their order. */
function spread(ys: number[], gap: number): number[] {
  const order = ys.map((_, i) => i).sort((a, b) => ys[a]! - ys[b]!);
  const out = [...ys];
  let prev = -Infinity;
  for (const i of order) {
    out[i] = Math.max(ys[i]!, prev + gap);
    prev = out[i]!;
  }
  return out;
}

/** Strata layers that cover the wellhead, from the first rock-layers block that contains it. */
function formationsAt(ctx: Ctx, depth: number): Formation[] {
  const e = ctx.entity;
  const hit = (ctx.list?.() ?? []).find((o) => o.type === 'oil.strata' && !o.hidden && o.points && o.points.length >= 3 && inPoly([e.x, e.y], o.points));
  if (!hit) return [];
  return formationsOf(str(hit.params.preset, 'clastic'), Math.max(depth, 100));
}

function schematic(ctx: Ctx): SectionDrawing {
  const e = ctx.entity;
  const w = resolveWell(e, ctx.settings);
  const H = Math.max(w.path.td, 200);
  const T = H / 50;
  const W0 = 0.2 * H;
  const maxOd = w.program.strings[0]!.od;
  const hw = (od: number) => 0.5 * W0 * (od / maxOd);
  const shapes: PlanShape[] = [];
  const txt = (x: number, y: number, text: string, o: { size?: number; anchor?: 'start' | 'middle' | 'end'; fill?: string; bold?: boolean } = {}) => shapes.push({ t: 'text', p: [x, y], text, size: o.size ?? T, anchor: o.anchor ?? 'middle', ...(o.fill ? { fill: o.fill } : {}), ...(o.bold ? { bold: true } : {}) });
  const rect = (x0: number, y0: number, x1: number, y1: number, o: { fill?: string; stroke?: string; sw?: number; dash?: string } = {}) =>
    shapes.push({ t: 'poly', closed: true, pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], fill: o.fill ?? 'none', stroke: o.stroke ?? P_INK, sw: o.sw ?? 1, ...(o.dash ? { dash: o.dash } : {}) });
  const xRuler = -0.36 * H;
  const xStrip0 = -0.33 * H;
  const xStrip1 = -0.2 * H;
  const xLabel = 0.2 * H;

  // Depth ruler, in measured depth.
  const step = nice(H, 7);
  for (let d = 0; d <= H + 1e-6; d += step) {
    shapes.push(ln([xRuler, d], [xRuler + 0.02 * H, d], { stroke: P_LINE, sw: 1 }));
    txt(xRuler - 0.01 * H, d, fmtInt(d), { anchor: 'end', size: T * 0.85, fill: 'var(--bc-ink-3)' });
  }
  shapes.push(ln([xRuler, 0], [xRuler, H], { stroke: P_LINE, sw: 1 }));
  txt(xRuler, -0.045 * H, 'MD, m', { size: T * 0.85, anchor: 'middle', fill: 'var(--bc-ink-3)' });

  // Rock layers beside the ruler, from the strata block under the well if there is one.
  const forms = formationsAt(ctx, w.stats.tvd * 1.1);
  for (const f of forms) {
    const top = mdAtTvd(w.st, f.top);
    const bot = mdAtTvd(w.st, f.bottom) ?? w.path.td;
    if (top === null || top >= H) continue;
    const y1 = Math.min(bot, H);
    rect(xStrip0, top, xStrip1, y1, { fill: tint(f.color, 0.7), stroke: P_FAINT, sw: 0.6 });
    if (y1 - top > 1.4 * T) txt(xStrip0 + 0.006 * H, (top + y1) / 2, f.name, { size: T * 0.62, anchor: 'start', fill: P_INK });
  }

  // Cement and casing, the largest first so the smaller strings sit inside.
  w.run.forEach((c, i) => {
    const prev = i > 0 ? w.run[i - 1]! : null;
    const outer = Math.min(hw(c.od) * 1.14, prev ? hw(prev.od) * 0.9 : Infinity);
    const inner = hw(c.od);
    const y0 = c.toc;
    for (const sd of [-1, 1]) rect(sd < 0 ? -outer : inner, y0, sd < 0 ? -inner : outer, c.shoe, { fill: 'rgb(160 156 146 / 0.55)', stroke: 'none', sw: 0 });
    rect(-inner, 0, inner, c.shoe, { fill: i % 2 ? 'var(--bc-p-paper)' : 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1.2 });
    // a heavier foot at the shoe
    shapes.push({ t: 'poly', closed: true, pts: [[-inner - 0.008 * H, c.shoe - 0.9 * T], [-inner, c.shoe], [inner, c.shoe], [inner + 0.008 * H, c.shoe - 0.9 * T], [inner, c.shoe - 0.9 * T], [-inner, c.shoe - 0.9 * T]], fill: P_INK, stroke: P_INK, sw: 1 });
  });
  // Re-draw the inner strings' interiors on top so the nesting reads clearly.
  w.run.forEach((c, i) => {
    if (i === 0) return;
    rect(-hw(c.od), 0, hw(c.od), c.shoe, { fill: i % 2 ? 'var(--bc-p-paper)' : 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1.2 });
  });
  const lastRun = w.run[w.run.length - 1];
  const lastShoe = lastRun?.shoe ?? 0;
  const hOpen = hw(w.sizes.bit);
  if (w.drilled > lastShoe + 1) rect(-hOpen, lastShoe, hOpen, w.drilled, { fill: 'rgb(150 120 90 / 0.18)', stroke: P_INK, sw: 1, dash: '6 4' });
  const prodHw = lastRun ? hw(lastRun.od) : hOpen;

  // Each label has a name and, under it, the depth or size: two short lines keep the column narrow.
  const labels: { y: number; ex: number; text: string; sub?: string; color?: string }[] = [];
  const point = (y: number, ex: number, text: string, sub?: string, color?: string) => labels.push({ y, ex, text, ...(sub ? { sub } : {}), ...(color ? { color } : {}) });
  w.run.forEach((c) => point(c.shoe, hw(c.od), `${c.name} ${inch(c.od)}`, `shoe ${fmtInt(c.shoe)} m`));

  if (!w.drilling) {
    const tw = hw(w.program.tubing);
    // packer fluid above the first packer, between the tubing and the casing
    const p1 = w.packers[0]!;
    w.tubing.forEach((t) => {
      const cx = t.side * prodHw * 0.55;
      rect(cx - tw, 0, cx + tw, t.end, { fill: 'var(--bc-p-fill)', stroke: P_INK, sw: 1.1 });
    });
    for (const sd of [-1, 1]) rect(sd < 0 ? -prodHw : prodHw * 0.12, 0, sd < 0 ? -prodHw * 0.12 : prodHw, p1 - 1.5 * T, { fill: tint('#7fb7e6', 0.22), stroke: 'none', sw: 0 });
    w.packers.forEach((p, i) => {
      for (const sd of [-1, 1]) rect(sd < 0 ? -prodHw : prodHw * 0.1, p - T * 0.8, sd < 0 ? -prodHw * 0.1 : prodHw, p + T * 0.8, { fill: P_INK, stroke: P_INK, sw: 1 });
      point(p, prodHw, w.packers.length > 1 ? `Packer ${i + 1}` : 'Production packer', `${fmtInt(p)} m`);
    });
    w.perfs.forEach((z, i) => {
      const n = clamp(Math.round((z.bottom - z.top) / (T * 0.9)), 2, 40);
      for (let k = 0; k < n; k++) {
        const y = z.top + ((z.bottom - z.top) * (k + 0.5)) / n;
        for (const sd of [-1, 1]) shapes.push(ln([sd * (prodHw - 0.012 * H), y], [sd * (prodHw + 0.028 * H), y], { stroke: '#ff9f1c', sw: 1.6 }));
      }
      point((z.top + z.bottom) / 2, prodHw + 0.028 * H, `Perforations${w.perfs.length > 1 ? ` ${i + 1}` : ''}`, `${fmtInt(z.top)} to ${fmtInt(z.bottom)} m`, '#ff9f1c');
    });
    point(w.tubing[0]!.end, tw + Math.abs(w.tubing[0]!.side) * prodHw * 0.55, `Tubing ${inch(w.program.tubing)}`, `to ${fmtInt(w.tubing[0]!.end)} m`);
  } else {
    const D = w.sizes;
    const pw = hw(D.pipe);
    const cw = hw(D.collar);
    const bitLen = 0.6;
    const mot = w.bha === 'motor';
    const bitTop = w.drilled - Math.max(bitLen, 0.8 * T);
    const bhaTop = Math.max(0, bitTop - (mot ? 12 : 0) - w.collarLen);
    rect(-pw, 0, pw, bhaTop, { fill: 'var(--bc-p-fill)', stroke: P_INK, sw: 1.1 });
    rect(-cw, bhaTop, cw, bitTop, { fill: 'var(--bc-p-fill)', stroke: P_INK, sw: 1.4 });
    if (mot) {
      rect(-cw, bitTop - 9, cw, bitTop, { fill: '#e8590c', stroke: P_INK, sw: 1.2 });
      rect(-cw, bitTop - 12, cw, bitTop - 9, { fill: '#f2b705', stroke: P_INK, sw: 1 });
    }
    shapes.push({ t: 'poly', closed: true, pts: [[-cw, bitTop], [cw, bitTop], [hOpen * 0.85, w.drilled], [-hOpen * 0.85, w.drilled]], fill: P_INK, stroke: P_INK, sw: 1 });
    point(w.drilled, hOpen, `Bit ${inch(D.bit)}`, `${fmtInt(w.drilled)} m`);
    point(bitTop - (mot ? 6 : 30), cw, mot ? 'Motor and MWD' : 'Drill collars');
    point(bhaTop / 2, pw, `Drill pipe ${inch(D.pipe)}`);
    const k = kickOf(e, w);
    if (k && w.kick !== 'none') {
      const top = Math.max(0, bitTop - k.result.height);
      const col = tint(FLUID[w.kick === 'gas' ? 'gas' : w.kick === 'oil' ? 'oil' : 'water'], 0.7);
      for (const sd of [-1, 1]) rect(sd < 0 ? -hOpen : cw, top, sd < 0 ? -cw : hOpen, bitTop, { fill: col, stroke: 'none', sw: 0 });
      point((top + bitTop) / 2, hOpen, `Influx (${w.kick})`, `${fmtInt(k.result.height)} m long`, FLUID[w.kick === 'gas' ? 'gas' : w.kick === 'oil' ? 'oil' : 'water']);
    }
  }
  // TD
  shapes.push(ln([-0.15 * H, w.drilled], [0.15 * H, w.drilled], { stroke: P_INK, sw: 1.2, dash: '8 5' }));
  if (!w.drilling) point(w.path.td, 0.15 * H, 'Total depth', `${fmtInt(w.path.td)} m`);
  // Ground
  shapes.push(ln([-0.17 * H, 0], [0.17 * H, 0], { stroke: P_INK, sw: 2.4 }), { t: 'text', p: [0.17 * H, -0.025 * H], text: 'Ground level', size: T * 0.8, anchor: 'end', fill: 'var(--bc-ink-3)' });

  // Labels in a column on the right, with a leader to each point.
  const ys = spread(labels.map((l) => l.y), 2.5 * T);
  labels.forEach((l, i) => {
    const y = ys[i]!;
    shapes.push({ t: 'poly', pts: [[l.ex, l.y], [xLabel - 0.04 * H, l.y], [xLabel - 0.015 * H, y], [xLabel, y]], stroke: l.color ?? P_LINE, sw: 0.9 });
    if (l.sub) {
      txt(xLabel + 0.008 * H, y - 0.55 * T, l.text, { anchor: 'start', size: T * 0.95, fill: P_INK });
      txt(xLabel + 0.008 * H, y + 0.72 * T, l.sub, { anchor: 'start', size: T * 0.82, fill: 'var(--bc-ink-3)' });
    } else txt(xLabel + 0.008 * H, y, l.text, { anchor: 'start', size: T * 0.95, fill: P_INK });
  });
  txt(0, -0.075 * H, `${e.name ?? 'Well'}: wellbore schematic`, { size: T * 1.15, bold: true, fill: P_INK });
  return { shapes, bounds: [-0.44 * H, -0.1 * H, 0.52 * H, Math.max(...ys, H) + 0.06 * H], note: 'Measured depth, straightened out. Widths are not to scale.' };
}

function trajectory(ctx: Ctx): SectionDrawing {
  const e = ctx.entity;
  const w = resolveWell(e, ctx.settings);
  const dep = Math.max(w.stats.departure, 0);
  const tvd = Math.max(w.stats.tvd, 100);
  const span = Math.max(tvd * 1.12, dep * 1.2, 300);
  const T = span / 44;
  const x0 = -0.2 * span;
  const xCol = Math.max(dep * 1.04, 0.12 * span) + 0.1 * span;
  const x1 = xCol + 0.5 * span;
  const shapes: PlanShape[] = [];
  const txt = (x: number, y: number, text: string, o: { size?: number; anchor?: 'start' | 'middle' | 'end'; fill?: string; bold?: boolean } = {}) => shapes.push({ t: 'text', p: [x, y], text, size: o.size ?? T, anchor: o.anchor ?? 'middle', ...(o.fill ? { fill: o.fill } : {}), ...(o.bold ? { bold: true } : {}) });
  const yMax = span;

  // Rock layers across the whole width.
  const forms = formationsAt(ctx, yMax);
  for (const f of forms) {
    shapes.push({ t: 'poly', closed: true, pts: [[x0, f.top], [x1, f.top], [x1, Math.min(f.bottom, yMax)], [x0, Math.min(f.bottom, yMax)]], fill: tint(f.color, 0.5), stroke: P_FAINT, sw: 0.6 });
    if (Math.min(f.bottom, yMax) - f.top > 1.6 * T) txt(x0 + 0.006 * span, (f.top + Math.min(f.bottom, yMax)) / 2, f.name, { size: T * 0.7, anchor: 'start', fill: P_INK });
  }
  // TVD grid and ruler
  const sy = nice(yMax, 8);
  for (let d = 0; d <= yMax + 1e-6; d += sy) {
    shapes.push(ln([x0, d], [x1, d], { stroke: P_FAINT, sw: 0.7, dash: '4 6' }));
    txt(x0 - 0.01 * span, d, fmtInt(d), { anchor: 'end', size: T * 0.85, fill: 'var(--bc-ink-3)' });
  }
  const sx = nice(Math.max(dep, 0.4 * span), 6);
  for (let d = 0; d <= x1; d += sx) {
    shapes.push(ln([d, 0], [d, -0.012 * span], { stroke: P_LINE, sw: 1 }));
    txt(d, -0.03 * span, fmtInt(d), { size: T * 0.85, fill: 'var(--bc-ink-3)' });
  }
  txt(x0 - 0.01 * span, -0.05 * span, 'TVD, m', { size: T * 0.85, anchor: 'end', fill: 'var(--bc-ink-3)' });
  txt(x1, -0.055 * span, 'Departure, m', { size: T * 0.85, anchor: 'end', fill: 'var(--bc-ink-3)' });
  shapes.push(ln([x0, 0], [x1, 0], { stroke: P_INK, sw: 2.2 }));

  // The path. While drilling, the part below the bit is only planned.
  const drilledSt = samplesBetween(w.st, 0, w.drilled);
  const planned = w.drilling ? samplesBetween(w.st, w.drilled, w.path.td) : [];
  shapes.push({ t: 'poly', pts: drilledSt.map((s): Vec2 => [s.dep, s.tvd]), stroke: P_INK, sw: 3 });
  if (planned.length) shapes.push({ t: 'poly', pts: planned.map((s): Vec2 => [s.dep, s.tvd]), stroke: P_LINE, sw: 2, dash: '8 6' });
  w.perfs.forEach((z) => shapes.push({ t: 'poly', pts: samplesBetween(w.st, z.top, z.bottom).map((s): Vec2 => [s.dep, s.tvd]), stroke: '#ff9f1c', sw: 6 }));

  const labels: { x: number; y: number; text: string }[] = [];
  const mark = (md: number, text: string, kind: 'dot' | 'tick' | 'diamond' = 'dot') => {
    const s = stateAt(w.st, md);
    const th = (s.inc * Math.PI) / 180;
    if (kind === 'dot') shapes.push({ t: 'circle', c: [s.dep, s.tvd], r: T * 0.42, fill: 'var(--bc-p-paper)', stroke: P_INK, sw: 1.6 });
    else if (kind === 'tick') {
      const nx = Math.cos(th);
      const ny = -Math.sin(th);
      shapes.push(ln([s.dep - nx * T * 0.9, s.tvd - ny * T * 0.9], [s.dep + nx * T * 0.9, s.tvd + ny * T * 0.9], { stroke: P_INK, sw: 2 }));
    } else shapes.push({ t: 'poly', closed: true, pts: [[s.dep, s.tvd - T * 0.7], [s.dep + T * 0.7, s.tvd], [s.dep, s.tvd + T * 0.7], [s.dep - T * 0.7, s.tvd]], fill: P_INK, stroke: P_INK, sw: 1 });
    labels.push({ x: s.dep, y: s.tvd, text });
  };
  if (w.path.profile !== 'vertical' && w.path.kop < w.path.td) mark(w.path.kop, `KOP ${fmtInt(w.path.kop)} m MD`);
  if (w.path.profile !== 'vertical' && w.path.buildEnd < w.path.td && w.path.profile !== 'sbend') mark(w.path.buildEnd, `End of build, ${w.path.hold.toFixed(0)}°`);
  if (w.path.profile === 'sbend' && w.path.dropStart < w.path.td) mark(w.path.dropStart, 'Start of drop');
  w.run.forEach((c) => mark(c.shoe, `${inch(c.od)} shoe ${fmtInt(c.shoe)} m MD`, 'tick'));
  w.packers.forEach((p, i) => mark(p, `${w.packers.length > 1 ? `Packer ${i + 1}` : 'Packer'} ${fmtInt(p)} m MD`, 'diamond'));
  w.perfs.forEach((z, i) => {
    const s = stateAt(w.st, (z.top + z.bottom) / 2);
    labels.push({ x: s.dep, y: s.tvd, text: `Perforations${w.perfs.length > 1 ? ` ${i + 1}` : ''} ${fmtInt(z.top)} to ${fmtInt(z.bottom)} m MD` });
  });
  const end = stateAt(w.st, w.drilled);
  shapes.push({ t: 'circle', c: [end.dep, end.tvd], r: T * 0.6, fill: P_INK, stroke: P_INK, sw: 1 });
  labels.push({ x: end.dep, y: end.tvd, text: w.drilling ? `Bit ${fmtInt(w.drilled)} m MD, ${fmtInt(end.tvd)} m TVD` : `TD ${fmtInt(w.path.td)} m MD, ${fmtInt(end.tvd)} m TVD` });

  const ys = spread(labels.map((l) => l.y), 1.7 * T);
  labels.forEach((l, i) => {
    const y = ys[i]!;
    shapes.push({ t: 'poly', pts: [[l.x + T * 0.9, l.y], [xCol - 0.03 * span, l.y], [xCol - 0.01 * span, y], [xCol, y]], stroke: P_LINE, sw: 0.8 });
    txt(xCol + 0.006 * span, y, l.text, { anchor: 'start', size: T * 0.95, fill: P_INK });
  });
  txt((x0 + x1) / 2, -0.085 * span, `${e.name ?? 'Well'}: vertical section towards ${w.azimuth.toFixed(0)}° (${compass(w.azimuth)})`, { size: T * 1.15, bold: true, fill: P_INK });
  return { shapes, bounds: [x0 - 0.06 * span, -0.11 * span, x1 + 0.02 * span, Math.max(yMax, ...ys) + 0.04 * span], note: 'True vertical depth against horizontal departure, to the same scale.' };
}

function surveyTable(ctx: Ctx): SectionTable {
  const w = resolveWell(ctx.entity, ctx.settings);
  const az = w.azimuth;
  const rad = (d: number) => (d * Math.PI) / 180;
  let list = w.st.filter((s) => s.md <= w.drilled + 1e-6);
  if (list.length > 160) {
    const k = Math.ceil(list.length / 160);
    list = list.filter((s, i) => i % k === 0 || i === list.length - 1 || s.md === w.path.kop || s.md === w.path.buildEnd);
  }
  const f1 = (v: number) => v.toFixed(1);
  return {
    columns: ['MD m', 'Inc °', 'Azi °', 'TVD m', 'N/S m', 'E/W m', 'VS m', 'DLS °/30 m'],
    rows: list.map((s) => [f1(s.md), f1(s.inc), s.inc < 0.01 ? '0.0' : f1(az), f1(s.tvd), f1(s.dep * Math.cos(rad(az))), f1(s.dep * Math.sin(rad(az))), f1(s.dep), s.dls.toFixed(2)]),
    note: 'Minimum curvature. N/S is positive north, E/W positive east, VS is the vertical section along the well direction.',
  };
}

const SECTIONS: SectionDef[] = [
  {
    id: 'schematic', label: 'Schematic', icon: 'cylinder', draw: schematic,
    readout: ([, y], ctx) => {
      const w = resolveWell(ctx.entity, ctx.settings);
      return y >= 0 && y <= w.path.td ? `Depth ${fmtMft(y)} measured` : null;
    },
  },
  {
    id: 'trajectory', label: 'Well path', icon: 'spline', draw: trajectory,
    readout: ([x, y], ctx) => {
      const w = resolveWell(ctx.entity, ctx.settings);
      if (y < 0 || y > w.stats.tvd * 1.2) return null;
      const md = mdAtTvd(w.st, y);
      return `${fmtInt(Math.max(0, x))} m out, ${fmtInt(y)} m down${md !== null ? `, ${fmtInt(md)} m measured` : ''}`;
    },
  },
  { id: 'survey', label: 'Survey table', icon: 'table', table: surveyTable },
];

/* ------------------------------------------------------------------------------------------------ components */

export const well: ComponentDef = {
  type: 'oil.well',
  label: 'Well (wellbore)',
  pack: 'oil',
  category: 'Well',
  kind: 'point',
  zone: 'subsurface',
  layer: 2,
  icon: 'lucide:drill',
  tags: ['wellbore', 'borehole', 'directional', 'drilling', 'casing', 'tubing', 'packer', 'perforation', 'kick', 'well control', 'completion', 'horizontal well', 'deviated'],
  zLabel: 'Ground level',
  defaults: { ...WELL_DEFAULTS },
  params: WELL_PARAMS,
  summary: (e) => {
    const g = getter(e, WELL_DEFAULTS);
    return `${g.s('profile')} well, ${fmtInt(g.n('td'))} m MD, ${g.s('stage')}`;
  },
  calc: calcWell,
  sections: SECTIONS,
  build: buildWell,
  plan: planWell,
};

/** Layers of rock in a block under the site. Wells that pass through it draw them beside their schematic and section. */
export const strata: ComponentDef = {
  type: 'oil.strata',
  label: 'Rock layers (strata)',
  pack: 'oil',
  category: 'Well',
  kind: 'polygon',
  zone: 'subsurface',
  layer: 0,
  dropSize: [320, 240],
  icon: 'lucide:layers',
  tags: ['geology', 'formations', 'reservoir', 'sand', 'shale', 'rock', 'subsurface', 'oil sand', 'gas', 'water'],
  defaults: { preset: 'clastic', depth: 3000, opacity: 0.2 },
  params: [
    { key: 'preset', label: 'Rock column', type: 'select', options: Object.entries(STRATA).map(([value, s]) => ({ value, label: s.label })), hint: 'Reservoirs are coloured by fluid: green oil, red gas, blue water.' },
    { key: 'depth', label: 'Depth shown', min: 200, max: 9000, step: 50, unit: 'm', hint: 'True vertical depth.' },
    { key: 'opacity', label: 'Opacity', min: 0.05, max: 0.6, step: 0.01 },
  ],
  summary: (e) => `${str(e.params.preset, 'clastic')}, ${fmtInt(num(e.params.depth, 3000))} m deep`,
  calc: (e) => formationsOf(str(e.params.preset, 'clastic'), num(e.params.depth, 3000)).map((f) => ({ label: f.name, value: `${fmtInt(f.top)} to ${fmtInt(f.bottom)} m`, ...(f.fluid ? { note: `Holds ${f.fluid}.` } : {}) })),
  build({ entity: e }) {
    if (!e.points || e.points.length < 3) return { parts: [] };
    const shape = planShape(e.points);
    const base = clamp(num(e.params.opacity, 0.2), 0.05, 0.6);
    const seen = new Map<string, number>();
    const parts: Part[] = formationsOf(str(e.params.preset, 'clastic'), num(e.params.depth, 3000)).map((f) => {
      const n = (seen.get(f.name) ?? 0) + 1;
      seen.set(f.name, n);
      const g = extrudePlan(shape, f.bottom - f.top);
      g.translate(0, -f.bottom, 0);
      return { name: n > 1 ? `${f.name} (${n})` : f.name, material: 'soil', geometry: g, color: f.color, opacity: clamp(f.fluid ? base * 1.6 : base, 0.05, 0.7), nopick: true, noEdges: true };
    });
    return { parts, position: [0, e.z, 0], rotationY: 0 };
  },
  plan({ entity: e }) {
    if (!e.points || e.points.length < 3) return [];
    const c = centroid(e.points);
    // A block much bigger than a site would shrink the plan to a speck, so its outline stays out of framing and picking.
    const xs = e.points.map((q) => q[0]);
    const ys = e.points.map((q) => q[1]);
    const big = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) > 200;
    return [
      { t: 'poly', closed: true, pts: e.points, stroke: P_LINE, sw: 1.2, dash: '14 8', ...(big ? { far: true } : {}) },
      { t: 'text', p: c, text: `Rock layers, ${fmtInt(num(e.params.depth, 3000))} m`, size: big ? 6 : 1.6 },
    ];
  },
};
