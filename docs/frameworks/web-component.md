# Plain HTML and the web component

> **Run in a real project: yes.** A plain HTML page, no bundler, served as static files, with `standalone.js` copied next to it. Also the `examples/web-component.html` page in this repository, which uses the source directly. Every attribute, property and event on this page was exercised in Chrome. The same element is what the [React](./react.md), [Angular](./angular.md), [Svelte](./svelte.md) and [Next.js](./nextjs.md) pages use.

## A page with no bundler

Copy `dist/standalone.js` from the package next to your page. It has Vue and Three.js inside, so it is the only file you need.

```html
<!doctype html>
<html lang="en">
  <body style="margin: 0">
    <build-canvas id="editor" style="display: block; height: 640px" theme="light" brand="My app"></build-canvas>
    <p id="status">no edits yet</p>

    <script type="module" src="./standalone.js"></script>
    <script type="module">
      const editor = document.getElementById('editor');

      // Load a scene (leave this out for an empty one).
      editor.value = {
        schema: 'buildcanvas.scene', version: 1, unit: 'm',
        entities: [{ id: 'wall_1', type: 'arch.wall', x: 0, y: 0, z: 0, rotation: 0, params: {}, points: [[0, 0], [4, 0]] }],
      };

      // Save: the new scene document is in e.detail[0].
      editor.addEventListener('change', (e) => {
        document.getElementById('status').textContent = e.detail[0].entities.length + ' components';
      });
    </script>
  </body>
</html>
```

Once the package is on npm, a CDN that serves npm files can serve `standalone.js` as well. Until then, host the file yourself.

### Set values before the editor loads

It is fine to set `value` and the other properties before the script has loaded and defined the tag. The editor picks them up when it starts. A page that assigns them in an inline script above the `<script type="module" src="./standalone.js">` line works the same.

## With a bundler

```js
import 'buildcanvas/standalone';   // Vue and Three.js inside: nothing else to install
// or
import 'buildcanvas/element';      // Vue and Three.js left out: install vue and three yourself
```

Use `element` when your app already ships Three.js and you want one copy, for example because your own components create Three.js geometry. Both register `<build-canvas>`. Registering twice, or on a server, does nothing. To register under another tag name:

```js
import { defineBuildCanvas } from 'buildcanvas/standalone';
defineBuildCanvas('floor-editor');
```

## Attributes and properties

Every option can be set as a property on the element. Text options and on/off options can also be attributes, written in kebab case.

| Property | Attribute | Type | Default |
| --- | --- | --- | --- |
| `value` | | scene document or `null` | `null` |
| `readonly` | `readonly` | on when the attribute is present | off |
| `downloads` | `downloads` | `"false"` turns it off | on |
| `allowImport` | `allow-import` | `"false"` turns it off | on |
| `themeEditor` | `theme-editor` | `"false"` turns it off | on |
| `layout` | `layout` | the view to open in: `split`, `plan` or `3d` (also `plan only`, `plan and 3d`, `3d only`) | `split` |
| `layouts` | `layouts` | the views people can choose from, such as `3d` or `plan, 3d`. One locks the view and hides the switch | all three |
| `insertPanel` | `insert-panel` | `open`, `closed` or `off` | `open` |
| `detailPanel` | `detail-panel` | `open`, `closed` or `off` | `open` |
| `topBar` | `top-bar` | `"false"` turns it off | on |
| `src` | `src` | address of a scene JSON file to open with | none |
| `starter` | `starter` | id of a built-in or registered start scene, such as `benin-modern-house` | none |
| `autosave` | `autosave` | `"false"` turns it off | on |
| `storageKey` | `storage-key` | text, which saved copy this editor uses | `default` |
| `autosaveDays` | `autosave-days` | days a saved copy is kept after the last change, up to 365 | `30` |
| `brand` | `brand` | text, empty hides it | `BuildCanvas` |
| `theme` | `theme` | `light`, `dark` or `system` | remembered choice, else `light` |
| `fontUrl` | `font-url` | stylesheet URL, empty loads none | Fontshare Satoshi |
| `fontFamily` | `font-family` | CSS font stack | the theme's font |
| `domains` | | array of pack ids | all |
| `packs` | | array of packs | none |
| `samples` | | array of import samples | none |
| `themeTokens` | | theme object | remembered choice |
| `assistant` | | function | none |

