/**
 * Oil and gas engineering maths: a directional survey by the minimum curvature method, the casing program, and the
 * textbook well-control numbers. Pure functions in SI units (metres, millimetres for pipe sizes, kg/m³, bar, m³), so they
 * run in Node and in tests.
 *
 * These are idealised numbers for planning and teaching. They are not a substitute for a well planning package, an
 * engineer's review or the operator's well control procedures.
 */

export const G = 9.80665;
export const FT_PER_M = 3.280839895;
export const BBL_PER_M3 = 6.28981077;
export const PSI_PER_BAR = 14.5037738;
export const PPG_PER_KGM3 = 0.0083454;

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/* ------------------------------------------------------------------------------------------------ trajectory */

export type Profile = 'vertical' | 'build' | 'sbend' | 'horizontal';
export const PROFILES: { value: Profile; label: string }[] = [
  { value: 'vertical', label: 'Vertical' },
  { value: 'build', label: 'Build and hold (J-type)' },
  { value: 'sbend', label: 'Build, hold and drop (S-type)' },
  { value: 'horizontal', label: 'Horizontal (build to 90°)' },
];

export interface PathSpec {
  profile: Profile;
  /** Total depth, measured along the hole. */
  td: number;
  /** Kick-off point: where the hole starts to curve, measured depth. */
  kop: number;
  /** Build and drop rate, degrees per 30 m. */
  bur: number;
  /** Inclination held after the build, degrees from vertical. */
  hold: number;
  /** S-type only: measured depth where the drop starts. */
  dropMd: number;
}

/** A path spec with every value made sensible, and the depths where its sections change. */
export interface Path {
  profile: Profile;
  td: number;
  kop: number;
  bur: number;
  hold: number;
  /** Measured depth where the build ends. */
  buildEnd: number;
  /** S-type: where the drop starts and ends. Infinity for the other profiles. */
  dropStart: number;
  dropEnd: number;
}

export function resolvePath(s: PathSpec): Path {
  const td = clamp(Number.isFinite(s.td) ? s.td : 2000, 20, 15000);
  const profile = s.profile;
  const flat = profile === 'vertical';
  const bur = clamp(Number.isFinite(s.bur) ? s.bur : 3, 0.2, 15);
  const hold = flat ? 0 : profile === 'horizontal' ? 90 : clamp(Number.isFinite(s.hold) ? s.hold : 30, 1, 89);
  const kop = flat ? td : clamp(Number.isFinite(s.kop) ? s.kop : 500, 0, td);
  const buildLen = flat ? 0 : (30 * hold) / bur;
  const buildEnd = kop + buildLen;
  const dropStart = profile === 'sbend' ? Math.max(buildEnd, Number.isFinite(s.dropMd) ? s.dropMd : buildEnd + 500) : Infinity;
  const dropEnd = profile === 'sbend' ? dropStart + buildLen : Infinity;
  return { profile, td, kop, bur, hold, buildEnd, dropStart, dropEnd };
}

/** Inclination from vertical at a measured depth, degrees. */
export function incAt(p: Path, md: number): number {
  if (p.profile === 'vertical' || md <= p.kop) return 0;
  if (md < p.buildEnd) return ((md - p.kop) * p.bur) / 30;
  if (md <= p.dropStart) return p.hold;
  if (md < p.dropEnd) return Math.max(0, p.hold - ((md - p.dropStart) * p.bur) / 30);
  return 0;
}

/** One survey station. `dep` is the horizontal departure from the wellhead along the well's azimuth. */
export interface Station {
  md: number;
  /** Degrees from vertical. */
  inc: number;
  tvd: number;
  dep: number;
  /** Dogleg severity of the interval that ends here, degrees per 30 m. */
  dls: number;
}

/**
 * The next station by the minimum curvature method. The azimuth stays the same along these wells, so the dogleg is the
 * change in inclination and the ratio factor is (2 / dogleg) × tan(dogleg / 2).
 */
