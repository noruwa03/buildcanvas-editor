# Importing drawings

People can turn a floor plan into a model: press **Import** in the top bar, give the editor a picture or a CAD file, check the draft it proposes, and add it to the scene. The walls, doors, windows and a floor appear in the plan and in 3D, and every one of them is a normal component that can be selected, moved, restyled and deleted.

Nothing is uploaded. The file is read in the browser, and the built-in readers run there too. You can add readers of your own, for example one that sends the picture to a vision model, see [Adding your own reader](#adding-your-own-reader).

## For the people using the editor

1. Press **Import**, then drop a file on the dialog or press **Choose a file**. If your app provides sample drawings, there is a button for each.
2. The editor reads the file and shows a **draft** over your drawing, with what it found ("8 walls, 3 doors, 4 windows, 1 floor"), any warnings, and some options.
3. Adjust the options if the draft is wrong. The draft redraws.
4. Press **Add to scene**. All of it is **one undo step**, so Ctrl+Z removes the whole import.

What the editor accepts:

| File | Notes |
| --- | --- |
| **PNG, JPG** (any picture the browser can read) | Up to 40 MB. A clean, high contrast floor plan with straight walls works best. |
| **DXF** | ASCII DXF only. Binary DXF is refused with a message that says to save it as ASCII. |
| **A BuildCanvas scene** (`.json`) | Opens it, **replacing** the scene you have. This is the one import that does not add to what is there, and it clears the undo history. |

DWG, PDF and IFC are not read. Export a DXF or a picture from your CAD program.

### Options for a picture

| Option | What it does |
| --- | --- |
| **How wide is the whole picture in real life?** | The width of the whole image in metres, from 0.5 to 500. This sets the scale. Measure a wall you know and work it out, or look at the scale bar of the drawing. |
| **Wall height** | In metres, 1.5 to 12. Default 2.8. |
| **Wall thickness** | In metres. `0` measures it from the drawing, which works for double line walls and thick lines. |
| **Sensitivity** | Higher picks up fainter and shorter lines. Raise it if walls are missing, lower it if specks and dimension lines become walls. |
| **Turn gaps in walls into doors and windows** | A gap in a wall becomes a door, or a window if it is wide. |
| **Add a floor under the walls** | Adds a floor slab. |
| **Keep the drawing under the plan as a guide** | Leaves your picture faintly behind the plan so you can check the result, or finish it by hand. |
| **Only use it as a guide. I will trace it myself.** | Adds nothing but the picture behind the plan. |

Walls in a picture are found as horizontal and vertical runs of dark pixels. **Angled walls in a picture are not found**, and neither are curved walls, hand sketches or photographs of paper plans. For those, use **Only use it as a guide** and trace the walls with the wall tool. A DXF keeps any angle.

The floor slab it adds is the bounding box of the walls. Reshape it to the real outline of the rooms.

### Options for a DXF

The same, minus the picture width (a DXF has a real size).

- **Units** come from the file (`$INSUNITS`: inches, feet, millimetres, centimetres, metres or kilometres). If it does not say, the editor assumes millimetres when the drawing is more than 200 units across and metres otherwise, and tells you.
- **Entities read:** `LINE`, `LWPOLYLINE`, `POLYLINE` and `INSERT` (blocks). `ARC`, `CIRCLE`, `ELLIPSE`, `SPLINE`, text, hatches, dimensions and the like are skipped and counted in the notes.
- **Layers** decide what a line is. The match ignores case:

| A layer name containing | Becomes |
| --- | --- |
| `wall`, `mur`, `wand`, `muro` | Walls |
| `slab`, `floor`, `room`, `area`, `boundary`, `raum` (closed polylines) | A floor slab |
| `door`, `porte`, `tuer` (layer or block name) | A door on the nearest wall |
| `win`, `glaz`, `fenetre` (layer or block name) | A window on the nearest wall |

If no layer looks like a wall layer, every line is treated as a wall except those on layers named like `dim`, `text`, `hatch`, `furn`, `annot`, `grid`, `title`, `border`, `door`, `win`, `stair`, `symbol`, `center` or `axis`, and the draft carries a warning to check the result. Double lines, as CAD draws a wall, are paired into one wall of the right thickness.

The sample `samples/floorplan.dxf` imports as 8 walls, 3 doors, 4 windows and a floor.

## Offering sample drawings

Give people something to try without hunting for a file:

```vue
<BuildCanvas
  v-model="scene"
  :samples="[{ label: 'Sample floor plan', name: 'floorplan.dxf', url: '/samples/floorplan.dxf' }]"
/>
```

`name` picks the reader by extension, `url` is a normal URL or a data URL, and `widthM` (optional) is the real width of a picture. On the web component, `samples` is a property. To remove the **Import** button, set `allow-import="false"`.

## On a server

The readers also run without a browser, so you can convert uploaded drawings on your backend:

```ts
import { readFileSync } from 'node:fs';
import { parseDxf, dxfToDraft, commitDraft, defaultImportOptions, createStore, exportGLB } from 'buildcanvas/headless';

const draft = dxfToDraft(parseDxf(readFileSync('plan.dxf', 'utf8')), 'plan.dxf', { ...defaultImportOptions, wallHeight: 2.8 });
console.log(draft.stats, draft.warnings);          // { walls: 8, doors: 3, windows: 4, slabs: 1 } ...

const store = createStore();
commitDraft(store, draft);                          // adds the walls, doors, windows and floor
const scene = store.toJSON();                       // store this
const glb = await exportGLB(store);                 // or turn it straight into a model
```

`rasterToDraft(input, options)` does the same for a picture, but it takes decoded pixels (`input.raster`: `{ width, height, data }` as RGBA), and decoding a PNG or JPG on a server needs an image library that is not part of BuildCanvas.

A draft is plain data: `{ source, provider, entities, underlay?, stats, warnings, notes }`. `entities` are components without final ids. Hosted ones (doors, windows) point at their wall through `parentId`. `commitDraft` gives everything fresh ids, so importing twice never collides.

## Adding your own reader

A reader is an object with four members. Register it and it appears for the files it accepts. The editor shows what your reader returns as a draft, for review, before anything is added.

```ts
import { registerImportProvider, type DrawingImportProvider } from 'buildcanvas';

const myReader: DrawingImportProvider = {
  id: 'my-vision-model',
  label: 'AI trace',
  accepts: (file) => /\.(png|jpe?g|pdf)$/i.test(file.name),
  async run(input, options) {
    // input: { name, mime, bytes, raster?, dataUrl? }   options: { imageWidthM, wallHeight, ... }
    const walls = await myService.trace(input.bytes);        // your own call
    return {
      source: input.name,
      provider: 'my-vision-model',
      entities: walls.map((w, i) => ({ id: `w${i}`, type: 'arch.wall', points: w.points })),
      stats: { walls: walls.length, doors: 0, windows: 0, slabs: 0 },
      warnings: [],
      notes: ['Traced by my service.'],
    };
  },
};
registerImportProvider(myReader);
```

When more than one reader accepts a file, the dialog shows a **Method** menu so people can switch. A reader with the same `id` as a built-in one replaces it.

Where to import `registerImportProvider` from:

| You use | Import it from |
| --- | --- |
| The Vue component, or `buildcanvas/element` | `buildcanvas` (`buildcanvas/element` exports it too, and both share one registry) |
| `buildcanvas/standalone` | `buildcanvas/standalone`. The bundle keeps its own registry, so a reader registered through `buildcanvas` would not reach it. |

`registerIcons` works the same way.

## What was run

- Pictures: the unit tests cover clean plans, light lines on a dark background, double line walls, thin dimension lines, a noisy scan, scale from the stated width, the underlay, and "found nothing".
- DXF: the unit tests cover entities, layers, units, paired double lines, the no-wall-layer fallback and binary files. The sample `floorplan.dxf` was imported on a server with the code above: 8 walls, 3 doors, 4 windows and a floor, as one undo step, and exported to a 88 KB `.glb`.
- The import dialog, the sample buttons, the review step and the underlay were used in Chrome with `samples/floorplan.png` and `samples/floorplan.dxf`.
- A custom reader like the one above was registered on the standalone bundle in Chrome. A file went through it, its draft and note appeared in the dialog, **Add to scene** added 4 walls, and one Ctrl+Z removed them. (That check found that Ctrl+Z did nothing right after the dialog closed, because keyboard focus was lost. The editor now takes focus back when the dialog closes.)
- Not run: a custom reader against a real service, and drawings from real projects. The built-in readers are simple and rule based. Treat their output as a draft to check.
