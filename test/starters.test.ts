import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { lucide } from '../src/icons/lucide';
import { registerBuiltinPacks } from '../src/packs';
import { buildStarter, getStarter, getStarters, registerStarter, type Starter } from '../src/starters';
import { buildSceneObject } from '../src/three/headless';
import { createStore } from '../src/core/store';
import { validateDoc } from '../src/core/validate';
import type { Entity, SceneDoc, Vec2 } from '../src/core/types';

beforeAll(() => registerBuiltinPacks());

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BENIN = 'benin-modern-house';

describe('the start scene registry', () => {
  it('lists the Benin house first, and every start scene has what a picker needs', () => {
    const all = getStarters();
    expect(all[0]!.id).toBe(BENIN);
    expect(new Set(all.map((s) => s.id)).size).toBe(all.length);
    for (const s of all) {
      expect(s.label.length, `${s.id} label`).toBeGreaterThan(2);
      expect(s.blurb.length, `${s.id} blurb`).toBeGreaterThan(10);
      expect(s.group.length, `${s.id} group`).toBeGreaterThan(2);
      // An icon that is not in the set falls back to a plain box, which looks like a mistake in the picker.
      expect(Object.keys(lucide), `${s.id} icon "${s.icon}"`).toContain(s.icon);
    }
  });

  it('builds every start scene into a scene that validates, with no warnings', () => {
    for (const s of getStarters()) {
      const doc = buildStarter(s.id);
      expect(doc, s.id).not.toBeNull();
      const v = validateDoc(JSON.parse(JSON.stringify(doc)));
      expect(v.errors, `${s.id} errors`).toEqual([]);
      expect(v.warnings, `${s.id} warnings`).toEqual([]);
      expect(doc!.entities.length, s.id).toBeGreaterThan(0);
    }
  });

  it('finds a start scene by id and says no for an id it does not know', () => {
    expect(getStarter(BENIN)?.label).toBe('Benin modern house');
    expect(getStarter('nope')).toBeUndefined();
    expect(getStarter('')).toBeUndefined();
    expect(getStarter(undefined)).toBeUndefined();
    expect(buildStarter('nope')).toBeNull();
  });

  describe('adding your own', () => {
    it('registers a start scene that then builds and shows up in the list', () => {
      const mine: Starter = {
        id: 'test-one-wall',
        label: 'One wall',
        blurb: 'A single wall, for a test.',
        group: 'Tests',
        icon: 'box',
        build(store) {
          store.add({ type: 'arch.wall', points: [[0, 0], [4, 0]] });
          store.state.name = 'One wall';
        },
      };
      registerStarter(mine);
      expect(getStarters().map((s) => s.id)).toContain('test-one-wall');
      const doc = buildStarter('test-one-wall')!;
      expect(doc.entities).toHaveLength(1);
      expect(doc.meta?.name).toBe('One wall');
    });

    it('a start scene with the same id replaces the old one and keeps its place in the list', () => {
      const place = getStarters().findIndex((s) => s.id === 'test-one-wall');
      registerStarter({ id: 'test-one-wall', label: 'Two walls', blurb: 'Two walls, for a test.', group: 'Tests', icon: 'box', build(store) {
        store.add({ type: 'arch.wall', points: [[0, 0], [4, 0]] });
        store.add({ type: 'arch.wall', points: [[4, 0], [4, 3]] });
      } });
      expect(getStarters().findIndex((s) => s.id === 'test-one-wall')).toBe(place);
      expect(buildStarter('test-one-wall')!.entities).toHaveLength(2);
    });
  });
});

