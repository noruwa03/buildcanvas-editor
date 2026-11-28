# BuildCanvas

An open source editor you embed in your own app. People drag components onto a **plan** and watch them stand up in a live **3D view** of the same scene. They add floors, roofs and ceilings, colour anything with any colour, and export a 3D model. It is made for buildings, mechanical parts and oil and gas sites, and it is meant to be usable by someone who has never opened a CAD program.

MIT licensed. Vue 3 and Three.js underneath. Use it from Vue, from React, Angular, Svelte or Next.js, from a plain HTML page, or on a server with no browser.

## What you get

- **A plan canvas and a 3D view** side by side, or either one alone. Drag from the Insert panel into either. Move, rotate and lift things in both. Zoom with **+** and **-** over whichever one the pointer is on.
- **Made to embed on a site.** One attribute each chooses what a visitor sees: the plan, the plan and 3D, or the 3D alone (`layouts`); the Insert panel, the Details panel and the top bar, each open, closed or off; and the scene to open with, either a built-in start scene (`starter`) or your own scene file (`src`). A visitor's changes are saved in their browser and kept for 30 days after the last change, one saved scene for each editor, replaced when a new scene starts. [Embedding on a site](./docs/guides/embedding.md) has the recipes, such as a 3D-only viewer for a portfolio.
- **13 example scenes**, led by a furnished three-level modern Benin courtyard house (about 400 components: roofs, ceilings, fans, TVs, air conditioners, a pool, trees and plants, solar panels and a borehole), then a studio, a house, a garden, a gym, a shed, three mechanical parts and four well sites. They are the `starter` ids, and the demo's **Example** menu lists them.
- **125 components in 8 packs, and 15 ready made templates.** Architecture (walls, doors, windows, stairs, nine roof styles, seven ceiling styles, furniture), structure, mechanical, electrical (lights, fans, TV, sockets, solar, generators), plumbing and water, swimming pool and gym, landscape (lawn, trees, fences, paving, vehicles) and oil and gas.
- **Several floors.** Add upstairs levels, copy a floor up, and see and edit each one. Roofs fit the building and ceilings fit the room.
- **Oil and gas.** A wellbore with casing, cement, tubing, packer and perforations; directional paths and a survey table; Christmas tree, BOP stack, choke manifold, rig, mud system, tanks, separator, flare, pumpjack, pad and flowlines; kick scenarios with the textbook kill numbers. All idealised, see [the guide](./docs/guides/oil-and-gas.md).
- **Any colour.** A full colour picker, gradients with up to eight stops, and a colour for each part of each component. It reaches the exported 3D model.
- **Light and dark themes** and a theme editor for the colours, the corner radius and the font. The host app can set or save all of it.
- **Import a drawing.** A floor plan picture (PNG or JPG) or an ASCII DXF becomes editable walls, doors, windows and a floor, drawn over your picture for review first. Plug in your own reader for other formats.
- **An AI assistant hook.** You pass a function, the editor shows the box. It never calls a model itself. The operations it accepts are documented and tested, and work on a server too.
- **Export** to `.glb`, `.obj` and the scene JSON, in the editor or on a server.
- **A Notion style interface:** panels, a command palette (**Ctrl K**), tooltips that show the shortcut, Lucide icons, the Satoshi font, styled with Tailwind CSS that is compiled into the package, so your app needs no Tailwind.

## Try it

```bash
npm install
npm run dev
```

Open the address Vite prints. The page opens on the Benin house. The **Example** menu along the top switches scene, **Embed** previews what visitors to your site would see (3D only, plan only, which panels) and copies the matching tag, and the arrow at the end of the bar hides it. `/examples/web-component.html` shows the no-framework version, and `/examples/portfolio-embed.html` is the 3D-only portfolio recipe. Drag a **Table** onto the plan, open **Import** and pick *Try a sample floor plan*, press **+** with the pointer over the 3D view.

## Use it

The package is not published yet, so build it and install the tarball:

```bash
cd buildcanvas && npm install && npm run build && npm pack      # writes buildcanvas-0.1.0.tgz
cd ../my-app && npm install ../buildcanvas/buildcanvas-0.1.0.tgz
```

**In a Vue 3 app** (also `npm install vue three`)

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { BuildCanvas } from 'buildcanvas';
import type { SceneDoc } from 'buildcanvas';

const scene = ref<SceneDoc | null>(null); // null starts an empty scene
</script>

<template>
  <BuildCanvas v-model="scene" style="height: 640px" />
</template>
```

**In React, Angular, Svelte, Next.js or any bundled app.** One import, no peer packages: Vue and Three.js are inside `standalone`. The editor is a web component with its own shadow root, so your styles and its styles never meet.

```js
import 'buildcanvas/standalone';

