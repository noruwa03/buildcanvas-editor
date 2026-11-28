# Keyboard and mouse

Everything here has a button as well, so nothing is keyboard only. The shortcuts are there for speed. On a Mac, read **Ctrl** as **Cmd**.

**Focus.** Shortcuts work while the keyboard focus is inside the editor, so click the editor once first (clicking the canvas does that). The one exception is **+** and **-**, which work as soon as the pointer is over a canvas. Shortcuts are ignored while you are typing in a text field, such as the scene name or a number box.

## Keyboard

| Keys | What happens |
| --- | --- |
| **+** or **=**, **-** or **_** (also on the number pad) | Zoom the canvas under the pointer: in or out by a quarter. In the plan and the Well section the zoom is centred on the pointer. In 3D it moves toward the point the camera orbits around. |
| **F** | Fit: frame the whole scene in both the plan and the 3D view. |
| **Ctrl K** | Open the command palette. It searches actions, every component you can insert, the levels and every component in the scene by name. |
| **Ctrl Z** | Undo. A drag, a template drop, an import and an assistant request are each one step. |
| **Ctrl Shift Z**, **Ctrl Y** | Redo. |
| **Ctrl D** | Duplicate the selection. The copies are 0.5 m to the side and become the selection. A wall's doors and windows come with it. A door or window on its own cannot be duplicated. |
| **Ctrl A** | Select everything on the current level that is not hidden. |
| **Delete**, **Backspace** | Delete the selection. |
| **R**, **Shift R** | Turn the selection 90° clockwise, or 90° anticlockwise. |
| **]**, **[** | Turn the selection 15° clockwise, or 15° anticlockwise. |
| **Arrow keys** | Nudge the selection by 0.05 m. Hold **Shift** for 0.5 m. |
| **PageUp**, **PageDown** | Go to the level above, or below. |
| **V** | Select tool. Also switches the pan tool off. |
| **H** | Switch the pan tool on or off. |
| **Space** (hold) | Pan with the left button while it is held. |
| **Enter** | Finish the shape you are drawing (a floor, a room outline, a chain of walls). |
| **Esc** | Does the first of these that applies: close the theme panel, close the assistant, leave a text field, drop the segment you are drawing, leave the drawing tool, clear the selection. |
| **Ctrl J** | Open or close the AI assistant. Only when the host app has set one up, see [AI assistant](./ai-assistant.md). |

Doors and windows sit on walls, so **R**, **[** and **]** do not turn them. Locked components are not turned or dragged.

In **read-only** mode only the viewing shortcuts work: **+**, **-**, **F**, **PageUp**, **PageDown**, **Space**, **Ctrl K** and **Esc**.

There is no copy and paste of components, only duplicate. The scene itself can be copied from the Export menu (**Copy scene JSON**).

## The plan

| What you do | What happens |
| --- | --- |
| Click a component | Selects it. |
| **Shift**+click | Adds it to the selection, or takes it out if it was already in. |
| Drag a component | Moves it, and everything else that is selected, together. Dragging starts after a few pixels, so a click never nudges anything. One drag is one undo step. |
| Drag empty space | A selection box. Everything it covers is selected. Hold **Shift** to add to the selection. |
| Click empty space | Clears the selection. |
| Drag a handle | A selected wall, pipe or other line has a small round handle at each end, and an outline has one on each corner: drag one to reshape it. A selected point component (a chair, a tank) has a larger handle with a turn icon above it: drag it to rotate. With a wall, an outline or several things selected, the turn handle above the selection rotates all of them around their centre. |
| Drag a door or window | It slides along its wall, and jumps to another wall when you reach one. |
| Mouse wheel | Zoom around the pointer. With **Ctrl** held the wheel zooms about six times faster per step, which is what makes a trackpad pinch feel right, since browsers report a pinch as **Ctrl** plus the wheel. A pinch itself was not tried. |
| Middle or right button, drag | Pan. |
| Hold **Space** and drag, or switch on the hand button (**H**) | Pan with the left button. |

**Rotation snaps to 15°**. Hold **Alt** while dragging a rotation handle for free rotation.

### Drawing

Pick a component in the **Insert** panel, or press its entry in the command palette. What happens next depends on its kind:

| Kind | How to draw it |
| --- | --- |
| A point (a chair, a tree, a tank) | Click once. It is placed, and the tool goes back to Select. Hold **Shift** while clicking to keep the tool and place more. |
| A door or window | Click on a wall. A click anywhere else places nothing and says so. |
| A line that chains (walls, plumbing pipes, conduit, paths, fences, hedges, flowlines) | Click the start, then click each next point. Each click ends one segment and starts the next. Finish with **Enter** or a double-click. |
| A line that does not chain (a structural beam, a mechanical pipe run) | Two clicks, start and end. The tool then goes back to Select. |
| An outline (a floor, a pool, a lawn) | Click each corner. Close it by clicking the first point again, or by double-clicking or pressing **Enter** once there are three corners. |

While drawing:

- **Esc** drops the segment you are drawing. A second **Esc** leaves the tool.
- **Right-click** (without dragging) does the same as **Esc**. Dragging with the right button pans, and does not cancel.
- Hold **Shift** to lock the direction to the nearest 45°.
- The **magnet** button turns **Snap** on and off (it is also under **Snapping** in the Design tab). With Snap on, points land on the grid, and they snap to the ends and corners of things already drawn when you get near them. Snapping to an existing point wins over the grid and over **Shift**.

## The 3D view

| What you do | What happens |
| --- | --- |
| Click a component | Selects it. **Shift**+click adds or removes it. Click empty space to clear. |
| Drag something that is **not** selected | Orbits the camera around the scene. |
| Drag something that **is** selected | Moves it across the ground, at the height you picked it up. It follows the **Snap** setting. |
| Right button, drag | Pan. |
| Wheel, or middle button drag | Zoom. |
| A selected component gets a ring on the ground, a round handle on the ring, and an arrow on a pole above it | Drag the round handle to rotate, in 15° steps, or freely with **Alt**. Drag the arrow up or down to lift or lower it, in 5 cm steps when Snap is on. |
| Hover | Shows the component and the part under the pointer. |

The toolbar has **Iso**, **Top**, **Front** and **Side** views, **Frame** (the selection, or everything), the levels shown (**All floors**, **To here**, **Only here**), **Show** (**All**, **Surface** or **Subsurface** when oil and gas components are present), zoom, roofs and ceilings, **X-ray**, **Isolate**, **Edges**, the ground grid, and the **Exploded view** slider.

The rock layers of an oil and gas scene cannot be picked in 3D, because they are see-through and would be in the way. Select them in the plan or in the **Layers** tab. See [Oil and gas](./oil-and-gas.md).

## The Well section

The Well section (beside **Plan** when the oil and gas pack is available) zooms with **+** and **-** and with the wheel, and pans when you drag with the left or middle button. It has no selection of its own: pick the well in the menu at its top.

## What was run, and what was not

The shortcuts, mouse actions and drawing rules above were checked in desktop Chrome (headless, with software 3D) by scripts that pressed the keys, moved the mouse and read the scene back: 53 checks in four runs, all passing at the end. They cover the nudge sizes, the rotation steps, duplicate, select all, delete, undo and redo, the level keys, hover zoom with nothing focused, no zoom while typing in a field, selecting with **Shift** and with the box, moving with snapping and undoing the move in one step, panning with **Space** and with the right button, the wheel zooming around the pointer, chained walls with **Shift**, **Esc**, **Enter**, right-click and double-click, closing an outline, placing a point component once or repeatedly, the rotation handle in the plan with and without **Alt**, and in 3D: orbit against move, right-button pan, the rotate handle and the lift handle.

The scripts found one bug, now fixed: **right-click to cancel a half-drawn wall did nothing** in Chrome on Linux, because that browser sends the context menu event when the button goes down, while the editor was still treating the press as the start of a pan. Mac browsers behave the same way as far as I know (Windows sends the event on release), but only Linux was run. The cancel now happens when the button is released, whichever order the browser uses.

Not run: Firefox, Safari, a touch screen and a real trackpad. **There is no pinch or two-finger pan in the plan**, so the plan is a mouse tool for now. In 3D the camera controls are Three.js's own and accept touch, but that was not tried. Screen reader support has not been looked at. The scripts are not part of the package: they drive the demo page and need Chrome.
