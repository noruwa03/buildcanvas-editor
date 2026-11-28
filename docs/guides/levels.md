# Levels, roofs and ceilings

A level is one storey of a building: a floor you can draw on. A scene starts with one, the ground floor. Add more for a two or three storey building and edit each one in turn.

## For the people using the editor

- **Add a level.** The **Levels** card sits at the top left of the plan. Press **+** and choose **Add an empty level above** or **Copy this floor up to a new level**. The second one copies the walls, doors, furniture and so on of the level you are on, so you can draw a floor once and stack it. The new level is 3 m high floor to floor, and the plan switches to it. The **Design** tab has the same two buttons (**Add level**, **Copy floor up**) when nothing is selected.
- **Switch level.** Click a level in the card, or press **Page Up** and **Page Down**. The level below shows faintly under the plan so you can line walls up from floor to floor. It cannot be picked. New components go to the level you are on.
- **Change a level.** Double-click its name to rename it. The **...** menu on a row has **Rename**, **Floor to floor height** and **Delete level**. The Design tab lists the same, with a name box, a height box and a bin button per level. Deleting a level that holds components asks first, and takes the components with it.
- **See the building.** The 3D view has three level modes: **All floors**, **To here** (this level and those below it) and **Only here**. Selecting something on another level, in 3D or from the Layers list, takes you to that level. Dropping something onto an upper floor in 3D puts it on that floor.
- **Look inside.** The **Roofs and ceilings** button in the 3D toolbar hides them together.
- **Start from a template.** **Two-storey house 10 x 7 m** and **House with roof 10 x 7 m** in the Insert panel build walls, floors, stairs, doors, windows and a roof in one drop. The two-storey one leaves an opening in the first floor slab where the stair arrives.

## Roofs

There are nine roof types in the Insert panel under **Roofs**: gable, hip, pyramid, shed, flat, gambrel (barn), mansard, barrel (curved) and dome. Pick one and click on a building, or drag it onto one.

A roof **fits itself to the walls under it**. It finds the building around the point you clicked (a group of touching walls; if you clicked outside, the nearest one within 12 m), takes the outside width and depth of that building, runs the ridge along the longer side, and sits on top of the tallest wall. You can change the pitch, overhang, material and every other parameter afterwards. It fits the bounding box of the walls, so an L shaped building gets a rectangular roof over the whole footprint. For anything else, set the length and span by hand.

Roofs follow the top of the building. When you add a level **above the top one**, the roofs on the top level move up to the new level so the building stays covered. **Copy this floor up** does not copy roofs.

Roofs are drawn in the plan as outlines (a dashed edge, plus the ridge and hip lines) so they do not hide the walls under them. A box select picks a roof or ceiling only when the box surrounds all of it, so a box drawn around a room does not pick up the roof above it.

## Ceilings

Seven types under **Ceilings**: flat, tray (POP), coffered, suspended tile, exposed beam, vaulted and pitched (cathedral). Click one inside a room that has a floor slab. It takes the width and depth of the smallest slab under the point and hangs 0.1 m below the lowest wall top of the building. A ceiling belongs to the level you are on.

## Stairs

**Stairs** works out its number of steps and the rise of each from the height of the level you place it on: as many steps as fit at about 0.18 m each, with an even rise. If you change the level's height afterwards, change **Steps** and **Rise per step** on the stairs or place them again.

The opening in the floor above is not cut for you. Draw the upper floor slab around the stair well, as the two-storey template does.

## In the scene document

```json
"levels": [
  { "id": "L1", "name": "Ground floor", "height": 3 },
  { "id": "L2", "name": "First floor", "height": 3 }
],
"entities": [{ "id": "wall_2", "type": "arch.wall", "level": "L2", "...": "..." }]
```

- A component stands on the level named in its `level` field. Left out, it stands on the bottom level.
- Doors and windows stand where their wall stands.
- `z` is measured from the floor of the component's own level, so changing a level's height moves what is on the levels above it and changes nothing in the components themselves.
- `height` is floor to floor, from 0.5 to 30 m. There can be 40 levels.

In code, `store.addLevel`, `renameLevel`, `setLevelHeight`, `removeLevel`, `moveToLevel` and `setActiveLevel` do the same as the buttons, see the [store reference](../reference/store.md#levels).

## Limits

- Stair openings are not cut into the floor above.
- A level is a flat floor. Split levels (a floor that is half a storey higher in one part) are not modelled. Put the raised part on its own level.
- Walls are full height on their level. A roof does not trim them, so a gable end is a wall at its normal height under a roof that rises above it. The **Close the gable ends** option fills the triangle.
- Roof fitting reads walls only. A roof dropped where there are no walls goes where you clicked at its default size.

## What was run

- `test/levels.test.ts` (19 tests) covers adding, renaming, resizing, moving between and deleting levels, copying a floor up (doors come with their walls, copies get new ids), undo and redo across all of them, which levels the 3D view shows, the selection staying on the level being edited, save and load including bad level references, and that every template survives a save and load unchanged.
- The **Two-storey house** template, the level list, the three "levels shown" modes and the ghost of the floor below were used in Chrome and looked at, in the plan and in 3D.
- Not run: a building with more than three levels in the browser, or anything near the limit of 40.
