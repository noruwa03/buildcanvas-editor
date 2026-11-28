# React

> **Run in a real project: yes.** React 19.3 with Vite 7.3, in the dev server and in a production build. A scene went in, an edit came back through `onChange`, the undo history survived React's state round trip, the dark theme switched through an attribute, and a `.glb` exported. The project type-checked with TypeScript 5.9 and no Vue or Three.js installed. React 18 and StrictMode were not run.

React does not know the editor's events, and it hands objects to custom elements as text unless told otherwise. A small wrapper component sets the scene through a ref and listens with `addEventListener`. This is the wrapper that was tested.

## Install

```bash
npm install ../buildcanvas/buildcanvas-0.1.0.tgz   # see Getting started for how to make the tarball
```

No Vue, no Three.js. The `standalone` entry carries both.

## The wrapper

```tsx
// SceneEditor.tsx
import { useEffect, useRef } from 'react';
import 'buildcanvas/standalone'; // registers <build-canvas>
import type { SceneDoc } from 'buildcanvas/standalone';

type EditorElement = HTMLElement & {
  value: SceneDoc | null;
  getJson(): SceneDoc;
  loadJson(doc: unknown): { ok: boolean; errors: string[]; warnings: string[] };
  exportGlb(): Promise<ArrayBuffer>;
};

type Props = {
  value: SceneDoc | null;
  onChange?: (doc: SceneDoc) => void;
  theme?: 'light' | 'dark' | 'system';
  height?: number;
};

export function SceneEditor({ value, onChange, theme = 'light', height = 640 }: Props) {
  const ref = useRef<EditorElement>(null);

  // Hand the scene to the editor. A document the editor itself just sent is recognised and ignored.
  useEffect(() => {
    if (ref.current) ref.current.value = value;
  }, [value]);

  // Listen for edits.
  useEffect(() => {
    const el = ref.current;
    if (!el || !onChange) return;
    const onEdit = (e: Event) => onChange((e as CustomEvent<[SceneDoc]>).detail[0]);
    el.addEventListener('change', onEdit);
    return () => el.removeEventListener('change', onEdit);
  }, [onChange]);

  return <build-canvas ref={ref} theme={theme} style={{ display: 'block', height }} />;
}
```

Use it:

```tsx
const [scene, setScene] = useState<SceneDoc | null>(null);

<SceneEditor value={scene} onChange={setScene} />
```

Putting the document the editor sent straight back into state is fine. The editor sees that it is its own document and does not reload.

## Tell TypeScript about the tag

Without this, `<build-canvas>` is an error in a `.tsx` file.

```ts
// build-canvas.d.ts   (React 19 types)
import type { DetailedHTMLProps, HTMLAttributes } from 'react';

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'build-canvas': DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & {
        theme?: 'light' | 'dark' | 'system';
        layout?: 'split' | 'plan' | '3d';
        brand?: string;
        readonly?: boolean;
      };
    }
  }
}
```

With React 18 types, put the same interface under `declare global { namespace JSX { ... } }`.

## Attributes and properties

Text and on/off options can be attributes: `theme`, `layout`, `brand`, `readonly`, `downloads="false"`, `allow-import="false"`, `font-family`, `font-url`. Anything that is not text must be set as a property on the element, through the ref:

```tsx
useEffect(() => {
  const el = ref.current!;
  el.packs = [logistics];            // extra components
  el.themeTokens = { light: { accent: '#0891b2' } };
  el.assistant = askMyBackend;       // turns on the Ask AI box
}, []);
```

The full list is in [the web component reference](./web-component.md#attributes-and-properties).

## Methods

```tsx
const editor = ref.current!;
const glb = await editor.exportGlb();   // ArrayBuffer
const doc = editor.getJson();           // the scene now
editor.setTheme('dark');
```

The methods work once the editor has started. If you call one too early it throws "BuildCanvas is not ready yet", so call them from a click handler, or wait for the `ready` event.

## Things to know

- **Do not run your own state through something that reorders keys.** The editor compares the document you hand back with the one it sent, by content. If a library sorts or rewrites keys on the way, the editor treats it as a new scene and clears the undo history.
- **No bundler settings to change.** The `standalone` and `element` entries define the three Vue build flags themselves, so a webpack based setup does not fail with `__VUE_PROD_DEVTOOLS__ is not defined`.
- **Next.js.** See [Next.js](./nextjs.md) for the server rendering part.
