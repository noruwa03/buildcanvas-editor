import { describe, expect, it } from 'vitest';
import {
  G, annulusArea, annulusSections, casingProgram, drillSizes, fillHeight, formationsOf, hydrostatic, inch, incAt, influxKindOf, pathStats,
  resolvePath, samplesBetween, stateAt, surveyOf, wellControl, type PathSpec,
} from '../src/packs/oil-math';

const J: PathSpec = { profile: 'build', td: 2800, kop: 600, bur: 3, hold: 35, dropMd: 0 };
const R = 30 / ((3 * Math.PI) / 180); // radius of a 3 degree per 30 m build, m
const rad = (d: number) => (d * Math.PI) / 180;

describe('survey: minimum curvature', () => {
  it('a vertical well has TVD equal to MD and no departure', () => {
    const st = surveyOf({ profile: 'vertical', td: 1800, kop: 0, bur: 3, hold: 0, dropMd: 0 });
    const last = st[st.length - 1]!;
    expect(last.md).toBe(1800);
    expect(last.tvd).toBeCloseTo(1800, 6);
    expect(last.dep).toBeCloseTo(0, 9);
    expect(st.every((s) => s.inc === 0 && s.dls === 0)).toBe(true);
  });

  it('a build is a circular arc: TVD and departure match the textbook radius formulas', () => {
    const st = surveyOf(J);
    const p = resolvePath(J);
    expect(p.buildEnd).toBeCloseTo(950, 9); // 35 degrees at 3 per 30 m takes 350 m
    const eob = stateAt(st, p.buildEnd);
    expect(eob.inc).toBeCloseTo(35, 9);
    expect(eob.tvd).toBeCloseTo(600 + R * Math.sin(rad(35)), 3);
    expect(eob.dep).toBeCloseTo(R * (1 - Math.cos(rad(35))), 3);
  });

  it('holds the angle after the build and reaches the expected TVD and departure at TD', () => {
    const st = surveyOf(J);
    const stats = pathStats(st, resolvePath(J));
    const hold = 2800 - 950;
    expect(stats.tvd).toBeCloseTo(600 + R * Math.sin(rad(35)) + hold * Math.cos(rad(35)), 2);
    expect(stats.departure).toBeCloseTo(R * (1 - Math.cos(rad(35))) + hold * Math.sin(rad(35)), 2);
    expect(stats.maxInc).toBeCloseTo(35, 9);
    expect(stats.maxDls).toBeCloseTo(3, 6);
    expect(stats.lateral).toBe(0);
  });

  it('interpolates between stations on the same arc', () => {
    const st = surveyOf(J);
    const mid = stateAt(st, 777.3); // not a station
    expect(mid.inc).toBeCloseTo(((777.3 - 600) * 3) / 30, 9);
    const th = rad(mid.inc);
    expect(mid.tvd).toBeCloseTo(600 + R * Math.sin(th), 2);
    expect(mid.dep).toBeCloseTo(R * (1 - Math.cos(th)), 2);
  });

  it('an S-type drops back to vertical and ends with the departure it built up', () => {
    const spec: PathSpec = { profile: 'sbend', td: 3000, kop: 500, bur: 2, hold: 30, dropMd: 1800 };
    const p = resolvePath(spec);
    expect(p.buildEnd).toBeCloseTo(500 + 450, 9);
    expect(p.dropStart).toBe(1800);
    expect(p.dropEnd).toBeCloseTo(1800 + 450, 9);
    expect(incAt(p, 1000)).toBe(30);
    expect(incAt(p, 2100)).toBeCloseTo(30 - (300 * 2) / 30, 9);
    expect(incAt(p, 2600)).toBe(0);
    const st = surveyOf(spec);
    const stats = pathStats(st, p);
    expect(stats.maxInc).toBeCloseTo(30, 9);
    // After the drop the hole is vertical, so the last 750 m add no departure.
    const atDropEnd = stateAt(st, p.dropEnd);
    expect(stats.departure).toBeCloseTo(atDropEnd.dep, 6);
    expect(stats.tvd).toBeCloseTo(atDropEnd.tvd + (3000 - p.dropEnd), 6);
  });

  it('a horizontal well builds to 90 degrees and then runs a lateral', () => {
    const spec: PathSpec = { profile: 'horizontal', td: 3700, kop: 1850, bur: 8, hold: 12, dropMd: 0 };
    const p = resolvePath(spec);
    expect(p.hold).toBe(90);
    expect(p.buildEnd).toBeCloseTo(1850 + 337.5, 9);
    const st = surveyOf(spec);
    const stats = pathStats(st, p);
    const r8 = 30 / ((8 * Math.PI) / 180);
    expect(stats.landingTvd).toBeCloseTo(1850 + r8, 2);
    expect(stats.lateral).toBeCloseTo(3700 - 2187.5, 6);
    expect(stats.tvd).toBeCloseTo(1850 + r8, 2); // flat at 90 degrees: no more depth
    expect(stats.maxInc).toBeCloseTo(90, 9);
  });

  it('puts stations exactly where the path changes and keeps them in order', () => {
    const st = surveyOf(J);
    const mds = st.map((s) => s.md);
    expect(mds).toContain(600);
    expect(mds).toContain(950);
    expect(mds[0]).toBe(0);
    expect(mds[mds.length - 1]).toBe(2800);
    for (let i = 1; i < mds.length; i++) expect(mds[i]!).toBeGreaterThan(mds[i - 1]!);
    expect(mds.length).toBeLessThan(200);
  });

  it('tolerates nonsense input', () => {
    const st = surveyOf({ profile: 'build', td: NaN, kop: -50, bur: 0, hold: 400, dropMd: NaN });
    expect(st.length).toBeGreaterThan(2);
    for (const s of st) for (const v of [s.md, s.inc, s.tvd, s.dep, s.dls]) expect(Number.isFinite(v)).toBe(true);
    // A tiny well still gets a usable survey.
    expect(surveyOf({ profile: 'vertical', td: 20, kop: 0, bur: 3, hold: 0, dropMd: 0 }).length).toBeGreaterThan(5);
  });

  it('samples a stretch of hole with its two ends', () => {
    const st = surveyOf(J);
    const s = samplesBetween(st, 100, 1000);
    expect(s[0]!.md).toBe(100);
    expect(s[s.length - 1]!.md).toBe(1000);
    expect(s.length).toBeGreaterThan(10);
    expect(samplesBetween(st, 500, 500)).toEqual([]);
  });
});

