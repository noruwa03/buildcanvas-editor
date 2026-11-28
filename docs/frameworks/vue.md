# Vue 3

> **Run in a real project: yes.** The editor is a Vue 3.5 component. The demo in this repository is a Vue 3 and Vite app that uses it, and it also ran in a Nuxt 4.7 app (see [Nuxt](./nuxt.md)).

## Install

```bash
npm install ../buildcanvas/buildcanvas-0.1.0.tgz vue three   # see Getting started for how to make the tarball
```

`vue` must be 3.5 or newer. `three` must be 0.187.

## Use it

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { BuildCanvas } from 'buildcanvas';
import type { EditorApi, SceneDoc } from 'buildcanvas';

const scene = ref<SceneDoc | null>(null);   // null starts an empty scene
let editor: EditorApi | null = null;

async function download() {
  const glb = await editor!.exportGlb();    // ArrayBuffer of a .glb 3D model
  // ... save or upload it
}
</script>

<template>
  <BuildCanvas
    v-model="scene"
    style="height: 640px"
    @ready="(api) => (editor = api)"
    @change="(doc) => save(doc)"
  />
  <button @click="download">Export 3D model</button>
</template>
```

- `v-model` is the scene document. Replace the object to load a different scene. The editor gives you a new object about 7 times a second at most while someone drags, and straight away after a click.
- `class` and `style` go on the editor's root element, like on any Vue component. Give it a height.
- `@ready` hands you the [editor API](../reference/editor-api.md): `getJson`, `loadJson`, `exportGlb`, `exportObj`, `fit`, `setTheme`, `setThemeTokens`, `store` and more. The same members are available through a template `ref`.

## Light, dark and your own colours

```vue
<BuildCanvas v-model="scene" v-model:theme="theme" v-model:theme-tokens="tokens" />
```

`theme` is `'light'`, `'dark'` or `'system'`. If you leave it unset, people choose it from the theme menu and the editor remembers the choice. `themeTokens` holds colours, corner radius and font, see [Theming](../guides/theming.md).

## Your own components

```vue
<BuildCanvas v-model="scene" :packs="[logistics]" />
```

See [Custom packs](../guides/custom-packs.md).

## TypeScript

The package ships type declarations. The ones you will use most are `SceneDoc`, `Entity`, `Pack`, `ComponentDef`, `EditorApi`, `ThemeTokens` and `AssistantHandler`.

## Things to know

- The stylesheet is added to the page's `<head>` by the editor, once. Every rule is scoped under `.bc-root`, so it does not touch your own styles, and your styles do not reach in. It does not read your Tailwind configuration.
- Nothing is written to `localStorage` except the theme choice and the theme tokens, and only when you did not set `theme` or `themeTokens` yourself (keys `buildcanvas:theme` and `buildcanvas:theme-tokens`).
- On a server the component renders an empty shell. In Nuxt, wrap it in `<ClientOnly>`.
