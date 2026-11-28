# Architecture (`arch`)

25 components, 4 templates. [All packs](./README.md)

| Type | Name | Kind | Category |
| --- | --- | --- | --- |
| [`arch.wall`](#arch-wall) | Wall | linear | Walls and openings |
| [`arch.door`](#arch-door) | Door | hosted | Walls and openings |
| [`arch.window`](#arch-window) | Window | hosted | Walls and openings |
| [`arch.slab`](#arch-slab) | Floor slab | polygon | Walls and openings |
| [`arch.stairs`](#arch-stairs) | Stairs | point | Walls and openings |
| [`arch.roof_gable`](#arch-roof-gable) | Gable roof | point | Roofs |
| [`arch.roof_hip`](#arch-roof-hip) | Hip roof | point | Roofs |
| [`arch.roof_pyramid`](#arch-roof-pyramid) | Pyramid roof | point | Roofs |
| [`arch.roof_shed`](#arch-roof-shed) | Shed roof | point | Roofs |
| [`arch.roof_flat`](#arch-roof-flat) | Flat roof | point | Roofs |
| [`arch.roof_gambrel`](#arch-roof-gambrel) | Gambrel (barn) roof | point | Roofs |
| [`arch.roof_mansard`](#arch-roof-mansard) | Mansard roof | point | Roofs |
| [`arch.roof_barrel`](#arch-roof-barrel) | Barrel (curved) roof | point | Roofs |
| [`arch.roof_dome`](#arch-roof-dome) | Dome roof | point | Roofs |
| [`arch.ceiling_flat`](#arch-ceiling-flat) | Flat ceiling | point | Ceilings |
| [`arch.ceiling_tray`](#arch-ceiling-tray) | Tray (POP) ceiling | point | Ceilings |
| [`arch.ceiling_coffered`](#arch-ceiling-coffered) | Coffered ceiling | point | Ceilings |
| [`arch.ceiling_grid`](#arch-ceiling-grid) | Suspended tile ceiling | point | Ceilings |
| [`arch.ceiling_beams`](#arch-ceiling-beams) | Exposed beam ceiling | point | Ceilings |
| [`arch.ceiling_vault`](#arch-ceiling-vault) | Vaulted (arched) ceiling | point | Ceilings |
| [`arch.ceiling_pitched`](#arch-ceiling-pitched) | Pitched (cathedral) ceiling | point | Ceilings |
| [`arch.bed`](#arch-bed) | Bed | point | Furniture |
| [`arch.table`](#arch-table) | Table | point | Furniture |
| [`arch.chair`](#arch-chair) | Chair | point | Furniture |
| [`arch.sofa`](#arch-sofa) | Sofa | point | Furniture |

## Templates

One drop that creates several linked components.

| Id | Name | Category | Footprint |
| --- | --- | --- | --- |
| `arch.room` | Room 4 x 3 m | Templates | 4 by 3 m |
| `arch.studio` | Studio 6 x 4 m | Templates | 6 by 4 m |
| `arch.house1` | House with roof 10 x 7 m | Templates | 10.4 by 7.4 m |
| `arch.house2` | Two-storey house 10 x 7 m | Templates | 10.4 by 7.4 m |

## Walls and openings

<a id="arch-wall"></a>
### arch.wall

**Wall.** Linear: drawn between two plan points.

Needs `points`: two plan points in metres.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `thickness` | Thickness | 0.05 to 0.6 m | `0.2` |  |
| `height` | Height | 0.5 to 8 m | `2.8` |  |

Parts, for colouring one at a time: `Wall`. Some options add or remove parts.

<a id="arch-door"></a>
### arch.door

**Door.** Hosted: sits in a wall and follows it.

Needs `parentId`: the id of the wall that carries it, and `params.offset`, the distance along that wall.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.5 to 2.4 m | `0.9` |  |
| `height` | Height | 1.8 to 2.8 m | `2.1` |  |
| `offset` | Position on wall | 0 to 50 m | `1` |  |
| `flip` | Swing to other side | true or false | `false` |  |
| `hingeRight` | Hinge on right | true or false | `false` |  |

Parts, for colouring one at a time: `Frame`, `Leaf`. Some options add or remove parts.

<a id="arch-window"></a>
### arch.window

**Window.** Hosted: sits in a wall and follows it.

Needs `parentId`: the id of the wall that carries it, and `params.offset`, the distance along that wall.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.4 to 4 m | `1.2` |  |
| `height` | Height | 0.4 to 2.4 m | `1.2` |  |
| `sill` | Sill height | 0 to 2 m | `0.9` |  |
| `offset` | Position on wall | 0 to 50 m | `1` |  |

Parts, for colouring one at a time: `Frame`, `Glass`. Some options add or remove parts.

<a id="arch-slab"></a>
### arch.slab

**Floor slab.** Polygon: drawn as an outline of three or more plan points.

Needs `points`: three or more plan points in metres.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `thickness` | Thickness | 0.05 to 0.6 m | `0.2` |  |

Parts, for colouring one at a time: `Slab`. Some options add or remove parts.

<a id="arch-stairs"></a>
### arch.stairs

**Stairs.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.6 to 3 m | `1` |  |
| `steps` | Steps | 2 to 30 | `12` |  |
| `rise` | Rise per step | 0.1 to 0.25 m | `0.18` |  |
| `run` | Run per step | 0.2 to 0.4 m | `0.27` |  |

Parts, for colouring one at a time: `Steps`. Some options add or remove parts.

## Roofs

<a id="arch-roof-gable"></a>
### arch.roof_gable

**Gable roof.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Length | 1 to 60 m | `8` | Along the ridge. Measured on the outside of the walls. |
| `depth` | Span | 1 to 40 m | `6` | Across the ridge, from one eave wall to the other. |
| `pitch` | Pitch | 5 to 70 ° | `30` |  |
| `overhang` | Overhang | 0 to 1.5 m | `0.4` |  |
| `thickness` | Thickness | 0.02 to 0.4 m | `0.12` |  |
| `gableFill` | Close the gable ends | true or false | `true` | Fills the triangle between the walls and the roof. |

Parts, for colouring one at a time: `Roof sheets`, `Ridge cap`, `Gable ends`. Some options add or remove parts.

<a id="arch-roof-hip"></a>
### arch.roof_hip

**Hip roof.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Length | 1 to 60 m | `8` | Along the ridge. Measured on the outside of the walls. |
| `depth` | Span | 1 to 40 m | `6` | Across the ridge, from one eave wall to the other. |
| `pitch` | Pitch | 5 to 70 ° | `30` |  |
| `overhang` | Overhang | 0 to 1.5 m | `0.4` |  |
| `thickness` | Thickness | 0.02 to 0.4 m | `0.12` |  |

Parts, for colouring one at a time: `Roof sheets`, `Ridge and hips`. Some options add or remove parts.

<a id="arch-roof-pyramid"></a>
### arch.roof_pyramid

**Pyramid roof.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Length | 1 to 60 m | `6` | Along the ridge. Measured on the outside of the walls. |
| `depth` | Span | 1 to 40 m | `6` | Across the ridge, from one eave wall to the other. |
| `pitch` | Pitch | 5 to 70 ° | `30` |  |
| `overhang` | Overhang | 0 to 1.5 m | `0.4` |  |
| `thickness` | Thickness | 0.02 to 0.4 m | `0.12` |  |

Parts, for colouring one at a time: `Roof sheets`, `Hips`. Some options add or remove parts.

<a id="arch-roof-shed"></a>
### arch.roof_shed

**Shed roof.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Length | 1 to 60 m | `8` | Along the ridge. Measured on the outside of the walls. |
| `depth` | Span | 1 to 40 m | `6` | Across the ridge, from one eave wall to the other. |
| `pitch` | Pitch | 5 to 70 ° | `15` |  |
| `overhang` | Overhang | 0 to 1.5 m | `0.4` |  |
| `thickness` | Thickness | 0.02 to 0.4 m | `0.12` |  |
| `gableFill` | Close the gable ends | true or false | `true` | Fills the triangle between the walls and the roof. |

Parts, for colouring one at a time: `Roof sheet`, `Side walls`. Some options add or remove parts.

<a id="arch-roof-flat"></a>
### arch.roof_flat

**Flat roof.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Length | 1 to 60 m | `8` | Along the ridge. Measured on the outside of the walls. |
| `depth` | Span | 1 to 40 m | `6` | Across the ridge, from one eave wall to the other. |
| `overhang` | Overhang | 0 to 1.5 m | `0.1` |  |
| `thickness` | Thickness | 0.02 to 0.4 m | `0.15` |  |
| `parapet` | Parapet height | 0 to 1.5 m | `0.45` | Zero for a plain slab edge. |

Parts, for colouring one at a time: `Roof slab`, `Parapet`. Some options add or remove parts.

<a id="arch-roof-gambrel"></a>
### arch.roof_gambrel

**Gambrel (barn) roof.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Length | 1 to 60 m | `8` | Along the ridge. Measured on the outside of the walls. |
| `depth` | Span | 1 to 40 m | `6` | Across the ridge, from one eave wall to the other. |
| `pitch` | Pitch | 5 to 70 ° | `25` |  |
| `overhang` | Overhang | 0 to 1.5 m | `0.3` |  |
| `thickness` | Thickness | 0.02 to 0.4 m | `0.12` |  |
| `steep` | Lower slope | 40 to 80 ° | `62` |  |
| `lowerShare` | Lower slope share | 0.1 to 0.7 | `0.32` | How much of each half of the span the steep part takes. |
| `gableFill` | Close the gable ends | true or false | `true` | Fills the triangle between the walls and the roof. |

Parts, for colouring one at a time: `Roof sheets`, `Ridge cap`, `Gable ends`. Some options add or remove parts.

<a id="arch-roof-mansard"></a>
### arch.roof_mansard

**Mansard roof.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Length | 1 to 60 m | `8` | Along the ridge. Measured on the outside of the walls. |
| `depth` | Span | 1 to 40 m | `6` | Across the ridge, from one eave wall to the other. |
| `pitch` | Pitch | 5 to 70 ° | `12` |  |
| `overhang` | Overhang | 0 to 1.5 m | `0.25` |  |
| `thickness` | Thickness | 0.02 to 0.4 m | `0.12` |  |
| `steep` | Lower slope | 50 to 85 ° | `72` |  |
| `run` | Lower slope width | 0.3 to 3 m | `0.9` | How far the steep part reaches in from the wall. |

Parts, for colouring one at a time: `Steep sides`, `Top sheets`, `Ridge and hips`. Some options add or remove parts.

<a id="arch-roof-barrel"></a>
### arch.roof_barrel

**Barrel (curved) roof.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Length | 1 to 60 m | `8` | Along the ridge. Measured on the outside of the walls. |
| `depth` | Span | 1 to 40 m | `6` | Across the ridge, from one eave wall to the other. |
| `overhang` | Overhang | 0 to 1.5 m | `0.25` |  |
| `thickness` | Thickness | 0.02 to 0.4 m | `0.12` |  |
| `rise` | Rise | 0.2 to 12 m | `1.6` | Height of the arch above the eaves. |
| `gableFill` | Close the gable ends | true or false | `true` | Fills the triangle between the walls and the roof. |

Parts, for colouring one at a time: `Roof sheets`, `Gable ends`. Some options add or remove parts.

<a id="arch-roof-dome"></a>
### arch.roof_dome

**Dome roof.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Length | 1 to 60 m | `6` | Along the ridge. Measured on the outside of the walls. |
| `depth` | Span | 1 to 40 m | `6` | Across the ridge, from one eave wall to the other. |
| `overhang` | Overhang | 0 to 1.5 m | `0.1` |  |
| `thickness` | Thickness | 0.02 to 0.4 m | `0.15` |  |
| `rise` | Height | 0.3 to 12 m | `2.4` |  |

Parts, for colouring one at a time: `Shell`. Some options add or remove parts.

## Ceilings

<a id="arch-ceiling-flat"></a>
### arch.ceiling_flat

**Flat ceiling.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.5 to 40 m | `4` |  |
| `depth` | Depth | 0.5 to 40 m | `3` |  |
| `cornice` | Cornice (edge moulding) | true or false | `true` |  |

Parts, for colouring one at a time: `Board`, `Cornice`. Some options add or remove parts.

<a id="arch-ceiling-tray"></a>
### arch.ceiling_tray

**Tray (POP) ceiling.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.5 to 40 m | `4` |  |
| `depth` | Depth | 0.5 to 40 m | `3` |  |
| `border` | Border width | 0.2 to 1.5 m | `0.5` |  |
| `step` | Step up | 0.05 to 0.6 m | `0.18` | How far the centre panel is raised. |
| `cove` | Cove light | true or false | `true` | A glowing strip around the recess. |

Parts, for colouring one at a time: `Border`, `Risers`, `Centre panel`, `Cove light`. Some options add or remove parts.

<a id="arch-ceiling-coffered"></a>
### arch.ceiling_coffered

**Coffered ceiling.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.5 to 40 m | `4` |  |
| `depth` | Depth | 0.5 to 40 m | `3` |  |
| `cell` | Panel size | 0.4 to 3 m | `1` |  |
| `beam` | Beam width | 0.04 to 0.4 m | `0.12` |  |
| `drop` | Beam depth | 0.04 to 0.5 m | `0.15` |  |

Parts, for colouring one at a time: `Panels`, `Beams`. Some options add or remove parts.

<a id="arch-ceiling-grid"></a>
### arch.ceiling_grid

**Suspended tile ceiling.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.5 to 40 m | `4` |  |
| `depth` | Depth | 0.5 to 40 m | `3` |  |
| `tile` | Tile size | 0.3 to 1.2 m | `0.6` |  |

Parts, for colouring one at a time: `Tiles`, `Grid`. Some options add or remove parts.

<a id="arch-ceiling-beams"></a>
### arch.ceiling_beams

**Exposed beam ceiling.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.5 to 40 m | `4` |  |
| `depth` | Depth | 0.5 to 40 m | `3` |  |
| `spacing` | Beam spacing | 0.3 to 3 m | `0.9` |  |
| `beamW` | Beam width | 0.05 to 0.4 m | `0.12` |  |
| `beamH` | Beam depth | 0.08 to 0.6 m | `0.2` |  |

Parts, for colouring one at a time: `Board`, `Beams`. Some options add or remove parts.

<a id="arch-ceiling-vault"></a>
### arch.ceiling_vault

**Vaulted (arched) ceiling.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.5 to 40 m | `4` |  |
| `depth` | Depth | 0.5 to 40 m | `3` |  |
| `rise` | Rise | 0.1 to 4 m | `0.8` | Height of the arch above the ceiling line. |

Parts, for colouring one at a time: `Vault`. Some options add or remove parts.

<a id="arch-ceiling-pitched"></a>
### arch.ceiling_pitched

**Pitched (cathedral) ceiling.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.5 to 40 m | `4` |  |
| `depth` | Depth | 0.5 to 40 m | `3` |  |
| `rise` | Rise | 0.1 to 5 m | `1.2` | Height of the ridge above the ceiling line. |
| `beams` | Tie beams | true or false | `true` |  |

Parts, for colouring one at a time: `Slopes`, `Tie beams`. Some options add or remove parts.

## Furniture

<a id="arch-bed"></a>
### arch.bed

**Bed.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.2 to 4 m | `1.6` |  |
| `depth` | Depth | 0.2 to 4 m | `2` |  |
| `height` | Height | 0.2 to 2.5 m | `0.5` |  |

Parts, for colouring one at a time: `Frame`, `Mattress`, `Pillows`. Some options add or remove parts.

<a id="arch-table"></a>
### arch.table

**Table.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.2 to 4 m | `1.4` |  |
| `depth` | Depth | 0.2 to 4 m | `0.8` |  |
| `height` | Height | 0.2 to 2.5 m | `0.75` |  |

Parts, for colouring one at a time: `Top`, `Legs`. Some options add or remove parts.

<a id="arch-chair"></a>
### arch.chair

**Chair.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.2 to 4 m | `0.45` |  |
| `depth` | Depth | 0.2 to 4 m | `0.45` |  |
| `height` | Height | 0.2 to 2.5 m | `0.9` |  |

Parts, for colouring one at a time: `Seat`, `Back`, `Legs`. Some options add or remove parts.

<a id="arch-sofa"></a>
### arch.sofa

**Sofa.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.2 to 4 m | `2` |  |
| `depth` | Depth | 0.2 to 4 m | `0.9` |  |
| `height` | Height | 0.2 to 2.5 m | `0.85` |  |

Parts, for colouring one at a time: `Base`, `Back`, `Arms`. Some options add or remove parts.