describe('the Benin modern house', () => {
  const doc = buildStarter(BENIN)!;
  const byType = (...types: string[]) => doc.entities.filter((e) => types.includes(e.type));
  const byId = new Map(doc.entities.map((e) => [e.id, e] as const));
  const length = (w: Entity) => {
    const [a, b] = w.points!;
    return Math.hypot(b![0] - a![0], b![1] - a![1]);
  };

  it('is a named, three-storey scene on a sand ground with a warm backdrop', () => {
    expect(doc.meta?.name).toBe('Benin modern house');
    expect(doc.levels?.map((l) => l.name)).toEqual(['Ground floor', 'First floor', 'Roof terrace']);
    expect(doc.settings?.ground).toBe('#dcc9a6');
    expect(doc.settings?.background).toMatchObject({ type: 'linear' });
  });

  it('has the amenities the brief asked for: trees, plants, TVs, roofs and more', () => {
    const want: Array<[string, string[], number]> = [
      ['trees', ['land.tree'], 4],
      ['palms', ['land.palm'], 8],
      ['shrubs and hedges', ['land.shrub', 'land.hedge'], 6],
      ['potted plants', ['land.potted'], 15],
      ['planters and beds', ['land.planter', 'land.bed'], 4],
      ['lawns', ['land.lawn'], 3],
      ['TVs', ['elec.tv', 'elec.tv_wall'], 4],
      ['ceiling fans', ['elec.fan'], 5],
      ['air conditioners', ['elec.ac_split', 'elec.ac_outdoor'], 6],
      ['roofs', ['arch.roof_shed', 'arch.roof_flat', 'arch.roof_pyramid'], 6],
      ['ceilings', ['arch.ceiling_flat', 'arch.ceiling_tray', 'arch.ceiling_coffered', 'arch.ceiling_beams'], 6],
      ['a swimming pool', ['leisure.pool'], 1],
      ['loungers', ['leisure.lounger'], 3],
      ['a water feature', ['land.pond', 'land.fountain'], 2],
      ['solar panels', ['elec.solar'], 1],
      ['water storage and supply', ['plumb.tank', 'plumb.tank_stand', 'plumb.borehole'], 3],
      ['bathroom fittings', ['plumb.shower', 'plumb.wc', 'plumb.basin'], 8],
      ['kitchen fittings', ['plumb.kitchen_sink'], 1],
      ['lights', ['elec.light_wall', 'elec.light_flush', 'elec.lamp_table', 'elec.chandelier', 'elec.pendant', 'land.lamp_post'], 25],
      ['beds', ['arch.bed'], 3],
      ['sofas and armchairs', ['arch.sofa'], 6],
      ['tables', ['arch.table'], 8],
      ['chairs', ['arch.chair'], 6],
      ['stairs', ['arch.stairs'], 1],
      ['doors', ['arch.door'], 12],
      ['windows', ['arch.window'], 12],
      ['a gate', ['land.gate'], 1],
      ['security cameras', ['elec.cctv'], 2],
      ['a generator', ['elec.generator'], 1],
      ['cars', ['land.car'], 2],
      ['a distribution board', ['elec.db'], 1],
      ['drainage', ['plumb.septic', 'plumb.manhole'], 2],
    ];
    for (const [label, types, min] of want) expect(byType(...types).length, label).toBeGreaterThanOrEqual(min);
  });

  it('uses more than one kind of roof and more than one kind of ceiling', () => {
    expect(new Set(byType('arch.roof_shed', 'arch.roof_flat', 'arch.roof_pyramid').map((e) => e.type)).size).toBeGreaterThanOrEqual(3);
    expect(new Set(byType('arch.ceiling_flat', 'arch.ceiling_tray', 'arch.ceiling_coffered', 'arch.ceiling_beams').map((e) => e.type)).size).toBeGreaterThanOrEqual(4);
  });

  it('puts every component on a level that exists, and hosted ones on a wall that exists', () => {
    const levels = new Set(doc.levels!.map((l) => l.id));
    for (const e of doc.entities) {
      if (e.level) expect(levels.has(e.level), `${e.name ?? e.type} level ${e.level}`).toBe(true);
      if (e.parentId) {
        const host = byId.get(e.parentId);
        expect(host, `${e.name ?? e.type} host`).toBeDefined();
        expect(host!.type, `${e.name ?? e.type} host type`).toBe('arch.wall');
      }
    }
  });

  it('keeps every door and window inside its wall, and clear of the others on that wall', () => {
    const spans = new Map<string, Array<[number, number, string]>>();
    for (const e of byType('arch.door', 'arch.window')) {
      const wall = byId.get(e.parentId!)!;
      const half = Number(e.params.width) / 2;
      const at = Number(e.params.offset);
      expect(at - half, `${e.name} starts inside its wall`).toBeGreaterThanOrEqual(-1e-6);
      expect(at + half, `${e.name} ends inside its wall`).toBeLessThanOrEqual(length(wall) + 1e-6);
      const list = spans.get(wall.id) ?? [];
      list.push([at - half, at + half, String(e.name)]);
      spans.set(wall.id, list);
    }
    for (const [wallId, list] of spans) {
      list.sort((a, b) => a[0] - b[0]);
      for (let i = 1; i < list.length; i++) {
        expect(list[i]![0], `${list[i - 1]![2]} and ${list[i]![2]} on ${byId.get(wallId)!.name}`).toBeGreaterThanOrEqual(list[i - 1]![1] - 1e-6);
      }
    }
  });

  it('stands everything on the plot: nothing outside the walls but the utility pole and its feed', () => {
    const outside = (p: Vec2) => p[0] < -21 || p[0] > 21 || p[1] < -15 || p[1] > 25;
    const strays: string[] = [];
    for (const e of doc.entities) {
      const pts: Vec2[] = e.points ?? [[e.x, e.y]];
      if (pts.some(outside)) strays.push(e.name ?? e.type);
    }
    expect(strays.sort()).toEqual(['Mains feed', 'Utility pole'].sort());
  });

  it('keeps the roof terrace for what stands on the roof', () => {
    const top = doc.levels![2]!.id;
    const onTop = doc.entities.filter((e) => e.level === top);
    expect(onTop.map((e) => e.type).sort()).toEqual(expect.arrayContaining(['elec.solar', 'plumb.tank', 'elec.ac_outdoor', 'land.potted']));
    // The terrace floor is the first-floor roof: its slab and parapet sit on top of the first floor's walls.
    const roof = byType('arch.roof_flat')[0]!;
    expect(roof.level).toBe(doc.levels![1]!.id);
    expect(roof.z).toBe(doc.levels![1]!.height);
  });

  it('ends the walls under the sloping roofs inside the thickness of the roof sheet', () => {
    const slope = byType('arch.roof_shed');
    expect(slope).toHaveLength(4);
    const north = slope.find((r) => r.name === 'North roof')!;
    const tan = Math.tan((Number(north.params.pitch) * Math.PI) / 180);
    const depth = Number(north.params.depth);
    const sheet = Number(north.params.thickness) / Math.cos((Number(north.params.pitch) * Math.PI) / 180);
    // The outer walls: their middle is 0.15 m in from the roof's high edge, where the sheet is highest.
    const highTop = north.z + (depth - 0.15) * tan;
    for (const name of ['North wall', 'East wall', 'West wall', 'South wall east', 'South wall west']) {
      const h = Number(byType('arch.wall').find((w) => w.name === name)!.params.height);
      expect(h, name).toBeLessThanOrEqual(highTop);
      expect(h, name).toBeGreaterThanOrEqual(highTop - sheet);
    }
    // The courtyard walls meet the roof 1.9 m in from its low edge.
    const courtTop = north.z + 1.9 * tan;
    for (const name of ['North court wall', 'South court wall', 'West court wall', 'East court wall']) {
      const h = Number(byType('arch.wall').find((w) => w.name === name)!.params.height);
      expect(h, name).toBeLessThanOrEqual(courtTop);
      expect(h, name).toBeGreaterThanOrEqual(courtTop - sheet);
    }
  });

  it('slopes the four roofs toward the courtyard, which leaves the roof open over it', () => {
    // A shed roof's low edge is on the local +y side. Rotated by the roof's turn, it must point at the middle of the court (0, 0).
    for (const r of byType('arch.roof_shed')) {
      const a = (Number(r.rotation) * Math.PI) / 180;
      const low: Vec2 = [-Math.sin(a), Math.cos(a)]; // local +y, turned clockwise by the roof's rotation
      const toCourt: Vec2 = [-r.x, -r.y];
      const dot = (low[0] * toCourt[0] + low[1] * toCourt[1]) / Math.hypot(...toCourt);
      expect(dot, `${r.name} slopes toward the court`).toBeGreaterThan(0.99);
    }
  });

  it('builds into finite 3D geometry that fits the plot', () => {
    const store = createStore();
    store.load(JSON.parse(JSON.stringify(doc)));
    const group = buildSceneObject(store);
    group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(group);
    for (const v of [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z]) expect(Number.isFinite(v)).toBe(true);
    expect(box.max.x - box.min.x).toBeLessThan(48);
    expect(box.max.z - box.min.z).toBeLessThan(48);
    expect(box.max.y).toBeGreaterThan(6); // the roof terrace stands 6 m up
    expect(box.max.y).toBeLessThan(12);
  });

  it('builds the same scene every time, so a saved copy of it never drifts', () => {
    const again = buildStarter(BENIN)!;
    expect(JSON.parse(JSON.stringify(again))).toEqual(JSON.parse(JSON.stringify(doc)));
  });

  it('matches samples/benin-modern-house.json, the copy a page can load with src (npm run build && node scripts/gen-samples.mjs)', () => {
    const file = JSON.parse(readFileSync(join(root, 'samples', `${BENIN}.json`), 'utf8')) as SceneDoc;
    expect(validateDoc(file).errors).toEqual([]);
    expect(file).toEqual(JSON.parse(JSON.stringify(doc)));
  });
});
