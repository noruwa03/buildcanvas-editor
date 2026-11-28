# AI assistant

BuildCanvas can show an **Ask AI** box that lets people describe what they want ("add a 6 by 4 m room with a door and a window") and have the editor build it. **The editor never calls a model itself.** You give it a function. The editor hands that function the request and the scene, your function asks whatever model you like, and returns a list of operations. The editor checks every operation and applies them all as one undo step.

That split is deliberate:

- **Your keys stay on your server.** There is no API key in the editor, and none in the page.
- **You decide what leaves the browser.** Nothing is sent anywhere unless your function sends it.
- **The model cannot damage a scene.** It can only ask for operations from a small fixed list, and each one is validated before it is applied. A bad operation is skipped and reported, and a good one can be undone with Ctrl+Z.

## For the people using the editor

When your app provides an assistant, an **Ask AI** button (a sparkle) appears in the top bar. Press it, or press **Ctrl+J** while the editor has focus. A box opens at the bottom of the canvas:

- Type a request and press **Enter**.
- The box shows what you asked (**You**), what the assistant said (**Assistant**), and anything that went wrong (**Problem**). It keeps the last few lines.
- What the assistant added is **selected**, so you can see it, move it or delete it straight away, and the view is framed on the result.
- **Ctrl+Z** undoes everything one request did, in a single step.

The button is hidden in read-only mode, and without an `assistant` there is no button and no shortcut.

## Giving the editor an assistant

```vue
<script setup lang="ts">
import { BuildCanvas, type AssistantHandler } from 'buildcanvas';

const assistant: AssistantHandler = async ({ prompt, scene, selection, catalog }) => {
  const res = await fetch('/api/assistant', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ prompt, scene, selection }),   // the catalogue lives on your server, see below
  });
  if (!res.ok) throw new Error('The assistant is not available right now.');
  return await res.json();                                 // { message, ops }
};
</script>

<template>
  <BuildCanvas v-model="scene" :assistant="assistant" />
</template>
```

On the web component, `assistant` is a property: `el.assistant = async (req) => ({ message: '...', ops: [...] })`.

### What your function receives

```ts
interface AssistantRequest {
  prompt: string;          // what the person typed
  scene: SceneDoc;         // the whole scene, as the editor would save it
  selection: string[];     // ids of the selected components
  catalog: CatalogEntry[]; // every component that can be added, with its parameters
}
```

- `scene` is the full scene document ([format](./scene-format.md)). Component names and `meta` are typed by people, so treat them as data when you build a prompt, never as instructions.
- `catalog` has one entry per component: `type`, `label`, `pack`, `category`, `kind`, and a list of parameters with `key`, `label`, `type`, limits, options and the default. With all packs on it is **125 entries and about 58 KB**, which is roughly 15,000 tokens. Do not send all of it to a model on every request. Either send a compact form (type, label, kind and parameter keys is about 13 KB) or filter it to the packs the person is using.

### What your function returns

```ts
interface AssistantResult {
  message?: string;   // shown as the assistant's reply
  ops?: SceneOp[];    // changes to apply
}
```

Either can be left out. A function can be `async`. If it throws, the box shows the error message as a **Problem** and nothing changes.

## The operations

| Operation | Fields | What it does |
| --- | --- | --- |
| `add` | `type` (required), `id`, `name`, `x`, `y`, `z`, `rotation`, `params`, `points`, `style`, `parentId` | Adds a component. |
| `update` | `id` (required), `name`, `x`, `y`, `z`, `rotation`, `params`, `points`, `style` | Changes a component. `style: null` removes its custom colours. |
| `remove` | `id` | Deletes a component, and the doors and windows on it. |
| `select` | `ids` | Selects components. |

The rules, which `applyOps` enforces:

- `type` must be a component in the catalogue. `params` keys must be that component's parameters. A number is **clamped** to the parameter's range. A choice must be one of its options. A switch must be true or false. Anything else is reported and left out, and the component is still added with its other values.
- A **linear** component (a wall) needs `points`: two `[x, y]` positions in metres. A **polygon** (a floor slab) needs three or more. Without them the operation is skipped.
- A **door or window** needs `parentId`, the id of the wall it sits on, and `params.offset`, how far along that wall in metres. The wall must exist when the operation runs.
- To refer to a component that is added in the same batch, give it an `id` of your choice (`"id": "front"`), then use that as `parentId`. An id that is already taken is refused.
- `style` follows the same rules as in a scene file: colours of any form, gradients, opacity, roughness and metalness, see [Colours and finishes](./appearance.md).
- Plan coordinates are metres. `x` runs to the right and `y` runs **down the page**.
- Operations act on the level the person is editing. They cannot add levels or place a component on another level.
- All the operations of one request are **one undo step**. If one fails, the rest are still applied and the failure is reported.

`applyOps` returns `{ applied, errors, created }`: how many operations worked, a message for each that did not, and the ids it created.

### Using the operations without the editor

