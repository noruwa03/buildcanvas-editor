import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createStore } from '../src/core/store';
import { builtinPacks, registerBuiltinPacks } from '../src/packs';
import { getDef } from '../src/core/registry';
import { buildingAt, ceilingFit, roofFit, stairFit, wallGroups } from '../src/core/fit';
import { dropSpec } from '../src/core/drop';
import { hostAt } from '../src/core/plan';
import type { Vec2 } from '../src/core/types';

beforeAll(() => registerBuiltinPacks());

const walls = (s: ReturnType<typeof createStore>, pts: Vec2[]) => pts.forEach((p, i) => s.add({ type: 'arch.wall', points: [p, pts[(i + 1) % pts.length]!] }));
const rect = (x: number, y: number, w: number, d: number): Vec2[] => [[x, y], [x + w, y], [x + w, y + d], [x, y + d]];

/** Volume of a closed mesh, by signed tetrahedra. */
function volume(g: THREE.BufferGeometry): number {
  const p = g.getAttribute('position');
  const idx = g.index;
  const n = idx ? idx.count : p.count;
  const at = (k: number) => new THREE.Vector3().fromBufferAttribute(p, idx ? idx.getX(k) : k);
  let v = 0;
  for (let i = 0; i + 2 < n; i += 3) v += at(i).dot(at(i + 1).cross(at(i + 2))) / 6;
  return Math.abs(v);
}

describe('walls and buildings', () => {
  it('groups walls that touch and keeps separate buildings apart', () => {
    const s = createStore();
    walls(s, rect(0, 0, 6, 4));
    walls(s, rect(20, 0, 3, 3));
    const groups = wallGroups(s.list());
    expect(groups.map((g) => g.length).sort()).toEqual([4, 4]);
  });

  it('finds the building around a point, the smallest first, and none when far away', () => {
    const s = createStore();
    walls(s, rect(0, 0, 10, 8));
    walls(s, rect(2, 2, 3, 3));
    expect(buildingAt(s.list(), [3, 3])!.box.maxX).toBe(5);
    expect(buildingAt(s.list(), [8, 6])!.box.maxX).toBe(10);
    expect(buildingAt(s.list(), [200, 200])).toBeNull();
    expect(buildingAt([], [0, 0])).toBeNull();
  });
});

describe('fit on drop', () => {
  it('sizes a roof to the building under the cursor and stands it on the walls', () => {
    const s = createStore();
    walls(s, rect(0, 0, 6, 4));
    const f = roofFit({ at: [3, 2], entities: s.list(), levelHeight: 3 })!;
    expect(f.x).toBe(3);
    expect(f.y).toBe(2);
    expect(f.z).toBe(2.8);
    expect(f.rotation).toBe(0);
    // the roof reaches the outer faces of the walls
    expect(f.params).toEqual({ width: 6.2, depth: 4.2 });
    expect(roofFit({ at: [3, 2], entities: [], levelHeight: 3 })).toBeNull();
  });

  it('turns the roof a quarter when the building is taller than it is wide', () => {
    const s = createStore();
    walls(s, rect(0, 0, 4, 6));
    const f = roofFit({ at: [2, 3], entities: s.list(), levelHeight: 3 })!;
    expect(f.rotation).toBe(90);
    expect(f.params).toEqual({ width: 6.2, depth: 4.2 });
  });

  it('puts a ceiling on the room slab and hangs it under the walls top', () => {
    const s = createStore();
    walls(s, rect(0, 0, 6, 4));
    s.add({ type: 'arch.slab', points: rect(0, 0, 6, 4) });
    const f = ceilingFit({ at: [3, 2], entities: s.list(), levelHeight: 3 })!;
    expect(f.params).toEqual({ width: 6, depth: 4 });
    expect(f.z).toBe(2.7);
    expect(ceilingFit({ at: [30, 30], entities: s.list(), levelHeight: 3 })).toBeNull();
  });

  it('gives a stair an even rise for the level height', () => {
    const f = stairFit({ at: [0, 0], entities: [], levelHeight: 3 })!;
    const p = f.params as { steps: number; rise: number };
    expect(p.steps).toBe(17);
    expect(p.steps * p.rise).toBeCloseTo(3, 3);
    expect(stairFit({ at: [0, 0], entities: [], levelHeight: 0 })).toBeNull();
  });

  it('drops a roof fitted to the house, and a plain one when there is no scene', () => {
    const s = createStore();
    walls(s, rect(0, 0, 6, 4));
    const def = getDef('arch.roof_hip')!;
    const snap = (v: number) => Math.round(v * 10) / 10;
    const fitted = dropSpec(def, [3.04, 2.01], snap, null, { entities: s.list(), levelHeight: 3 })!;
    expect(fitted.type).toBe('arch.roof_hip');
    expect(fitted.x).toBe(3);
    expect(fitted.z).toBe(2.8);
    expect((fitted.params as { width: number }).width).toBe(6.2);
    const plain = dropSpec(def, [3.04, 2.01], snap, null)!;
    expect(plain.z).toBeUndefined();
    expect(plain.x).toBe(3);
  });
});

