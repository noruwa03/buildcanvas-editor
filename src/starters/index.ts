import { createStore, type SceneStore } from '../core/store';
import { getPack } from '../core/registry';
import { registerBuiltinPacks } from '../packs';
import { bearingDims } from '../packs/mech';
import { buildBeninHouse } from './benin';
import type { SceneDoc } from '../core/types';

/**
 * A starter is a ready-made scene: a house, a garden, a well site. It is what an editor can open with (the `starter`
 * attribute), what a picker offers, and what "Reset" goes back to. Build one in code with the same store API the editor uses,
 * or save a scene as JSON and give its URL to the `src` attribute instead.
 */
export interface Starter {
  id: string;
  label: string;
  /** One line under the name in a picker. */
  blurb: string;
  /** Heading it sits under in a picker, such as "Architecture". */
  group: string;
  /** A Lucide icon name for the picker. */
  icon: string;
  /** Which objects the 3D view shows to begin with. Well sites open on their surface equipment. */
  zone?: 'all' | 'surface' | 'subsurface';
  build(store: SceneStore): void;
}

function template(store: SceneStore, pack: string, id: string, at: [number, number]) {
  const t = getPack(pack)?.templates?.find((x) => x.id === id);
  if (!t) throw new Error(`Template ${id} is not registered`);
  return t.create(store, at);
}

