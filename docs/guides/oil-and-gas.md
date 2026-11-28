# Oil and gas

The **Oil and gas** pack (`oil`) covers a well site from the rock to the flare: the wellbore with its casing, cement, tubing, packer and perforations; the directional path; the wellhead and pressure control equipment; the rig and the mud system; production equipment; and the pad and pipework that tie them together. 20 components and 4 ready made sites.

> **Idealised, not operational.** The shapes are simplified and the numbers are textbook formulas for planning layouts, teaching and explaining. They are not a substitute for a well planning package, an engineer's review, the operator's well control procedures or the standards that apply to your site. Do not use them to make a decision about a real well.

## For the people using the editor

### Start from a site

In the **Insert** panel, pick **Oil and gas**. Under **Templates** there are four sites. Click one, then click on the plan (or drag it onto the plan or the 3D view).

| Template | What it creates |
| --- | --- |
| **Land drilling site** (90 by 62 m) | A pad, rock layers and a well, with the rig, BOP stack, accumulator, choke manifold, mud gas separator, flare, two pipe racks, two mud pumps, three mud tanks, a shale shaker, two generators, a storage tank, three cabins and the flowlines between them (31 components). |
| **Producing well site** (66 by 40 m) | A pad, rock layers, a completed well with a Christmas tree, a separator, two tanks, a flare and flowlines (14). |
| **Multi-well pad** (64 by 44 m) | Four wells (three with trees and one with a pumpjack), a separator, three tanks, a flare and flowlines (22). |
| **Kick, shut in at the BOP** (60 by 44 m) | A drilling well with a gas influx, shut in at the BOP, with the rig, accumulator, choke manifold, mud gas separator, a mud tank and flowlines (12). Select the well to read the kill numbers. |

Every piece is a normal component. Select it, move it, change its parameters, colour it, delete it.

### Look at the surface, the underground, or both

The 3D view has **All**, **Surface** and **Subsurface** switches. A well and the rock layers live underground and the equipment is on the surface, so:

- **Surface** shows the rig, tanks and pipework with nothing under the ground. When the view is on **All** and you drop one of these templates, the editor switches to **Surface** and tells you, so the site is not buried in rock. Switch back whenever you like.
- **Subsurface** shows the well and the rock around it.
- **All** shows everything. The rock layers are translucent and **cannot be clicked in 3D**, so a click goes through them to the well. To select the rock layers, click them in the plan or pick them in the **Layers** tab.

### The Well section pane

Beside **Plan** there is a **Well section** tab (it appears whenever the Oil and gas pack is available). It shows the selected well as a drawing or a table, with a menu to switch between wells when there are several:

| View | What it shows |
| --- | --- |
| **Schematic** | The wellbore straightened out along its measured depth: casing strings and their shoes, cement, tubing, packer and perforations, with labels. Widths are not to scale. Hover to read the depth. |
| **Well path** | The path of the hole seen from the side, how far out against how deep, so you can see the kick-off, the build and the hold. Hover to read the position and the measured depth. |
| **Survey table** | One row per station (75 for the default well): measured depth, inclination, azimuth, true vertical depth, north and east offsets, vertical section and dogleg severity, by the minimum curvature method. **Copy CSV** copies it. |

The pane zooms with **+** and **-** while the pointer is over it, like the plan and the 3D view.

### The well

Drop a **Well (wellbore)** and select it. **Rotate it to point it**: its rotation is the direction the well is drilled, measured from plan north. The inspector groups its parameters:

| Group | What you can set |
| --- | --- |
| **Well** | **Completed** (casing, tubing, packer and perforations) or **drilling** (a bit, a drilling assembly, an open hole). |
| **Path** | **Vertical**, **build** (a J shape), **S-bend** or **horizontal**. Total depth (measured along the hole, not straight down), kick-off point, build rate in degrees per 30 m, hold angle, and where an S-bend starts to drop back. |
| **Casing** | Two, three or four strings, standard or slim sizes, the depth of each shoe, and the top of the cement. |
| **Completion** | The production packer, one or two producing zones, and the perforations. The packer is kept above the perforations. |
| **Drilling** | Bit depth and the drilling assembly (a steerable **motor** or **rotary**). Casing strings below the bit are not run yet. |
| **Well control** | An **influx (kick)** of gas, oil or water with its pit gain, and the mud density, shut-in drill pipe pressure, shut-in casing pressure, slow circulating pressure and the leak-off result at the last shoe. |

The inspector also shows computed values that update as you change anything:

- **The path:** total depth (MD) and vertical depth (TVD), departure, maximum angle and where it occurs, maximum dogleg.
- **The casing program:** each string's size, depth, cement and hole size.
- **For a drilling well with an influx:** the mud pressure at the bit, the formation pressure, the kill mud density, the initial and final circulating pressures, the length of annulus the influx fills, a density worked out for the influx (with a note on whether it looks like gas, oil or water), and the maximum allowable annular surface pressure (MAASP). Values that point to trouble are marked.

