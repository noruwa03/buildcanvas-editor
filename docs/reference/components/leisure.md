# Pool and gym (`leisure`)

13 components, 1 templates. [All packs](./README.md)

| Type | Name | Kind | Category |
| --- | --- | --- | --- |
| [`leisure.pool`](#leisure-pool) | Swimming pool | polygon | Swimming pool |
| [`leisure.lounger`](#leisure-lounger) | Sun lounger | point | Swimming pool |
| [`leisure.parasol`](#leisure-parasol) | Parasol | point | Swimming pool |
| [`leisure.treadmill`](#leisure-treadmill) | Treadmill | point | Gym and fitness |
| [`leisure.bike`](#leisure-bike) | Exercise bike | point | Gym and fitness |
| [`leisure.elliptical`](#leisure-elliptical) | Cross trainer | point | Gym and fitness |
| [`leisure.bench`](#leisure-bench) | Bench press | point | Gym and fitness |
| [`leisure.rack`](#leisure-rack) | Power rack | point | Gym and fitness |
| [`leisure.dumbbells`](#leisure-dumbbells) | Dumbbell rack | point | Gym and fitness |
| [`leisure.rower`](#leisure-rower) | Rowing machine | point | Gym and fitness |
| [`leisure.multigym`](#leisure-multigym) | Multi-gym station | point | Gym and fitness |
| [`leisure.heavybag`](#leisure-heavybag) | Punching bag | point | Gym and fitness |
| [`leisure.mat`](#leisure-mat) | Exercise mat | point | Gym and fitness |

## Templates

One drop that creates several linked components.

| Id | Name | Category | Footprint |
| --- | --- | --- | --- |
| `leisure.gym` | Gym room 7 x 5 m | Templates | 7 by 5 m |

## Swimming pool

<a id="leisure-pool"></a>
### leisure.pool

**Swimming pool.** Polygon: drawn as an outline of three or more plan points.

Needs `points`: three or more plan points in metres.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `depth` | Depth | 0.5 to 4 m | `1.5` | To the floor of the pool. |
| `freeboard` | Water below rim | 0.05 to 0.5 m | `0.15` |  |
| `coping` | Edge border width | 0 to 1 m | `0.3` | The paved lip around the water. Zero for none. |
| `finish` | Finish | `aqua`, `blue`, `white`, `slate` | `aqua` |  |

Shows computed values (read only) in the inspector.

Parts, for colouring one at a time: `Floor`, `Walls`, `Water`, `Edge border`. Some options add or remove parts.

<a id="leisure-lounger"></a>
### leisure.lounger

**Sun lounger.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.5 to 1 m | `0.65` |  |
| `depth` | Length | 1.5 to 2.3 m | `1.95` |  |
| `back` | Backrest angle | 0 to 80 ° | `40` |  |

Parts, for colouring one at a time: `Legs`, `Seat`, `Backrest`. Some options add or remove parts.

<a id="leisure-parasol"></a>
### leisure.parasol

**Parasol.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `diameter` | Canopy diameter | 1 to 4 m | `2.4` |  |
| `height` | Height | 1.8 to 3.2 m | `2.4` |  |

Parts, for colouring one at a time: `Base`, `Pole`, `Canopy`. Some options add or remove parts.

## Gym and fitness

<a id="leisure-treadmill"></a>
### leisure.treadmill

**Treadmill.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.7 to 1.2 m | `0.9` |  |
| `depth` | Length | 1.5 to 2.4 m | `1.9` |  |
| `height` | Console height | 1.1 to 1.7 m | `1.4` |  |

Parts, for colouring one at a time: `Deck`, `Belt`, `Uprights`, `Console`, `Feet`. Some options add or remove parts.

<a id="leisure-bike"></a>
### leisure.bike

**Exercise bike.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.4 to 0.8 m | `0.55` |  |
| `depth` | Length | 0.9 to 1.6 m | `1.2` |  |
| `height` | Handlebar height | 1 to 1.5 m | `1.25` |  |

Parts, for colouring one at a time: `Base`, `Frame`, `Flywheel`, `Handlebar`, `Seat`, `Pedals`. Some options add or remove parts.

<a id="leisure-elliptical"></a>
### leisure.elliptical

**Cross trainer.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.5 to 0.9 m | `0.7` |  |
| `depth` | Length | 1.4 to 2.1 m | `1.7` |  |
| `height` | Height | 1.4 to 2 m | `1.7` |  |

Parts, for colouring one at a time: `Base`, `Column`, `Pedal arms`, `Handles`, `Console`. Some options add or remove parts.

<a id="leisure-bench"></a>
### leisure.bench

**Bench press.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `bar` | Barbell and rack | true or false | `true` |  |

Parts, for colouring one at a time: `Pad`, `Frame`, `Rack`, `Barbell`, `Plates`. Some options add or remove parts.

<a id="leisure-rack"></a>
### leisure.rack

**Power rack.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 1 to 1.8 m | `1.3` |  |
| `depth` | Depth | 1 to 2 m | `1.3` |  |
| `height` | Height | 2 to 2.6 m | `2.3` |  |

Parts, for colouring one at a time: `Frame`, `Barbell`, `Plates`. Some options add or remove parts.

<a id="leisure-dumbbells"></a>
### leisure.dumbbells

**Dumbbell rack.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 1 to 3 m | `1.7` |  |
| `depth` | Depth | 0.4 to 0.8 m | `0.55` |  |
| `height` | Height | 0.6 to 1.1 m | `0.85` |  |
| `pairs` | Pairs per shelf | 2 to 10 | `5` |  |

Parts, for colouring one at a time: `Frame`, `Dumbbells`, `Handles`. Some options add or remove parts.

<a id="leisure-rower"></a>
### leisure.rower

**Rowing machine.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.4 to 0.8 m | `0.55` |  |
| `depth` | Length | 1.8 to 2.8 m | `2.4` |  |
| `height` | Height | 0.4 to 0.8 m | `0.55` |  |

Parts, for colouring one at a time: `Rail`, `Flywheel housing`, `Seat`, `Footplates`, `Handle`, `Monitor`. Some options add or remove parts.

<a id="leisure-multigym"></a>
### leisure.multigym

**Multi-gym station.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.9 to 2 m | `1.3` |  |
| `depth` | Depth | 0.8 to 1.6 m | `1.1` |  |
| `height` | Height | 1.8 to 2.5 m | `2.1` |  |

Parts, for colouring one at a time: `Frame`, `Weight stack`, `Seat and pad`, `Bar and cable`. Some options add or remove parts.

<a id="leisure-heavybag"></a>
### leisure.heavybag

**Punching bag.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `length` | Bag length | 0.6 to 1.8 m | `1.2` |  |
| `diameter` | Diameter | 0.25 to 0.5 m | `0.38` |  |
| `chain` | Chain length | 0.1 to 1 m | `0.4` |  |

Parts, for colouring one at a time: `Mount`, `Chains`, `Bag`. Some options add or remove parts.

<a id="leisure-mat"></a>
### leisure.mat

**Exercise mat.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.4 to 6 m | `0.62` |  |
| `depth` | Length | 0.8 to 10 m | `1.83` |  |

Parts, for colouring one at a time: `Mat`. Some options add or remove parts.