function advance(prev: Station, md: number, inc: number): Station {
  const dmd = md - prev.md;
  const i1 = rad(prev.inc);
  const i2 = rad(inc);
  const beta = Math.abs(i2 - i1);
  const rf = beta < 1e-9 ? 1 : (2 / beta) * Math.tan(beta / 2);
  return {
    md,
    inc,
    tvd: prev.tvd + (dmd / 2) * (Math.cos(i1) + Math.cos(i2)) * rf,
    dep: prev.dep + (dmd / 2) * (Math.sin(i1) + Math.sin(i2)) * rf,
    dls: dmd > 1e-9 ? (deg(beta) / dmd) * 30 : 0,
  };
}

/** The survey of a planned path: every `step` metres, and exactly where the hole starts and stops curving. */
export function surveyOf(spec: PathSpec, stepMax = 30): Station[] {
  const p = resolvePath(spec);
  const step = clamp(p.td / 80, 2, stepMax);
  const special = [p.kop, p.buildEnd, p.dropStart, p.dropEnd].filter((m) => Number.isFinite(m) && m > 0 && m < p.td);
  const mds = new Set<number>([0, p.td, ...special]);
  for (let m = step; m < p.td - 1e-6; m += step) if (special.every((s) => Math.abs(s - m) > 0.25)) mds.add(+m.toFixed(6));
  const sorted = [...mds].sort((a, b) => a - b);
  const out: Station[] = [{ md: 0, inc: 0, tvd: 0, dep: 0, dls: 0 }];
  for (const md of sorted.slice(1)) out.push(advance(out[out.length - 1]!, md, incAt(p, md)));
  return out;
}

/** The position at any measured depth, between stations. */
export function stateAt(st: Station[], md: number): Station {
  const first = st[0]!;
  const last = st[st.length - 1]!;
  if (md <= first.md) return first;
  if (md >= last.md) return last;
  let lo = 0;
  let hi = st.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (st[mid]!.md <= md) lo = mid;
    else hi = mid;
  }
  const a = st[lo]!;
  const b = st[hi]!;
  if (md - a.md < 1e-9) return a;
  const t = (md - a.md) / (b.md - a.md);
  return advance(a, md, a.inc + (b.inc - a.inc) * t);
}

/** The measured depth at a true vertical depth: the first place the hole reaches it, or null if it never gets that deep. */
export function mdAtTvd(st: Station[], tvd: number): number | null {
  if (tvd <= 0) return 0;
  for (let i = 1; i < st.length; i++) {
    const a = st[i - 1]!;
    const b = st[i]!;
    if (b.tvd >= tvd - 1e-9 && b.tvd > a.tvd) {
      // Bisect on the arc between the two stations.
      let lo = a.md;
      let hi = b.md;
      for (let k = 0; k < 40; k++) {
        const mid = (lo + hi) / 2;
        if (stateAt(st, mid).tvd < tvd) lo = mid;
        else hi = mid;
      }
      return (lo + hi) / 2;
    }
  }
  return null;
}

/** Stations from one measured depth to another, with the ends themselves. For drawing a string of pipe along the hole. */
export function samplesBetween(st: Station[], md0: number, md1: number): Station[] {
  if (md1 <= md0) return [];
  const out = [stateAt(st, md0)];
  for (const s of st) if (s.md > md0 + 1e-6 && s.md < md1 - 1e-6) out.push(s);
  out.push(stateAt(st, md1));
  return out;
}

export interface PathStats {
  td: number;
  tvd: number;
  departure: number;
  maxInc: number;
  maxIncMd: number;
  maxDls: number;
  /** Length of the horizontal section, when the hole levels out near 90°. */
  lateral: number;
  /** TVD at the end of the build, or null for a vertical well. */
  landingTvd: number | null;
}