As an example, take a new well, set it to **drilling**, and give it a 3 m³ gas influx with the other values as they come (mud 1,200 kg/m³, shut-in drill pipe pressure 20 bar, shut-in casing pressure 36 bar, slow circulating pressure 35 bar, leak-off 1,700 kg/m³, bit at 2,200 m). The inspector reads: formation pressure 250 bar, kill mud density 1,304 kg/m³, initial circulating pressure 55 bar, final 38 bar, influx length 165 m, and MAASP 87.7 bar. The **Kick** template has its own well, so its numbers differ.

### The wellhead and pressure control

| Component | What you can set |
| --- | --- |
| **Christmas tree** | Pressure rating (2k to 15k psi, which sets the size), each valve open or closed (lower and upper master, production wing, kill wing, swab), the hydraulic actuator, the choke, and the tubing pressure on the gauge. It computes the working pressure, height, whether there is an open flow path, how many valves are open, and warns when the gauge is above the rating. |
| **BOP stack** | Pressure rating (5k, 10k or 15k), one to three ram preventers, the annular preventer, the drilling spool with its choke and kill lines, and what is **shut in**: none, annular, pipe rams or blind rams. Closed preventers are drawn red. |
| **Choke manifold**, **Accumulator unit** | The equipment that goes with the stack. |

### The rest of the site

- **Drilling site:** drilling rig, pipe rack, site cabin, power generator, well pad (lease), flowline / pipe.
- **Mud system:** mud tank (pit), shale shaker, mud pump, mud gas separator.
- **Production:** pumpjack.
- **Process and storage:** storage tank, separator, flare.
- **Rock layers (strata):** draw an outline and choose a column: **clastic**, **carbonate** or **shale**. Reservoirs are coloured by fluid: green oil, red gas, blue water.

All 20 components, with every parameter, its range and its default, are in the [component reference](../reference/components/oil.md).

### Why the wells look wider than they are

A well is kilometres deep and a few centimetres wide, so at true scale it would be a hair. Below the first 100 m the diameter is drawn **30 times** wider than real, so that casing, tubing and cement can be seen. Depths, angles and positions are true. The inspector says "Drawn width = 30x true size" as a reminder.

To change it, click an empty part of the canvas so nothing is selected, open the **Design** tab and use **Width scale** under **Wells** (1 to 100). In the scene file it is `settings.wellScale`, from 1 to 200.

## In the scene document

A well is an ordinary entity:

```json
{
  "id": "well_1", "type": "oil.well", "x": 0, "y": 0, "z": 0, "rotation": 90,
  "params": { "stage": "completed", "profile": "build", "td": 2800, "kop": 600, "bur": 3, "hold": 35 }
}
```

Only the parameters that differ from the defaults need to be there. Its `rotation` is the direction it is drilled. See [Scene format](./scene-format.md). Components that live underground (`oil.well`, `oil.strata`) have the zone `subsurface`, which is what the **Surface**, **Subsurface** and **All** switches use.

## In code

The maths is plain functions with no dependencies on the editor, in `src/packs/oil-math.ts`: a minimum curvature survey, the casing program, and the shut-in kick numbers. They take metres, millimetres for pipe sizes, kg/m³, bar and m³. The formulas for the kick are:

- formation pressure = mud hydrostatic + shut-in drill pipe pressure
- kill mud density = mud density + shut-in drill pipe pressure / (g x TVD)
- influx density = mud density - (shut-in casing pressure - shut-in drill pipe pressure) / (g x influx height)
- MAASP = (leak-off density - mud density) x g x shoe TVD

The same values are what the inspector shows. They are not exported from the package. If you want them, read the file, or compute them from a component's `calc` through the registry:

```ts
import { createStore, getDef } from 'buildcanvas/headless';

const store = createStore();
const well = store.add({ type: 'oil.well', params: { stage: 'drilling', kick: 'gas', pitGain: 3, mud: 1200, sidpp: 20, sicp: 36 } });
for (const row of getDef('oil.well')!.calc!(well, store.ctxFor(well))) console.log(row.label, row.value);
// Kill mud density 1,304 kg/m³ (10.9 ppg) ...
```

## What was run

- The geometry and maths have unit tests (`test/oil.test.ts`, `oil-math.test.ts`, `oil-geom.test.ts`, `site.test.ts`): survey stations against hand calculations, the casing program, the kick numbers, and that every template builds into finite geometry and exports.
- The templates, the **Surface**, **Subsurface** and **All** switches, the Well section pane with its three views, and the inspector values were opened and looked at in Chrome.
- The example numbers in this page (kill mud 1,304 kg/m³, initial circulating pressure 55 bar, MAASP 87.7 bar and so on) were printed from the built package for exactly the inputs listed above. The template contents (how many of each component) were counted from the built package too.
- **Not reviewed by a drilling or well control engineer.** The formulas are standard textbook ones, applied to simplified wells with a constant azimuth. The visual detail of the equipment (valve counts, proportions) is typical, not any manufacturer's. There is no import of real well data, no trajectory from a planning tool, and no standards checks.
