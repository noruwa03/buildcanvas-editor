import { beforeAll, describe, expect, it } from 'vitest';
import { createStore } from '../src/core/store';
import { builtinPacks, registerBuiltinPacks } from '../src/packs';
import { validateDoc } from '../src/core/validate';
import { buildEntity } from '../src/three/build';
import { MaterialSet } from '../src/three/materials';
import { elevationOf, levelAtElevation, levelElevations, levelName } from '../src/core/levels';

beforeAll(() => registerBuiltinPacks());

const house = () => {
  const s = createStore();
  const pts: [number, number][] = [[0, 0], [6, 0], [6, 4], [0, 4]];
  pts.forEach((p, i) => s.add({ type: 'arch.wall', points: [p, pts[(i + 1) % 4]!] }));
  const w = s.list()[0]!;
  s.add({ type: 'arch.door', parentId: w.id, params: { offset: 2 } });
  s.add({ type: 'arch.slab', points: pts });
  return s;
};

describe('levels', () => {
  it('starts with one ground level and writes no level on entities', () => {
    const s = createStore();
    expect(s.state.levels).toHaveLength(1);
    expect(s.state.activeLevel).toBe('L1');
    const w = s.add({ type: 'arch.wall', points: [[0, 0], [2, 0]] });
    expect(w.level).toBeUndefined();
    expect(s.toJSON().levels).toBeUndefined();
  });

  it('adds a level above, makes it active and puts new components on it', () => {
    const s = house();
    const id = s.addLevel();
    expect(id).toBe('L2');
    expect(s.state.levels.map((l) => l.name)).toEqual(['Ground floor', 'First floor']);
    expect(s.state.activeLevel).toBe('L2');
    const c = s.add({ type: 'arch.chair', x: 1, y: 1 });
    expect(c.level).toBe('L2');
    expect(s.levelZOf(c)).toBe(3);
    expect(s.levelIdOf(s.list()[0]!)).toBe('L1');
  });

  it('copies a level up with its doors, and gives the copies new ids', () => {
    const s = house();
    const before = s.list().length;
    const id = s.addLevel({ copy: true })!;
    const up = s.entitiesOnLevel(id);
    expect(up.length).toBe(before - 1); // the door is hosted, so it is not counted on its own
    const walls = up.filter((e) => e.type === 'arch.wall');
    expect(walls).toHaveLength(4);
    const door = s.list().filter((e) => e.type === 'arch.door');
    expect(door).toHaveLength(2);
    const hosts = new Set(door.map((d) => d.parentId));
    expect(hosts.size).toBe(2);
    expect(new Set(s.list().map((e) => e.id)).size).toBe(s.list().length);
    // A hosted component stands where its wall does.
    const upDoor = door.find((d) => d.parentId !== s.list()[0]!.id)!;
    expect(s.levelIdOf(upDoor)).toBe(id);
    expect(s.levelZOf(upDoor)).toBe(3);
  });

  it('changing a height moves every level above it', () => {
    const s = createStore();
    s.addLevel();
    s.addLevel();
    expect(levelElevations(s.state.levels)).toEqual([0, 3, 6]);
    s.setLevelHeight('L1', 4.5);
    expect(levelElevations(s.state.levels)).toEqual([0, 4.5, 7.5]);
    expect(s.levelElevation('L3')).toBe(7.5);
    s.setLevelHeight('L1', 99999);
    expect(s.state.levels[0]!.height).toBe(30);
  });

  it('deleting a level removes what stands on it and keeps one level at least', () => {
    const s = house();
    const id = s.addLevel({ copy: true })!;
    const total = s.list().length;
    expect(s.removeLevel(id)).toBe(true);
    expect(s.list().length).toBeLessThan(total);
    expect(s.list().every((e) => s.levelIdOf(e) === 'L1')).toBe(true);
    expect(s.state.activeLevel).toBe('L1');
    expect(s.removeLevel('L1')).toBe(false);
    expect(s.state.levels).toHaveLength(1);
  });

  it('undo and redo cover adding and deleting levels', () => {
    const s = house();
    s.addLevel({ copy: true });
    const n = s.list().length;
    s.undo();
    expect(s.state.levels).toHaveLength(1);
    expect(s.list().length).toBeLessThan(n);
    s.redo();
    expect(s.state.levels).toHaveLength(2);
    expect(s.list().length).toBe(n);
  });

  it('moves components between levels', () => {
    const s = house();
    s.addLevel();
    const c = s.add({ type: 'arch.chair', x: 1, y: 1 });
    s.setActiveLevel('L1');
    s.moveToLevel([c.id], 'L1');
    expect(s.levelIdOf(s.get(c.id)!)).toBe('L1');
  });

  it('decides what the 3D view shows', () => {
    const s = house();
    s.addLevel();
    s.addLevel();
    const e1 = s.list()[0]!;
    const c2 = s.add({ type: 'arch.chair', x: 1, y: 1, level: 'L2' });
    const c3 = s.add({ type: 'arch.chair', x: 1, y: 1, level: 'L3' });
    s.setActiveLevel('L2');
    s.state.view.levels = 'all';
    expect([e1, c2, c3].map((e) => s.shownIn3D(e))).toEqual([true, true, true]);
    s.state.view.levels = 'upto';
    expect([e1, c2, c3].map((e) => s.shownIn3D(e))).toEqual([true, true, false]);
    s.state.view.levels = 'only';
    expect([e1, c2, c3].map((e) => s.shownIn3D(e))).toEqual([false, true, false]);
  });

  it('keeps the selection to the level being edited', () => {
    const s = house();
    s.addLevel();
    s.setActiveLevel('L1');
    s.select([s.list()[0]!.id]);
    s.setActiveLevel('L2');
    expect(s.state.selection).toEqual([]);
  });

  it('survives a save and load, and rejects bad level references', () => {
    const s = house();
    s.addLevel({ copy: true, name: 'Penthouse', height: 3.4 });
    const doc = s.toJSON();
    expect(doc.levels).toHaveLength(2);
    const t = createStore();
    const v = t.load(doc);
    expect(v.errors).toEqual([]);
    expect(t.state.levels[1]).toMatchObject({ name: 'Penthouse', height: 3.4 });
    expect(t.list().length).toBe(s.list().length);
    expect(t.state.activeLevel).toBe('L1');

    const bad = JSON.parse(JSON.stringify(doc));
    bad.entities[0].level = 'L9';
    const r = validateDoc(bad);
    expect(r.doc!.entities[0]!.level).toBeUndefined();
    expect(r.warnings.join(' ')).toContain('level "L9"');

    const dup = validateDoc({ ...doc, levels: [{ id: 'A', name: 'x', height: 3 }, { id: 'A', name: '', height: -4 }, 7] });
    expect(dup.doc!.levels).toHaveLength(2);
    expect(dup.doc!.levels![0]!.id).not.toBe(dup.doc!.levels![1]!.id);
    expect(dup.doc!.levels![1]!.height).toBeGreaterThan(0);
  });

  it('lifts what is built to the floor of its level', () => {
    const s = createStore();
    s.addLevel();
    s.addLevel();
    const wall = s.add({ type: 'arch.wall', points: [[0, 0], [4, 0]], level: 'L3' });
    const chair = s.add({ type: 'arch.chair', x: 1, y: 1, level: 'L2' });
    const mats = new MaterialSet();
    expect(buildEntity(s.ctxFor(wall), mats, { edges: false })!.group.position.y).toBeCloseTo(6);
    expect(buildEntity(s.ctxFor(chair), mats, { edges: false })!.group.position.y).toBeCloseTo(3);
  });

  it('helpers agree with each other', () => {
    const lv = [{ id: 'a', name: 'a', height: 3 }, { id: 'b', name: 'b', height: 2.5 }, { id: 'c', name: 'c', height: 3 }];
    expect(elevationOf(lv, 'c')).toBe(5.5);
    expect(elevationOf(lv, 'missing')).toBe(0);
    expect(levelAtElevation(lv, 3.02)).toBe('b');
    expect(levelAtElevation(lv, 5.4)).toBe('b');
    expect(levelAtElevation(lv, 9)).toBe('c');
    expect(levelName(0)).toBe('Ground floor');
    expect(levelName(2)).toBe('Second floor');
    expect(levelName(30)).toBe('Level 30');
  });
});

