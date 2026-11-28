# BuildCanvas documentation

BuildCanvas is an open source editor you embed in your own app. People drag components onto a plan, see them stand up in 3D, add floors, change colours, and export a 3D model. The whole scene is one JSON document that you store wherever you like.

It covers buildings (architecture, structure, roofs, ceilings, electrics, plumbing, pool and gym, landscape), mechanical parts, and oil and gas sites (wells, drilling rigs, wellheads, tanks, flares).

> **Status: a working prototype.** It runs and it is tested, but it is not a finished product, and the package is not published to npm yet. Until it is, install it from the folder (see [Getting started](./getting-started.md#install)).

## Start here

| I want to | Read |
| --- | --- |
| See it working in five minutes | [Getting started](./getting-started.md) |
| Use it in my framework | [Vue](./frameworks/vue.md), [React](./frameworks/react.md), [Angular](./frameworks/angular.md), [Svelte](./frameworks/svelte.md), [Nuxt](./frameworks/nuxt.md), [Next.js](./frameworks/nextjs.md), [plain HTML](./frameworks/web-component.md) |
| Put it on my site: 3D only, plan only, a starter, autosave | [Embedding on a site](./guides/embedding.md) |
| Save and load scenes | [The scene format](./guides/scene-format.md) |
| Match my brand | [Theming](./guides/theming.md) |
| Let people pick any colour | [Colours and finishes](./guides/appearance.md) |
| Build two and three storey buildings | [Levels, roofs and ceilings](./guides/levels.md) |
| Add my own components | [Custom packs](./guides/custom-packs.md) |
| Turn drawings into 3D | [Importing drawings](./guides/import-drawings.md) |
| Add an AI assistant | [AI assistant](./guides/ai-assistant.md) |
| Make 3D models on a server | [Headless export](./guides/headless-export.md) |
| Design well sites | [Oil and gas](./guides/oil-and-gas.md) |
| Learn the shortcuts | [Keyboard and mouse](./guides/keyboard-and-mouse.md) |
| Look up a prop, event or method | [Props and events](./reference/props-and-events.md), [Editor API](./reference/editor-api.md), [Store](./reference/store.md) |
| Look up a component | [Component reference](./reference/components/README.md) |

## How it fits together

```
your app  ──  <BuildCanvas v-model="scene" />  ──  scene JSON  ──  your database
                       │                                 │
            plan + 3D editor                    buildcanvas/headless
            (Vue 3, Three.js)                   scene JSON to .glb, no browser
```

Four ways in, one document format:

| Entry | Import | Use it for |
| --- | --- | --- |
| Vue component | `import { BuildCanvas } from 'buildcanvas'` | Vue 3 and Nuxt apps |
| Standalone web component | `import 'buildcanvas/standalone'` | React, Angular, Svelte, Next.js, plain HTML. Vue and Three.js are inside it. |
| Web component | `import 'buildcanvas/element'` | A non-Vue app that already ships its own Three.js |
| Headless | `import { exportGLB } from 'buildcanvas/headless'` | Servers, scripts, previews. No DOM, no WebGL. Needs `vue` and `three` installed. |

## What it deliberately does not do

- It is not a BIM or CAD kernel. There is no IFC, DWG or Revit exchange, no structural analysis, and no constraint solver.
- The oil and gas pack draws and sizes idealised equipment for planning and teaching. It is not operational advice, and its kill-sheet numbers are not a well control procedure.
- The editor never calls an AI model and never uploads your scene. If you want an assistant, you pass a function and decide where the data goes. See [AI assistant](./guides/ai-assistant.md).

## About these docs

Each framework page opens with a line saying whether it was run in a real project and which versions. They were run with: Vue 3.5 (the demo app, and Nuxt 4.7), React 19.3 with Vite 7.3, Next.js 15.5 (App Router), Angular 22.3, Svelte 5.59 with Vite 7.3, and a plain HTML page with no bundler. Older versions and the other routers or modes (Svelte 4, SvelteKit, the Next.js Pages Router, Nuxt 3, zoneless Angular, server side rendering of the editor itself) were not run.

Each guide says what it was checked against and what was not run. The component reference is generated from the code by `scripts/gen-docs.mjs`, so it matches what is in the box.
