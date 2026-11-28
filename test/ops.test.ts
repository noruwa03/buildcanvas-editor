import { beforeAll, describe, expect, it } from 'vitest';
import { applyOps, assistantTools, catalog, type SceneOp } from '../src/core/ops';
import { createStore } from '../src/core/store';
import { validateDoc } from '../src/core/validate';
import { registerBuiltinPacks } from '../src/packs';

beforeAll(() => registerBuiltinPacks());

describe('the catalogue handed to an assistant', () => {
  // Read inside each test: the packs are registered in beforeAll, after describe bodies run.
  it('lists every component with its parameters and defaults', () => {
    const entries = catalog();
    expect(entries.length).toBeGreaterThan(100);
    const wall = entries.find((e) => e.type === 'arch.wall')!;
    expect(wall).toMatchObject({ label: 'Wall', pack: 'arch', kind: 'linear' });
    const height = wall.params.find((p) => p.key === 'height')!;
    expect(height.type).toBe('number');
    expect(typeof height.default).toBe('number');
    expect(height.min).toBeLessThan(height.max!);
  });

  it('includes select options as plain values', () => {
    const withOptions = catalog().flatMap((e) => e.params).find((p) => p.options);
    expect(withOptions).toBeDefined();
    expect(withOptions!.options!.every((o) => typeof o === 'string')).toBe(true);
  });

  it('can be sent as JSON', () => {
    expect(() => JSON.stringify(catalog())).not.toThrow();
  });
});

describe('tool definitions', () => {
  const tools = assistantTools();

  it('has the three tools a model needs', () => {
    expect(tools.map((t) => t.name)).toEqual(['add_component', 'update_component', 'remove_component']);
    for (const t of tools) {
      expect(t.input_schema.type).toBe('object');
      expect(t.input_schema.required.length).toBeGreaterThan(0);
    }
  });

  it('lets a model choose an id and name the wall for a door or window', () => {
    const add = tools.find((t) => t.name === 'add_component')!;
    expect(Object.keys(add.input_schema.properties)).toEqual(expect.arrayContaining(['type', 'id', 'parentId', 'points', 'params', 'style']));
    expect(add.description).toMatch(/parentId/);
  });
});

describe('applying operations', () => {
  it('adds, changes and removes components as one undo step', () => {
    const store = createStore();
    const r = applyOps(store, [
      { op: 'add', type: 'arch.wall', points: [[0, 0], [6, 0]], params: { height: 3 }, name: 'North wall' },
      { op: 'add', type: 'arch.wall', points: [[6, 0], [6, 4]] },
      { op: 'add', type: 'arch.slab', points: [[0, 0], [6, 0], [6, 4], [0, 4]] },
    ]);
    expect(r).toEqual({ applied: 3, errors: [], created: ['wall_1', 'wall_2', 'slab_1'] });
    expect(store.get('wall_1')).toMatchObject({ name: 'North wall', params: { height: 3 } });
    store.undo();
    expect(store.list()).toHaveLength(0);
    store.redo();
    expect(store.list()).toHaveLength(3);

    applyOps(store, [
      { op: 'update', id: 'wall_1', x: 1, params: { height: 2.5 }, name: 'Renamed' },
      { op: 'remove', id: 'wall_2' },
    ]);
    expect(store.get('wall_1')).toMatchObject({ x: 1, name: 'Renamed', params: { height: 2.5 } });
    expect(store.get('wall_2')).toBeUndefined();
    store.undo();
    expect(store.get('wall_2')).toBeDefined();
    expect(store.get('wall_1')!.name).toBe('North wall');
  });

  it('clamps numbers to the limits of the parameter', () => {
    const store = createStore();
    const r = applyOps(store, [{ op: 'add', type: 'arch.wall', points: [[0, 0], [3, 0]], params: { height: 9999, thickness: -5 } }]);
    expect(r.errors).toEqual([]);
    const wall = catalog().find((e) => e.type === 'arch.wall')!;
    const h = wall.params.find((p) => p.key === 'height')!;
    const t = wall.params.find((p) => p.key === 'thickness')!;
    expect(store.get('wall_1')!.params).toMatchObject({ height: h.max, thickness: t.min });
  });

  it('reports and skips what is wrong, and still applies the rest', () => {
    const store = createStore();
    const r = applyOps(store, [
      { op: 'add', type: 'nope.thing' },
      { op: 'add', type: 'arch.wall' },
      { op: 'add', type: 'arch.wall', points: [[0, 0], [3, 0]], params: { flavour: 1 } },
      { op: 'add', type: 'arch.wall', points: [[0, 0], [3, 0]], params: { height: 'tall' as unknown as number } },
      { op: 'update', id: 'ghost', x: 1 },
      { op: 'remove', id: 'ghost' },
    ]);
    // Four operations are skipped. Two walls are added but their bad parameter is left out and reported.
    expect(r.applied).toBe(2);
    expect(r.errors).toHaveLength(6);
    expect(r.errors.join('\n')).toMatch(/unknown component "nope.thing"/);
    expect(r.errors.join('\n')).toMatch(/needs plan points/);
    expect(r.errors.join('\n')).toMatch(/"flavour" is not a parameter/);
    expect(r.errors.join('\n')).toMatch(/"height" must be a number/);
    expect(r.errors.join('\n')).toMatch(/no component with id "ghost"/);
    expect(store.list()).toHaveLength(2);
  });

  it('rejects a select option that is not offered', () => {
    const store = createStore();
    const withSelect = catalog().find((e) => e.kind === 'point' && e.params.some((p) => p.type === 'select'))!;
    const key = withSelect.params.find((p) => p.type === 'select')!.key;
    const r = applyOps(store, [{ op: 'add', type: withSelect.type, params: { [key]: 'definitely-not-an-option' } }]);
    expect(r.errors.join(' ')).toMatch(new RegExp(`"${key}" must be one of`));
  });

  it('survives garbage without throwing', () => {
    const store = createStore();
    const r = applyOps(store, [null, 7, { op: 'explode' }, {}] as unknown as SceneOp[]);
    expect(r.applied).toBe(0);
    expect(r.errors).toHaveLength(4);
  });

  it('cleans a style, and null removes one', () => {
    const store = createStore();
    applyOps(store, [{ op: 'add', type: 'arch.wall', points: [[0, 0], [3, 0]], style: { fill: 'RED', opacity: 4 } }]);
    expect(store.get('wall_1')!.style).toEqual({ fill: '#ff0000', opacity: 1 });
    applyOps(store, [{ op: 'update', id: 'wall_1', style: null }]);
    expect(store.get('wall_1')!.style).toBeUndefined();
    applyOps(store, [{ op: 'update', id: 'wall_1', style: { fill: 'nope' } }]);
    expect(store.get('wall_1')!.style).toBeUndefined();
  });

  it('selects components', () => {
    const store = createStore();
    applyOps(store, [{ op: 'add', type: 'arch.wall', points: [[0, 0], [3, 0]] }, { op: 'select', ids: ['wall_1'] }]);
    expect(store.state.selection).toEqual(['wall_1']);
  });

  it('produces a scene that validates with no warnings', () => {
    const store = createStore();
    applyOps(store, [
      { op: 'add', type: 'arch.wall', id: 'front', points: [[0, 0], [6, 0]] },
      { op: 'add', type: 'arch.door', parentId: 'front', params: { offset: 2 } },
      { op: 'add', type: 'arch.slab', points: [[0, 0], [6, 0], [6, 4], [0, 4]] },
    ]);
    const v = validateDoc(store.toJSON());
    expect(v.errors).toEqual([]);
    expect(v.warnings).toEqual([]);
    expect(v.doc!.entities).toHaveLength(3);
  });
});

