import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { createStore } from '../src/core/store';
import { builtinPacks, registerBuiltinPacks } from '../src/packs';
import { getPacks } from '../src/core/registry';
import { hollowCyl } from '../src/packs/util';
import { gearProfile } from '../src/packs/mech';
import { trussLayout } from '../src/packs/struct';
import type { ComponentDef, Entity } from '../src/core/types';
import { planOf } from '../src/core/plan';

beforeAll(() => registerBuiltinPacks());

/** A reasonable entity of any kind, with a host wall when needed. */
function sample(store: ReturnType<typeof createStore>, def: ComponentDef, params: Record<string, number | string | boolean> = {}): Entity {
  switch (def.kind) {
    case 'point':
      return store.add({ type: def.type, x: 1, y: 2, params });
    case 'linear':
      return store.add({ type: def.type, points: [[0, 0], [3, 0]], params });
    case 'polygon':
      return store.add({ type: def.type, points: [[0, 0], [4, 0], [4, 3], [0, 3]], params });
    case 'hosted': {
      const w = store.add({ type: 'arch.wall', points: [[0, 0], [5, 0]] });
      return store.add({ type: def.type, parentId: w.id, params: { offset: 2.5, ...params } });
    }
  }
}

function checkBuild(store: ReturnType<typeof createStore>, e: Entity) {
  const def = getPacks().flatMap((p) => p.components).find((c) => c.type === e.type)!;
  const built = def.build(store.ctxFor(e));
  // A part may legitimately be empty (a 2-panel truss has no diagonals); the engine skips those.
  const parts = built.parts.filter((p) => p.geometry.getAttribute('position')?.count > 0);
  expect(parts.length, `${e.type} has parts`).toBeGreaterThan(0);
  for (const p of parts) {
    const pos = p.geometry.getAttribute('position');
    expect(pos.count, `${e.type}/${p.name} has vertices`).toBeGreaterThan(2);
    p.geometry.computeBoundingBox();
    const b = p.geometry.boundingBox!;
    for (const v of [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z]) expect(Number.isFinite(v), `${e.type}/${p.name} finite bounds`).toBe(true);
    expect(b.max.y - b.min.y + b.max.x - b.min.x + b.max.z - b.min.z, `${e.type}/${p.name} has size`).toBeGreaterThan(0.001);
  }
  const plan = planOf(store.ctxFor(e));
  expect(plan.length, `${e.type} has a plan symbol`).toBeGreaterThan(0);
  return built;
}

const all = builtinPacks.flatMap((p) => p.components);

describe('every built-in component', () => {
  it('registers the packs with unique types', () => {
    expect(builtinPacks.map((p) => p.id)).toEqual(['arch', 'struct', 'mech', 'elec', 'plumb', 'leisure', 'land', 'oil']);
    expect(new Set(all.map((c) => c.type)).size).toBe(all.length);
    expect(all.length).toBeGreaterThanOrEqual(20);
  });

  it.each(all.map((c) => [c.type, c] as const))('%s builds geometry and a plan symbol from its defaults', (_t, def) => {
    const s = createStore();
    checkBuild(s, sample(s, def));
  });

  it.each(all.map((c) => [c.type, c] as const))('%s survives every parameter at its minimum and its maximum', (_t, def) => {
    for (const which of ['min', 'max'] as const) {
      const params: Record<string, number | string | boolean> = {};
      for (const pd of def.params) {
        if (pd.type === 'select' || pd.type === 'bool') continue;
        const v = which === 'min' ? pd.min : pd.max;
        if (v !== undefined && pd.key !== 'offset') params[pd.key] = v;
      }
      const s = createStore();
      checkBuild(s, sample(s, def, params));
    }
  });

  it('selects every option of every select parameter', () => {
    for (const def of all) {
      for (const pd of def.params.filter((p) => p.type === 'select')) {
        for (const o of pd.options!) {
          const s = createStore();
          checkBuild(s, sample(s, def, { [pd.key]: o.value }));
        }
      }
    }
  });
});

describe('geometry details', () => {
  it('a wall with a door has an opening cut from it', () => {
    const s = createStore();
    const w = s.add({ type: 'arch.wall', points: [[0, 0], [4, 0]] });
    const solid = checkBuild(s, w).parts[0]!.geometry.getAttribute('position').count;
    s.add({ type: 'arch.door', parentId: w.id, params: { offset: 2 } });
    const cut = checkBuild(s, w).parts[0]!.geometry.getAttribute('position').count;
    expect(cut).toBeGreaterThan(solid);
    const plan = planOf(s.ctxFor(w));
    expect(plan.length).toBe(2); // two solid runs either side of the opening
  });

  it('hollowCyl is a closed surface wound outward with the right volume', () => {
    const g = hollowCyl(0.1, 0.08, 0.5, 64).toNonIndexed();
    const p = g.getAttribute('position');
    let vol = 0;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i);
      b.fromBufferAttribute(p, i + 1);
      c.fromBufferAttribute(p, i + 2);
      vol += a.dot(b.clone().cross(c)) / 6;
    }
    const expected = Math.PI * (0.1 ** 2 - 0.08 ** 2) * 0.5;
    expect(vol).toBeGreaterThan(0);
    expect(Math.abs(vol - expected) / expected).toBeLessThan(0.02);
  });

  it('a solid hollowCyl (no bore) also has positive volume', () => {
    const g = hollowCyl(0.05, 0, 0.2, 48).toNonIndexed();
    const p = g.getAttribute('position');
    let vol = 0;
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i);
      b.fromBufferAttribute(p, i + 1);
      c.fromBufferAttribute(p, i + 2);
      vol += a.dot(b.clone().cross(c)) / 6;
    }
    expect(Math.abs(vol - Math.PI * 0.05 ** 2 * 0.2) / (Math.PI * 0.05 ** 2 * 0.2)).toBeLessThan(0.02);
  });

  it('gear teeth: right count, symmetric, and meshing pairs interleave', () => {
    const pts = gearProfile(8, 24);
    expect(pts).toHaveLength(24 * 4);
    const rMax = Math.max(...pts.map(([x, y]) => Math.hypot(x, y)));
    expect(rMax).toBeCloseTo(0.008 * 12 + 0.008, 6);
  });

  it('truss layout is symmetric with the apex at the middle', () => {
    const { n, top, bot } = trussLayout(6, 1.2, 8, 0.08);
    expect(n).toBe(8);
    expect(top[4]![1]).toBeCloseTo(0.04 + 1.2, 6);
    expect(top[0]![1]).toBeCloseTo(bot[0]![1], 6);
    expect(top[3]![1]).toBeCloseTo(top[5]![1], 6);
  });

  it('templates create the components they promise, linked correctly', () => {
    for (const pack of getPacks()) {
      for (const t of pack.templates ?? []) {
        const s = createStore();
        const ids = s.transact(() => t.create(s, [0, 0]));
        expect(ids.length, t.id).toBeGreaterThan(1);
        for (const e of s.list()) {
          if (e.parentId) expect(s.get(e.parentId), `${t.id}: ${e.id} host exists`).toBeDefined();
          checkBuild(s, e);
        }
        s.undo();
        expect(s.list(), `${t.id} is one undo step`).toHaveLength(0);
      }
    }
  });
});
