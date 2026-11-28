# Editor API

What the host gets from a running editor. You receive it in the `ready` event, as the exposed members of the Vue component, or as methods on the web component.

```ts
import type { EditorApi } from 'buildcanvas';
```

| Member | Description |
| --- | --- |
| `store` | The [scene store](./store.md): read and change the scene in code, with undo. |
| `getJson()` | The scene document now. |
| `loadJson(doc)` | Replace the scene. Returns `{ ok, errors, warnings }`. If `ok` is false nothing changed. Clears the undo history. |
| `exportGlb()` | `Promise<ArrayBuffer>`. A binary glTF (`.glb`) of every component that is not hidden. |
| `exportObj()` | A Wavefront `.obj` as text. |
| `fit()` | Frame the whole scene in the plan and the 3D view. |
| `newScene()` | Start a blank scene in place of this one, as one undo step. It replaces the saved copy at once. |
| `resetToStart()` | `Promise<boolean>`. Go back to the scene named by `starter` or `src`, as one undo step. Resolves to `false` when there is none, or it could not be loaded. |
| `clearAutosave()` | Remove this editor's saved copy from the browser. The scene on screen stays as it is. |
| `setTheme(theme)` | `'light'`, `'dark'` or `'system'`. |
| `setThemeTokens(tokens)` | Replace the colours, corner radius and font. Unknown or invalid values are dropped. |
| `getThemeTokens()` | The tokens in effect now. |
| `engine()` | The 3D engine (`Engine`), or `null` before the 3D view has started. For cameras, picking and screen positions. Not a stable API. |
| `listPacks()` | The component packs the editor offers now, in the order of the Insert panel. |

## Examples

Download a 3D model:

```ts
const glb = await api.exportGlb();
const url = URL.createObjectURL(new Blob([glb], { type: 'model/gltf-binary' }));
```

Add a wall from code, as one undo step:

```ts
api.store.add({ type: 'arch.wall', points: [[0, 0], [5, 0]] });
```

Change several things as one undo step:

```ts
api.store.transact(() => {
  const wall = api.store.add({ type: 'arch.wall', points: [[0, 0], [5, 0]] });
  api.store.setParams(wall.id, { height: 3.2, thickness: 0.3 });
});
```

Look at what is on screen:

```ts
api.store.state.selection;   // ids of the selected components
api.store.state.activeLevel; // the level the plan shows
```

## Notes

- Changes you make through the store are saved in the scene and sent to your `change` handler like any other edit.
- `exportGlb` is the same code as the [headless entry](../guides/headless-export.md), so the file is the same.
- On the web component, calling a method before the editor has started throws "BuildCanvas is not ready yet". Wait for the `ready` event.
