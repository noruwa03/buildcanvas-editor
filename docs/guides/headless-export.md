# Server side: validate, export and convert

The `buildcanvas/headless` entry runs without a browser. It has no components, no DOM and no WebGL. With it a server, a build step or a background job can take a stored scene and:

- check it,
- turn it into a 3D model (`.glb` or `.obj`) for download, for a viewer, or for a pipeline,
- produce a parts list,
- convert an uploaded DXF drawing into a scene,
- apply the operations an AI assistant asked for.

```bash
npm install ../buildcanvas/buildcanvas-0.1.0.tgz vue three
```

`vue` and `three` are needed at run time: Three.js builds the geometry and writes the files, and Vue provides the reactive state that the scene store is built on. No Vue component is created and nothing touches the DOM. It was run on Node 22.

## What it exports

| Export | What it does |
| --- | --- |
| `exportGLB(scene, options?)` | `Promise<ArrayBuffer>`: a binary glTF (`.glb`). |
| `exportOBJ(scene, options?)` | A Wavefront `.obj` as text. |
| `buildSceneObject(scene, options?)` | The 3D scene as a plain Three.js `Group`, for your own renderer, bounding boxes or thumbnails. |
| `validateDoc(raw)` | Checks and repairs untrusted JSON. Returns `{ doc, errors, warnings }`. See [scene format](./scene-format.md#what-validation-does). |
| `createStore()` | An empty [scene store](../reference/store.md). `store.load(doc)` fills it. |
| `bomRows(store)`, `bomCsv(rows)` | The parts list, as rows or as CSV. |
| `registerPack(pack)` | Teaches it your own components, see [Custom packs](./custom-packs.md). |
| `getPacks()`, `getDef(type)`, `builtinPacks`, `registerBuiltinPacks()` | The registry. The built-in packs are registered when you import the entry. |
| `parseDxf`, `dxfToDraft`, `rasterToDraft`, `commitDraft`, `defaultImportOptions` | Drawing import, see [Importing drawings](./import-drawings.md#on-a-server). |
| `applyOps`, `assistantTools`, `componentCatalog` | The assistant's operations, see [AI assistant](./ai-assistant.md). |

`scene` is either a scene document or a store you already have. A document is validated first, and `exportGLB` and the others throw `Invalid BuildCanvas scene: ...` with the reason if it cannot be used. Anything repairable is repaired.

`options`:

| Option | Default | Meaning |
| --- | --- | --- |
| `explode` | `0` | `0` is assembled and `1` is fully exploded, the same as the Exploded slider in the editor. |
| `includeHidden` | `false` | Include components that people have hidden. |

## Recipes

### Download a model

```ts
import express from 'express';
import { exportGLB, validateDoc } from 'buildcanvas/headless';

const app = express();
app.get('/scenes/:id/model.glb', async (req, res) => {
  const stored = await db.loadScene(req.params.id);          // your own storage
  const { doc, errors } = validateDoc(stored);
  if (!doc) return res.status(422).json({ errors });
  const glb = await exportGLB(doc);
  res.type('model/gltf-binary').send(Buffer.from(glb));
});
```

The scene store and the file system are yours, and so is the route. Only the `exportGLB` and `validateDoc` calls are BuildCanvas. The route is a sketch for Express and was not run as written; the calls inside it were.

### A parts list

```ts
import { createStore, bomRows, bomCsv } from 'buildcanvas/headless';

const store = createStore();
store.load(doc);
const csv = bomCsv(bomRows(store));
// id,pack,type,name,dimensions
// "wall_1","arch","arch.wall","Front wall","L 6.00 m, T 0.2 m, H 2.8 m"
```

`bomRows` gives `{ id, pack, type, label, name, detail }` per component if you want to build your own table.

### An exploded view, or everything

```ts
const assembled = await exportGLB(doc);
const halfOpen  = await exportGLB(doc, { explode: 0.5 });
const withHidden = await exportGLB(doc, { includeHidden: true });
```

### Use the geometry yourself

```ts
import { buildSceneObject } from 'buildcanvas/headless';
import { Box3 } from 'three';

const group = buildSceneObject(doc);
const box = new Box3().setFromObject(group);   // the size of the whole scene, in metres
```

Everything is plain Three.js. Rendering an image on a server needs a WebGL implementation, which this entry does not include.

### Scenes with your own components

Register the pack before you validate or export, or those components are left out:

```ts
import { registerPack, exportGLB } from 'buildcanvas/headless';
import { logistics } from './logistics-pack';

registerPack(logistics);
const glb = await exportGLB(sceneWithCrates);
```

## What is in the files

**GLB.** Units are metres and Y is up. Every component is a node named by its **id**, with `extras: { entityId, type }`, and every visible part of it is a mesh node named by the **part**, with `extras: { entityId, part }`. A viewer can therefore click a mesh and look the component up in your database:

```
buildcanvas-scene
  wall_1  { entityId: "wall_1", type: "arch.wall" }
    Wall  { entityId: "wall_1", part: "Wall" }
  door_1  { entityId: "door_1", type: "arch.door" }
    Frame, Leaf
```

Materials carry colour, opacity, roughness and metalness, and a gradient becomes vertex colours, see [Colours and finishes](./appearance.md#what-reaches-an-export). The file has no textures and is not compressed, so run it through a glTF optimiser if size matters.

**OBJ.** Geometry only, plus a gradient as vertex colours. There is no materials file, so solid colours, opacity and finishes are not in it. Use `.glb` when you need them.

## Size and speed

On the machine this was written on (Node 22), a scene of 800 components (400 walls and 400 chairs) exported to a 4.6 MB `.glb` in about 0.9 seconds. That is roughly 6 KB per component for simple furniture, and more for detailed equipment such as a rig or a Christmas tree. These are one measurement on one machine, not a benchmark. Do large scenes in a background job.

## What was run

Run in Node 22 against the built package: `validateDoc`, `createStore` and `exportGLB`/`exportOBJ` on small and large scenes, the parts list as CSV, `explode` and `includeHidden`, the error for an invalid document, the names and extras in the `.glb`, DXF import, and `applyOps`. The unit tests do the same for the built-in demo scenes and custom packs on every run, including that nothing needs a DOM. Not run: an edge or serverless runtime (Cloudflare Workers, Vercel Edge, Deno), Bun, and an older Node than 22.
