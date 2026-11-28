# Theming

The editor has a light and a dark theme, and its colours, corner radius and font can be changed by the people using it and by your app. The editor looks like Notion by default: soft grey panels, a white plan, a blue accent, Satoshi type.

## For the people using the editor

The **Theme** button (a sun or a moon) in the top bar opens a menu:

- **Light**, **Dark** or **System**. System follows the operating system. The editor starts in light.
- **Customize theme...** opens a panel that floats over the editor, so the change shows while you make it.

In the panel:

| Section | What it holds |
| --- | --- |
| Presets | **Notion** (the default), **Ocean**, **Forest**, **Sunset**, **Violet**, **Rose** and **Graphite**. A preset sets the colours of both the light and the dark theme and keeps your radius and font. |
| Colours | **Accent**, **Panels**, **Plan paper**, **3D background**, **3D ground** and **3D grid**. Each opens the full colour picker, so any colour works. Light and dark are edited separately: the panel shows whichever one is on. **Reset** puts that theme's colours back. |
| Shape and type | **Corner radius**, from 0 to 16 px, and **Font**: Satoshi, System UI, Serif or Monospace. |
| Use in your app | The theme as JSON, with a **Copy JSON** button, ready to paste into `themeTokens` (below). |

The reset button at the top of the panel puts everything back to the default.

Changes are remembered in this browser (`localStorage`, keys `buildcanvas:theme` and `buildcanvas:theme-tokens`), unless your app controls the theme, see below.

You do not have to pick colours that go together. Text, borders and hover shades are worked out from the **Panels** colour, so a dark panel gets light text and a light one gets dark text. If the **Plan paper** is dark in a light theme (or the other way round), the plan's lines switch to colours that show on it. The **Accent** gets a soft tint for selections and white or near black text, whichever is easier to read.

## For your app

```vue
<BuildCanvas
  v-model="scene"
  theme="dark"
  :theme-tokens="{ light: { accent: '#0891b2' }, dark: { accent: '#22d3ee' }, radius: 8 }"
/>
```

| Prop | Type | What it does |
| --- | --- | --- |
| `theme` | `'light' \| 'dark' \| 'system'` | The theme to show. Left out, people choose and the editor remembers. |
| `themeTokens` | `ThemeTokens` | The colours, radius and font to show. Left out, people can restyle the editor and it remembers. |
| `themeEditor` | `boolean` | `false` hides **Customize theme...**, so people cannot change the colours, radius and font. Use it when your app owns the look. |
| `fontUrl` | `string` | The stylesheet that provides Satoshi. `''` loads nothing. |
| `fontFamily` | `string` | A CSS font stack. It wins over the font picked in the theme editor. |

Events: `update:theme` with `'light' | 'dark' | 'system'`, and `update:themeTokens` with the cleaned `ThemeTokens`, whenever someone changes them. On the web component these are `update:theme` and `update:themeTokens` events with the value in `event.detail[0]`, and the methods `setTheme(theme)`, `setThemeTokens(tokens)` and `getThemeTokens()` do the same from code.

**Who is in charge.** A prop sets the value when the editor starts, and again each time you change it. People can still change the theme while they use the editor, and you hear about it through `update:theme` and `update:themeTokens`. But once your app passes a prop, the editor no longer stores that choice in the browser. Keep it yourself and pass it back, as in the next example, or leave the prop out and let the editor remember. You can mix: pass `theme` and leave `themeTokens` out, for example. To stop people changing colours at all, set `theme-editor="false"`. The Light, Dark and System menu stays.

**Saving people's choices on your server** (so a theme follows a person from one browser to another):

```vue
<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { BuildCanvas, type ThemeTokens } from 'buildcanvas';

const scene = ref(null);
const tokens = ref<ThemeTokens>({});

onMounted(async () => {
  tokens.value = await (await fetch('/api/my-theme')).json();   // your own endpoint
});
function onTheme(t: ThemeTokens) {
  tokens.value = t;
  fetch('/api/my-theme', { method: 'PUT', body: JSON.stringify(t) });
}
</script>

<template>
  <BuildCanvas v-model="scene" :theme-tokens="tokens" @update:theme-tokens="onTheme" />
</template>
```

To ship a company default instead, paste the output of **Copy JSON** straight into `themeTokens`.

## The tokens

```ts
interface ThemeTokens {
  light?: Partial<ThemeColors>;
  dark?: Partial<ThemeColors>;
  radius?: number;   // 0 to 16 pixels, default 6
  font?: 'satoshi' | 'system' | 'serif' | 'mono'; // default 'satoshi'
}
```

| Colour | Used for | Light default | Dark default |
| --- | --- | --- | --- |
| `accent` | Buttons, selection, sliders, handles | `#2383e2` | `#4a9eed` |
| `surface` | The side panels and the top bar. Text, borders and hovers follow it | `#fbfbfa` | `#202020` |
| `canvas` | The plan's paper | `#ffffff` | `#1c1c1e` |
| `sky` | The top of the 3D background. It fades slightly towards the bottom | `#f3f5f8` | `#26282c` |
| `ground` | The 3D ground. Used when a pool or pond is cut into the ground, and when the scene sets no ground colour | `#eef0f3` | `#202226` |
| `grid` | The grid lines in 3D | `#c9ced6` | `#4a4e56` |

Any colour in any CSS form works (`#rgb`, `rgb()`, `hsl()`, names). Alpha is dropped and the colour is stored as `#rrggbb`. You only set what you want to change. Unknown keys, bad colours and an unknown font are dropped, and a radius is clamped to 0 to 16 and rounded to a half pixel. Nothing throws.

In code:

```ts
import { sanitizeTheme, themeVars, THEME_PRESETS, THEME_DEFAULTS, THEME_FONTS } from 'buildcanvas';

sanitizeTheme({ light: { accent: 'teal' }, radius: 99, font: 'comic' });
// { light: { accent: '#008080' }, radius: 16 }
```

`THEME_PRESETS` is the list behind the preset buttons, so you can offer the same choices in your own settings page. `themeVars(tokens, dark)` returns the CSS custom properties the editor derives from a theme. The names of those properties are internal and can change, so set a theme with `themeTokens` and do not write them by hand.

## Fonts

The interface type is **Satoshi**. It is free to use but its licence does not allow other people to re-host the files, so BuildCanvas does not ship it. The editor adds a stylesheet link for it from Fontshare when it starts, in the page's head (a web font declared inside a shadow root would be ignored). If that fails (offline, a content security policy, an ad blocker) the system font shows and everything still works.

- To use no web font at all: `font-url=""` (or `:font-url="''"`). The editor then uses the system font, or Satoshi if your page already provides a font called Satoshi.
- To serve Satoshi yourself, get it from [Fontshare](https://www.fontshare.com/fonts/satoshi), check its licence for your case, and pass your own stylesheet in `fontUrl`.
- To use a different typeface throughout: `font-family="'Inter', system-ui, sans-serif"`. Your page has to load it.

See [Getting started](../getting-started.md#content-security-policy) for the content security policy.

## What the theme does not change

- The colours of components in the scene. Those are part of the scene, see [Colours and finishes](./appearance.md). A scene's own 3D background and ground, when set, win over the theme's `sky` and `ground`.
- The editor's layout, spacing and text sizes.

## What was run

The token handling (`sanitizeTheme`, the presets, the colours worked out from a theme) is covered by unit tests. The theme menu, the theme editor, presets and reset were used in Chrome in the demo, and the `theme` attribute was checked in the React, Next.js, Svelte, Angular and Nuxt test apps. The server saving example above is an illustration and was not run.