const editor = document.querySelector('build-canvas');
editor.value = savedScene;                                    // load
editor.addEventListener('change', (e) => save(e.detail[0]));  // save
const glb = await editor.exportGlb();                         // a 3D model
```

```html
<build-canvas style="display:block;height:640px"></build-canvas>
```

**On a server, no browser** (needs `vue` and `three` installed, but touches no DOM and no WebGL)

```js
import { exportGLB, validateDoc } from 'buildcanvas/headless';

const { doc, errors } = validateDoc(JSON.parse(stored));
if (!doc) throw new Error(errors.join('; '));
const glb = await exportGLB(doc);   // ArrayBuffer
```

Pages for [Vue](./docs/frameworks/vue.md), [React](./docs/frameworks/react.md), [Angular](./docs/frameworks/angular.md), [Svelte](./docs/frameworks/svelte.md), [Nuxt](./docs/frameworks/nuxt.md), [Next.js](./docs/frameworks/nextjs.md) and [plain HTML](./docs/frameworks/web-component.md) say exactly which versions they were run with and what to watch for.

### The options that matter most

| Prop | Default | What it does |
| --- | --- | --- |
| `v-model` / `modelValue` | `null` | The scene document. Replace the object to load another scene. |
| `readonly` | `false` | Look and inspect, no editing. For viewer pages. |
| `layouts`, `layout` | all three, `split` | Which views a visitor can use (`plan`, `split`, `3d`), and the one to open in. One value locks it. |
| `insertPanel`, `detailPanel`, `topBar` | `open`, `open`, on | Show, start closed (`closed`) or remove (`off`) each part of the chrome. |
| `starter`, `src` | none | The scene to open with: a built-in or registered start scene by id, or the address of a scene JSON file. |
| `autosave`, `storageKey`, `autosaveDays` | on, `default`, 30 | Keep the visitor's copy in their browser. One saved scene for each key, kept 30 days after the last change. |
| `downloads` | `true` | Show the export buttons. |
| `allowImport` | `true` | Show **Import**. |
| `domains` | all | Pack ids to offer, such as `['arch', 'struct']`. |
| `packs` | none | Your own component packs. |
| `theme`, `themeTokens` | remembered | Fix or save the light or dark theme and its colours, corners and font. |
| `assistant` | none | A function that turns the **Ask AI** box on. |

Events: `update:modelValue` and `change` (the new document, at most about seven a second while dragging), `select`, `ready`, `update:theme`, `update:themeTokens`, `restore` (the editor opened on a visitor's saved copy) and `load-error` (the `src` or `starter` could not be loaded). Every prop, event and method is in the [reference](./docs/reference/props-and-events.md).

## The scene is one JSON document

That is the contract between the editor, your database and the server side exporter.

```json
{
  "schema": "buildcanvas.scene",
  "version": 1,
  "unit": "m",
  "entities": [
    { "id": "wall_1", "type": "arch.wall", "x": 0, "y": 0, "z": 0, "rotation": 0,
      "params": { "thickness": 0.2, "height": 2.8 }, "points": [[0, 0], [6, 0]] },
    { "id": "door_1", "type": "arch.door", "x": 0, "y": 0, "z": 0, "rotation": 0,
      "params": { "width": 0.9, "height": 2.1, "offset": 2 }, "parentId": "wall_1" }
  ],
  "levels": [{ "id": "L1", "name": "Ground floor", "height": 3 }]
}
```

A flat list. A door points at the wall that carries it. Documents are validated before they load: hard problems refuse the load and change nothing, fixable ones (an unknown component, a number out of range) are repaired and reported. [The scene format](./docs/guides/scene-format.md) has every field.

## What is in the box

| Pack | Components | Templates | Highlights |
| --- | ---: | ---: | --- |
| Architecture | 25 | 4 | Wall, door, window, floor slab, stairs; gable, hip, pyramid, shed, flat, gambrel, mansard, barrel and dome roofs; flat, tray, coffered, suspended, beamed, vaulted and cathedral ceilings; bed, table, chair, sofa |
| Structural | 4 | 2 | Column, beam, pad footing, roof truss |
| Mechanical | 8 | 2 | Base plate, motor, pump, valve, pipe, shaft, bearing, gear |
| Electrical | 20 | 0 | Ceiling, pendant, wall and floor lights, ceiling fan, split AC, TV, sockets, switches, distribution board, CCTV, conduit, generator, solar panels, utility pole |
| Plumbing and water | 14 | 1 | Toilet, basin, shower, bath, sink, washer, water heater, tanks, borehole, tap, pipe run, septic tank, manhole |
| Pool and gym | 13 | 1 | Swimming pool, lounger, parasol; treadmill, bike, cross trainer, bench, power rack, dumbbells, rower, multi-gym, punching bag, mat |
| Landscape and yard | 21 | 1 | Lawn, paving, garden bed, pond, path, fence, hedge, gate, trees, palm, shrub, planters, bench, BBQ, pergola, fountain, car |
| Oil and gas | 20 | 4 | Well, rock layers, Christmas tree, BOP, choke manifold, accumulator, rig, pipe rack, mud system, tanks, separator, flare, pumpjack, pad, flowline; drilling site, producing site, multi-well pad and kick scenarios |

Every component is built from separate named parts. The **Parts** tab lists them, hides any one, and highlights it in 3D on hover. The **Exploded** slider pulls parts and layers apart. [The component reference](./docs/reference/components/README.md) lists every parameter, its range and its default.

## Add your own components

A pack is plain data plus two functions per component: `build` returns Three.js geometry in separate named parts, and `plan` returns the 2D symbol. Both are pure, so the same component works in the editor and in the headless exporter. This example is run verbatim by `test/readme.test.ts`.

```ts
import { BoxGeometry } from 'three';
import { registerPack } from 'buildcanvas';

