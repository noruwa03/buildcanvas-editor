import { beforeAll, describe, expect, it } from 'vitest';
import { createStore } from '../src/core/store';
import { registerBuiltinPacks } from '../src/packs';
import { commitDraft, defaultImportOptions, getImportProvider, importProvidersFor, parseDxf, dxfToDraft, rasterToDraft, registerImportProvider, rasterToSegments } from '../src/importers';
import type { ImportDraft, ImportInput, RasterImage } from '../src/importers';
import { mimeOf } from '../src/importers/browser';

beforeAll(() => registerBuiltinPacks());

/** A blank RGBA canvas and a few drawing helpers, so tests need no image files or DOM. */
function canvas(w: number, h: number, bg = 255) {
  const data = new Uint8ClampedArray(w * h * 4).fill(bg);
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  const img: RasterImage = { width: w, height: h, data };
  const rect = (x0: number, y0: number, x1: number, y1: number, v = 0) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) for (let c = 0; c < 3; c++) data[(y * w + x) * 4 + c] = v;
  };
  return { img, rect };
}

/** 800 x 560 px plan, 10 m wide. Outer walls 16 px (0.2 m). One door gap and one wide window gap. */
function floorPlan(fg = 0) {
  const bg = fg === 0 ? 255 : 20;
  const { img, rect } = canvas(800, 560, bg);
  const T = 16;
  rect(60, 60, 740, 60 + T, fg); // top
  rect(60, 484, 120, 500, fg); // bottom, left piece
  rect(264, 484, 740, 500, fg); // bottom, right piece (1.8 m gap between = window)
  rect(60, 60, 60 + T, 500, fg); // left
  rect(724, 60, 740, 500, fg); // right
  rect(392, 60, 408, 240, fg); // interior wall, upper
  rect(392, 300, 408, 500, fg); // interior wall, lower (0.75 m gap between = door)
  return img;
}

const input = (raster: RasterImage, extra: Partial<ImportInput> = {}): ImportInput => ({ name: 'plan.png', mime: 'image/png', bytes: new ArrayBuffer(0), raster, ...extra });
const opts = { ...defaultImportOptions, imageWidthM: 10 };

describe('image import', () => {
  it('finds the walls, a door and a window in a clean plan', () => {
    const d = rasterToDraft(input(floorPlan()), opts);
    expect(d.stats).toMatchObject({ walls: 5, doors: 1, windows: 1, slabs: 1 });
    const walls = d.entities.filter((e) => e.type === 'arch.wall');
    for (const w of walls) expect(w.params!.thickness).toBeCloseTo(0.2, 1);
    const xs = walls.flatMap((w) => w.points!.map((p) => p[0]));
    expect(Math.min(...xs)).toBeCloseTo(0.8, 1);
    expect(Math.max(...xs)).toBeCloseTo(9.2, 1);
    const door = d.entities.find((e) => e.type === 'arch.door')!;
    expect(door.params!.width).toBeCloseTo(0.75, 1);
    const host = d.entities.find((e) => e.id === door.parentId)!;
    expect(host.type).toBe('arch.wall');
    // The door sits in the interior wall, at x = 5 m.
    expect(host.points![0]![0]).toBeCloseTo(5, 1);
    const win = d.entities.find((e) => e.type === 'arch.window')!;
    expect(win.params!.width).toBeCloseTo(1.8, 1);
  });

  it('corners close: every wall end meets another wall or the outline', () => {
    const d = rasterToDraft(input(floorPlan()), opts);
    const walls = d.entities.filter((e) => e.type === 'arch.wall');
    const top = walls.find((w) => w.points![0]![1] === w.points![1]![1] && Math.abs(w.points![0]![1] - 0.85) < 0.05)!;
    const left = walls.find((w) => w.points![0]![0] === w.points![1]![0] && Math.abs(w.points![0]![0] - 0.85) < 0.05)!;
    expect(top.points![0]![0]).toBeCloseTo(left.points![0]![0], 2);
    expect(top.points![0]![1]).toBeCloseTo(Math.min(left.points![0]![1], left.points![1]![1]), 2);
  });

  it('reads light lines on a dark background too', () => {
    const d = rasterToDraft(input(floorPlan(255)), opts);
    expect(d.stats).toMatchObject({ walls: 5, doors: 1, windows: 1 });
    expect(d.notes.join(' ')).toMatch(/inverted/);
  });

  it('turns double-line walls into single walls with the right thickness', () => {
    const { img, rect } = canvas(800, 560);
    // Two 2 px lines 18 px apart (centre to centre) around a rectangle: a 0.225 m wall at 0.0125 m/px.
    for (const [o, v] of [[60, 0], [78, 0]] as const) {
      rect(o + 0, o, 740 - o + 60, o + 2, v);
      rect(o, 500 - o + 60 - 2, 740 - o + 60, 500 - o + 60, v);
      rect(o, o, o + 2, 500 - o + 60, v);
      rect(740 - o + 60 - 2, o, 740 - o + 60, 500 - o + 60, v);
    }
    const d = rasterToDraft(input(img), { ...opts, addFloor: false });
    expect(d.stats.walls).toBe(4);
    for (const w of d.entities) expect(w.params!.thickness).toBeCloseTo(0.2, 1);
  });

  it('ignores thin dimension lines when the walls are thick', () => {
    const { img, rect } = canvas(800, 560);
    rect(60, 60, 740, 76); rect(60, 484, 740, 500); rect(60, 60, 76, 500); rect(724, 60, 740, 500);
    rect(60, 530, 740, 532); // a 2 px dimension line below the plan
    const d = rasterToDraft(input(img), { ...opts, addFloor: false });
    expect(d.stats.walls).toBe(4);
  });

  it('says so when it finds nothing', () => {
    const { img } = canvas(400, 300);
    const d = rasterToDraft(input(img), opts);
    expect(d.stats.walls).toBe(0);
    expect(d.warnings.join(' ')).toMatch(/No walls were found/);
  });

  it('scales with the stated width', () => {
    const a = rasterToDraft(input(floorPlan()), { ...opts, imageWidthM: 10 });
    const b = rasterToDraft(input(floorPlan()), { ...opts, imageWidthM: 20 });
    const x = (d: ImportDraft) => Math.max(...d.entities.filter((e) => e.type === 'arch.wall').flatMap((w) => w.points!.map((p) => p[0])));
    expect(x(b) / x(a)).toBeCloseTo(2, 1);
  });

  it('keeps the original picture as an underlay at the right scale', () => {
    const d = rasterToDraft(input(floorPlan(), { dataUrl: 'data:image/png;base64,AAAA', originalSize: { width: 1600, height: 1120 } }), opts);
    expect(d.underlay).toMatchObject({ w: 1600, h: 1120 });
    expect(d.underlay!.mPerPx).toBeCloseTo(10 / 1600, 6);
  });

  it('a noisy scan with specks still gives the walls', () => {
    const img = floorPlan();
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 400; i++) {
      const x = Math.floor(rnd() * 800);
      const y = Math.floor(rnd() * 560);
      for (let c = 0; c < 3; c++) img.data[(y * 800 + x) * 4 + c] = 40;
    }
    const d = rasterToDraft(input(img), opts);
    expect(d.stats.walls).toBe(5);
  });

  it('reports bars before cleanup so a caller can judge noise', () => {
    const r = rasterToSegments(floorPlan(), { imageWidthM: 10, sensitivity: 0.5 });
    expect(r.bars).toBeGreaterThanOrEqual(7);
    expect(r.inverted).toBe(false);
  });
});

