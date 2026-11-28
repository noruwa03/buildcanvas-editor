# Embedding on a site: views, panels, start scenes and autosave

This page is for the person who puts the editor on a page, such as a portfolio, a product page or a client's dashboard, and decides what visitors see and what they start from.

> **Checked in a browser: yes.** Every option on this page was run on the real `<build-canvas>` element, built from `dist/standalone.js` and served from a local web server, in Chrome (headless, software rendering): the three views, both panels, the top bar, `src`, `starter`, bad scenes, autosave and its 30 day clock, and the element methods. Not run: Firefox, Safari, touch screens, a scene file on another origin (see [CORS](#where-the-scene-file-lives)), and the framework pages with these options. They use the same element.

## Five recipes

**A viewer for a portfolio: 3D only, nothing to edit, nothing else on screen.**

```html
<script type="module" src="/vendor/buildcanvas/standalone.js"></script>

<build-canvas
  src="/scenes/benin-modern-house.json"
  layouts="3d"
  readonly
  insert-panel="off"
  detail-panel="off"
  top-bar="off"
  style="display: block; height: 640px"
></build-canvas>
```

Visitors can still orbit, zoom, switch between the iso, top, front and side views, show one floor at a time and hide the roofs to look inside. They cannot change the scene, and nothing is saved in their browser.

The 3D toolbar also shows **Surface** and **Subsurface** buttons, which matter for well sites, not houses. To remove them, leave the oil and gas pack out of the editor, which takes one line of script because a list cannot be an attribute:

```js
document.querySelector('build-canvas').domains = ['arch', 'struct', 'elec', 'plumb', 'leisure', 'land'];
```

[`examples/portfolio-embed.html`](../../examples/portfolio-embed.html) is this recipe as a working page.

**A floor plan viewer: 2D only.**

```html
<build-canvas src="/scenes/benin-modern-house.json" layouts="plan" readonly insert-panel="off" top-bar="off"
              style="display: block; height: 640px"></build-canvas>
```

Leave the Details panel on and a click on any component shows what it is and its size.

**A starter template people can play with.** Plan and 3D side by side, every panel, the house to start from, and their changes kept for 30 days.

```html
<build-canvas starter="benin-modern-house" storage-key="portfolio-house" style="display: block; height: 720px"></build-canvas>
```

**The same, but a visitor can choose the view.** Offer plan and 3D, or 3D only, but not the plan on its own:

```html
<build-canvas starter="benin-modern-house" layouts="split, 3d" layout="split" insert-panel="closed"
              style="display: block; height: 720px"></build-canvas>
```

**Your own scene.** Build it in the editor, press **Export**, then **Scene (.json)**, put the file on your site and point `src` at it. See [where the scene file lives](#where-the-scene-file-lives).

## Choosing the views

Three views exist: the plan alone, the plan and the 3D view side by side, and the 3D view alone.

| You want | `layout` (the view to open in) | `layouts` (the views a visitor may choose from) |
| --- | --- | --- |
| Plan only | `plan`, `2d`, `plan only` | `plan` |
| Plan and 3D | `split`, `both`, `plan and 3d`, `plan+3d` | `split` |
| 3D only | `3d`, `3d only` | `3d` |
| Choose between two | | `plan, 3d`, `split, 3d`, `plan, split` |
| Choose between all three (the default) | | leave it out |

- **One view in `layouts` locks the editor to it** and the switch in the top bar disappears.
- **Two or three views** keep the switch, offering only those. The editor opens in `layout`, or in the closest allowed view when `layout` is not allowed: `layout="3d" layouts="plan, split"` opens plan and 3D.
- **In a container narrower than 860 px** (a phone, a narrow column) the editor goes compact. Plan and 3D side by side becomes one view at a time, the plan, or 3D when the plan is not allowed. The panels start closed and float over the canvas when opened, and the top bar drops its labels. The width that counts is the editor's own, not the screen's.
- Words are not case sensitive. `"plan and 3d"` is one view, not two. Anything the editor does not understand is ignored, and a `layouts` with nothing it understands allows all three.
- In the Vue component the same props are `layout` and `layouts`.

## Choosing the panels

| Option | Values | What it does |
| --- | --- | --- |
| `insert-panel` | `open` (default), `closed`, `off` | The panel on the left with every component and template. |
| `detail-panel` | `open` (default), `closed`, `off` | The panel on the right: design, parts and data of what is selected, and the level list. |
| `top-bar` | `"false"`, `"0"`, `"off"`, `"no"`, or leave out | The bar along the top: name, undo, view switch, import, export, theme. |

- **`open`** shows it and visitors can close it with the button in the top bar. **`closed`** starts hidden, and the same button opens it. **`off`** removes it.
- `off` also accepts `false`, `0`, `no`, `none`, `hide` and `hidden`. A bare attribute (`<build-canvas insert-panel>`) means `open`.
- **`readonly` removes the Insert panel by itself**, along with Undo, Redo, Import and Ask AI. Export stays unless you set `downloads="false"`.
- **With the top bar off there is no button to open a panel** that starts `closed`. People could only open it from the command palette (**Ctrl K**). For a bare viewer use `off`, which is what the recipes above do.
- `domains` limits which packs the Insert panel offers. It is a list, so set it as a property, not an attribute: `editor.domains = ['arch', 'struct', 'elec', 'plumb', 'leisure', 'land']` leaves out the mechanical and oil and gas packs. Without the oil and gas pack the **Well section** switch and the **Surface / Subsurface** buttons are not shown either, because only that pack has components that live underground in that sense.

The other bits of chrome have their own options: `downloads="false"` hides the export buttons, `allow-import="false"` the Import button, `theme-editor="false"` the Customize theme item, and `brand=""` the name in the top bar. See [props and events](../reference/props-and-events.md).

## Choosing the scene to start from

The editor opens on the first of these that applies:

1. **A scene you hand it**: `editor.value = scene` (Vue: `v-model`). You own the scene, so autosave is off.
2. **`src`**: the address of a scene JSON file, such as `/scenes/house.json`. It wins over `starter`.
3. **`starter`**: the id of a built in or registered start scene (below).
4. **A blank scene.**

With `src` or `starter` the editor opens on that scene, frames it, and then a visitor's own copy takes over: see [autosave](#autosave).

### Built in start scenes

| `starter` | What it is |
| --- | --- |
| `benin-modern-house` | A courtyard villa on a walled plot: veranda, rain water basin, inward-sloping roofs, pool, garden, every room furnished. Three levels, 404 components. |
| `studio` | Studio flat |
| `house` | Two-storey house |
| `garden` | Garden and pool |
| `gym` | Gym room |
| `shed` | Steel shed |
| `pump`, `gears`, `shaft` | Mechanical examples |
| `drilling`, `producing`, `pad`, `kick` | Oil and gas sites |

`getStarters()` lists every id, label and description at run time (see below). The demo page's **Example** menu is built from it.

### The Benin modern house

It is an original design in the manner of the courtyard houses of Edo (Benin City) in Nigeria, which ring an open court whose sloping roofs drain into a rain water basin. It is not a copy of any building. The palette is warm, so it sits well on a page with a rich, cultural theme: cream plaster, red earth walls, brass columns and door frames, and coral accents.

What is in it, all of it editable:

- **Roofs.** Four shed roofs that slope in toward the courtyard and leave it open to the sky, a flat roof with a parapet over the two-storey entrance block, a pyramid roof over the gatehouse, and pergolas over the pool deck and the carport.
- **Ceilings.** Flat, tray, coffered and exposed beam ceilings, chosen room by room.
- **Rooms.** On the ground floor a kitchen, dining room, lounge, two bedrooms with a bathroom each, a study, a hall, a cinema room and an entrance foyer with a chandelier. Upstairs, over the foyer, a landing lounge, a main bedroom with its own bathroom, and a balcony. A third level is a roof terrace.
- **Appliances and fittings.** Seven ceiling fans, seven split air conditioners with four outdoor units, five TVs, wall, ceiling, pendant, chandelier, table and floor lights, sockets, switches, a distribution board, five CCTV cameras, a kitchen sink, a washer, two water heaters, and three showers, toilets and basins.
- **Outside.** A swimming pool with loungers and parasols, a pergola and BBQ, a rain water basin in the court and a garden fountain, 15 palms, six shade trees, shrubs, hedges, planters and 28 potted plants, two cars, a main gate and a gatehouse, 14 lamp posts, and paving and lawns.
- **Services.** A borehole and an overhead tank on a stand, a generator, a septic tank and manholes, water and drain pipes and mains conduits buried under the ground, solar panels, a roof tank and outdoor air conditioner units on the roof terrace, and a utility pole outside the wall.

It uses only components that come with the editor, and it is rebuilt from code (`src/starters/benin.ts`), so it stays in step with the components.

**To make your own version**, open the scene in the editor, change it, press **Export**, then **Scene (.json)**, and serve the file with `src`. Colours of walls, roofs, doors and the rest are set on each component or on each part of it.

### Making your own start scenes

Register a start scene in code, with the same store API the editor uses, before the editor opens:

```js
import { registerStarter } from 'buildcanvas/standalone';

registerStarter({
  id: 'my-room',
  label: 'My room',
  blurb: 'Four walls and a table.',
  group: 'Mine',
  icon: 'sofa',
  build(store) {
    store.add({ type: 'arch.wall', points: [[0, 0], [4, 0]] });
    store.add({ type: 'arch.table', x: 2, y: 2 });
    store.state.name = 'My room';
  },
});
```

```html
<build-canvas starter="my-room"></build-canvas>
```

Registering again with the same id replaces it. Import it from the entry you load the editor from, the same rule as for [import readers](./import-drawings.md#adding-your-own-reader): `buildcanvas/standalone` with the standalone bundle, and `buildcanvas` or `buildcanvas/element` when your bundler supplies Vue and Three.js. The standalone bundle keeps its own registry, so a start scene registered through `buildcanvas` would not reach it.

`getStarters()`, `getStarter(id)` and `buildStarter(id)` (the scene document, or `null` for an unknown id, with no editor involved) come from the same places, and from `buildcanvas/headless`, so a build step can turn a start scene into JSON:

```bash
npm run build && node scripts/gen-samples.mjs   # writes samples/benin-modern-house.json
```

`icon` is a [Lucide](https://lucide.dev) name from the editor's set (a name it does not have shows a plain box). `zone` can be `'surface'` to open a well site on its equipment above the ground.

### Where the scene file lives

`src` is fetched with `fetch`, so it follows the browser's rules:

- A **path on your own site** (`/scenes/house.json`, or a relative one) works with any static server that serves `.json`.
- A file on **another origin** needs that server to send CORS headers (`Access-Control-Allow-Origin`). Not tested here.
- The file is the same [scene document](./scene-format.md) the editor exports. One that is not a scene, or is missing, does not stop the page: the editor opens empty and tells you through the [`load-error`](#events) event and a message on screen.
- A large scene is fine to fetch: the Benin house is 80 kB, about 10 kB compressed.

## Autosave

Visitors lose nothing if they refresh, close the tab or come back tomorrow.

- **One saved scene for each editor.** It sits in the visitor's browser (`localStorage`) under the name `buildcanvas:autosave:<storage-key>`. Nothing is sent anywhere.
- **Kept for 30 days after the last change**, then cleared. Every save starts the 30 days again. `autosave-days="7"` changes it: any positive number up to 365 (a bigger one is capped at 365), and anything that is not a positive number falls back to 30.
- **A new scene overrides the old one.** Starting a new scene, resetting to the start scene, picking another example or loading another document replaces the saved copy straight away. There is never a pile of old scenes.
- **The host's scene wins when it changes.** A saved copy remembers which `starter` or `src` it was made from. If your page now asks for a different one, visitors get your new scene, not their old copy, and their next change replaces the old copy.
- **Same setup, saved copy.** Visitors who return to an unchanged page are brought back to their copy. The editor says so on screen and sends a [`restore`](#events) event.
- **Editors that must not share a copy need different keys.** Two `<build-canvas>` elements on one site both use the key `default` unless you give each a `storage-key`.
- **Not saved:** when `readonly` is on, when the host provides the scene (`editor.value = …`, or `v-model`), when `autosave="false"`, and when the browser will not allow storage (some private windows, and sandboxed frames). The top bar says **Not saved** in the last case. Autosave is per browser and per site: it does not follow a visitor to another device.
- **Cleaning up.** An expired copy is removed the next time any editor on that site opens or saves.

For a signed-in app, keep the scene in your own database as before: set `value` and listen to `change` ([the scene format](./scene-format.md)). Autosave is for sites without accounts.

The helpers behind it are exported for hosts that want them, for instance to clear a visitor's scene on sign out:

```js
import { readAutosave, clearAutosave, AUTOSAVE_DAYS } from 'buildcanvas/standalone';

clearAutosave({ key: 'portfolio-house' });
readAutosave({ key: 'portfolio-house' })?.expiresAt; // milliseconds since 1970, or undefined when there is none
```

## Events

| Event | `detail[0]` | When |
| --- | --- | --- |
| `restore` | `{ savedAt, expiresAt }` in milliseconds | The editor opened on the visitor's saved copy. |
| `load-error` | a message | The `src` file or the `starter` could not be loaded. |

```js
editor.addEventListener('load-error', (e) => console.warn(e.detail[0]));
```

## Methods

| Method | Does |
| --- | --- |
| `newScene()` | A blank scene in place of this one, as one undo step. Replaces the saved copy. |
| `resetToStart()` | Back to the `starter` or `src` scene, as one undo step. Resolves to `false` when there is none or it could not be loaded. |
| `clearAutosave()` | Removes this editor's saved copy. The scene on screen stays. |

Visitors reach the same actions from the autosave button in the top bar (it reads **Autosave on**, **Saved** or **Not saved**), whose menu has **New blank scene**, **Reset to the starter** and **Clear the saved copy**, and from the command palette (**Ctrl K**).

## Tooltips

Hover or keyboard focus on any button shows a styled tooltip with the name, a one line description and the shortcut. They are drawn inside the editor, so your page's CSS does not change them, and they follow the light and dark theme and the theme editor's colours. Controls keep their `aria-label`s.

## What this page does not cover

- **Hiding the floating 3D toolbars** (view presets, floors, Surface and Subsurface, zoom). There is no option for that yet.
- **Server side rendering.** The editor needs a browser. In Next.js or Nuxt load it on the client only, see their pages.