registerPack({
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
});
```

The crate now appears in the Insert panel, the inspector, the parts list, the exploded view, the scene JSON and the 3D export, with no further code. Templates, icons, hosted components and server side use are in [Custom packs](./docs/guides/custom-packs.md).

## Documentation

[`docs/`](./docs/README.md) has a getting started page, one page for each framework, and guides for embedding on a site, the scene format, levels and roofs, colours, theming, custom packs, importing drawings, the AI assistant, server side export, oil and gas, and the keyboard and mouse. The component reference is generated from the code by `scripts/gen-docs.mjs`, so it cannot drift from what is in the box.

Each guide says what it was checked against and what was not run.

## What it does not do

Be clear-eyed about these before you build on it.

- **Not on npm yet.** Install the tarball as shown above.
- **Importing a picture is a draft generator.** It finds clean, horizontal and vertical walls in a high contrast drawing. Angled or curved walls, hand sketches, photos of paper and noisy scans need correcting by hand or a better reader. ASCII DXF only: binary DXF and DWG are not read. Import finds walls, doors, windows and a floor, not stairs, furniture or fixtures.
- **No IFC, DWG or Revit.** Output is `.glb`, `.obj` and the scene JSON.
- **No engineering analysis.** Structure is drawn, not checked. Mechanical parts are plausible shapes, not a CAD kernel: no constraints, tolerances or boolean modelling. **The oil and gas numbers are textbook formulas on idealised wells. They have not been reviewed by a drilling or well control engineer and must not be used to make a decision about a real well.**
- **Levels are flat floors.** Stair openings are not cut into the floor above, split levels are not modelled, and a roof fits to the walls it finds.
- **Some placing rules are simple.** Gates sit on walls only, not on fences. A lawn covers a pool unless you draw it around the pool.
- **The plan has no touch gestures** (no pinch or two-finger pan), so it is a mouse tool for now.
- **No collaboration, comments or version history.** Undo is local to the editor.
- **Autosave is per browser and per site.** It does not follow a visitor to another device, nothing is saved where the browser blocks storage (some private windows and sandboxed frames), and a scene file on another origin needs that server to allow it (CORS), which has not been tried.
- **Not tested:** Firefox, Safari, touch screens, screen readers, a real AI model behind the assistant, and interactive speed with very large scenes. A server side export of 800 simple components took about 0.9 seconds.
- **The Satoshi font is not bundled.** Its licence does not allow other people to re-host the files. The editor asks the browser to load it from Fontshare, and falls back to the system font if that is blocked. Set `fontUrl` to use a stylesheet you host yourself, after checking the licence for your case.

## Project layout

```
src/core        the scene store, validation, picking, snapping, parts list, levels, assistant operations (no DOM)
src/packs       the eight component packs
src/three       the Three.js engine, materials and the exporters
src/importers   image and DXF import, and the reader registry
src/starters    the start scenes, including the Benin house (src/starters/benin.ts)
src/vue         the editor: panels, canvases, property controls, styles
src/icons       the Lucide subset
src/demo        the demo page and its example scenes
docs/           guides and reference
samples/        a sample floor plan as PNG and DXF (scripts/make_sample.py makes them), and the Benin house as scene JSON (scripts/gen-samples.mjs)
test/           unit tests (vitest)
```

The only runtime dependencies are `vue` and `three`, both peers. The `standalone` entry bundles them.

```bash
npm test            # unit tests
npm run typecheck   # vue-tsc
npm run build       # dist/: index, element, standalone, headless, and types
npm run build:demo  # the demo as one self-contained HTML file
node scripts/gen-docs.mjs   # regenerate docs/reference/components (after a build)
node scripts/gen-samples.mjs # regenerate samples/benin-modern-house.json (after a build)
```

## Licence

MIT. See `LICENSE`. What else ships inside the package, with its own licence, is in `THIRD_PARTY.md`.
