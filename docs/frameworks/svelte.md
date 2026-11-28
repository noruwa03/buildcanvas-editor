# Svelte

> **Run in a real project: yes.** Svelte 5.59 with Vite 7.3, in the dev server. The scene went in as a deep reactive `$state` proxy, two edits came back, and the undo history survived both. Svelte 4 and SvelteKit were not run.

## Install

```bash
npm install ../buildcanvas/buildcanvas-0.1.0.tgz   # see Getting started for how to make the tarball
```

No Vue, no Three.js.

## The component

```svelte
<script>
  import 'buildcanvas/standalone'; // registers <build-canvas>

  // $state makes the scene a deep proxy: the editor still recognises its own document when it comes back.
  // $state.raw is cheaper and works the same.
  let scene = $state({
    schema: 'buildcanvas.scene', version: 1, unit: 'm',
    entities: [{ id: 'wall_1', type: 'arch.wall', x: 0, y: 0, z: 0, rotation: 0, params: {}, points: [[0, 0], [4, 0]] }],
  });
  let editor; // the <build-canvas> element

  // Listen with addEventListener. Svelte 5 delegates `onchange` to the document, and the editor's events do not bubble that far.
  $effect(() => {
    const onChange = (e) => {
      scene = e.detail[0]; // the new scene document
    };
    editor.addEventListener('change', onChange);
    return () => editor.removeEventListener('change', onChange);
  });
</script>

<build-canvas bind:this={editor} style="display: block; height: 640px" value={scene}></build-canvas>
```

## Why not `onchange={...}`

In Svelte 5, `change` is one of the events Svelte attaches once on the document and routes from there. That only works for events that bubble. The editor's events (`change`, `select`, `ready`, `update:theme`) are plain custom events and do not bubble, so `onchange={handler}` never runs. This was seen in the test: the scene went in and no edit ever came back until the handler was attached with `addEventListener`. The same pattern works for every event the editor sends.

## Attributes, properties and methods

Text and on/off options work as attributes: `theme="dark"`, `layout="plan"`, `brand=""`, `downloads="false"`, `allow-import="false"`. Svelte sets a property instead when the element has one with that name, which is also fine. Anything that is not text must be a property:

```svelte
<build-canvas bind:this={editor} value={scene} packs={[logistics]} themeTokens={{ light: { accent: '#0891b2' } }}></build-canvas>
```

Call methods on the bound element, after the editor has started:

```js
const glb = await editor.exportGlb();
```

## Things to know

- `bind:this` is `undefined` until the component has mounted, which is why the listener lives in `$effect`.
- Putting the document back into `$state` wraps it in a proxy, and passing the proxy back to the editor is fine. The editor compares content, so a proxy or a clone of its own document is not a new scene.
- SvelteKit was not run. It renders on the server first; the editor's import is safe there, and nothing touches the DOM until `$effect` runs.
