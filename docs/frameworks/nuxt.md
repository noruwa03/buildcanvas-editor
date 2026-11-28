# Nuxt

> **Run in a real project: yes.** Nuxt 4.7 with Vue 3.5, as a production build (`nuxt build`) served by the Nitro Node server. The server sent the placeholder, the browser mounted the editor, an edit came back through `v-model`, and the build had no errors. Nuxt 3 and `nuxt generate` were not run.

Nuxt is Vue, so you use the [Vue component](./vue.md). The only Nuxt part is keeping the editor out of server rendering.

## Install

```bash
npm install ../buildcanvas/buildcanvas-0.1.0.tgz three   # Nuxt already has vue
```

## Use it

```vue
<!-- app/app.vue, or any page -->
<script setup lang="ts">
import { BuildCanvas } from 'buildcanvas';
import type { SceneDoc } from 'buildcanvas';

const scene = ref<SceneDoc | null>(null);
</script>

<template>
  <ClientOnly>
    <BuildCanvas v-model="scene" style="height: 640px" />
    <template #fallback><div style="height: 640px">Loading the editor…</div></template>
  </ClientOnly>
</template>
```

`ClientOnly` makes the server send the fallback and the browser mount the editor. The import at the top is safe on the server, it does not touch `document`. In the test the server sent the fallback text and no editor markup, and the editor appeared once the page loaded.

## Load the scene from your database

```vue
<script setup lang="ts">
const { data: scene } = await useFetch('/api/scene');          // your own server route
</script>

<template>
  <ClientOnly>
    <BuildCanvas :model-value="scene" style="height: 640px" @change="(doc) => $fetch('/api/scene', { method: 'PUT', body: doc })" />
  </ClientOnly>
</template>
```

This pattern was not run. The `useFetch` result and the `$fetch` call are plain Nuxt, nothing here is specific to the editor. Send changes on a timer, not on every `change`: it fires up to 7 times a second while someone drags.

## Server side 3D models

A Nitro route can build a `.glb` from a stored scene with the [headless entry](../guides/headless-export.md), no browser needed.

## Things to know

- Without `ClientOnly` the server renders an empty shell (a unit test renders the component to a string and checks it does not throw). The editor reads its saved theme from `localStorage`, which a server cannot, so the first render on the server and in the browser could differ. `ClientOnly` avoids that.
- The editor does not need a Nuxt module or any entry in `nuxt.config.ts`, and does not read `app.config.ts`.
