import { beforeAll, describe, expect, it } from 'vitest';
import { createStore } from '../src/core/store';
import { builtinPacks, oil, registerBuiltinPacks } from '../src/packs';
import { getDef } from '../src/core/registry';
import { planBounds, planOf } from '../src/core/plan';
import { inPoly } from '../src/packs/props';
import { WELL_DEFAULTS, resolveWell, kickOf } from '../src/packs/oil-well';
import { bopLayout } from '../src/packs/oil-wellhead';
import { jackAngle, jackStroke } from '../src/packs/oil-rig';
import { pumpOutput } from '../src/packs/oil-process';
import { getter } from '../src/packs/props';
import type { CalcRow, Entity, PlanShape, SectionDrawing } from '../src/core/types';

beforeAll(() => registerBuiltinPacks());

const defOf = (type: string) => oil.components.find((c) => c.type === type) ?? getDef(type)!;
const finite = (v: number) => Number.isFinite(v);

function wellOf(params: Record<string, number | string | boolean> = {}, rotation = 0) {
  const s = createStore();
  const e = s.add({ type: 'oil.well', x: 0, y: 0, rotation, params });
  return { s, e, def: defOf('oil.well') };
}

function partNames(s: ReturnType<typeof createStore>, e: Entity): string[] {
  return defOf(e.type).build(s.ctxFor(e)).parts.map((p) => p.name);
}

function vertexRange(s: ReturnType<typeof createStore>, e: Entity) {
  const built = defOf(e.type).build(s.ctxFor(e));
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of built.parts) {
    p.geometry.computeBoundingBox();
    const b = p.geometry.boundingBox!;
    for (const v of [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z]) expect(finite(v), `${e.type}/${p.name}`).toBe(true);
    minY = Math.min(minY, b.min.y);
    maxY = Math.max(maxY, b.max.y);
  }
  return { minY, maxY };
}

const rowText = (rows: CalcRow[]) => rows.map((r) => `${r.label} ${r.value} ${r.note ?? ''}`).join('\n');

describe('the oil pack', () => {
  it('is registered with the wells, the surface equipment and four scenes', () => {
    expect(oil.id).toBe('oil');
    const types = oil.components.map((c) => c.type);
    for (const t of ['oil.well', 'oil.strata', 'oil.tree', 'oil.bop', 'oil.choke', 'oil.accumulator', 'oil.rig', 'oil.pipe-rack', 'oil.cabin', 'oil.generator', 'oil.pumpjack', 'oil.tank', 'oil.separator', 'oil.flare', 'oil.mudtank', 'oil.shaker', 'oil.mudpump', 'oil.mgs', 'oil.pad', 'oil.flowline']) expect(types, t).toContain(t);
    expect(oil.templates!.map((t) => t.id)).toEqual(['oil.site.drilling', 'oil.site.producing', 'oil.site.pad', 'oil.site.kick']);
    for (const c of oil.components) {
      expect(c.type.startsWith('oil.'), c.type).toBe(true);
      expect(c.pack, c.type).toBe('oil');
    }
  });

  it('puts only the well and the rock layers below ground', () => {
    const under = oil.components.filter((c) => c.zone === 'subsurface').map((c) => c.type).sort();
    expect(under).toEqual(['oil.strata', 'oil.well']);
  });

  it('every calculation gives readable text', () => {
    for (const c of oil.components) {
      const s = createStore();
      const e = c.kind === 'point' ? s.add({ type: c.type, x: 0, y: 0 }) : c.kind === 'linear' ? s.add({ type: c.type, points: [[0, 0], [6, 0]] }) : s.add({ type: c.type, points: [[0, 0], [40, 0], [40, 30], [0, 30]] });
      const rows = c.calc?.(e, s.ctxFor(e)) ?? [];
      for (const r of rows) {
        const text = `${r.label} ${r.value} ${r.note ?? ''}`;
        expect(text, `${c.type}: ${r.label}`).not.toMatch(/NaN|undefined|Infinity|null/);
        expect(r.value.length, `${c.type}: ${r.label}`).toBeGreaterThan(0);
      }
    }
  });
});

