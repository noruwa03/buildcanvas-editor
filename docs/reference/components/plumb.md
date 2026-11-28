# Plumbing and water (`plumb`)

14 components, 1 templates. [All packs](./README.md)

| Type | Name | Kind | Category |
| --- | --- | --- | --- |
| [`plumb.wc`](#plumb-wc) | Toilet (WC) | point | Bathroom |
| [`plumb.basin`](#plumb-basin) | Wash basin | point | Bathroom |
| [`plumb.shower`](#plumb-shower) | Shower | point | Bathroom |
| [`plumb.bath`](#plumb-bath) | Bathtub | point | Bathroom |
| [`plumb.kitchen_sink`](#plumb-kitchen-sink) | Kitchen sink unit | point | Kitchen and laundry |
| [`plumb.washer`](#plumb-washer) | Washing machine | point | Kitchen and laundry |
| [`plumb.heater`](#plumb-heater) | Water heater (geyser) | hosted | Water supply |
| [`plumb.tank`](#plumb-tank) | Water tank | point | Water supply |
| [`plumb.tank_stand`](#plumb-tank-stand) | Overhead tank on stand | point | Water supply |
| [`plumb.borehole`](#plumb-borehole) | Borehole | point | Water supply |
| [`plumb.tap`](#plumb-tap) | Outdoor tap | point | Water supply |
| [`plumb.pipe`](#plumb-pipe) | Pipe run | linear | Pipes and drainage |
| [`plumb.septic`](#plumb-septic) | Septic tank / soakaway | point | Pipes and drainage |
| [`plumb.manhole`](#plumb-manhole) | Manhole | point | Pipes and drainage |

## Templates

One drop that creates several linked components.

| Id | Name | Category | Footprint |
| --- | --- | --- | --- |
| `plumb.bathroom` | Bathroom 2.6 x 2.4 m | Templates | 2.6 by 2.4 m |

## Bathroom

<a id="plumb-wc"></a>
### plumb.wc

**Toilet (WC).** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.3 to 0.6 m | `0.4` |  |
| `depth` | Depth | 0.5 to 0.9 m | `0.7` |  |

Parts, for colouring one at a time: `Cistern`, `Flush button`, `Bowl`, `Seat`, `Lid`. Some options add or remove parts.

<a id="plumb-basin"></a>
### plumb.basin

**Wash basin.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `style` | Style | `pedestal`, `vanity`, `wall` | `pedestal` |  |
| `width` | Width | 0.35 to 1.5 m | `0.55` |  |
| `depth` | Depth | 0.3 to 0.7 m | `0.45` |  |
| `height` | Rim height | 0.6 to 1 m | `0.85` |  |

Parts, for colouring one at a time: `Basin`, `Pedestal`, `Bowl`, `Tap`. Some options add or remove parts.

<a id="plumb-shower"></a>
### plumb.shower

**Shower.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.7 to 1.8 m | `0.9` |  |
| `depth` | Depth | 0.7 to 1.8 m | `0.9` |  |
| `screen` | Glass screen | true or false | `true` |  |

Parts, for colouring one at a time: `Tray`, `Drain`, `Shower head`, `Glass`, `Frame`. Some options add or remove parts.

<a id="plumb-bath"></a>
### plumb.bath

**Bathtub.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Length | 1.2 to 2.2 m | `1.7` |  |
| `depth` | Width | 0.6 to 1 m | `0.75` |  |
| `height` | Height | 0.4 to 0.7 m | `0.55` |  |

Parts, for colouring one at a time: `Tub`, `Feet`, `Taps`. Some options add or remove parts.

## Kitchen and laundry

<a id="plumb-kitchen-sink"></a>
### plumb.kitchen_sink

**Kitchen sink unit.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.8 to 3 m | `1.5` |  |
| `depth` | Depth | 0.5 to 0.9 m | `0.6` |  |
| `height` | Height | 0.8 to 1 m | `0.9` |  |
| `bowls` | Bowls | 1 to 2 | `2` |  |

Parts, for colouring one at a time: `Cabinet`, `Worktop`, `Bowls`, `Tap`. Some options add or remove parts.

<a id="plumb-washer"></a>
### plumb.washer

**Washing machine.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.5 to 0.9 m | `0.6` |  |
| `depth` | Depth | 0.5 to 0.8 m | `0.6` |  |
| `height` | Height | 0.7 to 1 m | `0.85` |  |

Parts, for colouring one at a time: `Body`, `Door ring`, `Window`, `Control panel`. Some options add or remove parts.

## Water supply

<a id="plumb-heater"></a>
### plumb.heater

**Water heater (geyser).** Hosted: sits in a wall and follows it.

Needs `parentId`: the id of the wall that carries it, and `params.offset`, the distance along that wall.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `diameter` | Diameter | 0.25 to 0.6 m | `0.38` |  |
| `height` | Height | 0.5 to 1.4 m | `0.8` |  |
| `mount` | Bottom edge height | 0.3 to 2.2 m | `1.5` |  |
| `offset` | Position on wall | 0 to 50 m | `1` |  |
| `side` | Wall face | `front`, `back` | `front` |  |

Parts, for colouring one at a time: `Tank`, `Bracket`, `Pipes`, `Indicator`. Some options add or remove parts.

<a id="plumb-tank"></a>
### plumb.tank

**Water tank.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `diameter` | Diameter | 0.5 to 4 m | `1.4` |  |
| `height` | Height | 0.5 to 4 m | `1.8` |  |

Shows computed values (read only) in the inspector.

Parts, for colouring one at a time: `Shell`, `Ribs`, `Lid`, `Outlet`. Some options add or remove parts.

<a id="plumb-tank-stand"></a>
### plumb.tank_stand

**Overhead tank on stand.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `diameter` | Tank diameter | 0.6 to 3 m | `1.4` |  |
| `height` | Tank height | 0.6 to 3 m | `1.6` |  |
| `stand` | Stand height | 1 to 10 m | `3` |  |

Shows computed values (read only) in the inspector.

Parts, for colouring one at a time: `Stand legs`, `Bracing`, `Platform`, `Shell`, `Ribs`, `Lid`, `Down pipe`. Some options add or remove parts.

<a id="plumb-borehole"></a>
### plumb.borehole

**Borehole.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `depth` | Depth | 5 to 300 m | `60` | Only the top few metres are drawn below ground. |
| `casing` | Casing diameter | 100 to 300 mm | `150` |  |
| `apron` | Apron size | 0.6 to 3 m | `1.2` |  |

Shows computed values (read only) in the inspector.

Parts, for colouring one at a time: `Apron`, `Casing`, `Outlet pipe`, `Gate valve`, `Gauge`, `Casing below ground`. Some options add or remove parts.

<a id="plumb-tap"></a>
### plumb.tap

**Outdoor tap.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `height` | Height | 0.4 to 1.2 m | `0.7` |  |

Parts, for colouring one at a time: `Base`, `Standpipe`, `Tap`. Some options add or remove parts.

## Pipes and drainage

<a id="plumb-pipe"></a>
### plumb.pipe

**Pipe run.** Linear: drawn between two plan points.

Needs `points`: two plan points in metres.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `service` | Carries | `cold`, `hot`, `drain`, `gas` | `cold` |  |
| `diameter` | Outside diameter | 10 to 400 mm | `25` |  |

Parts, for colouring one at a time: `Pipe`, `Joints`. Some options add or remove parts.

<a id="plumb-septic"></a>
### plumb.septic

**Septic tank / soakaway.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Length | 1 to 8 m | `2.4` |  |
| `depth` | Width | 1 to 5 m | `1.8` |  |
| `tankDepth` | Depth | 0.8 to 4 m | `1.8` |  |

Shows computed values (read only) in the inspector.

Parts, for colouring one at a time: `Tank (underground)`, `Cover slab`, `Manholes`, `Vent pipe`. Some options add or remove parts.

<a id="plumb-manhole"></a>
### plumb.manhole

**Manhole.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `diameter` | Size | 0.3 to 1.5 m | `0.6` |  |
| `shape` | Shape | `round`, `square` | `round` |  |

Parts, for colouring one at a time: `Frame`, `Cover`, `Shaft`. Some options add or remove parts.
