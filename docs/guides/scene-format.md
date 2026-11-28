# The scene format

A scene is one JSON document. It is what the editor gives you when something changes, what you store, what you hand back to load it, and what the [headless exporter](./headless-export.md) turns into a 3D model. Nothing else is needed to rebuild a scene.

```json
{
  "schema": "buildcanvas.scene",
  "version": 1,
  "unit": "m",
  "entities": [
    {
      "id": "wall_1", "type": "arch.wall", "name": "Front wall",
      "x": 0, "y": 0, "z": 0, "rotation": 0,
      "params": { "thickness": 0.2, "height": 2.8 },
      "points": [[0, 0], [6, 0]]
    },
    {
      "id": "door_1", "type": "arch.door",
      "x": 0, "y": 0, "z": 0, "rotation": 0,
      "params": { "width": 0.9, "height": 2.1, "offset": 2 },
      "parentId": "wall_1"
    },
    {
      "id": "wall_2", "type": "arch.wall", "level": "L2",
      "x": 0, "y": 0, "z": 0, "rotation": 0,
      "params": { "thickness": 0.2, "height": 2.8 },
      "points": [[0, 0], [6, 0]],
      "style": {
        "fill": { "type": "linear", "angle": 90, "stops": [{ "at": 0, "color": "#f3e9d2" }, { "at": 1, "color": "#d9c7a0" }] },
        "roughness": 0.8
      }
    }
  ],
  "levels": [
    { "id": "L1", "name": "Ground floor", "height": 3 },
    { "id": "L2", "name": "First floor", "height": 3 }
  ],
  "settings": { "background": "#eef2f7", "ground": "#d8e0d0" },
  "meta": { "name": "Two storey house" }
}
```

This document was produced by the store and validates with no warnings.

## Top level

| Field | Type | Meaning |
| --- | --- | --- |
| `schema` | `"buildcanvas.scene"` | Required. A document without it is refused. |
| `version` | `1` | Required. Any other number is refused. |
| `unit` | `"m"` | Always metres. |
| `entities` | array | The components. A flat list, in drawing order. |
| `levels` | array, optional | The storeys, bottom first. Left out means one level, the ground floor. |
| `settings` | object, optional | Scene wide look: `background` (a colour or gradient for the 3D sky), `ground` (a colour), `wellScale` (see [Oil and gas](./oil-and-gas.md)). |
| `meta` | object, optional | Yours to use: project ids, owners, anything that is JSON. It comes back unchanged with every `change`. The editor uses `meta.name` as the scene name in the top bar. |

## Entities

Every component is one entry. Components do not nest, except that doors and windows point at the wall that carries them.

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | string | Unique in the scene. |
| `type` | string | `"<pack>.<name>"`, for example `arch.wall`. See the [component reference](../reference/components/README.md). |
| `name` | string, optional | A label you choose. |
| `x`, `y` | metres | Plan position, for components placed at a point. `y` points down the page in the plan. |
| `z` | metres | Height above the floor of the component's level. What it measures (base, centre line, top) depends on the component. |
| `rotation` | degrees | Clockwise as you look at the plan. |
| `level` | string, optional | The id of the level it stands on. Left out means the bottom level. |
| `params` | object | The component's settings, by key. Only the ones that differ from the defaults need to be there. |
| `points` | `[x, y][]` | The shape. A **linear** component (wall, beam, pipe) has exactly 2. A **polygon** component (slab, lawn, pond) has 3 or more. Point components have none. |
| `parentId` | string | A **hosted** component (door, window) names its wall here. |
| `hidden`, `locked` | boolean, optional | Hidden components are left out of 3D exports. Locked ones cannot be moved or rotated. |
| `style` | object, optional | Custom colour and finish, see [Colours and finishes](./appearance.md). |

In 3D the plan point `(x, y)` is at `x` along the east axis and `y` along the south axis, and `z` is up.

## Levels

```json
"levels": [
  { "id": "L1", "name": "Ground floor", "height": 3 },
  { "id": "L2", "name": "First floor",  "height": 3 }
]
```

`height` is floor to floor: the distance from this level's floor to the next one's. A level starts where the one below ends, so changing a height moves everything above it. Heights run from 0.5 to 30 m and there can be 40 levels. See [Levels](./levels.md).

## What validation does

Every document is checked before it loads, in the editor and in the headless entry. The rule is: **refuse what cannot work, repair what can.**

Refused, nothing changes (`loadJson` returns `ok: false` and the reasons):

- not an object, wrong `schema`, wrong `version`, or `entities` is not an array.

Repaired, and reported in `warnings`:

| Problem | What happens |
| --- | --- |
| Unknown component type | That component is skipped. |
| Missing or repeated `id` | A new id is made. |
| A number that is not a number | Set to 0, or the component's default for a parameter. |
| A parameter that is not an allowed option | The default is used. |
| A colour that is not a colour | The default is used. |
| `level` names a level that does not exist | The component goes to the bottom level. |
| A wall without exactly 2 points, a slab with fewer than 3 | That component is skipped. |
| A door or window whose wall is missing, or is not a wall | That component is skipped. |
| `style` with nothing usable in it | Ignored. |

Parameters are not clamped to their limits on load, so a document can hold a value outside the range a slider offers. The editor shows it as it is.

To check a document yourself:

```ts
import { validateDoc } from 'buildcanvas/headless';

const { doc, errors, warnings } = validateDoc(json);
if (!doc) throw new Error(errors.join(' '));
```

`doc` is the repaired copy.

## Compatibility

`version` is 1. Changes that only add optional fields keep it at 1, so older documents always load. A change that removes or renames a field would move it to 2 and come with a converter. Unknown top level fields are dropped on load.

## Storing it

- It is plain JSON. A database column of type JSON, a file, `localStorage` and a blob store all work.
- A scene of a few hundred components is tens of kilobytes. Imported drawings are not stored in the scene, only the walls found in them.
- Key order is not significant, but the editor decides "is this my own document handed back" by comparing content, so do not reorder keys between the `change` event and the next `value` you set if you can avoid it.

## What was run

- The example at the top was produced by the store and loads back unchanged. `test/core.test.ts` covers the round trip through JSON, the repairs and refusals described under [What validation does](#what-validation-does), that an invalid document leaves the store untouched, and that your own `meta` fields survive a load and a save.
- The compatibility paragraph is a promise, not something that has been exercised: there has only ever been version 1.
