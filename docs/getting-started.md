# Getting started

## Pick your entry

BuildCanvas has four entry points. They all edit the same scene document.

| You are using | Import | Install |
| --- | --- | --- |
| Vue 3 or Nuxt | `import { BuildCanvas } from 'buildcanvas'` | `buildcanvas`, `vue`, `three` |
| React, Angular, Svelte, Next.js, or any page with a bundler | `import 'buildcanvas/standalone'` | `buildcanvas` only |
| A plain HTML page, no bundler | `<script type="module" src=".../standalone.js">` | a copy of `standalone.js` |
| A non-Vue app that already ships its own Three.js | `import 'buildcanvas/element'` | `buildcanvas`, `vue`, `three` |
| A server, no browser | `import { exportGLB } from 'buildcanvas/headless'` | `buildcanvas`, `vue`, `three` |

`standalone` has Vue and Three.js inside it (about 1.9 MB, 460 KB over the wire), so a React or Angular app does not need to install Vue. `element` is the same web component with Vue and Three.js left out, for apps that already have Three.js and want one copy of it.

## Install

The package is not on npm yet. Build it and install the tarball:

```bash
cd buildcanvas
npm install
npm run build            # writes dist/
npm pack                 # writes buildcanvas-0.1.0.tgz
cd ../my-app
npm install ../buildcanvas/buildcanvas-0.1.0.tgz
# Vue, Nuxt and the headless entry also need:  npm install vue three
```

Once it is published, this becomes `npm install buildcanvas`.

To try the editor and the example scenes without installing it into an app:

```bash
cd buildcanvas
npm install
npm run dev              # open the address Vite prints
```

## The smallest working editor

### Vue 3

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

### Any other framework

```html
<script type="module">import 'buildcanvas/standalone';</script>
<build-canvas id="editor" style="display: block; height: 640px"></build-canvas>
<script type="module">
  const editor = document.getElementById('editor');
  editor.value = savedScene;                                    // load (or leave it out for an empty scene)
  editor.addEventListener('change', (e) => save(e.detail[0]));  // save: the new scene document
</script>
```

The [framework pages](./README.md#start-here) show the same thing written the way each framework likes it. All of them were run in a real project, see [About these docs](./README.md#about-these-docs) for the versions.

## Give it a size

The editor fills its parent. Give the element, or its parent, a height. With no height you get a 0 pixel editor. The width is the width of the container.

## Save and load

The scene is plain JSON. You decide where it lives.

```ts
// save: listen for changes (at most about 7 a second while someone drags)
function onChange(doc: SceneDoc) {
  localStorage.setItem('scene', JSON.stringify(doc));
}

// load: hand a document in
scene.value = JSON.parse(localStorage.getItem('scene') ?? 'null');
```

Handing back the document the editor just gave you is safe. The editor recognises its own document, even if your framework cloned it or wrapped it in a proxy, and does nothing. Handing it a different document loads that document and clears the undo history.

A document that is not a BuildCanvas scene is refused and nothing changes. A fixable problem, such as an unknown component or a number outside its range, is repaired and reported as a warning in the console. See [The scene format](./guides/scene-format.md).

## Pick what people can use

```vue
<!-- only buildings, no mechanical or oil and gas -->
<BuildCanvas v-model="scene" :domains="['arch', 'struct']" />
```

`domains` takes pack ids. The built-in ones are `arch`, `struct`, `mech`, `elec`, `plumb`, `leisure`, `land` and `oil`. Leave it unset to show them all. Roofs and ceilings live in the `arch` pack. If you are not sure of a pack id, look at the [component reference](./reference/components/README.md).

## What else you will want

| Need | Do this |
| --- | --- |
| View only, no editing | `readonly` |
| No export buttons | `:downloads="false"` (Vue) or `downloads="false"` (HTML) |
| No "Import drawing" button | `:allow-import="false"` or `allow-import="false"` |
| Start in plan only, or 3D only | `layout="plan"` or `layout="3d"` |
| Hide the title in the top bar | `brand=""` |
| Dark or light, fixed | `theme="dark"` or `theme="light"` |
| Your colours, radius and font | `themeTokens`, see [Theming](./guides/theming.md) |
| An AI box | an `assistant` function, see [AI assistant](./guides/ai-assistant.md) |

Every prop, event and method is in [Props and events](./reference/props-and-events.md).

## The editor font

The interface uses Satoshi. Satoshi is free to use, but its licence does not allow other people to re-host the font files, so BuildCanvas does not ship it. The editor loads it from Fontshare when it starts. If that request fails (offline, a content security policy, an ad blocker), the system font shows instead and everything still works.

- To use another font: set `fontFamily`, for example `fontFamily="'Inter', sans-serif"`.
- To load no web font at all: set `font-url=""` (Vue: `:font-url="''"`).
- To host Satoshi yourself: get it from [Fontshare](https://www.fontshare.com/fonts/satoshi), check the licence terms for your case, and pass your own stylesheet in `fontUrl`.

## Content security policy

If your page sends a CSP header, allow:

- `style-src 'unsafe-inline'`, because the editor adds its own stylesheet as a `<style>` element
- `style-src https://api.fontshare.com` and `font-src https://cdn.fontshare.com`, only if you use the Satoshi font from Fontshare
- `img-src data: blob:`, for imported drawings and the thumbnails inside the editor

Nothing in the editor needs `eval`. The editor does not use workers.

## Browser support

The 3D view needs WebGL 2. Recent Chrome, Edge, Firefox and Safari have it. Everything in these docs was run in desktop Chrome. Firefox, Safari, touch gestures and screen readers are untested, and scenes with several hundred components have not been profiled.

## Server side rendering

The editor needs a browser. On a server it renders an empty shell and does not crash, but you should still mount it on the client only. [Next.js](./frameworks/nextjs.md) and [Nuxt](./frameworks/nuxt.md) show how. The headless entry is the part that runs on a server.

## Next

- Your framework: [Vue](./frameworks/vue.md), [React](./frameworks/react.md), [Angular](./frameworks/angular.md), [Svelte](./frameworks/svelte.md), [Nuxt](./frameworks/nuxt.md), [Next.js](./frameworks/nextjs.md), [plain HTML](./frameworks/web-component.md)
- [Theming](./guides/theming.md), [Colours and finishes](./guides/appearance.md), [Levels](./guides/levels.md)