describe('the well', () => {
  it('builds a completed well with casing, cement, tubing, packers and perforations', () => {
    const { s, e } = wellOf();
    const names = partNames(s, e);
    for (const n of ['Cement', 'Tubing', 'Packer elements', 'Packer slips', 'Perforations', 'Open hole', 'Casing shoes', 'Bottom of hole']) expect(names, n).toContain(n);
    expect(names.some((n) => /Production casing/.test(n))).toBe(true);
    expect(names).not.toContain('Drill pipe');
    const { minY, maxY } = vertexRange(s, e);
    // Nothing above the wellhead, and nothing deeper than the hole is long.
    expect(maxY).toBeLessThan(1.3);
    expect(minY).toBeGreaterThan(-WELL_DEFAULTS.td);
    expect(minY).toBeLessThan(-2000);
  });

  it('builds a drilling well with a drill string, a motor, a bit and a gas kick', () => {
    const { s, e } = wellOf({ stage: 'drilling', bitMd: 2200, kick: 'gas', pitGain: 3, sidpp: 20, sicp: 36 });
    const names = partNames(s, e);
    for (const n of ['Drill pipe', 'Drill collars', 'Mud motor', 'MWD tool', 'Bent housing', 'Stabilisers', 'Bit', 'Influx (gas)']) expect(names, n).toContain(n);
    expect(names).not.toContain('Tubing');
    expect(names).not.toContain('Perforations');
    vertexRange(s, e);
  });

  it('swaps the motor for plain collars with a rotary assembly, and shows oil and water kicks too', () => {
    for (const kick of ['oil', 'water'] as const) {
      const { s, e } = wellOf({ stage: 'drilling', bitMd: 1800, bha: 'rotary', kick });
      const names = partNames(s, e);
      expect(names).not.toContain('Mud motor');
      expect(names).toContain('Drill collars');
      expect(names).toContain(`Influx (${kick})`);
    }
  });

  it('runs only the casing strings that are above the bit while drilling', () => {
    const { e } = wellOf({ stage: 'drilling', bitMd: 1000, shoeCond: 60, shoeSurf: 600, shoeInt: 2000, shoeProd: 2750 });
    const w = resolveWell(e);
    expect(w.run.map((c) => c.shoe)).toEqual([60, 600]);
    const full = resolveWell(wellOf({ stage: 'drilling', bitMd: 2800 }).e);
    expect(full.run.length).toBe(4);
  });

  it('keeps the packer above the perforations and the perforations above total depth', () => {
    const cases: Record<string, number | string | boolean>[] = [{}, { zones: '2' }, { packerMd: 3000, perfMd: 100 }, { profile: 'horizontal', td: 3500, kop: 1400, bur: 8, perfMd: 2300, perfLen: 400 }, { profile: 'vertical', td: 1200, perfMd: 1190, perfLen: 400 }];
    for (const p of cases) {
      const w = resolveWell(wellOf(p).e);
      expect(w.packers.length).toBe(w.perfs.length);
      for (let i = 0; i < w.perfs.length; i++) {
        const z = w.perfs[i]!;
        expect(w.packers[i]!, JSON.stringify(p)).toBeLessThan(z.top);
        expect(z.bottom, JSON.stringify(p)).toBeLessThanOrEqual(w.path.td + 1e-6);
        expect(z.top, JSON.stringify(p)).toBeLessThan(z.bottom);
      }
      for (let i = 1; i < w.perfs.length; i++) expect(w.perfs[i]!.top).toBeGreaterThan(w.perfs[i - 1]!.bottom);
    }
  });

  it('draws two tubing strings and two packers in a dual completion', () => {
    const { s, e } = wellOf({ zones: '2' });
    const w = resolveWell(e);
    expect(w.tubing.length).toBe(2);
    expect(w.packers.length).toBe(2);
    expect(partNames(s, e)).toContain('Tubing');
    const rows = defOf('oil.well').calc!(e, s.ctxFor(e));
    expect(rowText(rows)).toMatch(/Packers/);
    expect(rowText(rows)).toMatch(/two strings/);
  });

  it('is steered by the rotation of the component, and the far path never frames the plan', () => {
    const { s, e } = wellOf({}, 90);
    const plan = planOf(s.ctxFor(e));
    expect(plan.some((p) => (p.t === 'line' || p.t === 'poly') && p.far)).toBe(true);
    const b = planBounds(plan)!;
    expect(b.maxX - b.minX).toBeLessThan(4);
    expect(b.maxY - b.minY).toBeLessThan(4);
    const far = plan.find((p): p is Extract<PlanShape, { t: 'line' }> => p.t === 'line' && !!p.far)!;
    // East: the far end is well to the right and level with the well.
    expect(far.b[0]).toBeGreaterThan(500);
    expect(Math.abs(far.b[1])).toBeLessThan(1e-6);
    const north = wellOf({}, 0);
    const nf = planOf(north.s.ctxFor(north.e)).find((p): p is Extract<PlanShape, { t: 'line' }> => p.t === 'line' && !!p.far)!;
    expect(nf.b[1]).toBeLessThan(-500);
  });

  it('draws a vertical well without a far path', () => {
    const { s, e } = wellOf({ profile: 'vertical' });
    expect(planOf(s.ctxFor(e)).some((p) => (p.t === 'line' || p.t === 'poly') && p.far)).toBe(false);
  });

  it('works out kill numbers for a kick, and none without one', () => {
    const { s, e } = wellOf({ stage: 'drilling', bitMd: 2200, kick: 'gas', pitGain: 3, mud: 1200, sidpp: 20, sicp: 36, scr: 35, lot: 1700 });
    const k = kickOf(e, resolveWell(e))!;
    expect(k).toBeTruthy();
    expect(k.result.killMud).toBeGreaterThan(1200);
    expect(k.result.icp).toBeCloseTo(55, 6);
    expect(k.result.influxKind).toBe('gas');
    const text = rowText(defOf('oil.well').calc!(e, s.ctxFor(e)));
    for (const label of ['Kill mud density', 'Initial circulating pressure', 'Final circulating pressure', 'Max. annular pressure (MAASP)', 'Influx density']) expect(text, label).toContain(label);
    const none = wellOf({ stage: 'drilling', kick: 'none' });
    expect(kickOf(none.e, resolveWell(none.e))).toBeNull();
    expect(rowText(defOf('oil.well').calc!(none.e, none.s.ctxFor(none.e)))).not.toContain('Kill mud');
  });

  it('warns when the kill mud would break the formation', () => {
    const { s, e } = wellOf({ stage: 'drilling', bitMd: 2200, kick: 'gas', sidpp: 60, sicp: 70, lot: 1250 });
    const rows = defOf('oil.well').calc!(e, s.ctxFor(e));
    expect(rows.find((r) => r.label === 'Kill mud density')?.tone).toBe('danger');
  });
});

