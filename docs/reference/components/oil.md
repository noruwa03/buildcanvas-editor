# Oil and gas (`oil`)

20 components, 4 templates. [All packs](./README.md)

| Type | Name | Kind | Category |
| --- | --- | --- | --- |
| [`oil.well`](#oil-well) | Well (wellbore) | point, subsurface | Well |
| [`oil.strata`](#oil-strata) | Rock layers (strata) | polygon, subsurface | Well |
| [`oil.tree`](#oil-tree) | Christmas tree | point | Wellhead and pressure control |
| [`oil.bop`](#oil-bop) | BOP stack | point | Wellhead and pressure control |
| [`oil.choke`](#oil-choke) | Choke manifold | point | Wellhead and pressure control |
| [`oil.accumulator`](#oil-accumulator) | Accumulator unit | point | Wellhead and pressure control |
| [`oil.rig`](#oil-rig) | Drilling rig | point | Drilling site |
| [`oil.pipe-rack`](#oil-pipe-rack) | Pipe rack | point | Drilling site |
| [`oil.cabin`](#oil-cabin) | Site cabin | point | Drilling site |
| [`oil.generator`](#oil-generator) | Power generator | point | Drilling site |
| [`oil.pumpjack`](#oil-pumpjack) | Pumpjack | point | Production |
| [`oil.tank`](#oil-tank) | Storage tank | point | Process and storage |
| [`oil.separator`](#oil-separator) | Separator | point | Process and storage |
| [`oil.flare`](#oil-flare) | Flare | point | Process and storage |
| [`oil.mudtank`](#oil-mudtank) | Mud tank (pit) | point | Mud system |
| [`oil.shaker`](#oil-shaker) | Shale shaker | point | Mud system |
| [`oil.mudpump`](#oil-mudpump) | Mud pump | point | Mud system |
| [`oil.mgs`](#oil-mgs) | Mud gas separator | point | Mud system |
| [`oil.pad`](#oil-pad) | Well pad (lease) | polygon | Drilling site |
| [`oil.flowline`](#oil-flowline) | Flowline / pipe | linear | Pipes and flowlines |

## Templates

One drop that creates several linked components.

| Id | Name | Category | Footprint |
| --- | --- | --- | --- |
| `oil.site.drilling` | Land drilling site | Templates | 90 by 62 m |
| `oil.site.producing` | Producing well site | Templates | 66 by 40 m |
| `oil.site.pad` | Multi-well pad | Templates | 64 by 44 m |
| `oil.site.kick` | Kick, shut in at the BOP | Templates | 60 by 44 m |

## Well

<a id="oil-well"></a>
### oil.well

**Well (wellbore).** Point: dropped or clicked onto the plan, has a position and a rotation. Lives underground: shown by the Subsurface and All settings of the 3D view, and by the Well section pane. Section views: Schematic, Well path, Survey table.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `stage` | State | `completed`, `drilling` | `completed` | Rotate the well to point it: its rotation is the direction it is drilled, from plan north. |
| `profile` | Well path | `vertical`, `build`, `sbend`, `horizontal` | `build` |  |
| `td` | Total depth (measured) | 100 to 9000 m | `2800` | Measured along the hole, not straight down. |
| `kop` | Kick-off point | 0 to 9000 m | `600` | Measured depth where the hole starts to curve. |
| `bur` | Build rate | 0.5 to 12 °/30 m | `3` | How fast the angle changes. Above about 8°/30 m is hard on the pipe. |
| `hold` | Hold angle | 5 to 85 ° | `35` | Angle from vertical held after the build. |
| `dropMd` | Start dropping at | 100 to 9000 m | `1900` | Measured depth where the S-type starts to come back to vertical. |
| `strings` | Casing strings | `2`, `3`, `4` | `4` |  |
| `casingSet` | Casing sizes | `standard`, `slim` | `standard` |  |
| `shoeCond` | Conductor shoe | 10 to 400 m | `60` | Measured depth of the bottom of each string. |
| `shoeSurf` | Surface casing shoe | 50 to 2000 m | `600` |  |
| `shoeInt` | Intermediate casing shoe | 200 to 6000 m | `2000` |  |
| `shoeProd` | Production casing shoe | 200 to 9000 m | `2750` |  |
| `toc` | Cement top, production casing | 0 to 9000 m | `1900` | Cannot be higher than 50 m above the shoe before it. |
| `cement` | Show cement | true or false | `true` |  |
| `zones` | Producing zones | `1`, `2` | `1` |  |
| `packerMd` | Production packer | 50 to 9000 m | `2560` | Measured depth. It is kept above the perforations. |
| `perfMd` | Perforations from | 100 to 9000 m | `2600` | Top of the first producing zone. |
| `perfLen` | Perforated length | 2 to 400 m | `40` |  |
| `perf2Md` | Second zone from | 100 to 9000 m | `2690` |  |
| `perf2Len` | Second zone length | 2 to 400 m | `30` |  |
| `bitMd` | Bit depth | 20 to 9000 m | `2200` | How far the hole has been drilled. Casing strings below the bit are not run yet. |
| `bha` | Drilling assembly | `motor`, `rotary` | `motor` |  |
| `kick` | Influx (kick) | `none`, `gas`, `oil`, `water` | `none` | Formation fluid that has entered the hole. Set the pressures below to see the kill numbers. |
| `pitGain` | Pit gain | 0.1 to 40 m³ | `3` | The volume of the influx. |
| `mud` | Mud density | 800 to 2400 kg/m³ | `1200` | 1,200 kg/m³ is 10.0 ppg. |
| `sidpp` | Shut-in drill pipe pressure | 0 to 200 bar | `20` |  |
| `sicp` | Shut-in casing pressure | 0 to 250 bar | `36` |  |
| `scr` | Slow circulating pressure | 0 to 150 bar | `35` | Pump pressure at the kill rate. |
| `lot` | Leak-off at last shoe | 1000 to 2600 kg/m³ | `1700` | Equivalent mud density the last shoe held in the leak-off test. |

Shows computed values (read only) in the inspector.

Parts, for colouring one at a time: `Cellar`, `Wellhead stub`, `Cement`, `Conductor`, `Surface casing`, `Intermediate casing`, `Production casing`, `Casing shoes`, `Open hole`, `Tubing`, `Packer elements`, `Packer slips`, `Perforations`, `Bottom of hole`. Some options add or remove parts.

<a id="oil-strata"></a>
### oil.strata

**Rock layers (strata).** Polygon: drawn as an outline of three or more plan points. Lives underground: shown by the Subsurface and All settings of the 3D view, and by the Well section pane.

Needs `points`: three or more plan points in metres.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `preset` | Rock column | `clastic`, `carbonate`, `shale` | `clastic` | Reservoirs are coloured by fluid: green oil, red gas, blue water. |
| `depth` | Depth shown | 200 to 9000 m | `3000` | True vertical depth. |
| `opacity` | Opacity | 0.05 to 0.6 | `0.2` |  |

Shows computed values (read only) in the inspector.

Parts, for colouring one at a time: `Topsoil and sand`, `Clay`, `Shale`, `Aquifer sand`, `Sand and shale`, `Reservoir sand: oil`, `Reservoir sand: water`, `Deep shale`. Some options add or remove parts.

## Wellhead and pressure control

<a id="oil-tree"></a>
### oil.tree

**Christmas tree.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `rating` | Pressure rating | `2k`, `3k`, `5k`, `10k`, `15k` | `5k` | Sets the size of the whole tree. Higher ratings are bigger and heavier. |
| `lmv` | Lower master valve open | true or false | `true` |  |
| `umv` | Upper master valve open | true or false | `true` |  |
| `wing` | Production wing valve open | true or false | `true` |  |
| `killWing` | Kill wing valve open | true or false | `false` |  |
| `swab` | Swab valve open | true or false | `false` | Opened to run wireline tools down through the tree. |
| `actuated` | Hydraulic actuator on upper master | true or false | `true` | A surface safety valve that shuts the well from a distance. |
| `choke` | Choke on production wing | true or false | `true` |  |
| `pressure` | Tubing pressure | 0 to 1100 bar | `120` | What the gauge on the cap reads. Checked against the rating. |

Shows computed values (read only) in the inspector.

Parts, for colouring one at a time: `Casing head housing`, `Casing head outlet valves`, `Casing head outlet handwheels`, `Tubing head spool`, `Tubing head outlet valves`, `Tubing hanger adapter`, `Lower master valve`, `Lower master valve wheel`, `Upper master valve`, `Surface safety valve actuator`, `Flow cross`, `Production wing valve`, `Production wing wheel`, `Choke`, `Flowline connection`, `Kill wing valve`, `Kill wing wheel`, `Swab valve`, `Swab valve wheel`, `Tree cap`, `Pressure gauge`. Some options add or remove parts.

<a id="oil-bop"></a>
### oil.bop

**BOP stack.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `rating` | Pressure rating | `5k`, `10k`, `15k` | `5k` | A 13⅝ in bore stack. Higher ratings are larger. |
| `rams` | Ram preventers | `1`, `2`, `3` | `3` |  |
| `annular` | Annular preventer | true or false | `true` |  |
| `spool` | Drilling spool with choke and kill lines | true or false | `true` |  |
| `closed` | Shut in with | `none`, `annular`, `pipe`, `blind` | `none` | Closed preventers are shown red. This is how a kick is shut in. |

Shows computed values (read only) in the inspector.

Parts, for colouring one at a time: `Casing head adapter`, `Drilling spool`, `Choke line valve (HCR)`, `Kill line valve`, `Choke and kill line wheels`, `Lower pipe ram preventer`, `Lower pipe ram preventer operators`, `Blind/shear ram preventer`, `Blind/shear ram preventer operators`, `Upper pipe ram preventer`, `Upper pipe ram preventer operators`, `Annular preventer`, `Annular closing indicator`, `Bell nipple`. Some options add or remove parts.

<a id="oil-choke"></a>
### oil.choke

**Choke manifold.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `rating` | Pressure rating | `5k`, `10k`, `15k` | `5k` |  |

Shows computed values (read only) in the inspector.

Parts, for colouring one at a time: `Skid`, `Manifold piping`, `Gate valves`, `Valve wheels`, `Choke bodies`, `Manual choke wheel`, `Hydraulic choke actuator`, `Pressure gauges`, `Inlet and outlet flanges`. Some options add or remove parts.

<a id="oil-accumulator"></a>
### oil.accumulator

**Accumulator unit.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `bottles` | Accumulator bottles | `8`, `12`, `16`, `20`, `24` | `16` | Each holds 40 litres. They store the fluid that closes the BOP, so it can close with the power off. |

Shows computed values (read only) in the inspector.

Parts, for colouring one at a time: `Skid`, `Bottle racks`, `Accumulator bottles`, `Bottle domes`, `Fluid reservoir`, `Pumps and motors`, `Control panel`. Some options add or remove parts.

## Drilling site

<a id="oil-rig"></a>
### oil.rig

**Drilling rig.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `mast` | Mast type | `derrick`, `mast` | `derrick` |  |
| `mastHeight` | Mast height | 25 to 65 m | `42` | Height above the drill floor. It decides how long a stand of pipe can be pulled. |
| `floorHeight` | Drill floor height | 4 to 12 m | `8` | The BOP stack stands under the floor, so this must clear it. |
| `block` | Travelling block position | 0 to 1 | `0.35` | From the drill floor (0) up to the crown block (1). |
| `stairs` | Stairs to the floor | true or false | `true` |  |

Shows computed values (read only) in the inspector.

Parts, for colouring one at a time: `Substructure`, `Drill floor`, `Rotary table`, `Derrick legs`, `Cross girts`, `Bracing`, `Crown block`, `Travelling block`, `Top drive`, `Drilling line`, `Drill pipe above the floor`, `Doghouse`, `Doghouse windows`, `Catwalk and V-door ramp`, `Stairs`, `Stair rails`, `Floor handrails`. Some options add or remove parts.

<a id="oil-pipe-rack"></a>
### oil.pipe-rack

**Pipe rack.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `pipe` | Pipe | `dp35`, `dp5`, `dc8`, `cas7`, `cas958`, `tub` | `dp5` |  |
| `length` | Joint length | 6 to 14 m | `9.5` | A joint of drill pipe is about 9.5 m (31 ft), casing 12 m. |
| `base` | Pipes in the bottom layer | 2 to 14 | `8` |  |
| `layers` | Layers | 1 to 8 | `4` |  |

Shows computed values (read only) in the inspector.

Parts, for colouring one at a time: `Sleepers`, `Stoppers`, `Drill pipe, 5 in`. Some options add or remove parts.

<a id="oil-cabin"></a>
### oil.cabin

**Site cabin.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `use` | Used as | `office`, `companyman`, `toolpusher`, `control`, `safety`, `lab`, `store`, `welfare` | `office` |  |
| `length` | Length | 3 to 14 m | `6` |  |
| `width` | Width | 2 to 4 m | `2.5` |  |
| `height` | Height | 2.2 to 3.2 m | `2.7` |  |
| `ac` | Air conditioner | true or false | `true` |  |

Parts, for colouring one at a time: `Skids`, `Cabin body`, `Roof`, `Door`, `Steps`, `Windows`, `Air conditioner`. Some options add or remove parts.

<a id="oil-generator"></a>
### oil.generator

**Power generator.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `kw` | Rating | `100`, `250`, `500`, `1000` | `500` |  |
| `fuelTank` | Fuel tank under the skid | true or false | `true` |  |

Shows computed values (read only) in the inspector.

Parts, for colouring one at a time: `Skid frame`, `Canopy`, `Louvres`, `Radiator`, `Exhaust silencer`, `Control door`. Some options add or remove parts.

<a id="oil-pad"></a>
### oil.pad

**Well pad (lease).** Polygon: drawn as an outline of three or more plan points.

Needs `points`: three or more plan points in metres.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `surface` | Surface | `gravel`, `concrete`, `sand`, `asphalt` | `gravel` |  |
| `thickness` | Thickness | 0.02 to 0.5 m | `0.06` |  |
| `berm` | Berm round the edge | true or false | `true` | A raised edge that keeps spills on the pad. |
| `bermHeight` | Berm height | 0.2 to 2 m | `0.8` |  |
| `bermWidth` | Berm width | 0.4 to 4 m | `1.4` |  |

Shows computed values (read only) in the inspector.

Parts, for colouring one at a time: `Pad surface`, `Berm`. Some options add or remove parts.

## Production

<a id="oil-pumpjack"></a>
### oil.pumpjack

**Pumpjack.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `size` | Unit size | `small`, `medium`, `large` | `medium` |  |
| `crank` | Crank angle | 0 to 360 ° | `90` | Turn the crank to pose the beam, or set where it stops. |
| `spm` | Strokes per minute | 2 to 12 /min | `6` |  |
| `motor` | Electric motor and belts | true or false | `true` |  |

Shows computed values (read only) in the inspector.

Parts, for colouring one at a time: `Base skid`, `Samson post`, `Centre bearing`, `Walking beam`, `Horsehead`, `Bridle and carrier bar`, `Polished rod`, `Wellhead`, `Equalizer`, `Pitman arms`, `Gearbox`, `Crank arms`, `Counterweights`, `Electric motor`, `Belts and guard`. Some options add or remove parts.

## Process and storage

<a id="oil-tank"></a>
### oil.tank

**Storage tank.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `contents` | Contents | `crude`, `water`, `diesel`, `fresh`, `mud` | `crude` |  |
| `diameter` | Diameter | 1.5 to 30 m | `8` |  |
| `height` | Shell height | 2 to 20 m | `7` |  |
| `fill` | Filled | 0 to 100 % | `60` |  |
| `roof` | Roof | `cone`, `dome`, `flat`, `floating` | `cone` |  |
| `stairs` | Spiral stairs | true or false | `true` |  |
| `cutaway` | See through the shell | true or false | `false` | Shows the liquid inside. |
| `dyke` | Containment wall (dyke) | true or false | `false` | A wall round the tank that holds the contents if it leaks. |

Shows computed values (read only) in the inspector.

Parts, for colouring one at a time: `Foundation`, `Tank shell`, `Roof`, `Roof vent and hatch`, `Outlet pipe`, `Outlet valve`, `Outlet valve wheel`, `Inlet pipe`, `Manway`, `Level gauge`, `Level gauge liquid`, `Spiral stairs`, `Stair handrail`. Some options add or remove parts.

<a id="oil-separator"></a>
### oil.separator

**Separator.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `phases` | Separates | `2`, `3` | `3` |  |
| `diameter` | Diameter | 0.6 to 3.5 m | `1.8` |  |
| `length` | Length, shell | 2 to 14 m | `6` |  |
| `liquid` | Liquid level | 20 to 80 % of diameter | `50` |  |
| `rate` | Liquid flow in | 50 to 8000 m³/day | `800` | Used to work out how long the liquid stays in the vessel. |
| `cutaway` | See through the shell | true or false | `false` | Shows the liquid layers, the weir and the mist pad. |

Shows computed values (read only) in the inspector.

Parts, for colouring one at a time: `Vessel shell`, `Saddles`, `Inlet nozzle`, `Gas outlet`, `Gas pressure control valve`, `Gas valve wheel`, `Relief valve`, `Oil outlet`, `Manway`, `Level sight glass`, `Sight glass connections`, `Pressure gauge`, `Water outlet`. Some options add or remove parts.

<a id="oil-flare"></a>
### oil.flare

**Flare.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `kind` | Type | `stack`, `pit` | `stack` |  |
| `height` | Stack height | 8 to 80 m | `30` |  |
| `lit` | Burning | true or false | `true` |  |
| `flame` | Flame height | 1 to 30 m | `6` |  |
| `exclusion` | Exclusion zone drawn | 0 to 300 m | `50` | A marker only. Set the real distance from a heat radiation study. 0 draws no ring. |

Shows computed values (read only) in the inspector.

Parts, for colouring one at a time: `Foundation`, `Stack`, `Guy wires`, `Guy anchors`, `Flare tip`, `Aviation light`, `Flame`, `Flame core`. Some options add or remove parts.

## Mud system

<a id="oil-mudtank"></a>
### oil.mudtank

**Mud tank (pit).** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `length` | Length | 4 to 24 m | `12` |  |
| `width` | Width | 2 to 4 m | `3` |  |
| `height` | Height | 1.5 to 3.5 m | `2.4` |  |
| `compartments` | Compartments | 1 to 6 | `3` |  |
| `fill` | Mud level | 0 to 100 % | `70` |  |
| `cutaway` | See through the walls | true or false | `false` | Shows the mud, the baffles and the agitator shafts. |

Shows computed values (read only) in the inspector.

Parts, for colouring one at a time: `Skid`, `Tank body`, `Deck`, `Hatches`, `Agitator motors`, `Handrails`, `Suction header`, `Suction valves`, `Suction valve wheels`. Some options add or remove parts.

<a id="oil-shaker"></a>
### oil.shaker

**Shale shaker.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `decks` | Screen decks | `1`, `2`, `3` | `2` |  |

Shows computed values (read only) in the inspector.

Parts, for colouring one at a time: `Skid`, `Possum belly`, `Basket`, `Screens`, `Vibrator motors`, `Discharge lip`, `Springs`. Some options add or remove parts.

<a id="oil-mudpump"></a>
### oil.mudpump

**Mud pump.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `liner` | Liner diameter | `127`, `152`, `165`, `178`, `190` | `152` |  |
| `stroke` | Stroke length | `305`, `356`, `406`, `457` | `356` |  |
| `spm` | Strokes per minute | 5 to 130 /min | `80` | Slow pump rate for killing a well is often 20 to 40 strokes per minute. |
| `eff` | Volumetric efficiency | 80 to 100 % | `95` |  |
| `rating` | Pressure rating | `207`, `345`, `517` | `345` |  |

Shows computed values (read only) in the inspector.

Parts, for colouring one at a time: `Skid`, `Power end`, `Fluid end`, `Liner caps`, `Discharge manifold`, `Suction manifold`, `Pulsation dampener`, `Relief valve`, `Pressure gauge`, `Electric motor`, `Coupling guard`. Some options add or remove parts.

<a id="oil-mgs"></a>
### oil.mgs

**Mud gas separator.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `diameter` | Vessel diameter | 0.5 to 1.6 m | `0.9` |  |
| `height` | Vessel height | 3 to 9 m | `5.5` |  |
| `seal` | Mud seal leg | 1.5 to 8 m | `3.5` | The vertical drop of the U-shaped outlet. Mud in it stops gas from escaping out of the bottom. |
| `ventHeight` | Vent line height | 6 to 30 m | `14` |  |
| `mud` | Mud density | 800 to 2400 kg/m³ | `1200` | Used to work out the pressure the mud seal can hold back. |
| `cutaway` | See through the shell | true or false | `false` | Shows the baffle plates the mud runs down. |

Shows computed values (read only) in the inspector.

Parts, for colouring one at a time: `Stand`, `Vessel`, `Inlet from the choke manifold`, `Vent line`, `Vent line support`, `Mud seal outlet`, `Access hatch`. Some options add or remove parts.

## Pipes and flowlines

<a id="oil-flowline"></a>
### oil.flowline

**Flowline / pipe.** Linear: drawn between two plan points.

Needs `points`: two plan points in metres.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `service` | Carries | `oil`, `gas`, `water`, `mud`, `kill`, `flare`, `fuel` | `oil` |  |
| `diameter` | Outside diameter | 25 to 900 mm | `150` |  |
| `burial` | Buried at depth | 0 to 4 m | `0` | Zero keeps it above ground, on supports, at the height above. |

Shows computed values (read only) in the inspector.

Parts, for colouring one at a time: `Pipe`, `Joints`, `Flow direction`, `Supports`. Some options add or remove parts.
