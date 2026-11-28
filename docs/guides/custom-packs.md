# Custom packs

A pack is a set of components for one trade or product line: pallet racking, solar panels, a school's own furniture. The built-in packs (architecture, structure, mechanical, electrics, plumbing, leisure, landscape, oil and gas) are written the same way, so yours get the same Insert panel entry, drag and drop, inspector, undo, `.glb` export and parts list.

A component needs four things: its parameters, a function that builds its 3D parts, a function that draws its symbol in the plan, and an icon.

## An example: a crate

```ts
import { BoxGeometry } from 'three';
import type { Pack } from 'buildcanvas';

export const logistics: Pack = {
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
```

This is the example from the README. A test builds it, validates a scene that uses it and exports a `.glb` on every run, so it cannot drift from the code.

## Giving the pack to the editor

Pick the line for how you use the editor:

```vue
<!-- Vue -->
<BuildCanvas v-model="scene" :packs="[logistics]" />
```

```ts
// Web component, in any framework: a property, not an attribute
document.querySelector('build-canvas').packs = [logistics];
```

```ts
// Server, so that stored scenes that use your components can be exported
import { registerPack, exportGLB } from 'buildcanvas/headless';
registerPack(logistics);
const glb = await exportGLB(scene);
```

To show only some packs, name them in `domains` (a property again on the web component):

```vue
<BuildCanvas v-model="scene" :packs="[logistics]" :domains="['logistics', 'arch']" />
```

The editor registers the packs before it shows anything, and registers again if you pass a new array. A pack with the same `id` replaces the earlier one.

**Give the editor a pack before you load scenes that use it.** A component whose type is not registered is skipped when the scene loads, with a warning, and the editor sends back a scene without it. If you save what the editor sends back, those components are gone. The same applies on a server: register your packs before `validateDoc` or `exportGLB`.

> **The standalone bundle has its own copy of the registry.** If you use `buildcanvas/standalone`, call nothing from `buildcanvas` to register: pass `el.packs = [...]`. The same goes for Three.js: the bundle carries its own copy, and it is exported, so build your geometry with it:
>
> ```ts
> import { THREE } from 'buildcanvas/standalone';
> const body = new THREE.BoxGeometry(w, h, d);
> ```
>
> With `buildcanvas/element` or the Vue component, Three.js is a peer dependency and you import `three` as usual.

## The parts of a component