describe('the well section views', () => {
  const sections = defOf('oil.well').sections!;
  const find = (id: string) => sections.find((x) => x.id === id)!;

  function checkDrawing(d: SectionDrawing, what: string) {
    expect(d.shapes.length, what).toBeGreaterThan(10);
    const [x0, y0, x1, y1] = d.bounds;
    for (const v of d.bounds) expect(finite(v), what).toBe(true);
    expect(x1, what).toBeGreaterThan(x0);
    expect(y1, what).toBeGreaterThan(y0);
    for (const sh of d.shapes) {
      const pts = sh.t === 'poly' ? sh.pts : sh.t === 'line' ? [sh.a, sh.b] : sh.t === 'circle' ? [sh.c] : [sh.p];
      for (const p of pts) {
        expect(finite(p[0]) && finite(p[1]), `${what}: ${sh.t}`).toBe(true);
      }
      if (sh.t === 'text') expect(sh.text, what).not.toMatch(/NaN|undefined/);
    }
  }

  it('offers the schematic, the well path and the survey table', () => {
    expect(sections.map((x) => x.id)).toEqual(['schematic', 'trajectory', 'survey']);
    expect(find('schematic').draw).toBeTypeOf('function');
    expect(find('trajectory').draw).toBeTypeOf('function');
    expect(find('survey').table).toBeTypeOf('function');
  });

  it('draws the schematic and the path for every kind of well', () => {
    const cases: Record<string, Record<string, number | string | boolean>> = {
      completed: {},
      dual: { zones: '2' },
      slim: { casingSet: 'slim', strings: '2', shoeSurf: 800, shoeProd: 2700 },
      vertical: { profile: 'vertical', td: 1800, shoeSurf: 400, shoeInt: 1200, shoeProd: 1750, packerMd: 1600, perfMd: 1650, perfLen: 60 },
      horizontal: { profile: 'horizontal', td: 3400, kop: 1500, bur: 8, shoeSurf: 600, shoeInt: 2000, shoeProd: 3350, packerMd: 2900, perfMd: 3000, perfLen: 300 },
      sbend: { profile: 'sbend', dropMd: 1800, td: 3000, shoeProd: 2950 },
      drilling: { stage: 'drilling', bitMd: 1500 },
      kick: { stage: 'drilling', bitMd: 2200, kick: 'gas' },
      rotary: { stage: 'drilling', bitMd: 2200, bha: 'rotary', kick: 'oil' },
    };
    for (const [name, p] of Object.entries(cases)) {
      const { s, e } = wellOf(p, 40);
      const ctx = s.ctxFor(e);
      checkDrawing(find('schematic').draw!(ctx), `schematic, ${name}`);
      checkDrawing(find('trajectory').draw!(ctx), `path, ${name}`);
    }
  });

  it('labels the schematic and keeps the labels apart', () => {
    const { s, e } = wellOf();
    const d = find('schematic').draw!(s.ctxFor(e));
    const texts = d.shapes.filter((q): q is Extract<PlanShape, { t: 'text' }> => q.t === 'text');
    const all = texts.map((q) => q.text).join('\n');
    for (const label of ['Production packer', 'Perforations', 'Total depth', 'Ground level', 'Surface casing', 'Production casing', 'Tubing']) expect(all, label).toContain(label);
    // The label column: a name with a line of detail under it. Names are the larger text.
    const col = texts.filter((q) => q.anchor === 'start' && q.p[0] > 0.15 * 2800);
    const size = Math.max(...col.map((q) => q.size));
    const names = col.filter((q) => q.size === size);
    expect(names.length).toBeGreaterThanOrEqual(6);
    const ys = names.map((q) => q.p[1]).sort((a, b) => a - b);
    for (let i = 1; i < ys.length; i++) expect(ys[i]! - ys[i - 1]!, 'label spacing').toBeGreaterThanOrEqual(size * 2.2);
    // the detail line sits under its name, with the depth in it
    expect(col.map((q) => q.text)).toContain('shoe 600 m');
  });

  it('shows the drill string and the influx while drilling', () => {
    const { s, e } = wellOf({ stage: 'drilling', bitMd: 2200, kick: 'gas' });
    const d = find('schematic').draw!(s.ctxFor(e));
    const all = d.shapes.filter((q): q is Extract<PlanShape, { t: 'text' }> => q.t === 'text').map((q) => q.text).join('\n');
    for (const label of ['Bit', 'Motor and MWD', 'Drill pipe', 'Influx (gas)']) expect(all, label).toContain(label);
    expect(all).not.toContain('Perforations');
  });

  it('draws rock layers beside the schematic when a rock block is under the well', () => {
    const s = createStore();
    s.add({ type: 'oil.strata', points: [[-300, -300], [300, -300], [300, 300], [-300, 300]], params: { preset: 'clastic', depth: 3500 } });
    const e = s.add({ type: 'oil.well', x: 0, y: 0, params: {} });
    const withRock = find('schematic').draw!(s.ctxFor(e));
    const text = withRock.shapes.filter((q): q is Extract<PlanShape, { t: 'text' }> => q.t === 'text').map((q) => q.text).join('\n');
    expect(text).toMatch(/sand|shale|limestone|clay/i);
    const bare = wellOf();
    const without = find('schematic').draw!(bare.s.ctxFor(bare.e));
    expect(withRock.shapes.length).toBeGreaterThan(without.shapes.length);
  });

  it('puts the path on a true-scale vertical section, so depth runs further than the departure', () => {
    const { s, e } = wellOf();
    const d = find('trajectory').draw!(s.ctxFor(e));
    const [x0, y0, x1, y1] = d.bounds;
    expect(y1 - y0).toBeGreaterThan(2000);
    expect(x1 - x0).toBeGreaterThan(1000);
    const labels = d.shapes.filter((q): q is Extract<PlanShape, { t: 'text' }> => q.t === 'text').map((q) => q.text).join('\n');
    for (const l of ['KOP', 'End of build', 'shoe', 'Packer', 'TD']) expect(labels, l).toContain(l);
  });

  it('lists the survey as a table that starts at the wellhead and ends at total depth', () => {
    const { s, e } = wellOf();
    const t = find('survey').table!(s.ctxFor(e));
    expect(t.columns).toHaveLength(8);
    expect(t.rows.length).toBeGreaterThan(20);
    for (const r of t.rows) {
      expect(r).toHaveLength(8);
      for (const c of r) expect(c).not.toMatch(/NaN|undefined/);
    }
    expect(t.rows[0]![0]).toBe('0.0');
    expect(Number(t.rows[t.rows.length - 1]![0])).toBeCloseTo(2800, 0);
    // Vertical section equals the departure, and the north and east parts rebuild it.
    const last = t.rows[t.rows.length - 1]!.map(Number);
    expect(Math.hypot(last[4]!, last[5]!)).toBeCloseTo(last[6]!, 0);
  });
});