export function pathStats(st: Station[], p: Path): PathStats {
  const last = st[st.length - 1]!;
  let maxInc = 0;
  let maxIncMd = 0;
  let maxDls = 0;
  for (const s of st) {
    if (s.inc > maxInc + 1e-9) {
      maxInc = s.inc;
      maxIncMd = s.md;
    }
    maxDls = Math.max(maxDls, s.dls);
  }
  const lateral = p.profile === 'horizontal' && p.buildEnd < p.td ? p.td - p.buildEnd : 0;
  const landingTvd = p.profile === 'vertical' || p.buildEnd > p.td ? null : stateAt(st, p.buildEnd).tvd;
  return { td: last.md, tvd: last.tvd, departure: last.dep, maxInc, maxIncMd, maxDls, lateral, landingTvd };
}

/* ------------------------------------------------------------------------------------------------ casing */

export type CasingSet = 'standard' | 'slim';

/** Pipe outside diameters in millimetres, shallow to deep, by number of strings. */
const OD: Record<CasingSet, Record<2 | 3 | 4, number[]>> = {
  standard: { 4: [508, 339.7, 244.5, 177.8], 3: [339.7, 244.5, 177.8], 2: [244.5, 139.7] },
  slim: { 4: [339.7, 244.5, 177.8, 114.3], 3: [244.5, 177.8, 114.3], 2: [177.8, 114.3] },
};
const NAMES: Record<2 | 3 | 4, string[]> = {
  4: ['Conductor', 'Surface casing', 'Intermediate casing', 'Production casing'],
  3: ['Surface casing', 'Intermediate casing', 'Production casing'],
  2: ['Surface casing', 'Production casing'],
};
/** The hole a string is run in, mm. */
const HOLE: Record<number, number> = { 508: 660.4, 339.7: 444.5, 244.5: 311.2, 177.8: 215.9, 139.7: 171.5, 114.3: 149.2 };
const INCH: Record<number, string> = { 660.4: '26"', 508: '20"', 444.5: '17½"', 339.7: '13⅜"', 311.2: '12¼"', 244.5: '9⅝"', 215.9: '8½"', 177.8: '7"', 171.5: '6¾"', 152.4: '6"', 149.2: '5⅞"', 139.7: '5½"', 120.7: '4¾"', 114.3: '4½"', 98.4: '3⅞"', 88.9: '3½"', 73: '2⅞"', 60.3: '2⅜"', 127: '5"', 101.6: '4"', 241.3: '9½"', 228.6: '9"', 95.3: '3¾"', 79.4: '3⅛"' };

/** A pipe or hole size as people write it: 9⅝". */
export function inch(mm: number): string {
  const hit = Object.keys(INCH).map(Number).find((k) => Math.abs(k - mm) < 0.15);
  return hit !== undefined ? INCH[hit]! : `${(mm / 25.4).toFixed(2)}"`;
}

export interface CasingString {
  name: string;
  /** Outside diameter, mm. */
  od: number;
  /** Inside diameter, mm (a typical wall of 4.5% of the diameter). */
  id: number;
  /** Hole the string is cemented in, mm. */
  hole: number;
  /** Measured depth of the shoe, the bottom of the string. */
  shoe: number;
  /** Measured depth of the top of the cement. */
  toc: number;
}

export interface CasingProgram {
  strings: CasingString[];
  /** Tubing outside diameter, mm, matched to the production casing. */
  tubing: number;
}