describe('wall faces', () => {
  it('says which face of a wall the cursor is on', () => {
    const wall = createStore().add({ type: 'arch.wall', points: [[0, 0], [4, 0]] });
    expect(hostAt([wall], [2, 0.12])!.side).toBe(1);
    expect(hostAt([wall], [2, -0.12])!.side).toBe(-1);
    expect(hostAt([wall], [2, 3])).toBeNull();
  });
});

describe('overlays', () => {
  it('hides roofs and ceilings in 3D without touching walls', () => {
    const s = createStore();
    walls(s, rect(0, 0, 6, 4));
    const roof = s.add({ type: 'arch.roof_gable', x: 3, y: 2 });
    const wall = s.list()[0]!;
    expect(s.shownIn3D(roof)).toBe(true);
    s.state.view.overlays = false;
    expect(s.shownIn3D(roof)).toBe(false);
    expect(s.shownIn3D(wall)).toBe(true);
  });

  it('lifts the roof onto a new top storey instead of copying it', () => {
    const s = createStore();
    walls(s, rect(0, 0, 6, 4));
    s.add({ type: 'arch.roof_gable', x: 3, y: 2 });
    const up = s.addLevel({ copy: true })!;
    const roofs = s.list().filter((e) => e.type === 'arch.roof_gable');
    expect(roofs).toHaveLength(1);
    expect(s.levelIdOf(roofs[0]!)).toBe(up);
    expect(s.entitiesOnLevel(up).filter((e) => e.type === 'arch.wall')).toHaveLength(4);
    // a level added in the middle leaves the roof where it is
    const mid = createStore();
    walls(mid, rect(0, 0, 6, 4));
    mid.add({ type: 'arch.roof_gable', x: 3, y: 2 });
    const top = mid.addLevel()!;
    const between = mid.addLevel({ above: 'L1' })!;
    expect(mid.levelIdOf(mid.list().find((e) => e.type === 'arch.roof_gable')!)).toBe(top);
    expect(between).not.toBe(top);
  });
});

describe('ground cut-outs', () => {
  it('lets a pool and a pond cut the ground, and nothing else', () => {
    const s = createStore();
    const pool = s.add({ type: 'leisure.pool', points: rect(0, 0, 8, 4) });
    const pond = s.add({ type: 'land.pond', points: rect(10, 0, 3, 2) });
    const lawn = s.add({ type: 'land.lawn', points: rect(0, 6, 5, 5) });
    expect(getDef('leisure.pool')!.hole!(s.ctxFor(pool))).toEqual(rect(0, 0, 8, 4));
    expect(getDef('land.pond')!.hole!(s.ctxFor(pond))).toEqual(rect(10, 0, 3, 2));
    expect(getDef('land.lawn')!.hole).toBeUndefined();
    expect(lawn.points).toHaveLength(4);
    const broken = s.add({ type: 'leisure.pool', points: [[0, 0], [1, 1]] });
    expect(getDef('leisure.pool')!.hole!(s.ctxFor(broken))).toBeNull();
  });

  it('reports the volume of a pool from its outline and depth', () => {
    const s = createStore();
    const pool = s.add({ type: 'leisure.pool', points: rect(0, 0, 8, 4), params: { depth: 1.5, freeboard: 0.15 } });
    const rows = getDef('leisure.pool')!.calc!(pool, s.ctxFor(pool));
    expect(rows.find((r) => r.label === 'Water surface')!.value).toBe('32.0 m²');
    expect(rows.find((r) => r.label === 'Water volume')!.value).toBe('43.2 m³');
    expect(rows.find((r) => r.label === 'Edge length')!.value).toBe('24.0 m');
  });
});

describe('gates', () => {
  it('cut an opening in the wall they stand in, as tall as the gate', () => {
    const s = createStore();
    const wall = s.add({ type: 'arch.wall', points: [[0, 0], [10, 0]], params: { thickness: 0.2, height: 2.8 } });
    const solid = volume(getDef('arch.wall')!.build(s.ctxFor(wall)).parts[0]!.geometry);
    // a wall runs half its thickness past each end, so that corners close
    expect(solid).toBeCloseTo(10.2 * 2.8 * 0.2, 2);
    s.add({ type: 'land.gate', parentId: wall.id, params: { width: 3, height: 2, offset: 5 } });
    const open = volume(getDef('arch.wall')!.build(s.ctxFor(s.get(wall.id)!)).parts[0]!.geometry);
    // 7.2 m of full wall, plus the 0.8 m of wall left above a 2 m gate
    expect(open).toBeCloseTo((7.2 * 2.8 + 3 * 0.8) * 0.2, 2);
  });

  it('build and plan with a wall, and not without one', () => {
    const s = createStore();
    const wall = s.add({ type: 'arch.wall', points: [[0, 0], [10, 0]] });
    for (const style of ['double', 'sliding', 'single']) {
      const g = s.add({ type: 'land.gate', parentId: wall.id, params: { style, width: 3, offset: 5 } });
      const def = getDef('land.gate')!;
      expect(def.build(s.ctxFor(g)).parts.length).toBeGreaterThan(1);
      expect(def.plan(s.ctxFor(g)).length).toBeGreaterThan(2);
    }
    const lone = s.add({ type: 'land.gate', params: { width: 3 } });
    expect(getDef('land.gate')!.build(s.ctxFor(lone)).parts).toHaveLength(0);
  });
});