describe('rock layers', () => {
  it('builds one translucent volume per formation, under the ground', () => {
    const s = createStore();
    const e = s.add({ type: 'oil.strata', points: [[0, 0], [100, 0], [100, 80], [0, 80]], params: { preset: 'carbonate', depth: 2500 } });
    const built = defOf('oil.strata').build(s.ctxFor(e));
    expect(built.parts.length).toBeGreaterThanOrEqual(4);
    for (const p of built.parts) {
      expect(p.nopick).toBe(true);
      expect(p.opacity).toBeGreaterThan(0);
      p.geometry.computeBoundingBox();
      expect(p.geometry.boundingBox!.max.y).toBeLessThanOrEqual(1e-6);
    }
  });

  it('keeps a big block out of the plan framing but a small one in it', () => {
    const s = createStore();
    const big = s.add({ type: 'oil.strata', points: [[0, 0], [900, 0], [900, 700], [0, 700]] });
    const small = s.add({ type: 'oil.strata', points: [[0, 0], [60, 0], [60, 40], [0, 40]] });
    const bb = planBounds(planOf(s.ctxFor(big)));
    const sb = planBounds(planOf(s.ctxFor(small)))!;
    expect(bb).toBeNull();
    expect(sb.maxX - sb.minX).toBeCloseTo(60, 6);
  });
});

