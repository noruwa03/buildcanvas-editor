# Props and events

For the Vue component, `BuildCanvas`. On the web component the same options are attributes and properties, see [the web component page](../frameworks/web-component.md#attributes-and-properties).

## Props

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `modelValue` (`v-model`) | `SceneDoc \| null` | `null` | The scene. Replace the object to load a different scene. Handing back the document the editor just sent does nothing. |
| `readonly` | `boolean` | `false` | Show and inspect, no editing. Hides the Insert panel, Undo and Redo, Import and Ask AI. Turns autosave off. |
| `downloads` | `boolean` | `true` | Show the export buttons (`.glb`, `.obj`, `.json`) and the matching commands. |
| `allowImport` | `boolean` | `true` | Show the **Import** button and command. |
| `layout` | `'split' \| 'plan' \| '3d'` | `'split'` | The view to open in. Also reads `'plan only'`, `'plan and 3d'` and `'3d only'`. People can switch from the top bar, within `layouts`. |
| `layouts` | `string` | all three | The views people can choose from, separated by commas: `'plan'`, `'split'`, `'3d'`. One value locks the view and hides the switch. A `layout` that is not allowed falls back to the nearest one that is. |
| `insertPanel` | `'open' \| 'closed' \| 'off'` | `'open'` | The Insert panel on the left. `'closed'` starts hidden and a top bar button opens it. `'off'` removes it. |
| `detailPanel` | `'open' \| 'closed' \| 'off'` | `'open'` | The Details panel on the right, with the same three modes. |
| `topBar` | `boolean` | `true` | The bar along the top. Off gives a bare canvas, set the view and panels with the options above. |
| `src` | `string` | none | Address of a scene JSON file to open with, for example `'/scenes/house.json'`. Wins over `starter`. |
| `starter` | `string` | none | Id of a built-in or registered start scene, for example `'benin-modern-house'`. |
| `autosave` | `boolean` | `true` | Keep the scene in the visitor's browser and bring it back on the next visit. Off when `readonly`, and when `modelValue` provides the scene. |
| `storageKey` | `string` | `'default'` | Which saved copy this editor uses. Editors on one site that must not share a copy need different keys. |
| `autosaveDays` | `number` | `30` | Days a saved copy is kept after the last change. Any positive number up to 365, otherwise 30. |
| `brand` | `string` | `'BuildCanvas'` | The name in the top bar. An empty string hides it. |
| `domains` | `string[]` | all packs | Pack ids to offer in the Insert panel, for example `['arch', 'struct']`. |
| `packs` | `Pack[]` | none | Extra packs to register, see [Custom packs](../guides/custom-packs.md). |
| `samples` | `ImportSample[]` | none | Drawings offered in the import dialog so people can try it without a file. |
| `theme` | `'light' \| 'dark' \| 'system'` | remembered, else `'light'` | Fix the theme. Left unset, people choose it from the theme menu and the editor remembers it. |
| `themeTokens` | `ThemeTokens` | remembered | Colours, corner radius and font. Left unset, people can restyle the editor and it remembers it. See [Theming](../guides/theming.md). |
| `themeEditor` | `boolean` | `true` | Show **Customize theme** in the theme menu. |
| `fontUrl` | `string` | Fontshare's Satoshi stylesheet | Stylesheet that provides the font. `''` loads none and uses the system font. |
| `fontFamily` | `string` | the theme's font | A CSS font stack. It wins over the font picked in the theme editor. |
| `assistant` | `AssistantHandler` | none | Turns on the **Ask AI** box. See [AI assistant](../guides/ai-assistant.md). |

`downloads`, `allowImport`, `themeEditor`, `topBar` and `autosave` also accept text, so `downloads="false"` works as an HTML attribute. `"false"`, `"0"`, `"off"` and `"no"` mean off, anything else (including an empty attribute) means on. `insertPanel` and `detailPanel` also accept `false` and `true` for `'off'` and `'open'`, and the words `none`, `hide`, `hidden` and `disabled` for `'off'`.

The recipes are in [Embedding on a site](../guides/embedding.md), including the saved copy: one per `storageKey`, kept 30 days after the last change, replaced when a new scene starts, and ignored when the host asks for a different `starter` or `src`.

## Events

| Event | Payload | When |
| --- | --- | --- |
| `update:modelValue` | `SceneDoc` | After an edit. This is what `v-model` listens to. |
| `change` | `SceneDoc` | Same moment, for people who do not use `v-model`. |
| `select` | `string[]` | The selection changed. The array holds entity ids. |
| `ready` | `EditorApi` | The editor has started. See [Editor API](./editor-api.md). |
| `update:theme` | `'light' \| 'dark' \| 'system'` | Someone picked a theme. |
| `update:themeTokens` | `ThemeTokens` | Someone changed the theme in the theme editor. |
| `restore` | `{ savedAt: number, expiresAt: number }` | The editor opened on the copy the visitor saved earlier. Times are milliseconds since 1970. |
| `load-error` | `string` | The `src` file or the `starter` could not be loaded, or was not a scene. The editor opens empty and shows a message. |

`update:modelValue` and `change` are batched: at most about 7 a second while someone drags, and straight away when they stop. Each one carries a new document object that is safe to keep.

On the web component the payload is `event.detail[0]`.

## Exposed members

The component exposes the [editor API](./editor-api.md) through a template `ref`, so `editor.value.getJson()` works too.

## Types

All of these are exported from `buildcanvas` (and most from `buildcanvas/standalone`):

`SceneDoc`, `Entity`, `SceneSettings`, `Level`, `Style`, `PartStyle`, `Paint`, `Gradient`, `Pack`, `ComponentDef`, `TemplateDef`, `ParamDef`, `PlanShape`, `Part`, `Built`, `Ctx`, `CalcRow`, `SectionDef`, `EditorApi`, `ImportSample`, `ThemeChoice`, `ThemeTokens`, `SceneOp`, `AssistantHandler`, `AssistantRequest`, `AssistantResult`, `Starter`, `Layout`, `PanelMode`, `Autosave`, `AutosaveOptions`, `AutosaveRecord`, `AutosaveResult`.

Functions for start scenes and the saved copy come from the same places: `getStarters`, `getStarter`, `registerStarter`, `buildStarter`, and `createAutosave`, `readAutosave`, `clearAutosave`, `clearExpiredAutosaves`, `AUTOSAVE_DAYS`.
