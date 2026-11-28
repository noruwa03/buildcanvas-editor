import { describe, expect, it } from 'vitest';
import { BoxGeometry } from 'three';
import { buildSceneObject, exportGLB, registerPack, validateDoc } from '../src/headless';
import type { Pack, SceneDoc } from '../src/headless';
import { createStore } from '../src/core/store';
import { registerIcons, resolveIcon } from '../src/icons';

/** The "add your own components" example from the README and docs/guides/custom-packs.md, verbatim. If this breaks, fix both. */
const logistics: Pack = {
  id: 'logistics',
  label: 'Logistics',
  components: [
    {
      type: 'logistics.crate',
      label: 'Crate',
      pack: 'logistics',
      category: 'Storage',
      kind: 'point',
      layer: 5,
      icon: '<rect x="4" y="6" width="16" height="12" rx="1"/><path d="M4 10h16"/>',
      defaults: { width: 1, depth: 0.8, height: 0.9 },
      params: [
        { key: 'width', label: 'Width', min: 0.2, max: 3, step: 0.05, unit: 'm' },
        { key: 'depth', label: 'Depth', min: 0.2, max: 3, step: 0.05, unit: 'm' },
        { key: 'height', label: 'Height', min: 0.2, max: 3, step: 0.05, unit: 'm' },
      ],
      build({ entity: e }) {
        const [w, d, h] = [Number(e.params.width), Number(e.params.depth), Number(e.params.height)];
        const body = new BoxGeometry(w, h, d);
        body.translate(0, h / 2, 0); // stand it on the floor
        return { parts: [{ name: 'Body', geometry: body, material: 'wood' }] };
      },
      plan({ entity: e }) {
        const [w, d] = [Number(e.params.width), Number(e.params.depth)];
        return [{ t: 'poly', closed: true, pts: [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], fill: '#e8d9bd', stroke: '#8a6d3b', sw: 1.5 }];
      },
    },
  ],
};

const scene = (entities: SceneDoc['entities']): SceneDoc => ({ schema: 'buildcanvas.scene', version: 1, unit: 'm', entities });

describe('README: a custom pack', () => {
  registerPack(logistics);

  it('validates, builds and exports like a built-in component', async () => {
    const doc = scene([{ id: 'crate_1', type: 'logistics.crate', x: 2, y: 1, z: 0, rotation: 0, params: {} }]);
    expect(validateDoc(doc).errors).toEqual([]);
    expect(buildSceneObject(doc).children.length).toBe(1);
    expect((await exportGLB(doc)).byteLength).toBeGreaterThan(500);
  });

  it('does not hide the built-in packs when it is registered first', () => {
    const doc = scene([
      { id: 'wall_1', type: 'arch.wall', x: 0, y: 0, z: 0, rotation: 0, params: {}, points: [[0, 0], [4, 0]] },
      { id: 'crate_1', type: 'logistics.crate', x: 1, y: 1, z: 0, rotation: 0, params: {} },
    ]);
    const v = validateDoc(doc); // no setup call: importing the package registered the built-ins
    expect(v.warnings).toEqual([]);
    expect(buildSceneObject(doc).children.length).toBe(2);
  });
});

/** The template and icon examples from docs/guides/custom-packs.md, verbatim apart from the crate pack they extend. */
const withTemplate: Pack = {
  id: 'logistics', label: 'Logistics', components: logistics.components,
  templates: [{
    id: 'logistics.stack', label: 'Stack of 4 crates', pack: 'logistics', category: 'Templates',
    icon: 'lucide:layers', size: [1, 0.8],
    create(api, at) {
      return [0, 1, 2, 3].map((i) => api.add({ type: 'logistics.crate', x: at[0], y: at[1], z: i * 0.9 }).id);
    },
  }],
};

describe('docs/guides/custom-packs.md: templates and icons', () => {
  it('a template drops linked components in one undo step', () => {
    registerPack(withTemplate);
    const store = createStore();
    let ids: string[] = [];
    // This is how the editor applies a template (BuildCanvas.vue, place()).
    store.transact(() => {
      ids = withTemplate.templates![0]!.create({ add: (s) => store.add(s), levelAbove: (n) => store.levelAbove(n) }, [2, 3]);
    });
    expect(ids).toHaveLength(4);
    expect(store.list().map((e) => e.z)).toEqual([0, 0.9, 1.8, 2.7].map((z) => expect.closeTo(z, 5)));
    expect(store.list().every((e) => e.x === 2 && e.y === 3)).toBe(true);
    expect(validateDoc(store.toJSON()).warnings).toEqual([]);
    store.undo();
    expect(store.list()).toHaveLength(0);
  });

  it('a registered icon name resolves to its markup, and an unknown one falls back to a box', () => {
    const crate = '<rect x="4" y="6" width="16" height="12" rx="1"/><path d="M4 10h16"/>';
    registerIcons({ crate });
    expect(resolveIcon('crate')).toBe(crate);
    expect(resolveIcon(crate)).toBe(crate);
    expect(resolveIcon('definitely-not-an-icon')).toBe(resolveIcon(undefined));
    expect(resolveIcon('lucide:cable')).not.toBe(resolveIcon(undefined));
  });
});