describe('the wellhead and pressure control equipment', () => {
  it('stacks the BOP from the rating, rams and options, and fits it under the rig floor', () => {
    const p = getter({ params: {} } as Entity, { rating: '5k', rams: '3', annular: true, spool: true, closed: 'none' });
    expect(bopLayout(p).height).toBeCloseTo(6.4, 6);
    const slim = getter({ params: { rams: '1', annular: false, spool: false } } as unknown as Entity, { rating: '5k', rams: '3', annular: true, spool: true, closed: 'none' });
    expect(bopLayout(slim).height).toBeCloseTo(0.55 + 0.95 + 0.6, 6);
    const s = createStore();
    s.add({ type: 'oil.rig', x: 0, y: 0, params: { floorHeight: 8 } });
    const b = s.add({ type: 'oil.bop', x: 0.3, y: 0, params: {} });
    expect(rowText(defOf('oil.bop').calc!(b, s.ctxFor(b)))).toContain('Fits');
    const low = createStore();
    low.add({ type: 'oil.rig', x: 0, y: 0, params: { floorHeight: 4 } });
    const b2 = low.add({ type: 'oil.bop', x: 0, y: 0, params: {} });
    const row = defOf('oil.bop').calc!(b2, low.ctxFor(b2)).find((r) => r.label === 'Under the rig floor')!;
    expect(row.tone).toBe('danger');
  });

  it('turns closed preventers red and says what they do', () => {
    const s = createStore();
    const open = s.add({ type: 'oil.bop', x: 0, y: 0, params: { closed: 'none' } });
    const shut = s.add({ type: 'oil.bop', x: 10, y: 0, params: { closed: 'pipe' } });
    const colour = (e: Entity) => defOf('oil.bop').build(s.ctxFor(e)).parts.filter((q) => /operators/.test(q.name)).map((q) => q.color);
    expect(new Set(colour(open))).toEqual(new Set(['#2f9e44']));
    expect(new Set(colour(shut))).toEqual(new Set(['#2f9e44', '#d9480f']));
    expect(rowText(defOf('oil.bop').calc!(shut, s.ctxFor(shut)))).toMatch(/pipe rams/i);
  });

  it('reads the state of the Christmas tree from its valves and warns on over-pressure', () => {
    const s = createStore();
    const flow = s.add({ type: 'oil.tree', x: 0, y: 0 });
    const calc = (e: Entity) => defOf('oil.tree').calc!(e, s.ctxFor(e));
    expect(calc(flow).find((r) => r.label === 'Flow path')!.value).toBe('Open, can flow');
    const shut = s.add({ type: 'oil.tree', x: 5, y: 0, params: { wing: false } });
    expect(calc(shut).find((r) => r.label === 'Flow path')!.value).toBe('Shut in');
    const swab = s.add({ type: 'oil.tree', x: 10, y: 0, params: { swab: true } });
    expect(calc(swab).find((r) => r.label === 'Flow path')!.tone).toBe('warn');
    const hot = s.add({ type: 'oil.tree', x: 15, y: 0, params: { rating: '2k', pressure: 200 } });
    expect(calc(hot).find((r) => r.label === 'Gauge reading')!.tone).toBe('danger');
    const parts = defOf('oil.tree').build(s.ctxFor(shut)).parts;
    expect(parts.find((q) => q.name === 'Production wing wheel')!.color).toBe('#d9480f');
    expect(parts.find((q) => q.name === 'Lower master valve wheel')!.color).toBe('#2f9e44');
    // Bigger ratings stand taller.
    const tall = s.add({ type: 'oil.tree', x: 20, y: 0, params: { rating: '15k' } });
    const h = (e: Entity) => Math.max(...defOf('oil.tree').build(s.ctxFor(e)).parts.map((q) => { q.geometry.computeBoundingBox(); return q.geometry.boundingBox!.max.y; }));
    expect(h(tall)).toBeGreaterThan(h(flow));
  });

  it('sizes the accumulator unit', () => {
    const s = createStore();
    const a = s.add({ type: 'oil.accumulator', x: 0, y: 0, params: { bottles: '16' } });
    const rows = defOf('oil.accumulator').calc!(a, s.ctxFor(a));
    expect(rows[0]!.value).toContain('640');
    expect(rows[1]!.value).toContain('320');
  });
});