export function casingProgram(o: { count: 2 | 3 | 4; set: CasingSet; shoes: number[]; toc: number; td: number }): CasingProgram {
  const count = o.count;
  const ods = OD[o.set][count];
  // Shoes run deeper string by string, at least 5 m apart, and never below total depth.
  const shoes: number[] = [];
  for (let i = 0; i < count; i++) {
    const want = Number.isFinite(o.shoes[i]) ? o.shoes[i]! : (o.td * (i + 1)) / count;
    shoes.push(Math.max(i === 0 ? 10 : shoes[i - 1]! + 5, want));
  }
  if (shoes[count - 1]! > o.td) {
    shoes[count - 1] = o.td;
    for (let i = count - 2; i >= 0; i--) shoes[i] = Math.min(shoes[i]!, shoes[i + 1]! - 5);
  }
  const strings = ods.map((od, i): CasingString => {
    const shoe = Math.max(5, shoes[i]!);
    const prev = i === 0 ? 0 : shoes[i - 1]!;
    // Surface strings are cemented to the surface; deeper ones back up into the shoe above.
    const toc = i === 0 || i < count - 1 ? (i === 0 ? 0 : Math.max(0, prev - 50)) : clamp(o.toc, Math.max(0, prev - 50), shoe - 10);
    return { name: NAMES[count][i]!, od, id: od - 2 * Math.max(4, od * 0.045), hole: HOLE[od] ?? od * 1.3, shoe, toc };
  });
  const prod = strings[strings.length - 1]!.od;
  return { strings, tubing: prod >= 170 ? 88.9 : prod >= 135 ? 73 : 60.3 };
}

/** What goes in the hole when the next section is drilled below a casing string. */
export interface DrillSizes {
  bit: number;
  pipe: number;
  collar: number;
}
const NEXT: Record<number, DrillSizes> = {
  508: { bit: 444.5, pipe: 139.7, collar: 241.3 },
  339.7: { bit: 311.2, pipe: 127, collar: 228.6 },
  244.5: { bit: 215.9, pipe: 127, collar: 171.5 },
  177.8: { bit: 152.4, pipe: 88.9, collar: 120.7 },
  139.7: { bit: 120.7, pipe: 73, collar: 95.3 },
  114.3: { bit: 98.4, pipe: 60.3, collar: 79.4 },
};
export function drillSizes(lastOd: number): DrillSizes {
  return NEXT[lastOd] ?? { bit: lastOd * 0.88, pipe: lastOd * 0.5, collar: lastOd * 0.7 };
}

/* ------------------------------------------------------------------------------------------------ well control */

/** Pressure of a column of fluid: bar from kg/m³ and a vertical height in metres. */
export const hydrostatic = (density: number, tvd: number) => (density * G * tvd) / 1e5;

/** Cross-section between a hole and a pipe inside it, m², from diameters in mm. */
export const annulusArea = (holeMm: number, pipeMm: number) => (Math.PI / 4) * ((holeMm / 1000) ** 2 - (pipeMm / 1000) ** 2);

/** A stretch of annulus, from the bottom of the hole up. */
export interface AnnulusSection {
  /** Length along the hole, m. */
  len: number;
  /** Volume per metre, m³/m. */
  cap: number;
  label: string;
}

/**
 * The annulus above the bit, bottom first: the drill collars, then the drill pipe in open hole, then the drill pipe inside
 * the last casing. The collars are `collarLen` long.
 */
export function annulusSections(o: { bitMd: number; lastShoe: number; casingId: number; sizes: DrillSizes; collarLen: number }): AnnulusSection[] {
  const { bitMd, lastShoe, casingId, sizes } = o;
  const collarTop = Math.max(0, bitMd - o.collarLen);
  const cuts = [...new Set([bitMd, collarTop, clamp(lastShoe, 0, bitMd), 0])].sort((a, b) => b - a);
  const out: AnnulusSection[] = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const bottom = cuts[i]!;
    const top = cuts[i + 1]!;
    const mid = (bottom + top) / 2;
    const open = mid > lastShoe;
    const collars = mid > collarTop;
    out.push({
      len: bottom - top,
      cap: annulusArea(open ? sizes.bit : casingId, collars ? sizes.collar : sizes.pipe),
      label: `${collars ? 'collars' : 'pipe'} in ${open ? 'open hole' : 'casing'}`,
    });
  }
  return out;
}

/** The length of annulus a volume fills, from the bottom up. */
export function fillHeight(sections: AnnulusSection[], volume: number): number {
  let left = Math.max(0, volume);
  let h = 0;
  for (const s of sections) {
    const v = s.len * s.cap;
    if (left <= v || s.cap <= 0) return h + (s.cap > 0 ? left / s.cap : 0);
    left -= v;
    h += s.len;
  }
  return h;
}