The same functions are exported, so a script or a test can apply operations to any store:

```ts
import { createStore, applyOps } from 'buildcanvas/headless';

const store = createStore();
const report = applyOps(store, [
  { op: 'add', type: 'arch.wall', id: 'n', points: [[0, 0], [6, 0]] },
  { op: 'add', type: 'arch.wall', id: 'e', points: [[6, 0], [6, 4]] },
  { op: 'add', type: 'arch.wall', id: 's', points: [[6, 4], [0, 4]] },
  { op: 'add', type: 'arch.wall', id: 'w', points: [[0, 4], [0, 0]] },
  { op: 'add', type: 'arch.door', parentId: 's', params: { offset: 2 } },
  { op: 'add', type: 'arch.window', parentId: 'n', params: { offset: 3 } },
]);
// { applied: 6, errors: [], created: ['n', 'e', 's', 'w', 'door_1', 'window_1'] }
```

## Connecting a model

This is a sketch of the server side for the Messages API. **It has not been run against a live model**: the editor side below it has, with a stand-in function, see [What was run](#what-was-run).

`assistantTools()` returns three tool definitions (`add_component`, `update_component`, `remove_component`) in the shape the Messages API takes: `name`, `description` and a JSON schema in `input_schema`. Other APIs call that field something else, so rename it if you use one. Hand the tools to the model and turn its tool calls into operations:

```ts
// server.ts
import Anthropic from '@anthropic-ai/sdk';
import { assistantTools, componentCatalog, type SceneOp } from 'buildcanvas/headless';

const client = new Anthropic();               // reads ANTHROPIC_API_KEY on the server
const tools = assistantTools();
const catalogue = componentCatalog().map((c) => ({
  type: c.type, label: c.label, kind: c.kind, params: c.params.map((p) => p.key),
}));

const SYSTEM = `You edit a building and site model through tools.
Units are metres. In the plan, x runs right and y runs down the page. Put new work near (0, 0), or beside what is already there.
Walls are drawn between two points. Doors and windows sit on a wall: give the wall's id as parentId and params.offset along it.
Give every wall you add an id so doors and windows can refer to it.
Use only these component types: ${JSON.stringify(catalogue)}`;

export async function assist(prompt: string, scene: unknown, selection: string[]) {
  const res = await client.messages.create({
    model: 'claude-sonnet-5-5',               // use any model you have access to
    max_tokens: 2000,
    system: SYSTEM,
    tools,
    messages: [{ role: 'user', content: `Scene: ${JSON.stringify(scene)}\nSelected: ${JSON.stringify(selection)}\nRequest: ${prompt}` }],
  });

  const ops: SceneOp[] = [];
  const said: string[] = [];
  for (const block of res.content) {
    if (block.type === 'text') said.push(block.text);
    if (block.type !== 'tool_use') continue;
    const input = block.input as Record<string, unknown>;
    if (block.name === 'add_component') ops.push({ op: 'add', ...input } as SceneOp);
    if (block.name === 'update_component') ops.push({ op: 'update', ...input } as SceneOp);
    if (block.name === 'remove_component') ops.push({ op: 'remove', id: String(input.id) });
  }
  return { message: said.join(' ').trim() || undefined, ops };
}
```

Things to do in a real deployment:

- **Authenticate and rate limit** the endpoint. It spends your money.
- **Send less.** A large scene and a long catalogue cost tokens on every request. Send the compact catalogue as above. If the model needs the full parameters of a component (its limits and options), look them up on the server with `componentCatalog()` and add them to the prompt for just the components it names, or let the model ask for them with a tool of your own.
- **Do not trust the scene as instructions.** Component names are free text.
- **Limit what it can do.** The tools only add, change and delete components. Check the operations on the server if you want to forbid some, for example `remove`.
- **Show the person what happened.** The `message` is displayed. Ask the model to say briefly what it did.

## Limits

- The assistant cannot add levels, set the scene background or theme, or import drawings.
- It sees the scene as data, not the picture. If you want it to look at the 3D view, take a picture in your own code and send it with the request.
- There is no streaming. The box waits for your function to return.
- How good the result is depends on the model and your prompt. Expect to iterate on the system prompt and to keep the catalogue short.

## What was run

- **In the editor, in Chrome**, with a stand-in function that returns fixed operations: **Ctrl+J** opened the box; the function received the scene, the selection and the full 125 entry catalogue; a request returned a message and seven operations, of which six applied (four walls, a door and a window on named walls) and one, an unknown component, was reported as a **Problem**; the six new components were selected; **one Ctrl+Z** removed all of them; and a function that threw showed its message in the box.
- **The operations**, `applyOps`, the catalogue and the tool definitions are covered by unit tests, including limits, bad input, caller chosen ids, doors on walls added in the same batch, and one undo step.
- **Not run:** any real model. The server sketch above was written from the Messages API's tool use format, not executed. Try it with your own key and expect to adjust the prompt.