describe('casing program', () => {
  it('uses the standard sizes and keeps the shoes in order, inside the hole', () => {
    const c = casingProgram({ count: 4, set: 'standard', shoes: [60, 600, 2000, 2750], toc: 1500, td: 2800 });
    expect(c.strings.map((s) => s.od)).toEqual([508, 339.7, 244.5, 177.8]);
    expect(c.strings.map((s) => s.shoe)).toEqual([60, 600, 2000, 2750]);
    expect(c.strings.map((s) => s.name)).toEqual(['Conductor', 'Surface casing', 'Intermediate casing', 'Production casing']);
    expect(c.tubing).toBe(88.9);
    // cement: the first string to the surface, deeper strings back 50 m into the shoe above. The production string takes the
    // chosen top, but never higher than 50 m above the shoe before it.
    expect(c.strings.map((s) => s.toc)).toEqual([0, 10, 550, 1950]);
    expect(casingProgram({ count: 4, set: 'standard', shoes: [60, 600, 2000, 2750], toc: 2400, td: 2800 }).strings[3]!.toc).toBe(2400);
    expect(casingProgram({ count: 4, set: 'standard', shoes: [60, 600, 2000, 2750], toc: 9999, td: 2800 }).strings[3]!.toc).toBe(2740);
    for (const s of c.strings) expect(s.id).toBeLessThan(s.od);
    for (const s of c.strings) expect(s.hole).toBeGreaterThan(s.od);
  });

  it('repairs shoes that are out of order or below TD', () => {
    const c = casingProgram({ count: 3, set: 'standard', shoes: [900, 300, 5000], toc: 0, td: 2000 });
    const shoes = c.strings.map((s) => s.shoe);
    expect(shoes[2]).toBe(2000);
    for (let i = 1; i < shoes.length; i++) expect(shoes[i]! - shoes[i - 1]!).toBeGreaterThanOrEqual(5);
  });

  it('matches the tubing to the production casing and supports a slim program', () => {
    expect(casingProgram({ count: 2, set: 'standard', shoes: [500, 2000], toc: 0, td: 2000 }).tubing).toBe(73);
    const slim = casingProgram({ count: 4, set: 'slim', shoes: [60, 400, 1200, 2000], toc: 800, td: 2000 });
    expect(slim.strings.map((s) => s.od)).toEqual([339.7, 244.5, 177.8, 114.3]);
    expect(slim.tubing).toBe(60.3);
  });

  it('writes sizes the way people do', () => {
    expect(inch(244.5)).toBe('9⅝"');
    expect(inch(339.7)).toBe('13⅜"');
    expect(inch(177.8)).toBe('7"');
    expect(inch(50)).toBe('1.97"');
    expect(drillSizes(244.5).bit).toBe(215.9);
  });
});