- An on/off attribute that is **present and empty** (`<build-canvas downloads>`) is on. `"false"`, `"0"`, `"off"` and `"no"` turn it off. `readonly` follows the HTML rule for boolean attributes: any `readonly` attribute turns it on, even `readonly="false"`. To switch it off, remove the attribute or set the property to `false`.
- Objects, lists and functions cannot be attributes. Set them as properties.
- `layouts`, the two panels, `src`, `starter` and autosave decide what a visitor sees and starts from. [Embedding on a site](../guides/embedding.md) has the recipes (a 3D only viewer, a plan only viewer, a starter people can edit) and what each option does.

## Events

Each event is a `CustomEvent` whose `detail` is an array of the arguments, so the payload is `event.detail[0]`. They do not bubble.

| Event | `detail[0]` | When |
| --- | --- | --- |
| `change` | the scene document | After an edit, at most about 7 times a second |
| `update:modelValue` | the scene document | Same moment as `change` (also sent as `update:model-value`) |
| `select` | array of selected ids | The selection changed |
| `ready` | the [editor API](../reference/editor-api.md) | The editor has started |
| `update:theme` | `'light'`, `'dark'` or `'system'` | Someone picked a theme |
| `update:themeTokens` | the theme tokens | Someone changed the theme in the theme editor |
| `restore` | `{ savedAt, expiresAt }`, in milliseconds | The editor opened on the copy a visitor saved earlier |
| `load-error` | a message | The `src` file or the `starter` could not be loaded. The editor opens empty |

Because they do not bubble, listen on the element itself with `addEventListener`. Frameworks that attach events once at the document (Svelte 5's `onchange={...}`) will not see them, see the [Svelte page](./svelte.md#why-not-onchange).

## Methods

| Method | Returns |
| --- | --- |
| `getJson()` | the scene document now |
| `loadJson(doc)` | `{ ok, errors, warnings }`. Nothing changes if `ok` is false |
| `exportGlb()` | `Promise<ArrayBuffer>`, a `.glb` 3D model |
| `exportObj()` | a Wavefront `.obj` as text |
| `fit()` | frames the whole scene in both views |
| `newScene()` | a blank scene in place of this one, as one undo step. Replaces the saved copy |
| `resetToStart()` | `Promise<boolean>`: back to the `starter` or `src` scene, as one undo step. `false` when there is none or it could not be loaded |
| `clearAutosave()` | removes this editor's saved copy. The scene on screen stays |
| `setTheme(theme)` | `'light'`, `'dark'` or `'system'` |
| `setThemeTokens(tokens)` and `getThemeTokens()` | the colours, corner radius and font |
| `store` | the [scene store](../reference/store.md), for reading and editing the scene in code |
| `engine()` | the 3D engine, or `null` before it started. For advanced use |
| `listPacks()` | the component packs the editor offers |

The methods work once the editor has started. Before that they throw "BuildCanvas is not ready yet". Wait for `ready`:

```js
editor.addEventListener('ready', () => editor.fit());
```

## Size and styling

- The tag is `display: block` unless your own CSS says otherwise, and it fills the width of its container. It needs a height.
- The editor lives in a shadow root. Your page's CSS does not reach inside it, and its CSS does not leak out. Attributes you put on the tag (`id`, `class`, `style`, `aria-*`) stay on the tag.
- To change colours, corner radius or font, use `themeTokens`, see [Theming](../guides/theming.md). You can still give the tag a border, a radius and a shadow with your own CSS.
- The font stylesheet is added to the page's `<head>`, because browsers ignore web fonts declared inside a shadow root.
