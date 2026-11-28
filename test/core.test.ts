import { beforeAll, describe, expect, it } from 'vitest';
import { createStore } from '../src/core/store';
import { registerBuiltinPacks } from '../src/packs';
import { validateDoc } from '../src/core/validate';
import { pickAt, pickInRect } from '../src/core/pick';
import { snapPoint } from '../src/core/snap';
import { hostAt } from '../src/core/plan';
import { dropSpec } from '../src/core/drop';
import { getDef } from '../src/core/registry';
import { bomCsv, bomRows } from '../src/core/bom';
import type { SceneDoc } from '../src/core/types';

beforeAll(() => registerBuiltinPacks());

const room = () => {
  const s = createStore();
  const w = s.add({ type: 'arch.wall', points: [[0, 0], [4, 0]] });
  const d = s.add({ type: 'arch.door', parentId: w.id, params: { offset: 2 } });
  return { s, w, d };
};

describe('store', () => {
  it('adds with defaults, then undoes and redoes', () => {
    const s = createStore();
    const w = s.add({ type: 'arch.wall', points: [[0, 0], [3, 0]] });
    expect(w.params.height).toBe(2.8);
    expect(s.list()).toHaveLength(1);
    s.undo();
    expect(s.list()).toHaveLength(0);
    s.redo();
    expect(s.list()).toHaveLength(1);
  });

  it('groups a transaction into one undo step', () => {
    const s = createStore();
    s.transact(() => {
      s.add({ type: 'arch.chair', x: 1, y: 1 });
      s.add({ type: 'arch.chair', x: 2, y: 2 });
      s.add({ type: 'arch.chair', x: 3, y: 3 });
    });
    expect(s.list()).toHaveLength(3);
    s.undo();
    expect(s.list()).toHaveLength(0);
  });

  it('a cancelled transaction restores the scene', () => {
    const s = createStore();
    const c = s.add({ type: 'arch.chair', x: 1, y: 1 });
    s.begin();
    s.moveBy([c.id], 5, 5);
    expect(s.get(c.id)!.x).toBe(6);
    s.cancel();
    expect(s.get(c.id)!.x).toBe(1);
  });

  it('removing a wall removes the doors it hosts', () => {
    const { s, w, d } = room();
    s.remove([w.id]);
    expect(s.get(d.id)).toBeUndefined();
    expect(s.list()).toHaveLength(0);
  });

  it('duplicates a wall together with its hosted door', () => {
    const { s, w } = room();
    const made = s.duplicate([w.id]);
    expect(made).toHaveLength(2);
    const copy = s.get(made[0]!)!;
    expect(copy.points![0]).toEqual([0.5, 0.5]);
    expect(s.childrenOf(copy.id)).toHaveLength(1);
  });

  it('round-trips through JSON without losing anything', () => {
    const { s } = room();
    const json = JSON.parse(JSON.stringify(s.toJSON()));
    const t = createStore();
    const v = t.load(json);
    expect(v.errors).toEqual([]);
    expect(v.warnings).toEqual([]);
    expect(t.toJSON().entities).toEqual(s.toJSON().entities);
  });

  it('reports history depth and lets undo cross a load boundary safely', () => {
    const { s } = room();
    expect(s.canUndo.value).toBe(true);
    s.load(s.toJSON());
    expect(s.canUndo.value).toBe(false);
  });
});

