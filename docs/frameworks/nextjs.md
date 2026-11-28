# Next.js

> **Run in a real project: yes.** Next.js 15.5 with the App Router and React 19.3, as a production build (`next build`, then `next start`). The build type-checked, the page was prerendered on the server without errors, and in Chrome the editor started, took a scene, sent edits back and kept its undo history. The Pages Router, Turbopack and Next.js 14 were not run.

Next.js renders client components on the server first. There is no `document` or `window` there. Importing the editor does not touch them, so a client component can import it at the top of the file. On the server the page contains an empty `<build-canvas>` tag, and the browser fills it in.

## Install

```bash
npm install ../buildcanvas/buildcanvas-0.1.0.tgz   # see Getting started for how to make the tarball
```

## Add it

Use the same wrapper as in [React](./react.md), with `'use client'` on top.

```tsx
// app/SceneEditor.tsx
'use client';

import { useEffect, useRef } from 'react';
import 'buildcanvas/standalone'; // registers <build-canvas>; does nothing on the server
import type { SceneDoc } from 'buildcanvas/standalone';

type EditorElement = HTMLElement & { value: SceneDoc | null };

export function SceneEditor({ value, onChange }: { value: SceneDoc | null; onChange?: (doc: SceneDoc) => void }) {
  const ref = useRef<EditorElement>(null);

  useEffect(() => {
    if (ref.current) ref.current.value = value;
  }, [value]);

  useEffect(() => {
    const el = ref.current;
    if (!el || !onChange) return;
    const onEdit = (e: Event) => onChange((e as CustomEvent<[SceneDoc]>).detail[0]);
    el.addEventListener('change', onEdit);
    return () => el.removeEventListener('change', onEdit);
  }, [onChange]);

  return <build-canvas ref={ref} style={{ display: 'block', height: 640 }} />;
}
```

```tsx
// app/Editor.tsx
'use client';

import { useState } from 'react';
import type { SceneDoc } from 'buildcanvas/standalone';
import { SceneEditor } from './SceneEditor';

export default function Editor({ initial }: { initial: SceneDoc | null }) {
  const [scene, setScene] = useState<SceneDoc | null>(initial);
  return <SceneEditor value={scene} onChange={setScene} />;
}
```

```tsx
// app/page.tsx   (a server component: it can load the scene from your database)
import Editor from './Editor';

export default async function Page() {
  const scene = null; // await db.scenes.find(...)
  return <Editor initial={scene} />;
}
```

You also need the `build-canvas.d.ts` file from the [React page](./react.md#tell-typescript-about-the-tag), anywhere that `tsconfig.json` includes. Without it `next build` stops with a type error on the tag.

## Saving from the browser

`onChange` runs in the browser. To store the scene, post it to a route handler or a server action. The document is plain JSON.

```tsx
<SceneEditor value={scene} onChange={(doc) => { setScene(doc); void fetch('/api/scene', { method: 'PUT', body: JSON.stringify(doc) }); }} />
```

Send it on a timer or when the person leaves, not on every change. `onChange` fires up to 7 times a second while someone drags.

## Server side 3D models

Next.js route handlers run in Node, so they can build a `.glb` from a stored scene with the [headless entry](../guides/headless-export.md). That one needs `three` installed: `npm install three`.

## Things to know

- If you want the editor out of the first page load, import it on demand: `const Editor = dynamic(() => import('./Editor'), { ssr: false })` in a client component. This was not run.
- The editor is about 1.9 MB, 460 KB compressed, and with a static import it is part of the page's first load. Import it on demand if the editor is not on the first screen.