describe('round trip', () => {
  it('keeps the level a template wrote on a single-level scene, with no warning', () => {
    const s = createStore();
    s.add({ type: 'arch.wall', points: [[0, 0], [2, 0]], level: 'L1' });
    const doc = s.toJSON();
    expect(doc.levels).toBeUndefined();
    const again = validateDoc(JSON.parse(JSON.stringify(doc)));
    expect(again.warnings).toEqual([]);
    expect(again.doc!.entities[0]!.level).toBe('L1');
  });

  it('still reports a level that is not there', () => {
    const s = createStore();
    s.add({ type: 'arch.wall', points: [[0, 0], [2, 0]], level: 'L9' });
    const v = validateDoc(JSON.parse(JSON.stringify(s.toJSON())));
    expect(v.warnings.join(' ')).toContain('level "L9" does not exist');
    expect(v.doc!.entities[0]!.level).toBeUndefined();
  });

  it('every template survives toJSON and load without repairs', () => {
    for (const pack of builtinPacks) {
      for (const t of pack.templates ?? []) {
        const s = createStore();
        s.transact(() => void t.create(s, [0, 0]));
        const doc = JSON.parse(JSON.stringify(s.toJSON()));
        const v = validateDoc(doc);
        expect(v.errors, t.id).toEqual([]);
        expect(v.warnings, t.id).toEqual([]);
        expect(v.doc!.entities.length, t.id).toBe(s.list().length);
      }
    }
  });
});