describe('rig and site calculations', () => {
  it('picks the longest stand a mast can handle', () => {
    const s = createStore();
    const calc = (h: number) => {
      const e = s.add({ type: 'oil.rig', x: 0, y: 0, params: { mastHeight: h } });
      return defOf('oil.rig').calc!(e, s.ctxFor(e)).find((r) => r.label === 'Longest stand that fits')!.value;
    };
    expect(calc(22)).toContain('Singles');
    expect(calc(30)).toContain('Doubles');
    expect(calc(42)).toContain('Triples');
    expect(calc(50)).toContain('Fourables');
    expect(calc(25)).toContain('Singles');
  });

  it('works out the output of a triplex mud pump', () => {
    const o = pumpOutput(152, 356, 80, 95);
    expect(o.flow).toBeCloseTo(1.4729, 3);
    expect(o.perStroke).toBeCloseTo(0.018411, 5);
    const s = createStore();
    const e = s.add({ type: 'oil.mudpump', x: 0, y: 0 });
    expect(rowText(defOf('oil.mudpump').calc!(e, s.ctxFor(e)))).toMatch(/1,?473 L\/min/);
  });

  it('moves the pumpjack as a four-bar linkage: front down at the top of the crank, up at the bottom', () => {
    for (let d = 0; d < 360; d += 5) expect(jackAngle((d * Math.PI) / 180).ok, `crank ${d}`).toBe(true);
    expect(jackAngle(Math.PI / 2).theta).toBeLessThan(-0.2);
    expect(jackAngle((3 * Math.PI) / 2).theta).toBeGreaterThan(0.2);
    expect(jackStroke()).toBeGreaterThan(1.3);
    expect(jackStroke()).toBeLessThan(2.2);
    const s = createStore();
    const a = s.add({ type: 'oil.pumpjack', x: 0, y: 0, params: { crank: 90 } });
    const b = s.add({ type: 'oil.pumpjack', x: 0, y: 0, params: { crank: 270 } });
    const top = (e: Entity) => defOf('oil.pumpjack').build(s.ctxFor(e)).parts.find((q) => q.name === 'Polished rod')!.geometry.boundingBox ?? (() => { const g = defOf('oil.pumpjack').build(s.ctxFor(e)).parts.find((q) => q.name === 'Polished rod')!.geometry; g.computeBoundingBox(); return g.boundingBox!; })();
    expect(top(b).max.y).toBeGreaterThan(top(a).max.y + 0.5);
  });

  it('sizes a storage tank, its dyke and a separator hold-up time', () => {
    const s = createStore();
    const t = s.add({ type: 'oil.tank', x: 0, y: 0, params: { diameter: 8, height: 7, fill: 50, dyke: true } });
    const rows = defOf('oil.tank').calc!(t, s.ctxFor(t));
    expect(rows[0]!.value).toContain('352');
    expect(rows.find((r) => r.label === 'Dyke holds')).toBeTruthy();
    const sep = s.add({ type: 'oil.separator', x: 0, y: 0, params: { diameter: 1.8, length: 6, liquid: 50, rate: 800 } });
    const time = defOf('oil.separator').calc!(sep, s.ctxFor(sep)).find((r) => r.label === 'Time in the vessel')!;
    expect(time.value).toContain('13.7');
    expect(time.tone).toBe('ok');
    const fast = s.add({ type: 'oil.separator', x: 0, y: 0, params: { diameter: 1.2, length: 3, liquid: 40, rate: 6000 } });
    expect(defOf('oil.separator').calc!(fast, s.ctxFor(fast)).find((r) => r.label === 'Time in the vessel')!.tone).toBe('warn');
  });

  it('shows the see-through views of tanks, vessels and mud tanks', () => {
    const s = createStore();
    for (const [type, extra] of [['oil.tank', 'Contents'], ['oil.separator', 'Oil layer'], ['oil.mudtank', 'Mud'], ['oil.mgs', 'Baffle plates']] as const) {
      const solid = s.add({ type, x: 0, y: 0, params: { cutaway: false } });
      const cut = s.add({ type, x: 20, y: 0, params: { cutaway: true } });
      expect(defOf(type).build(s.ctxFor(solid)).parts.map((q) => q.name), type).not.toContain(extra);
      expect(defOf(type).build(s.ctxFor(cut)).parts.map((q) => q.name), type).toContain(extra);
    }
  });

  it('holds the mud seal pressure of a gas separator', () => {
    const s = createStore();
    const e = s.add({ type: 'oil.mgs', x: 0, y: 0, params: { seal: 3.5, mud: 1200 } });
    const row = defOf('oil.mgs').calc!(e, s.ctxFor(e))[0]!;
    // 1200 kg/m3 x 9.80665 x 3.5 m = 0.41 bar
    expect(row.value).toContain('0.41 bar');
  });

  it('draws a flowline in the colour of what it carries, and buries it below the ground', () => {
    const s = createStore();
    const above = s.add({ type: 'oil.flowline', points: [[0, 0], [12, 0]], params: { service: 'gas', diameter: 100, burial: 0 } });
    const below = s.add({ type: 'oil.flowline', points: [[0, 5], [12, 5]], params: { service: 'water', diameter: 200, burial: 1.2 } });
    const bA = defOf('oil.flowline').build(s.ctxFor(above));
    const bB = defOf('oil.flowline').build(s.ctxFor(below));
    expect(bA.parts.find((q) => q.name === 'Pipe')!.color).toBe('#d9a400');
    expect(bA.parts.map((q) => q.name)).toContain('Supports');
    expect(bB.position![1]).toBeCloseTo(-1.2, 6);
    expect(bB.parts.map((q) => q.name)).not.toContain('Supports');
    const planB = planOf(s.ctxFor(below));
    expect(planB[0]).toMatchObject({ t: 'line', dash: '10 6' });
  });
});