| Field | What it is |
| --- | --- |
| `type` | `"<pack id>.<name>"`. This is what the scene stores, so it must never change. |
| `label`, `category` | What the Insert panel shows, and the group it sits in. |
| `pack` | The id of the pack it belongs to. |
| `kind` | `point` (placed once, has a position and a rotation), `linear` (drawn between 2 points, like a wall), `polygon` (an outline of 3 or more points, like a slab) or `hosted` (sits in a wall, like a door). |
| `layer` | Draw order in the plan, and the vertical order of the exploded view. Higher is on top. Floor slabs are 2, walls 3, doors and windows 4, furniture 5. |
| `icon` | See [Icons](#icons). |
| `defaults` | A starting value for every parameter. |
| `params` | The controls in the inspector, one per parameter. |
| `build(ctx)` | The 3D geometry. |
| `plan(ctx)` | The symbol in the plan. |
| `tags` | Extra words the Insert search matches. |
| `z`, `zLabel` | The starting elevation, and what the elevation field is called ("Base level", "Axis level"). |
| `summary(entity)` | One line of key dimensions for the parts list. |
| `calc(entity, ctx)` | Computed read-only values shown under the parameters. |

### Parameters

```ts
{ key: 'width', label: 'Width', min: 0.2, max: 3, step: 0.05, unit: 'm' }       // a slider
{ key: 'finish', label: 'Finish', type: 'select', options: [{ value: 'a', label: 'A' }] }
{ key: 'locked', label: 'Locked', type: 'bool' }
{ key: 'tint', label: 'Tint', type: 'color' }                                    // the full colour picker
{ key: 'note', label: 'Note', type: 'text' }
```

`group` puts parameters under a heading, `hint` adds a line of help, `when: (params) => boolean` hides a control unless it applies. A number with `min` and `max` gets a slider, one without gets a number box. The values are saved in the scene by `key`, so renaming a key breaks stored scenes. Read them defensively: a document can hold any number, so use `Number(...)` and a fallback, as the example does.

### `build`

`build` returns `{ parts }`. Each part is one separately visible piece (its `name` is what the Parts tab and `style.parts` use):

```ts
{ name: 'Body', geometry, material: 'wood', color?: '#b88a5c', opacity?: 0.5, explode?: [0, 0.2, 0] }
```

- `geometry` is a Three.js `BufferGeometry`, in metres. **Y is up.** Plan `x` is Three.js `x`, plan `y` is Three.js `z`.
- For a **point** component, build around its own origin. The editor moves it to the entity's position and turns it by its rotation. Put the bottom of the object at `y = 0`; the elevation field lifts it.
- For **linear** and **polygon** components, build in world coordinates from `entity.points` (plan `[x, y]` becomes Three.js `x` and `z`), and return `position: [0, entity.z, 0], rotationY: 0` so the editor does not move it again. The conduit in `src/packs/elec.ts` is the shortest example.
- A **hosted** component (a door or window) finds its wall with `ctx.get(entity.parentId)` and sits `entity.params.offset` metres along it. `arch.door` in `src/packs/arch.ts` shows how.
- `material` is one of: `wall`, `floor`, `concrete`, `steel`, `darksteel`, `brass`, `wood`, `fabric`, `glass`, `plastic`, `roofing`, `tile`, `ceramic`, `chrome`, `grass`, `foliage`, `bark`, `soil`, `water`, `rubber`, `light`, `screen`. `color` overrides the material's base colour.
- `explode` is the direction, in metres, that the part moves when the exploded view is fully open.
- Return `{ parts: [] }` for a component that cannot be built yet (a wall with no points) instead of throwing. If `build` throws, the component is skipped and a warning is logged.
- `build` must not touch the DOM. It also runs in Node when you export on a server.

### `plan`

`plan` returns a list of shapes: `poly` (`pts`, `closed`, `fill`, `stroke`, `sw`, `dash`), `circle` (`c`, `r`), `line` (`a`, `b`) and `text` (`p`, `text`, `size`). Units are metres. For a **point** component the shapes are in local coordinates (the editor places and turns them). For every other kind they are in world coordinates.

Colours can be any CSS colour. To follow the light and dark theme the way the built-in components do, use the plan palette: `var(--bc-p-ink)`, `var(--bc-p-line)`, `var(--bc-p-faint)`, `var(--bc-p-fill)`, `var(--bc-p-fill-2)`, `var(--bc-p-warm)`, `var(--bc-p-glass)`, `var(--bc-p-water)`, `var(--bc-p-green)` and `var(--bc-p-roof)`.

## Icons

`icon` is one of:

- `"lucide:cable"` (or just `"cable"`): one of the Lucide icons the editor bundles. It bundles the 223 it uses itself, not all of Lucide. A name it does not have shows a box.
- Raw markup: the inside of a 24 by 24 SVG, drawn Lucide style (2 px stroke, round caps and joins, no fill), as in the example. The editor adds the `<svg>` around it.
- A name you register:

```ts
import { registerIcons } from 'buildcanvas';
registerIcons({ crate: '<rect x="4" y="6" width="16" height="12" rx="1"/><path d="M4 10h16"/>' });
// then  icon: 'crate'
```

## Templates

A template drops several linked components at once, like the built-in rooms and well sites:

```ts
const pack: Pack = {
  id: 'logistics', label: 'Logistics', components: [/* ... */],
  templates: [{
    id: 'logistics.stack', label: 'Stack of 4 crates', pack: 'logistics', category: 'Templates',
    icon: 'lucide:layers', size: [1, 0.8],
    create(api, at) {
      return [0, 1, 2, 3].map((i) => api.add({ type: 'logistics.crate', x: at[0], y: at[1], z: i * 0.9 }).id);
    },
  }],
};
```

`api.add` makes a component and returns it. `api.levelAbove(n)` gives the id of the level `n` storeys above the one being edited, adding levels if needed. `create` returns the ids it made, and the whole drop is one undo step.

## Other options

| Field | What it does |
| --- | --- |
| `fit(env)` | Suits the component to its surroundings when it is placed: a roof to the walls under it, a ceiling to its room. Returns the fields of the entity to override, or `null`. |
| `hole(ctx)` | The ground has a hole of this outline (a pool, a pond), so the ground colour does not cover it. |
| `overlay` | Roofs and ceilings: drawn as outlines in the plan, picked only by a box that surrounds them, and hidden by the "Roofs and ceilings" switch in 3D. |
| `rides` | Moves up to the new top level when a level is added above it. |
| `noCopy` | Left out when a level is copied up. |
| `zone` | `'subsurface'` for things underground, which the 3D view can show or hide separately. |
| `sections` | Extra views of the component in the Well section pane: a drawing or a table. |
| `dropLength`, `dropSize`, `chain` | How a linear or polygon component behaves when dropped instead of drawn, and whether drawing continues from the last point. |

The built-in packs in `src/packs` use all of these. `arch.ts` and `roof.ts` are the best places to start.

## Rules that keep scenes safe

- **Never change a `type` or a parameter `key`** after scenes exist. Add new ones instead.
- Keep `build` and `plan` **pure**: the same entity gives the same result, and there is no DOM.
- Use a **unique pack id** so your types do not collide with the built-in ones (`arch`, `struct`, `mech`, `elec`, `plumb`, `leisure`, `land`, `oil`).
- Expect **bad numbers**. A stored scene can contain values outside your `min` and `max`.
- Test it: build a scene with your component and call `exportGLB` (see `test/readme.test.ts`).

## What was run

- The crate example, the template and `registerIcons` are built, validated and exported to `.glb` by unit tests on every run (`test/readme.test.ts`), with the example text copied from this page.
- In Chrome, the same crate and template were given to the **standalone** bundle with `el.packs = [logistics]`, building the geometry with the bundle's own `THREE`. The pack appeared as a **Logistics** tab with **Templates** and **Storage** sections, a crate was placed by clicking, **Stack of 4 crates** was dropped as four linked crates, and the scene exported to a `.glb`.
- Not run: the Vue `:packs` line (it uses the same registration code as the web component), and the other options in the table above, which the built-in packs use and the unit tests cover.
