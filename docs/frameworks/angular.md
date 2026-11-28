# Angular

> **Run in a real project: yes.** Angular 22.3 with a standalone component, signals and zone.js, built with `ng build` and served as static files. The scene went in, edits came back through `(change)`, the undo history survived, and the editor was loaded on demand. Zoneless mode, server side rendering and older Angular versions were not run.

The editor is a web component, so Angular needs two things: permission to use an unknown tag, and the editor loaded on demand, because it is bigger than Angular's default 1 MB budget for the first bundle.

## Install

```bash
npm install ../buildcanvas/buildcanvas-0.1.0.tgz   # see Getting started for how to make the tarball
```

No Vue, no Three.js.

## The component

```ts
// src/app/app.ts
import { Component, CUSTOM_ELEMENTS_SCHEMA, OnInit, signal } from '@angular/core';
import type { SceneDoc } from 'buildcanvas/standalone';

@Component({
  selector: 'app-root',
  schemas: [CUSTOM_ELEMENTS_SCHEMA], // lets the template use <build-canvas>
  templateUrl: './app.html',
})
export class App implements OnInit {
  protected readonly scene = signal<SceneDoc | null>(null);
  protected readonly edits = signal(0);

  ngOnInit() {
    // The editor is about 1.9 MB. Loading it here keeps it out of the first bundle (Angular's default budget is 1 MB).
    void import('buildcanvas/standalone');
  }

  protected onChange(event: Event) {
    this.scene.set((event as CustomEvent<[SceneDoc]>).detail[0]); // the new scene document
    this.edits.update((n) => n + 1);
  }
}
```

```html
<!-- src/app/app.html -->
<build-canvas [value]="scene()" (change)="onChange($event)" style="display: block; height: 640px"></build-canvas>
```

- `[value]="scene()"` sets the scene as a property. It is safe to set it before the editor has loaded: the editor picks it up when it starts.
- `(change)` fires with a `CustomEvent`. The scene is `event.detail[0]`.
- Handing the document the editor sent straight back into `[value]` is fine. The editor recognises its own document.

## Attributes, properties and methods

Text and on/off options work as attributes: `theme="dark"`, `layout="plan"`, `brand=""`, `downloads="false"`, `allow-import="false"`. Anything that is not text is a property, so bind it with brackets:

```html
<build-canvas
  [value]="scene()"
  [packs]="packs"
  [themeTokens]="tokens"
  [assistant]="askMyBackend"
  (change)="onChange($event)"
></build-canvas>
```

To call a method, get the element with `viewChild`:

```ts
import { ElementRef, viewChild } from '@angular/core';

private readonly editor = viewChild.required<ElementRef<HTMLElement & { exportGlb(): Promise<ArrayBuffer> }>>('editor');

async download() {
  const glb = await this.editor().nativeElement.exportGlb();
}
```

```html
<build-canvas #editor [value]="scene()" (change)="onChange($event)"></build-canvas>
```

Methods work once the editor has started. Before that they throw "BuildCanvas is not ready yet", so call them from a click, or wait for the `ready` event. The `viewChild` example above was not compiled, the rest of this page was.

## If you would rather import it at the top

Raise the budget in `angular.json`:

```json
"budgets": [{ "type": "initial", "maximumWarning": "2MB", "maximumError": "3MB" }]
```

## Things to know

- Angular's `(change)` binding is a plain `addEventListener`, which is why it receives the editor's event even though that event does not bubble.
- `style="display: block; height: 640px"` on the tag is the right place for the size.
- TypeScript users: set `moduleResolution` to `bundler` (the Angular default). `node10` cannot read the type declarations of Three.js.