describe('rotateBy', () => {
  it('turns a point component on the spot', () => {
    const s = createStore();
    const c = s.add({ type: 'arch.chair', x: 2, y: 3, rotation: 350 });
    s.rotateBy([c.id], 90);
    expect(s.get(c.id)).toMatchObject({ x: 2, y: 3, rotation: 80 });
  });

  it('swings a wall about its middle', () => {
    const s = createStore();
    const w = s.add({ type: 'arch.wall', points: [[0, 0], [4, 0]] });
    s.rotateBy([w.id], 90);
    const p = s.get(w.id)!.points!;
    expect(p[0]![0]).toBeCloseTo(2);
    expect(p[0]![1]).toBeCloseTo(-2);
    expect(p[1]![0]).toBeCloseTo(2);
    expect(p[1]![1]).toBeCloseTo(2);
  });

  it('turns a group about its shared centre, and moves the point components with it', () => {
    const s = createStore();
    const a = s.add({ type: 'arch.chair', x: 0, y: 0 });
    const b = s.add({ type: 'arch.chair', x: 4, y: 0 });
    s.rotateBy([a.id, b.id], 180);
    expect(s.get(a.id)!.x).toBeCloseTo(4);
    expect(s.get(b.id)!.x).toBeCloseTo(0);
    expect(s.get(a.id)!.rotation).toBe(180);
  });

  it('is one undo step and skips locked components', () => {
    const s = createStore();
    const a = s.add({ type: 'arch.chair', x: 0, y: 0 });
    const b = s.add({ type: 'arch.chair', x: 1, y: 0, locked: true });
    s.rotateBy([a.id, b.id], 45);
    expect(s.get(b.id)!.rotation).toBe(0);
    expect(s.get(a.id)!.rotation).toBe(45);
    s.undo();
    expect(s.get(a.id)!.rotation).toBe(0);
  });
});
