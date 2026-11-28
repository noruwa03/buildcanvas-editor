# Landscape and yard (`land`)

21 components, 1 templates. [All packs](./README.md)

| Type | Name | Kind | Category |
| --- | --- | --- | --- |
| [`land.lawn`](#land-lawn) | Lawn / grass | polygon | Ground |
| [`land.paving`](#land-paving) | Paving / driveway | polygon | Ground |
| [`land.bed`](#land-bed) | Garden bed | polygon | Ground |
| [`land.pond`](#land-pond) | Pond / water feature | polygon | Ground |
| [`land.path`](#land-path) | Footpath | linear | Ground |
| [`land.fence`](#land-fence) | Fence | linear | Fences and gates |
| [`land.hedge`](#land-hedge) | Hedge | linear | Fences and gates |
| [`land.gate`](#land-gate) | Gate | hosted | Fences and gates |
| [`land.tree`](#land-tree) | Tree | point | Trees and plants |
| [`land.conifer`](#land-conifer) | Pine / conifer | point | Trees and plants |
| [`land.palm`](#land-palm) | Palm tree | point | Trees and plants |
| [`land.shrub`](#land-shrub) | Shrub / bush | point | Trees and plants |
| [`land.potted`](#land-potted) | Potted plant | point | Trees and plants |
| [`land.planter`](#land-planter) | Planter box | point | Trees and plants |
| [`land.bench`](#land-bench) | Garden bench | point | Outdoor |
| [`land.patio`](#land-patio) | Patio table set | point | Outdoor |
| [`land.bbq`](#land-bbq) | BBQ grill | point | Outdoor |
| [`land.lamp_post`](#land-lamp-post) | Garden / street light | point | Outdoor |
| [`land.pergola`](#land-pergola) | Pergola / gazebo | point | Outdoor |
| [`land.fountain`](#land-fountain) | Fountain | point | Outdoor |
| [`land.car`](#land-car) | Car | point | Vehicles |

## Templates

One drop that creates several linked components.

| Id | Name | Category | Footprint |
| --- | --- | --- | --- |
| `land.garden` | Garden with pool 20 x 14 m | Templates | 20 by 14 m |

## Ground

<a id="land-lawn"></a>
### land.lawn

**Lawn / grass.** Polygon: drawn as an outline of three or more plan points.

Needs `points`: three or more plan points in metres.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `style` | Surface | `lush`, `turf`, `dry`, `gravel`, `sand`, `mulch` | `lush` |  |
| `thickness` | Thickness | 0.01 to 0.3 m | `0.06` |  |

Parts, for colouring one at a time: `Surface`. Some options add or remove parts.

<a id="land-paving"></a>
### land.paving

**Paving / driveway.** Polygon: drawn as an outline of three or more plan points.

Needs `points`: three or more plan points in metres.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `style` | Surface | `blocks`, `concrete`, `asphalt`, `tiles`, `gravel` | `blocks` |  |
| `thickness` | Thickness | 0.01 to 0.5 m | `0.08` |  |

Parts, for colouring one at a time: `Surface`. Some options add or remove parts.

<a id="land-bed"></a>
### land.bed

**Garden bed.** Polygon: drawn as an outline of three or more plan points.

Needs `points`: three or more plan points in metres.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `planting` | Planting | `shrubs`, `flowers`, `both`, `none` | `shrubs` |  |
| `spacing` | Plant spacing | 0.2 to 1.5 m | `0.45` |  |
| `height` | Plant height | 0.1 to 1.5 m | `0.35` |  |
| `edging` | Edging | true or false | `true` |  |

Parts, for colouring one at a time: `Soil`, `Edging`, `Plants`. Some options add or remove parts.

<a id="land-pond"></a>
### land.pond

**Pond / water feature.** Polygon: drawn as an outline of three or more plan points.

Needs `points`: three or more plan points in metres.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `depth` | Depth | 0.2 to 3 m | `0.7` |  |
| `freeboard` | Water below rim | 0.02 to 0.4 m | `0.1` |  |
| `coping` | Stone border width | 0 to 1 m | `0.3` |  |

Parts, for colouring one at a time: `Bed`, `Sides`, `Water`, `Stone border`. Some options add or remove parts.

<a id="land-path"></a>
### land.path

**Footpath.** Linear: drawn between two plan points.

Needs `points`: two plan points in metres.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.4 to 6 m | `1.2` |  |
| `thickness` | Thickness | 0.02 to 0.3 m | `0.08` |  |
| `style` | Surface | `blocks`, `concrete`, `asphalt`, `tiles`, `gravel` | `blocks` |  |

Parts, for colouring one at a time: `Path`. Some options add or remove parts.

## Fences and gates

<a id="land-fence"></a>
### land.fence

**Fence.** Linear: drawn between two plan points.

Needs `points`: two plan points in metres.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `style` | Style | `panel`, `picket`, `chainlink`, `railing`, `rail` | `panel` |  |
| `height` | Height | 0.4 to 3.5 m | `1.8` |  |
| `spacing` | Post spacing | 1 to 4 m | `2.4` |  |

Parts, for colouring one at a time: `Posts`, `Boards`, `Rails`. Some options add or remove parts.

<a id="land-hedge"></a>
### land.hedge

**Hedge.** Linear: drawn between two plan points.

Needs `points`: two plan points in metres.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Thickness | 0.3 to 2.5 m | `0.7` |  |
| `height` | Height | 0.4 to 4 m | `1.4` |  |

Parts, for colouring one at a time: `Foliage`. Some options add or remove parts.

<a id="land-gate"></a>
### land.gate

**Gate.** Hosted: sits in a wall and follows it.

Needs `parentId`: the id of the wall that carries it, and `params.offset`, the distance along that wall.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `style` | Type | `double`, `sliding`, `single` | `double` |  |
| `width` | Opening width | 0.8 to 8 m | `3.6` |  |
| `height` | Height | 1.2 to 3.5 m | `2` |  |
| `offset` | Position on wall | 0 to 80 m | `3` |  |

Parts, for colouring one at a time: `Pillars`, `Pillar caps`, `Gate leaves`. Some options add or remove parts.

## Trees and plants

<a id="land-tree"></a>
### land.tree

**Tree.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `height` | Height | 1 to 25 m | `6` |  |
| `canopy` | Canopy width | 0.5 to 20 m | `4.5` |  |
| `trunk` | Trunk diameter | 0.05 to 1.5 m | `0.3` |  |
| `shape` | Shape | `round`, `umbrella`, `oval` | `round` |  |

Parts, for colouring one at a time: `Trunk`, `Leaves`, `Leaves (shaded)`. Some options add or remove parts.

<a id="land-conifer"></a>
### land.conifer

**Pine / conifer.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `height` | Height | 1 to 25 m | `7` |  |
| `canopy` | Width at the base | 0.5 to 12 m | `3.2` |  |
| `trunk` | Trunk diameter | 0.05 to 1 m | `0.25` |  |

Parts, for colouring one at a time: `Trunk`, `Foliage`. Some options add or remove parts.

<a id="land-palm"></a>
### land.palm

**Palm tree.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `height` | Height | 1.5 to 25 m | `7` |  |
| `canopy` | Crown width | 1 to 12 m | `5` |  |
| `trunk` | Trunk diameter | 0.1 to 1 m | `0.32` |  |
| `fronds` | Fronds | 6 to 24 | `12` |  |
| `lean` | Lean | 0 to 2 m | `0.6` |  |

Parts, for colouring one at a time: `Trunk`, `Fronds`, `Coconuts`. Some options add or remove parts.

<a id="land-shrub"></a>
### land.shrub

**Shrub / bush.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `height` | Height | 0.2 to 3 m | `0.9` |  |
| `width` | Width | 0.3 to 3 m | `1.1` |  |
| `flowers` | Flowers | true or false | `false` |  |

Parts, for colouring one at a time: `Leaves`. Some options add or remove parts.

<a id="land-potted"></a>
### land.potted

**Potted plant.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `plant` | Plant | `fiddle`, `snake`, `areca`, `succulent`, `flowers` | `fiddle` |  |
| `height` | Total height | 0.2 to 3 m | `1.2` |  |
| `pot` | Pot diameter | 0.1 to 1 m | `0.35` |  |

Parts, for colouring one at a time: `Pot`, `Soil`, `Leaves`, `Stem`. Some options add or remove parts.

<a id="land-planter"></a>
### land.planter

**Planter box.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Length | 0.4 to 6 m | `1.4` |  |
| `depth` | Width | 0.25 to 1.5 m | `0.45` |  |
| `height` | Height | 0.2 to 1 m | `0.45` |  |
| `shrubs` | Plants | 0 to 12 | `4` |  |

Parts, for colouring one at a time: `Box`, `Soil`, `Plants`. Some options add or remove parts.

## Outdoor

<a id="land-bench"></a>
### land.bench

**Garden bench.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Length | 0.8 to 3 m | `1.5` |  |
| `depth` | Depth | 0.4 to 0.8 m | `0.5` |  |
| `height` | Height | 0.6 to 1.1 m | `0.85` |  |

Parts, for colouring one at a time: `Seat slats`, `Back slats`, `Frame`. Some options add or remove parts.

<a id="land-patio"></a>
### land.patio

**Patio table set.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `table` | Table diameter | 0.6 to 2.4 m | `1.2` |  |
| `chairs` | Chairs | 1 to 8 | `4` |  |
| `umbrella` | Parasol | true or false | `true` |  |

Parts, for colouring one at a time: `Table top`, `Table base`, `Chairs`, `Chair backs`, `Parasol`. Some options add or remove parts.

<a id="land-bbq"></a>
### land.bbq

**BBQ grill.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.5 to 1.5 m | `0.8` |  |
| `depth` | Depth | 0.4 to 0.9 m | `0.5` |  |
| `height` | Height | 0.8 to 1.4 m | `1.1` |  |

Parts, for colouring one at a time: `Legs`, `Body`, `Lid`, `Handle`, `Shelf`. Some options add or remove parts.

<a id="land-lamp-post"></a>
### land.lamp_post

**Garden / street light.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `height` | Height | 0.4 to 12 m | `3.5` |  |
| `style` | Type | `arm`, `lantern`, `bollard` | `arm` |  |
| `arm` | Arm length | 0.2 to 2 m | `0.6` |  |

Parts, for colouring one at a time: `Pole`, `Lamp head`, `Lamp`. Some options add or remove parts.

<a id="land-pergola"></a>
### land.pergola

**Pergola / gazebo.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 1.5 to 12 m | `3.6` |  |
| `depth` | Depth | 1.5 to 10 m | `3` |  |
| `height` | Height | 2 to 4 m | `2.7` |  |
| `slats` | Roof slats | 3 to 30 | `9` |  |
| `roof` | Solid roof | true or false | `false` |  |

Parts, for colouring one at a time: `Posts`, `Beams`, `Slats`. Some options add or remove parts.

<a id="land-fountain"></a>
### land.fountain

**Fountain.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `diameter` | Basin diameter | 0.8 to 6 m | `2.2` |  |
| `height` | Height | 0.6 to 4 m | `1.6` |  |
| `tiers` | Tiers | 1 to 3 | `2` |  |

Parts, for colouring one at a time: `Basin`, `Water`, `Tiers`, `Jet`. Some options add or remove parts.

## Vehicles

<a id="land-car"></a>
### land.car

**Car.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `body` | Body | `sedan`, `suv`, `hatch`, `pickup` | `sedan` |  |
| `width` | Width | 1.5 to 2.3 m | `1.85` |  |
| `color` | Paint | colour | `#b8322a` |  |

Parts, for colouring one at a time: `Body`, `Interior`, `Cabin glass`, `Wheels`, `Headlights`, `Tail lights`, `Bumpers`. Some options add or remove parts.
