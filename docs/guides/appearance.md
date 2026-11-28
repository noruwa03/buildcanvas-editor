# Colours and finishes

People can colour anything: a whole component, one part of it, the 3D background and the ground. Any colour is allowed, and so is a gradient. This page covers what they see, what is stored in the scene, and how it reaches exports.

## For the people using the editor

Select a component. In the **Design** tab, the **Appearance** section has:

| Control | What it does |
| --- | --- |
| **Colour** | Opens the colour picker. A solid colour or a gradient. Empty means the component's own colours. |
| **Opacity** | 0 to 100 %. |
| **Finish** | **Matte**, **Satin**, **Gloss**, **Brushed metal** or **Mirror metal**. These set roughness and metalness together. |
| **Roughness**, **Metalness** | The same two values on their own, 0 to 1. |
| reset button | Back to the component's own look. |

A colour set here is applied to **every part** of the component. To colour one part only (the frame of a window but not its glass), use the **Parts** tab: each part has its own colour and finish, an eye to hide it, and a reset.

With nothing selected, the **Design** tab shows the scene: **3D background** (a colour or a gradient) and **Ground** (a solid colour). Left empty, both follow the light or dark theme.

### The colour picker

- A saturation and brightness square, a hue slider and an opacity slider.
- Type or paste a value in **Hex**, **RGB**, **HSL** or **HSB**.
- An eyedropper to pick from anywhere on the screen, in browsers that have one (Chrome and Edge do).
- The colours used lately (kept in `localStorage` as `buildcanvas:recent-colors` where the browser allows it) and a set of starting swatches: neutrals, colours, tints and common materials.
- The colour you started with sits next to the new one. Click it to go back.

### Gradients

Switch the picker from **Solid** to **Linear** or **Radial**.

- Click the bar to add a colour stop, drag a stop to move it, up to **8** stops.
- Linear gradients have an angle: a slider, a number box and eight direction buttons. `0` runs bottom to top, `90` left to right, `180` top to bottom.
- Flat parts, such as a floor slab, follow the plan instead, so a gradient looks the same in the plan and in 3D. `180` then runs from the top of the plan to the bottom.
- Radial gradients start at the middle of the part and grow outwards.

Plan and 3D both show the colour. In the plan it paints the main shape of the component.

## In the scene document

```json
{
  "id": "wall_2",
  "type": "arch.wall",
  "style": {
    "fill": { "type": "linear", "angle": 90, "stops": [{ "at": 0, "color": "#f3e9d2" }, { "at": 1, "color": "#d9c7a0" }] },
    "opacity": 1,
    "roughness": 0.8,
    "metalness": 0,
    "parts": { "Wall": { "fill": "#336699" } }
  }
}
```

| Field | Meaning |
| --- | --- |
| `fill` | A colour string, or a gradient `{ "type": "linear", "angle": 0-360, "stops": [...] }` or `{ "type": "radial", "stops": [...] }`. A stop is `{ "at": 0-1, "color": "..." }`. |
| `opacity` | 0 (invisible) to 1 (solid). |
| `roughness` | 0 (mirror) to 1 (matte). |
| `metalness` | 0 (plastic) to 1 (bare metal). |
| `parts` | The same four fields for single parts, by part name. A part's own values win over the component's. The names are in the Parts tab, and under each component in the [component reference](../reference/components/README.md) (a window has `Frame` and `Glass`, for example). |

Every field is optional. A component without `style` has its own look.

**Colour strings.** `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb()`, `rgba()`, `hsl()` and `hsla()` (commas or spaces, `%` allowed), the common colour names such as `teal` or `crimson`, and `transparent`. They are stored as lowercase hex, with two more digits when the colour is not fully opaque.

**Scene settings** (`settings` at the top of the document):

| Field | Meaning |
| --- | --- |
| `background` | A colour or a gradient for the 3D view. |
| `ground` | A solid colour for the ground plane. A gradient is dropped. |

When a document is loaded, a `style` or setting that is not usable (a colour that is not a colour, a gradient with fewer than two stops) is dropped, and the rest loads. Numbers are clamped to their range. Loading never fails because of a style.

### From code

```ts
store.setStyle([id], { fill: '#2383e2', opacity: 0.9 });          // a whole component
store.setPartStyle(id, 'Frame', { fill: '#1d1d1f', metalness: 1 }); // one part
store.setSettings({ background: { type: 'linear', angle: 180,
  stops: [{ at: 0, color: '#dbeafe' }, { at: 1, color: '#ffffff' }] } });
store.clearStyle([id]);
```

Each call is one undo step. The assistant can set the same fields, see [AI assistant](./ai-assistant.md).

## What reaches an export

**In a `.glb` file** (checked by exporting and reading the file back):

- A **solid colour** becomes the material colour. **Opacity** becomes the material's alpha, and the material is blended when it is below 1.
- **Roughness** and **metalness** become the material's roughness and metalness.
- A **gradient** is painted onto the model as vertex colours (`COLOR_0` in glTF), so it shows in any viewer that reads them. It is sampled finely enough to look smooth on large flat faces. Linear and radial gradients both work.

**In an `.obj` file** there is geometry, and a gradient as vertex colours written as `v x y z r g b`, an extension that Blender and MeshLab read. There is no materials file, so solid colours, opacity, roughness and metalness are not in an `.obj`. Use `.glb` when colour matters.

The scene background and ground are not part of either model.

## Limits

- A colour set on a whole component is applied to every part, glass included. Use the Parts tab to keep glass clear.
- A gradient is calculated from the bounding box of each part, not of the whole component, so two parts of one component each get a full gradient.
- There are no image textures.
- The theme (the colours of the editor itself) is separate, see [Theming](./theming.md).

## What was run

- `test/appearance.test.ts` (28 tests) covers reading every colour format and refusing things that are not colours, gradient stops (sorting, clamping, the limit of eight, angles, sampling), what the validator keeps or repairs in a `style`, parts overriding the whole component, scene settings, undoing style changes, the direction of gradients painted onto 3D vertex colours, and what reaches an exported `.glb` (a gradient as vertex colours, a solid colour, opacity, roughness and metalness as material factors).
- The colour picker, the gradient editor and the Parts tab were used in Chrome while building them, and the results were looked at in the 3D view.
- Not run: loading an exported `.glb` into other viewers (Blender, a phone viewer) to compare how they draw the vertex colours, and colour accuracy on a calibrated screen. For `.obj`, the headless tests only check that it has vertices and faces. The colour columns and the missing materials were checked by reading an exported file.