describe('landscape', () => {
  it('plants a garden bed the same way every time, and thins it on a big bed', () => {
    const s = createStore();
    const a = s.add({ type: 'land.bed', points: rect(0, 0, 4, 1.5) });
    const def = getDef('land.bed')!;
    const count = (e: typeof a) => def.build(s.ctxFor(e)).parts.find((p) => p.name === 'Plants')!.geometry.getAttribute('position').count;
    expect(count(a)).toBe(count(a));
    expect(count(a)).toBeGreaterThan(0);
    const big = s.add({ type: 'land.bed', points: rect(0, 0, 60, 60), params: { spacing: 0.2 } });
    // the cap keeps a huge bed to a sensible number of plants
    expect(count(big)).toBeLessThan(450 * 600);
  });
});

describe('templates', () => {
  it('every template makes components that all build and plan', () => {
    let count = 0;
    for (const pack of builtinPacks) {
      for (const t of pack.templates ?? []) {
        count++;
        const s = createStore();
        const ids = t.create(s, [0, 0]);
        expect(ids.length, t.id).toBeGreaterThanOrEqual(3);
        expect(new Set(ids).size, t.id).toBe(ids.length);
        for (const id of ids) {
          const e = s.get(id)!;
          const def = getDef(e.type);
          expect(def, `${t.id}: ${e.type}`).toBeTruthy();
          expect(() => def!.build(s.ctxFor(e)), `${t.id}: ${e.type}`).not.toThrow();
          expect(() => def!.plan(s.ctxFor(e)), `${t.id}: ${e.type}`).not.toThrow();
        }
        const parts = ids.flatMap((id) => getDef(s.get(id)!.type)!.build(s.ctxFor(s.get(id)!)).parts);
        expect(parts.length, t.id).toBeGreaterThan(0);
      }
    }
    expect(count).toBeGreaterThanOrEqual(9);
  });

  it('builds a two-storey house across two levels, with a roof on top and a hole for the stair', () => {
    const s = createStore();
    const t = builtinPacks.find((p) => p.id === 'arch')!.templates!.find((x) => x.id === 'arch.house2')!;
    const ids = t.create(s, [0, 0]);
    expect(s.state.levels).toHaveLength(2);
    // building does not move the person off the level they were editing
    expect(s.state.activeLevel).toBe('L1');
    const on = (level: string) => s.entitiesOnLevel(level);
    expect(on('L1').filter((e) => e.type === 'arch.wall')).toHaveLength(5);
    expect(on('L2').filter((e) => e.type === 'arch.wall')).toHaveLength(5);
    expect(on('L1').some((e) => e.type === 'arch.stairs')).toBe(true);
    const roof = s.list().find((e) => e.type === 'arch.roof_gable')!;
    expect(s.levelIdOf(roof)).toBe('L2');
    expect(roof.z).toBe(2.8);
    expect((roof.params as { width: number }).width).toBe(10.2);
    const slabs = on('L2').filter((e) => e.type === 'arch.slab');
    expect(slabs).toHaveLength(1);
    // the first-floor slab is the footprint less the stair opening (70 m2 less 1.4 x 4.8)
    expect(slabs[0]!.points!.length).toBe(8);
    expect(ids.every((id) => s.get(id))).toBe(true);
    // the stair rises exactly one storey
    const stairs = on('L1').find((e) => e.type === 'arch.stairs')!;
    const p = stairs.params as { steps: number; rise: number };
    expect(p.steps * p.rise).toBeCloseTo(3, 2);
  });

  it('builds above the active level, so a house can sit on an existing floor', () => {
    const s = createStore();
    s.addLevel();
    const t = builtinPacks.find((p) => p.id === 'arch')!.templates!.find((x) => x.id === 'arch.house2')!;
    t.create(s, [0, 0]);
    expect(s.state.levels).toHaveLength(3);
    expect(s.entitiesOnLevel('L2').some((e) => e.type === 'arch.wall')).toBe(true);
    expect(s.entitiesOnLevel('L3').some((e) => e.type === 'arch.wall')).toBe(true);
    expect(s.entitiesOnLevel('L1')).toHaveLength(0);
  });
});