export type InfluxKind = 'gas' | 'oil' | 'water';
export const INFLUX_KINDS: { value: 'none' | InfluxKind; label: string }[] = [
  { value: 'none', label: 'None (well is stable)' },
  { value: 'gas', label: 'Gas' },
  { value: 'oil', label: 'Oil' },
  { value: 'water', label: 'Salt water' },
];

/** Typical density of an influx by kind, kg/m³. Used for drawing, not for the calculation. */
export const INFLUX_DENSITY: Record<InfluxKind, number> = { gas: 250, oil: 750, water: 1050 };

/** What an influx density points to, by the usual gradient ranges: gas below 0.25 psi/ft, oil to 0.40, water above. */
export function influxKindOf(density: number): InfluxKind {
  if (density < 577) return 'gas';
  if (density < 923) return 'oil';
  return 'water';
}

export interface KickInput {
  /** Mud density in the hole, kg/m³. */
  mud: number;
  /** Shut-in drill pipe and casing pressures, bar. */
  sidpp: number;
  sicp: number;
  /** Pit gain: the volume of the influx, m³. */
  pitGain: number;
  /** Pump pressure at the slow circulating rate, bar. */
  scr: number;
  /** Leak-off test at the last casing shoe, as an equivalent mud density, kg/m³. */
  lot: number;
  /** True vertical depth of the bit and of the last casing shoe, m. */
  tvd: number;
  shoeTvd: number;
  /** The annulus above the bit, bottom first. */
  sections: AnnulusSection[];
}

export interface KickResult {
  /** Mud column pressure at the bit, bar. */
  hydrostatic: number;
  /** Pressure of the formation that kicked: mud column plus SIDPP, bar. */
  formation: number;
  /** Kill mud density, kg/m³. */
  killMud: number;
  /** Initial and final circulating pressure of a driller's or wait-and-weight kill, bar. */
  icp: number;
  fcp: number;
  /** Length of annulus the influx fills, m. */
  height: number;
  /** Density of the influx worked out from the two shut-in pressures, kg/m³, or null if it cannot be worked out. */
  influxDensity: number | null;
  influxKind: InfluxKind | null;
  /** Maximum allowable annular surface pressure, bar. */
  maasp: number;
}

/**
 * The standard shut-in kick numbers:
 *  formation pressure = mud hydrostatic + SIDPP
 *  kill mud = mud + SIDPP / (g × TVD)
 *  influx density = mud − (SICP − SIDPP) / (g × influx height)
 *  MAASP = (leak-off density − mud) × g × shoe TVD
 */
export function wellControl(k: KickInput): KickResult {
  const tvd = Math.max(1, k.tvd);
  const h = hydrostatic(k.mud, tvd);
  const killMud = k.mud + (k.sidpp * 1e5) / (G * tvd);
  const height = fillHeight(k.sections, k.pitGain);
  const dp = k.sicp - k.sidpp;
  const influxDensity = height > 0.5 && dp > 0 ? k.mud - (dp * 1e5) / (G * height) : null;
  return {
    hydrostatic: h,
    formation: h + k.sidpp,
    killMud,
    icp: k.sidpp + k.scr,
    fcp: k.mud > 0 ? (k.scr * killMud) / k.mud : k.scr,
    height,
    influxDensity: influxDensity !== null && influxDensity > 0 ? influxDensity : null,
    influxKind: influxDensity !== null && influxDensity > 0 ? influxKindOf(influxDensity) : null,
    maasp: Math.max(0, ((k.lot - k.mud) * G * Math.max(0, k.shoeTvd)) / 1e5),
  };
}

/* ------------------------------------------------------------------------------------------------ formations */

export interface Formation {
  name: string;
  /** True vertical depth of the top and bottom, m. */
  top: number;
  bottom: number;
  color: string;
  /** A reservoir holds this fluid. */
  fluid?: InfluxKind;
}