const dxf = (rows: (string | number)[]) => rows.join('\n') + '\n';
const lw = (layer: string, pts: [number, number][], closed: boolean) => ['0', 'LWPOLYLINE', '8', layer, '90', pts.length, '70', closed ? 1 : 0, ...pts.flatMap(([x, y]) => ['10', x, '20', y])];

describe('DXF import', () => {
  const text = dxf([
    '0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', 4, '0', 'ENDSEC',
    '0', 'SECTION', '2', 'ENTITIES',
    ...lw('A-WALL', [[10000, 5000], [16000, 5000], [16000, 9000], [10000, 9000]], true),
    '0', 'LINE', '8', 'A-WALL', '10', 13000, '20', 5000, '30', 0, '11', 13000, '21', 9000, '31', 0,
    '0', 'INSERT', '8', 'A-DOOR', '2', 'DOOR_900', '10', 13000, '20', 7000,
    '0', 'CIRCLE', '8', 'A-DOOR', '10', 0, '20', 0, '40', 900,
    '0', 'TEXT', '8', 'NOTES', '10', 0, '20', 0, '1', 'hello',
    '0', 'ENDSEC', '0', 'EOF',
  ]);

  it('reads entities, layers and units', () => {
    const doc = parseDxf(text);
    expect(doc.insunits).toBe(4);
    expect(doc.polys).toHaveLength(1);
    expect(doc.polys[0]!.closed).toBe(true);
    expect(doc.lines).toHaveLength(1);
    expect(doc.inserts).toEqual([{ layer: 'A-DOOR', name: 'DOOR_900', at: [13000, 7000] }]);
    expect(doc.skipped).toEqual({ CIRCLE: 1, TEXT: 1 });
  });

  it('converts millimetres to a 6 x 4 m plan with a hosted door, starting at the origin', () => {
    const d = dxfToDraft(parseDxf(text), 'plan.dxf', defaultImportOptions);
    expect(d.stats).toMatchObject({ walls: 5, doors: 1, slabs: 1 });
    const pts = d.entities.filter((e) => e.type === 'arch.wall').flatMap((w) => w.points!);
    expect(Math.min(...pts.map((p) => p[0]))).toBeCloseTo(0, 2);
    expect(Math.max(...pts.map((p) => p[0]))).toBeCloseTo(6, 2);
    expect(Math.max(...pts.map((p) => p[1]))).toBeCloseTo(4, 2);
    const door = d.entities.find((e) => e.type === 'arch.door')!;
    const host = d.entities.find((e) => e.id === door.parentId)!;
    expect(host.points!.every((p) => Math.abs(p[0] - 3) < 0.01)).toBe(true); // the interior wall
    expect(d.notes.join(' ')).toMatch(/millimetres/);
    expect(d.notes.join(' ')).toMatch(/Not used: 1 CIRCLE, 1 TEXT/);
  });

  it('pairs the double lines CAD draws for a wall', () => {
    const body = [
      '0', 'SECTION', '2', 'ENTITIES',
      ...[0, 200].flatMap((o) => lw('WALLS', [[o, o], [5000 - o, o], [5000 - o, 4000 - o], [o, 4000 - o]], true)),
      '0', 'ENDSEC', '0', 'EOF',
    ];
    const d = dxfToDraft(parseDxf(dxf(body)), 'x.dxf', { ...defaultImportOptions, addFloor: false });
    expect(d.stats.walls).toBe(4);
    for (const w of d.entities) expect(w.params!.thickness).toBeCloseTo(0.2, 2);
  });

  it('warns when no layer looks like a wall layer, and uses all the lines', () => {
    const body = ['0', 'SECTION', '2', 'ENTITIES', ...lw('0', [[0, 0], [5, 0], [5, 4], [0, 4]], true), '0', 'ENDSEC', '0', 'EOF'];
    const d = dxfToDraft(parseDxf(dxf(body)), 'x.dxf', defaultImportOptions);
    expect(d.stats.walls).toBe(4);
    expect(d.warnings.join(' ')).toMatch(/every line was treated as a wall/);
  });

  it('refuses binary DXF with a clear message', () => {
    expect(() => parseDxf('AutoCAD Binary DXF\r\n')).toThrow(/Binary DXF/);
  });
});

