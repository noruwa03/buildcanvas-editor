import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createStore } from '../src/core/store';
import { registerBuiltinPacks } from '../src/packs';
import { buildSceneObject, exportGLB, exportOBJ } from '../src/three/headless';
import { getStarters } from '../src/starters';

beforeAll(() => registerBuiltinPacks());

function sceneStore(id: string) {
  const s = createStore();
  getStarters().find((x) => x.id === id)!.build(s);
  return s;
}

describe('headless rendering (no DOM, no WebGL)', () => {
  it.each(getStarters().map((s) => [s.id] as const))('builds the %s scene into finite geometry', (id) => {
    const s = sceneStore(id);
    const group = buildSceneObject(s);
    group.updateMatrixWorld(true);
    let meshes = 0;
    group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes++;
    });
    expect(meshes).toBeGreaterThan(s.list().length - 1);
    const box = new THREE.Box3().setFromObject(group);
    expect(box.isEmpty()).toBe(false);
    for (const v of [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z]) expect(Number.isFinite(v)).toBe(true);
  });

  it('puts the studio walls where the plan says', () => {
    const s = sceneStore('studio');
    const box = new THREE.Box3().setFromObject(buildSceneObject(s));
    // 6 x 4 m room, 0.2 m walls, 2.8 m high.
    expect(box.max.x - box.min.x).toBeCloseTo(6.2, 1);
    expect(box.max.z - box.min.z).toBeCloseTo(4.2, 1);
    expect(box.max.y).toBeCloseTo(2.8, 1);
  });

  it('the exploded view lifts layers apart', () => {
    const s = sceneStore('studio');
    const a = new THREE.Box3().setFromObject(buildSceneObject(s, { explode: 0 }));
    const b = new THREE.Box3().setFromObject(buildSceneObject(s, { explode: 1 }));
    expect(b.max.y).toBeGreaterThan(a.max.y + 0.5);
  });

  it('hidden entities are left out unless asked for', () => {
    const s = sceneStore('studio');
    const chair = s.list().find((e) => e.type === 'arch.chair')!;
    const count = (g: THREE.Group) => {
      let n = 0;
      g.traverse((o) => ((o as THREE.Mesh).isMesh ? n++ : 0));
      return n;
    };
    const before = count(buildSceneObject(s));
    s.update(chair.id, { hidden: true });
    expect(count(buildSceneObject(s))).toBeLessThan(before);
    expect(count(buildSceneObject(s, { includeHidden: true }))).toBe(before);
  });

  it('accepts a plain scene document, and rejects a broken one', () => {
    const doc = JSON.parse(JSON.stringify(sceneStore('pump').toJSON()));
    expect(buildSceneObject(doc).children.length).toBe(doc.entities.length);
    expect(() => buildSceneObject({ schema: 'x' } as never)).toThrow(/Invalid BuildCanvas scene/);
  });

  it('exports OBJ text', () => {
    const obj = exportOBJ(sceneStore('gears'));
    expect(obj.split('\n').filter((l) => l.startsWith('v ')).length).toBeGreaterThan(500);
    expect(obj).toContain('\nf ');
    expect(obj).not.toContain('NaN');
  });

  it('exports a valid binary glTF in Node', async () => {
    const buf = await exportGLB(sceneStore('studio'));
    const dv = new DataView(buf);
    expect(dv.getUint32(0, true)).toBe(0x46546c67); // "glTF"
    expect(dv.getUint32(4, true)).toBe(2);
    expect(dv.getUint32(8, true)).toBe(buf.byteLength);
    const jsonLen = dv.getUint32(12, true);
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jsonLen)));
    expect(json.asset.version).toBe('2.0');
    expect(json.meshes.length).toBeGreaterThan(10);
    expect(json.materials.length).toBeGreaterThan(2);
  });
});
