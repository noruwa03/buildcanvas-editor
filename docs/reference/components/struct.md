# Structural (`struct`)

4 components, 2 templates. [All packs](./README.md)

| Type | Name | Kind | Category |
| --- | --- | --- | --- |
| [`struct.column`](#struct-column) | Column | point | Frame |
| [`struct.beam`](#struct-beam) | Beam | linear | Frame |
| [`struct.footing`](#struct-footing) | Pad footing | point | Foundations |
| [`struct.truss`](#struct-truss) | Roof truss | linear | Roof |

## Templates

One drop that creates several linked components.

| Id | Name | Category | Footprint |
| --- | --- | --- | --- |
| `struct.bay` | Frame bay 6 x 4 m | Templates | 6 by 4 m |
| `struct.shed` | Shed with trusses | Templates | 6 by 4 m |

## Frame

<a id="struct-column"></a>
### struct.column

**Column.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `section` | Section | `h-steel`, `rect`, `round` | `h-steel` |  |
| `width` | Width (round: diameter) | 100 to 1000 mm | `250` |  |
| `depth` | Depth | 100 to 1000 mm | `250` |  |
| `height` | Height | 0.5 to 12 m | `3` |  |

Parts, for colouring one at a time: `Shaft`, `Base plate`, `Anchor bolts`. Some options add or remove parts.

<a id="struct-beam"></a>
### struct.beam

**Beam.** Linear: drawn between two plan points.

Needs `points`: two plan points in metres.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `section` | Section | `i-steel`, `rect` | `i-steel` |  |
| `depth` | Depth | 100 to 1200 mm | `300` |  |
| `width` | Width | 60 to 600 mm | `150` |  |
| `trim` | Trim at each end | 0 to 1 m | `0.125` |  |

Parts, for colouring one at a time: `Beam`, `End plates`. Some options add or remove parts.

## Foundations

<a id="struct-footing"></a>
### struct.footing

**Pad footing.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.4 to 6 m | `1.2` |  |
| `depth` | Depth | 0.4 to 6 m | `1.2` |  |
| `thickness` | Thickness | 0.2 to 2 m | `0.45` |  |

Parts, for colouring one at a time: `Concrete pad`, `Reinforcement mat`. Some options add or remove parts.

## Roof

<a id="struct-truss"></a>
### struct.truss

**Roof truss.** Linear: drawn between two plan points.

Needs `points`: two plan points in metres.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `rise` | Rise at centre | 0.3 to 4 m | `1.2` |  |
| `panels` | Panels (even) | 2 to 16 | `8` |  |
| `chord` | Chord section | 40 to 200 mm | `80` |  |
| `web` | Web section | 30 to 150 mm | `50` |  |

Parts, for colouring one at a time: `Top chord`, `Bottom chord`, `Verticals`, `Diagonals`, `Gusset plates`. Some options add or remove parts.