interface FormationRow {
  name: string;
  /** Thickness, m. Infinity for the last one. */
  thick: number;
  color: string;
  fluid?: InfluxKind;
}

export const STRATA: Record<string, { label: string; rows: FormationRow[] }> = {
  clastic: {
    label: 'Sand and shale basin',
    rows: [
      { name: 'Topsoil and sand', thick: 120, color: '#d8c28f' },
      { name: 'Clay', thick: 380, color: '#b79a7a' },
      { name: 'Shale', thick: 650, color: '#8e9097' },
      { name: 'Aquifer sand', thick: 450, color: '#cdb87a' },
      { name: 'Sand and shale', thick: 650, color: '#a59a86' },
      { name: 'Reservoir sand: oil', thick: 85, color: '#4aa35a', fluid: 'oil' },
      { name: 'Reservoir sand: water', thick: 95, color: '#4b97dc', fluid: 'water' },
      { name: 'Deep shale', thick: Infinity, color: '#7e8087' },
    ],
  },
  carbonate: {
    label: 'Limestone and dolomite',
    rows: [
      { name: 'Sand', thick: 150, color: '#d8c28f' },
      { name: 'Marl', thick: 550, color: '#bcae8f' },
      { name: 'Limestone', thick: 800, color: '#cfc9b6' },
      { name: 'Anhydrite', thick: 400, color: '#ddd7e4' },
      { name: 'Dolomite', thick: 350, color: '#b9b09a' },
      { name: 'Reservoir dolomite: gas', thick: 60, color: '#e8734a', fluid: 'gas' },
      { name: 'Reservoir dolomite: oil', thick: 70, color: '#4aa35a', fluid: 'oil' },
      { name: 'Reservoir dolomite: water', thick: 80, color: '#4b97dc', fluid: 'water' },
      { name: 'Limestone', thick: Infinity, color: '#c2bca9' },
    ],
  },
  shale: {
    label: 'Shale play (horizontal target)',
    rows: [
      { name: 'Overburden', thick: 200, color: '#d8c28f' },
      { name: 'Sandstone and shale', thick: 1300, color: '#a59a86' },
      { name: 'Limestone', thick: 500, color: '#cfc9b6' },
      { name: 'Organic shale (target)', thick: 90, color: '#4aa35a', fluid: 'oil' },
      { name: 'Limestone', thick: Infinity, color: '#c2bca9' },
    ],
  },
};

/** Formations of a preset down to `depth` metres. The last one runs to the bottom. */
export function formationsOf(preset: string, depth: number): Formation[] {
  const rows = (STRATA[preset] ?? STRATA.clastic!).rows;
  const out: Formation[] = [];
  let top = 0;
  for (const r of rows) {
    if (top >= depth) break;
    const bottom = Number.isFinite(r.thick) ? Math.min(depth, top + r.thick) : depth;
    out.push({ name: r.name, top, bottom, color: r.color, ...(r.fluid ? { fluid: r.fluid } : {}) });
    top = bottom;
  }
  return out;
}

/* ------------------------------------------------------------------------------------------------ units for display */

const group = (n: string) => n.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
export const fmtInt = (v: number) => group(Math.round(v).toString());
export const fmtM = (v: number) => `${fmtInt(v)} m`;
export const fmtMft = (v: number) => `${fmtInt(v)} m (${fmtInt(v * FT_PER_M)} ft)`;
export const fmtBar = (v: number) => `${v.toFixed(v < 100 ? 1 : 0)} bar (${fmtInt(v * PSI_PER_BAR)} psi)`;
export const fmtDensity = (v: number) => `${fmtInt(v)} kg/m³ (${(v * PPG_PER_KGM3).toFixed(1)} ppg)`;
export const fmtVol = (v: number) => `${v.toFixed(v < 10 ? 2 : 1)} m³ (${(v * BBL_PER_M3).toFixed(v < 10 ? 1 : 0)} bbl)`;
