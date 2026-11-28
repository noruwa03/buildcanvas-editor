# Scene store

The store holds the scene (a flat list of components), the selection, the levels, view settings and the undo history. It has no DOM and no Three.js, so the same store runs in the browser, in a test and on a server.

```ts
import { createStore } from 'buildcanvas';            // or 'buildcanvas/headless'
const store = createStore();                          // an empty scene
// In a running editor you get the store from the editor API:  api.store
```

Every change that goes through the store is **one undo step**, unless you group several with `transact`. Changes made in code reach your `change` handler like edits made with the mouse.

## Reading

| Member | Description |
| --- | --- |
| `get(id)` | One component, or `undefined`. |
| `list()` | Every component in the order they were added. |
| `childrenOf(id)` | Components hosted by another (a wall's doors and windows). |
| `toJSON()` | The scene as a document. Levels are left out when there is just the default ground floor. |
| `bounds(filter?)` | The plan bounding box `{ minX, minY, maxX, maxY }` of the components that pass the filter, or `null`. |
| `canUndo`, `canRedo` | Vue `computed` refs: `store.canUndo.value`. |
| `state` | Reactive state: `entities`, `order`, `selection`, `levels`, `activeLevel`, `settings`, `view`, `tool`, `name`, `rev`. Read it, change it through the methods below. |

## Changing components

| Method | Description |
| --- | --- |
| `add(spec)` | Add a component. `spec.type` is required, the rest defaults from the component. Linear components need `points` (2), polygons need `points` (3 or more), hosted ones (doors, windows) need `parentId`. In a scene with several levels it goes to the active level. Returns the new entity. |
| `update(id, patch)` | Change fields of a component: `x`, `y`, `z`, `rotation`, `name`, `points`, `level`, `hidden`, `locked`, `style`. A `patch` value of `undefined` removes the field. |
| `setParams(id, patch)` | Merge into the component's parameters, `{ height: 3.2 }`. Values are not range checked here, use the component's limits. |
| `setPoints(id, points)` | Replace the plan points of a linear or polygon component. |
| `remove(ids)` | Delete components. Hosted components of a deleted wall go with it. |
| `moveBy(ids, dx, dy)` | Move in plan, in metres. Locked components, and doors and windows (they follow their wall), are skipped. |
| `rotateBy(ids, degrees, pivot?)` | Rotate in plan, clockwise, in degrees. One point component turns on the spot. A group, or a drawn shape such as a wall, swings about the centre of its bounding box, or about `pivot` if you give one. Locked and hosted components are skipped. |
| `duplicate(ids)` | Copy components. Returns the new ids. |
| `setStyle(ids, patch)` | Colour, opacity, roughness and metalness for whole components. See [Colours and finishes](../guides/appearance.md). |
| `setPartStyle(id, part, patch)` | The same for one named part of one component. |
| `clearStyle(ids)` | Back to the component's own look. |
| `setSettings(patch)` | Scene settings: `background`, `ground`, `wellScale`. |

## Selection

`select(ids, additive?)`, `toggleSelect(id)`, `clearSelection()`. The selection is view state: it is not saved and not undone.

## Levels

| Method | Description |
| --- | --- |
| `addLevel({ name?, height?, above?, copy? })` | Add a level above `above` (default: the active one). `copy: true` copies what is on that level onto the new one. Returns the new id, or `null` at the limit of 40. |
| `renameLevel(id, name)` | |
| `setLevelHeight(id, height)` | Floor to floor height in metres, from 0.5 to 30. Everything above moves. |
| `removeLevel(id)` | Deletes the level and what is on it. Returns `false` for the last level. |
| `moveToLevel(ids, levelId)` | |
| `setActiveLevel(id)` | The level the plan shows and new components go to. View state. |
| `levelAbove(n)` | The id of the level `n` above the active one, added if missing. Used by templates. |
| `levelIdOf(entity)`, `levelElevation(id)` | Which level a component stands on, and the height of a level's floor. |

See [Levels](../guides/levels.md).

## Undo

| Method | Description |
| --- | --- |
| `undo()`, `redo()` | |
| `transact(fn)` | Run `fn`, and record everything it changed as one undo step. |
| `begin()`, `commit()`, `cancel()` | The same in three calls, for a drag or a slider. `cancel()` puts back the state at `begin()`. Calls nest. |

The history keeps the last 100 steps and is cleared when a scene is loaded.

## Loading and clearing

| Method | Description |
| --- | --- |
| `load(doc)` | Validate an untrusted document and replace the scene. Returns `{ doc, errors, warnings }`. If `doc` is `null`, nothing changed. Clears the undo history. |
| `clear()` | Empty scene, one default level. |
| `onChange(cb)` | Call `cb(rev)` after every change. Returns a function that stops listening. |

## Example: a small script

```ts
import { createStore, exportGLB } from 'buildcanvas/headless';

const store = createStore();
store.transact(() => {
  for (const [a, b] of [[[0, 0], [6, 0]], [[6, 0], [6, 4]], [[6, 4], [0, 4]], [[0, 4], [0, 0]]] as const) {
    store.add({ type: 'arch.wall', points: [[...a], [...b]] });
  }
  store.add({ type: 'arch.slab', points: [[0, 0], [6, 0], [6, 4], [0, 4]] });
});
const glb = await exportGLB(store);
```

A component type is `"<pack>.<name>"`. The ids and parameters of every component are in the [component reference](./components/README.md).