describe('doors and windows', () => {
  it('go on a wall named by id, even one added in the same batch', () => {
    const store = createStore();
    const r = applyOps(store, [
      { op: 'add', type: 'arch.wall', id: 'front', points: [[0, 0], [6, 0]] },
      { op: 'add', type: 'arch.door', parentId: 'front', params: { offset: 1.5, width: 0.9 } },
      { op: 'add', type: 'arch.window', parentId: 'front', params: { offset: 4 } },
    ]);
    expect(r.errors).toEqual([]);
    expect(r.created).toEqual(['front', 'door_1', 'window_1']);
    expect(store.get('door_1')).toMatchObject({ parentId: 'front', params: { offset: 1.5, width: 0.9 } });
    expect(store.childrenOf('front').map((e) => e.id).sort()).toEqual(['door_1', 'window_1']);
  });

  it('are removed with their wall, in one step, and come back on undo', () => {
    const store = createStore();
    applyOps(store, [
      { op: 'add', type: 'arch.wall', id: 'front', points: [[0, 0], [6, 0]] },
      { op: 'add', type: 'arch.door', parentId: 'front' },
    ]);
    applyOps(store, [{ op: 'remove', id: 'front' }]);
    expect(store.list()).toHaveLength(0);
    store.undo();
    expect(store.list()).toHaveLength(2);
  });

  it('need a wall: none given, a missing one, or something that is not a wall', () => {
    const store = createStore();
    applyOps(store, [{ op: 'add', type: 'arch.slab', id: 'floor', points: [[0, 0], [4, 0], [4, 4]] }]);
    const r = applyOps(store, [
      { op: 'add', type: 'arch.door' },
      { op: 'add', type: 'arch.door', parentId: 'missing' },
      { op: 'add', type: 'arch.door', parentId: 'floor' },
    ]);
    expect(r.applied).toBe(0);
    expect(r.errors[0]).toMatch(/needs "parentId"/);
    expect(r.errors[1]).toMatch(/needs "parentId"/);
    expect(r.errors[2]).toMatch(/is not a wall/);
    expect(store.list()).toHaveLength(1);
  });
});

describe('ids chosen by the caller', () => {
  it('are used, and a clash is refused rather than overwritten', () => {
    const store = createStore();
    const r = applyOps(store, [
      { op: 'add', type: 'arch.wall', id: 'a', points: [[0, 0], [3, 0]] },
      { op: 'add', type: 'arch.wall', id: 'a', points: [[0, 5], [3, 5]] },
    ]);
    expect(r.created).toEqual(['a']);
    expect(r.errors[0]).toMatch(/already exists/);
    expect(store.get('a')!.points).toEqual([[0, 0], [3, 0]]);
  });

  it('do not collide with the ids the editor makes later', () => {
    const store = createStore();
    applyOps(store, [{ op: 'add', type: 'arch.wall', id: 'wall_1', points: [[0, 0], [3, 0]] }]);
    const next = store.add({ type: 'arch.wall', points: [[0, 2], [3, 2]] });
    expect(next.id).toBe('wall_2');
  });
});