const builtin: Starter[] = [
  {
    id: 'benin-modern-house',
    icon: 'landmark',
    group: 'Architecture',
    label: 'Benin modern house',
    blurb: 'A courtyard villa on a walled plot: veranda, rain-water basin, roofs, pool, garden, and every room furnished. Hide the roofs to look inside.',
    build(store) {
      buildBeninHouse(store);
    },
  },
  {
    id: 'studio',
    icon: 'sofa',
    group: 'Architecture',
    label: 'Studio flat',
    blurb: 'Walls with a door and windows, a floor slab and furniture.',
    build(store) {
      template(store, 'arch', 'arch.studio', [0, 0]);
      store.add({ type: 'arch.bed', name: 'Bed', x: -1.9, y: -0.9 });
      store.add({ type: 'arch.table', name: 'Dining table', x: 1.3, y: -0.6 });
      store.add({ type: 'arch.chair', name: 'Chair west', x: 0.35, y: -0.6, rotation: 270 });
      store.add({ type: 'arch.chair', name: 'Chair east', x: 2.25, y: -0.6, rotation: 90 });
      store.add({ type: 'arch.sofa', name: 'Sofa', x: -0.5, y: 1.45, rotation: 180 });
      store.state.name = 'Studio flat';
    },
  },
  {
    id: 'house',
    icon: 'house',
    group: 'Architecture',
    label: 'Two-storey house',
    blurb: 'Two floors with a roof, stairs, doors and windows. Pick a level in the plan to edit it.',
    build(store) {
      template(store, 'arch', 'arch.house2', [0, 0]);
      store.state.name = 'Two-storey house';
    },
  },
  {
    id: 'garden',
    icon: 'trees',
    group: 'Landscape',
    label: 'Garden and pool',
    blurb: 'Lawn, paving, trees, a swimming pool and a fence. Drag anything in either canvas to move it.',
    build(store) {
      template(store, 'land', 'land.garden', [0, 0]);
      store.state.name = 'Garden and pool';
    },
  },
  {
    id: 'gym',
    icon: 'dumbbell',
    group: 'Pool and gym',
    label: 'Gym room',
    blurb: 'Treadmills, a bike, a cross trainer, a power rack, bench, dumbbells and a multi-gym, under a ceiling fan.',
    build(store) {
      template(store, 'leisure', 'leisure.gym', [0, 0]);
      store.add({ type: 'elec.fan', name: 'Ceiling fan', x: 0, y: 0.1, params: { span: 1.2 } });
      store.state.name = 'Gym room';
    },
  },
  {
    id: 'shed',
    icon: 'warehouse',
    group: 'Structural',
    label: 'Steel shed',
    blurb: 'Footings, steel columns, beams and three roof trusses.',
    build(store) {
      template(store, 'struct', 'struct.shed', [0, 0]);
      store.add({ type: 'struct.column', name: 'Concrete column', x: 5, y: 0, params: { section: 'round', width: 350, height: 3 } });
      store.add({ type: 'struct.footing', x: 5, y: 0, params: { width: 1.4, depth: 1.4 } });
      store.state.name = 'Steel shed';
    },
  },
  {
    id: 'pump',
    icon: 'cog',
    group: 'Mechanical',
    label: 'Pump set',
    blurb: 'Skid, motor, centrifugal pump, flanged pipes and a gate valve.',
    build(store) {
      template(store, 'mech', 'mech.pumpset', [0, 0]);
      store.state.name = 'Pump set';
    },
  },
  {
    id: 'gears',
    icon: 'cog',
    group: 'Mechanical',
    label: 'Gear pair',
    blurb: 'Two meshing spur gears on a base plate, with a bearing block.',
    build(store) {
      template(store, 'mech', 'mech.gearpair', [0, 0]);
      store.state.name = 'Gear pair';
    },
  },
  {
    id: 'shaft',
    icon: 'cylinder',
    group: 'Mechanical',
    label: 'Shaft on bearings',
    blurb: 'A stepped shaft carried by two pillow-block bearings on a plate.',
    build(store) {
      const axis = 0.03 + bearingDims({ bore: 40 }).axis;
      store.add({ type: 'mech.base', name: 'Plate', points: [[-0.55, -0.2], [0.55, -0.2], [0.55, 0.2], [-0.55, 0.2]] });
      store.add({ type: 'mech.bearing', name: 'Bearing A', x: -0.32, y: 0, z: 0.03 });
      store.add({ type: 'mech.bearing', name: 'Bearing B', x: 0.32, y: 0, z: 0.03 });
      store.add({ type: 'mech.shaft', name: 'Shaft', points: [[-0.5, 0], [0.5, 0]], z: axis });
      store.state.name = 'Shaft on bearings';
    },
  },
  {
    id: 'drilling',
    icon: 'drill',
    group: 'Oil and gas',
    label: 'Drilling site',
    zone: 'surface',
    blurb: 'Rig, BOP stack, mud system and a directional well. Well section shows the hole; Subsurface in 3D shows the rock.',
    build(store) {
      template(store, 'oil', 'oil.site.drilling', [0, 0]);
      store.state.name = 'Land drilling site';
    },
  },
  {
    id: 'producing',
    icon: 'fuel',
    group: 'Oil and gas',
    label: 'Producing well',
    zone: 'surface',
    blurb: 'A completed well with a Christmas tree, a pumpjack, a separator, tanks and a flare.',
    build(store) {
      template(store, 'oil', 'oil.site.producing', [0, 0]);
      store.state.name = 'Producing well site';
    },
  },
  {
    id: 'pad',
    icon: 'layout-grid',
    group: 'Oil and gas',
    label: 'Multi-well pad',
    zone: 'surface',
    blurb: 'Four wells drilled in different directions from one pad, with trees, a header and a separator.',
    build(store) {
      template(store, 'oil', 'oil.site.pad', [0, 0]);
      store.state.name = 'Multi-well pad';
    },
  },
  {
    id: 'kick',
    icon: 'siren',
    group: 'Oil and gas',
    label: 'Kick at the BOP',
    zone: 'surface',
    blurb: 'A gas kick, shut in at the BOP. Select the well to read the kill mud and pressures, and see the influx in Well section.',
    build(store) {
      template(store, 'oil', 'oil.site.kick', [0, 0]);
      store.state.name = 'Kick, shut in at the BOP';
    },
  },
];

const registry = new Map<string, Starter>();
for (const s of builtin) registry.set(s.id, s);

/** Every starter, built in and added, in the order they were registered. */
export function getStarters(): Starter[] {
  return [...registry.values()];
}
export function getStarter(id: string | undefined | null): Starter | undefined {
  return id ? registry.get(id) : undefined;
}
/** Add a starter, or replace one with the same id. It can then be used as `starter="<id>"` and shows up in pickers. */
export function registerStarter(starter: Starter) {
  registry.set(starter.id, starter);
}

/** Build a starter into a scene document. Null when there is no starter with that id. */
export function buildStarter(id: string): SceneDoc | null {
  const s = getStarter(id);
  if (!s) return null;
  registerBuiltinPacks();
  const store = createStore();
  s.build(store);
  return store.toJSON();
}