describe('providers and committing a draft', () => {
  it('built-in providers pick files by type, and custom ones can be added', async () => {
    expect(importProvidersFor({ name: 'a.PNG', mime: 'image/png' }).map((p) => p.id)).toEqual(['local-image']);
    expect(importProvidersFor({ name: 'a.dxf', mime: '' }).map((p) => p.id)).toEqual(['local-dxf']);
    expect(importProvidersFor({ name: 'a.dwg', mime: '' })).toEqual([]);
    registerImportProvider({
      id: 'fake-ai',
      label: 'Fake AI',
      accepts: (f) => /\.(png|pdf)$/i.test(f.name),
      run: async (inp) => ({ source: inp.name, provider: 'fake-ai', entities: [], stats: { walls: 0, doors: 0, windows: 0, slabs: 0 }, warnings: [], notes: ['from ai'] }),
    });
    expect(importProvidersFor({ name: 'a.png', mime: 'image/png' }).map((p) => p.id)).toEqual(['local-image', 'fake-ai']);
    const draft = await getImportProvider('fake-ai')!.run(input(floorPlan()), defaultImportOptions);
    expect(draft.notes).toEqual(['from ai']);
  });

  it('commits as one undo step with fresh ids, links doors to their walls, and can run twice', () => {
    const s = createStore();
    const d = rasterToDraft(input(floorPlan(), { dataUrl: 'data:image/png;base64,AAAA' }), opts);
    const a = commitDraft(s, d);
    expect(a).toHaveLength(d.entities.length);
    expect(s.state.underlay).not.toBeNull();
    for (const e of s.list()) if (e.parentId) expect(s.get(e.parentId)?.type).toBe('arch.wall');
    const b = commitDraft(s, d);
    expect(new Set([...a, ...b]).size).toBe(a.length + b.length);
    expect(s.list()).toHaveLength(a.length + b.length);
    s.undo();
    expect(s.list()).toHaveLength(a.length);
    s.undo();
    expect(s.list()).toHaveLength(0);
  });

  it('skips a hosted entity whose wall is missing instead of failing', () => {
    const s = createStore();
    const ids = commitDraft(s, { source: 'x', provider: 'x', entities: [{ id: 'd1', type: 'arch.door', parentId: 'nope' }], stats: { walls: 0, doors: 0, windows: 0, slabs: 0 }, warnings: [], notes: [] });
    expect(ids).toEqual([]);
  });
});

describe('file type detection', () => {
  it('trusts the extension over the browser guess, so a DXF is never sent to the picture decoder', () => {
    expect(mimeOf('plan.dxf', 'image/vnd.dxf')).toBe('application/dxf');
    expect(mimeOf('PLAN.DXF', '')).toBe('application/dxf');
    expect(mimeOf('plan.png', '')).toBe('image/png');
    expect(mimeOf('scene.json', 'text/plain')).toBe('application/json');
  });
  it('falls back to the browser type, then to a generic one', () => {
    expect(mimeOf('plan.heic', 'image/heic')).toBe('image/heic');
    expect(mimeOf('plan', '')).toBe('application/octet-stream');
  });
  it('picks the right import provider for a DXF reported as an image', () => {
    const ids = importProvidersFor({ name: 'plan.dxf', mime: mimeOf('plan.dxf', 'image/vnd.dxf') }).map((p) => p.id);
    expect(ids).toContain('local-dxf');
    expect(ids).not.toContain('local-image');
  });
});