describe('well control', () => {
  const sizes = drillSizes(244.5); // 8 1/2 in hole, 5 in pipe, 6 3/4 in collars
  const sections = annulusSections({ bitMd: 2200, lastShoe: 2000, casingId: 244.5 - 2 * 11, sizes, collarLen: 90 });

  it('builds the annulus from the bottom up', () => {
    expect(sections[0]!.label).toBe('collars in open hole');
    expect(sections[0]!.len).toBe(90);
    expect(sections[0]!.cap).toBeCloseTo(annulusArea(215.9, 171.5), 12);
    expect(sections.reduce((a, s) => a + s.len, 0)).toBeCloseTo(2200, 9);
    expect(sections.map((s) => s.label)).toContain('pipe in casing');
  });

  it('fills the annulus from the bottom to find the height of an influx', () => {
    const v0 = sections[0]!.len * sections[0]!.cap;
    expect(fillHeight(sections, v0 / 2)).toBeCloseTo(45, 9);
    expect(fillHeight(sections, 0)).toBe(0);
    // more than the first section holds goes up into the next one
    const h = fillHeight(sections, v0 + 1);
    expect(h).toBeGreaterThan(90);
    expect(h).toBeCloseTo(90 + 1 / sections[1]!.cap, 6);
    // more than the whole hole holds cannot be taller than the hole
    expect(fillHeight(sections, 1e6)).toBeCloseTo(2200, 9);
  });

  it('gives the textbook shut-in numbers', () => {
    const r = wellControl({ mud: 1200, sidpp: 20, sicp: 28, pitGain: 3, scr: 35, lot: 1700, tvd: 2481, shoeTvd: 2000, sections });
    expect(r.hydrostatic).toBeCloseTo((1200 * G * 2481) / 1e5, 9);
    expect(r.formation).toBeCloseTo(r.hydrostatic + 20, 9);
    expect(r.killMud).toBeCloseTo(1200 + 20e5 / (G * 2481), 6);
    expect(r.killMud).toBeCloseTo(1282.2, 1);
    expect(r.icp).toBe(55);
    expect(r.fcp).toBeCloseTo((35 * r.killMud) / 1200, 9);
    expect(r.maasp).toBeCloseTo(((1700 - 1200) * G * 2000) / 1e5, 9);
    expect(r.maasp).toBeCloseTo(98.07, 1);
    expect(r.height).toBeCloseTo(fillHeight(sections, 3), 9);
    // influx density from the pressure difference: lighter than the mud, so it can only be gas or oil in this case
    expect(r.influxDensity).toBeCloseTo(1200 - (8 * 1e5) / (G * r.height), 6);
    expect(r.influxKind).not.toBeNull();
  });

  it('works out the kind of influx from the gradient', () => {
    expect(influxKindOf(250)).toBe('gas');
    expect(influxKindOf(700)).toBe('oil');
    expect(influxKindOf(1050)).toBe('water');
    // a big pressure difference over a short influx is light: gas
    const r = wellControl({ mud: 1500, sidpp: 15, sicp: 28, pitGain: 2, scr: 30, lot: 1900, tvd: 2500, shoeTvd: 2000, sections });
    expect(r.influxKind).toBe('gas');
    // inputs that cannot be real (a casing pressure far above the drill pipe pressure over a short influx) give no density, not a negative one
    const odd = wellControl({ mud: 1500, sidpp: 15, sicp: 60, pitGain: 2, scr: 30, lot: 1900, tvd: 2500, shoeTvd: 2000, sections });
    expect(odd.influxDensity).toBeNull();
  });

  it('copes with no pit gain, equal pressures and a shallow shoe', () => {
    const r = wellControl({ mud: 1100, sidpp: 0, sicp: 0, pitGain: 0, scr: 20, lot: 1050, tvd: 500, shoeTvd: 100, sections });
    expect(r.height).toBe(0);
    expect(r.influxDensity).toBeNull();
    expect(r.influxKind).toBeNull();
    expect(r.killMud).toBeCloseTo(1100, 9);
    expect(r.maasp).toBe(0); // the leak-off density is below the mud weight: no margin
    expect(hydrostatic(1000, 100)).toBeCloseTo(9.80665, 9);
  });
});

describe('formations', () => {
  it('are contiguous from the surface and cut off at the depth asked for', () => {
    for (const k of ['clastic', 'carbonate', 'shale', 'unknown']) {
      const f = formationsOf(k, 3000);
      expect(f[0]!.top).toBe(0);
      expect(f[f.length - 1]!.bottom).toBe(3000);
      for (let i = 1; i < f.length; i++) expect(f[i]!.top).toBe(f[i - 1]!.bottom);
      expect(f.every((x) => x.bottom > x.top)).toBe(true);
    }
    const shallow = formationsOf('clastic', 300);
    expect(shallow.map((x) => x.name)).toEqual(['Topsoil and sand', 'Clay']);
    expect(shallow[1]!.bottom).toBe(300);
  });

  it('the sand and shale basin has an oil sand over a water sand, where the default well ends up', () => {
    const f = formationsOf('clastic', 3000);
    const oil = f.find((x) => x.fluid === 'oil')!;
    const water = f.find((x) => x.fluid === 'water')!;
    expect(water.top).toBe(oil.bottom);
    const st = surveyOf(J);
    const perf = stateAt(st, 2620).tvd;
    expect(perf).toBeGreaterThan(oil.top);
    expect(perf).toBeLessThan(oil.bottom);
  });
});