describe('validation', () => {
  it('rejects a document that is not a scene', () => {
    expect(validateDoc({ hello: 1 }).doc).toBeNull();
    expect(validateDoc(null).errors.length).toBeGreaterThan(0);
    expect(validateDoc({ schema: 'buildcanvas.scene', version: 2, entities: [] }).doc).toBeNull();
  });

  it('skips unknown components and repairs bad values, with a warning each', () => {
    const v = validateDoc({
      schema: 'buildcanvas.scene',
      version: 1,
      entities: [
        { id: 'a', type: 'nope.thing' },
        { id: 'w', type: 'arch.wall', points: [[0, 0], [1, 0]], params: { height: 'tall', thickness: 0.3 } },
        { id: 'w', type: 'arch.wall', points: [[0, 0], [0, 1]] },
        { id: 'bad', type: 'arch.wall', points: [[0, 0]] },
        { id: 'c', type: 'arch.chair', x: Number.NaN },
        { id: 'd', type: 'arch.door', parentId: 'missing' },
      ],
    });
    expect(v.doc).not.toBeNull();
    const ids = v.doc!.entities.map((e) => e.id);
    expect(ids).toHaveLength(3);
    expect(ids).toContain('w');
    const w = v.doc!.entities.find((e) => e.id === 'w')!;
    expect(w.params.height).toBe(2.8);
    expect(w.params.thickness).toBe(0.3);
    expect(v.warnings.length).toBeGreaterThanOrEqual(5);
    expect(v.doc!.entities.find((e) => e.type === 'arch.chair')!.x).toBe(0);
  });

  it('does not change the store when a document is invalid', () => {
    const { s } = room();
    const before = JSON.stringify(s.toJSON());
    expect(s.load({ schema: 'wrong' }).doc).toBeNull();
    expect(JSON.stringify(s.toJSON())).toBe(before);
  });
});

describe('picking, snapping and dropping', () => {
  it('prefers the wall over the slab under it, and furniture over the slab', () => {
    const s = createStore();
    const slab = s.add({ type: 'arch.slab', points: [[0, 0], [4, 0], [4, 3], [0, 3]] });
    const wall = s.add({ type: 'arch.wall', points: [[0, 0], [4, 0]] });
    const chair = s.add({ type: 'arch.chair', x: 2, y: 1.5 });
    expect(pickAt(s, [2, 0], 0.05)).toBe(wall.id);
    expect(pickAt(s, [2, 1.5], 0.05)).toBe(chair.id);
    expect(pickAt(s, [1, 2], 0.05)).toBe(slab.id);
    expect(pickAt(s, [10, 10], 0.05)).toBeNull();
  });

  it('marquee selection returns what the rectangle touches', () => {
    const s = createStore();
    const a = s.add({ type: 'arch.chair', x: 1, y: 1 });
    s.add({ type: 'arch.chair', x: 9, y: 9 });
    expect(pickInRect(s, { minX: 0, minY: 0, maxX: 2, maxY: 2 })).toEqual([a.id]);
  });

  it('snaps to existing end points first, then to the grid', () => {
    const { s } = room();
    expect(snapPoint(s, [3.96, 0.03], { step: 0.5, grid: true, reach: 0.1 })).toMatchObject({ p: [4, 0], kind: 'point' });
    expect(snapPoint(s, [1.26, 2.9], { step: 0.5, grid: true, reach: 0.05 })).toMatchObject({ p: [1.5, 3], kind: 'grid' });
    const o = snapPoint(s, [3, 3.4], { step: 0.5, grid: false, reach: 0.01, from: [0, 3], ortho: true });
    expect(o.kind).toBe('ortho');
    expect(o.p[1]).toBeCloseTo(3, 6);
  });

  it('only drops a door onto a wall, and records where along it', () => {
    const { s, w } = room();
    const door = getDef('arch.door')!;
    expect(dropSpec(door, [1, 3], (v) => v)).toBeNull();
    const host = hostAt(s.list(), [1.5, 0.05]);
    expect(host?.wall.id).toBe(w.id);
    const spec = dropSpec(door, [1.5, 0.05], (v) => v, host);
    expect(spec).toMatchObject({ type: 'arch.door', parentId: w.id, params: { offset: 1.5 } });
    expect(hostAt(s.list(), [1.5, 2])).toBeNull();
  });
});

describe('parts list', () => {
  it('lists every component and escapes CSV', () => {
    const s = createStore();
    s.add({ type: 'arch.chair', x: 1, y: 1, name: 'Chair "A", left' });
    const csv = bomCsv(bomRows(s));
    expect(csv.split('\n')).toHaveLength(2);
    expect(csv).toContain('"Chair ""A"", left"');
  });
});