describe('the oil scenes', () => {
  const byId = (id: string) => oil.templates!.find((t) => t.id === id)!;

  it('every scene builds, plans and keeps its wells inside the rock layers', () => {
    for (const t of oil.templates!) {
      const s = createStore();
      const ids = t.create(s, [100, 50]);
      expect(ids.length, t.id).toBeGreaterThanOrEqual(10);
      const rock = s.list().find((e) => e.type === 'oil.strata');
      expect(rock, t.id).toBeTruthy();
      for (const e of s.list()) {
        const def = getDef(e.type)!;
        expect(() => def.build(s.ctxFor(e)), `${t.id}: ${e.name ?? e.type}`).not.toThrow();
        if (e.type === 'oil.well') {
          const w = resolveWell(e);
          const a = (e.rotation * Math.PI) / 180;
          const end: [number, number] = [e.x + Math.sin(a) * w.stats.departure, e.y - Math.cos(a) * w.stats.departure];
          expect(inPoly(end, rock!.points!), `${t.id}: ${e.name} ends inside the rock`).toBe(true);
          expect(inPoly([e.x, e.y], rock!.points!), `${t.id}: ${e.name} starts inside the rock`).toBe(true);
          // The rock is deep enough for the well.
          expect(Number(rock!.params.depth), `${t.id}: rock depth`).toBeGreaterThan(w.stats.tvd);
        }
      }
    }
  });

  it('puts the scene where it was dropped', () => {
    const s = createStore();
    byId('oil.site.drilling').create(s, [200, -80]);
    const rig = s.list().find((e) => e.type === 'oil.rig')!;
    expect(Math.abs(rig.x - 200)).toBeLessThan(40);
    expect(Math.abs(rig.y + 80)).toBeLessThan(40);
  });

  it('puts the BOP and the well under the rig, and the BOP fits under its floor', () => {
    const s = createStore();
    byId('oil.site.drilling').create(s, [0, 0]);
    const at = (type: string) => s.list().find((e) => e.type === type)!;
    const rig = at('oil.rig');
    for (const t of ['oil.well', 'oil.bop']) {
      expect(at(t).x).toBeCloseTo(rig.x, 6);
      expect(at(t).y).toBeCloseTo(rig.y, 6);
    }
    const bop = at('oil.bop');
    const row = defOf('oil.bop').calc!(bop, s.ctxFor(bop)).find((r) => r.label === 'Under the rig floor')!;
    expect(row.tone).toBe('ok');
  });

  it('shows a gas kick shut in at the BOP with the numbers to kill it', () => {
    const s = createStore();
    byId('oil.site.kick').create(s, [0, 0]);
    const well = s.list().find((e) => e.type === 'oil.well')!;
    const bop = s.list().find((e) => e.type === 'oil.bop')!;
    expect(bop.params.closed).toBe('pipe');
    const rows = defOf('oil.well').calc!(well, s.ctxFor(well));
    expect(rows.find((r) => r.label === 'Kill mud density')).toBeTruthy();
    expect(rows.find((r) => r.label.startsWith('Influx density'))!.value).toContain('kg/m³');
    expect(rowText(rows)).toMatch(/Looks like gas/);
  });

  it('fans four wells out of one pad in different directions', () => {
    const s = createStore();
    byId('oil.site.pad').create(s, [0, 0]);
    const wells = s.list().filter((e) => e.type === 'oil.well');
    expect(wells).toHaveLength(4);
    expect(new Set(wells.map((w) => w.rotation)).size).toBeGreaterThanOrEqual(3);
    expect(wells.some((w) => w.params.profile === 'vertical')).toBe(true);
  });

  it('is one undo step per scene, in the registry of every built-in pack', () => {
    for (const t of oil.templates!) {
      const s = createStore();
      s.transact(() => t.create(s, [0, 0]));
      expect(s.list().length, t.id).toBeGreaterThan(10);
      s.undo();
      expect(s.list(), t.id).toHaveLength(0);
    }
    expect(builtinPacks.map((p) => p.id)).toContain('oil');
  });
});