describe('meta: the host\'s own fields survive a load and a save', () => {
  it('keeps unknown meta fields and the scene name', () => {
    const store = createStore();
    const v = store.load({
      schema: 'buildcanvas.scene', version: 1, unit: 'm', entities: [],
      meta: { name: 'Clinic', projectId: 'p-42', tags: ['a', 'b'], nested: { n: 1 } },
    });
    expect(v.errors).toEqual([]);
    store.add({ type: 'arch.wall', points: [[0, 0], [3, 0]] });
    const out = store.toJSON();
    expect(out.meta).toEqual({ name: 'Clinic', projectId: 'p-42', tags: ['a', 'b'], nested: { n: 1 } });
  });

  it('does not let a later scene inherit the earlier one\'s meta', () => {
    const store = createStore();
    store.load({ schema: 'buildcanvas.scene', version: 1, unit: 'm', entities: [], meta: { name: 'A', secret: 1 } });
    store.load({ schema: 'buildcanvas.scene', version: 1, unit: 'm', entities: [] });
    expect(store.toJSON().meta).toEqual({ name: 'Untitled scene' });
    store.clear();
    expect(store.toJSON().meta).toEqual({ name: 'Untitled scene' });
  });
});

describe('store.replace: swap the whole scene, undoably', () => {
  const docA = (): SceneDoc => ({ schema: 'buildcanvas.scene', version: 1, unit: 'm', entities: [], meta: { name: 'Alpha', owner: 'a' } });
  const docB = (): SceneDoc => ({
    schema: 'buildcanvas.scene',
    version: 1,
    unit: 'm',
    entities: [{ id: 'chair_1', type: 'arch.chair', x: 1, y: 2 } as never],
    levels: [{ id: 'L1', name: 'Ground floor', height: 3 }, { id: 'L2', name: 'Upstairs', height: 3 }] as never,
    settings: { ground: '#ccaa88' },
    meta: { name: 'Beta', owner: 'b' },
  });
  it('replaces the scene, name and meta, and Ctrl+Z brings the old one back', () => {
    const s = createStore();
    expect(s.load(docA()).doc).toBeTruthy();
    s.add({ type: 'arch.chair', x: 0, y: 0 });
    const before = JSON.stringify(s.toJSON());
    expect(s.replace(docB()).doc).toBeTruthy();
    expect(s.list().map((e) => e.id)).toEqual(['chair_1']);
    expect(s.state.name).toBe('Beta');
    expect(s.state.levels).toHaveLength(2);
    expect(s.state.settings.ground).toBe('#ccaa88');
    expect(s.canUndo.value).toBe(true);
    s.undo();
    expect(JSON.stringify(s.toJSON())).toBe(before);
    expect(s.state.name).toBe('Alpha');
    expect(s.state.meta.owner).toBe('a');
    s.redo();
    expect(s.state.name).toBe('Beta');
    expect(s.state.meta.owner).toBe('b');
    expect(s.list().map((e) => e.id)).toEqual(['chair_1']);
  });
  it('changes nothing when the document is invalid', () => {
    const s = createStore();
    s.add({ type: 'arch.chair', x: 0, y: 0 });
    const v = s.replace({ nope: 1 });
    expect(v.doc).toBeFalsy();
    expect(s.list()).toHaveLength(1);
    expect(s.canUndo.value).toBe(true); // the earlier add, not a replace
    s.undo();
    expect(s.list()).toHaveLength(0);
  });
  it('load still starts the history again, and renaming is still not part of undo', () => {
    const s = createStore();
    s.add({ type: 'arch.chair', x: 0, y: 0 });
    s.load(docB());
    expect(s.canUndo.value).toBe(false);
    s.state.name = 'Renamed';
    s.add({ type: 'arch.chair', x: 5, y: 5 });
    s.undo();
    expect(s.state.name).toBe('Renamed');
  });
});
