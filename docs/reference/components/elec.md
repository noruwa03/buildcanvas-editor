# Electrical (`elec`)

20 components, 0 templates. [All packs](./README.md)

| Type | Name | Kind | Category |
| --- | --- | --- | --- |
| [`elec.light_flush`](#elec-light-flush) | Ceiling light | point | Lighting |
| [`elec.downlights`](#elec-downlights) | Downlights (spots) | point | Lighting |
| [`elec.pendant`](#elec-pendant) | Pendant light | point | Lighting |
| [`elec.chandelier`](#elec-chandelier) | Chandelier | point | Lighting |
| [`elec.light_wall`](#elec-light-wall) | Wall light | hosted | Lighting |
| [`elec.lamp_floor`](#elec-lamp-floor) | Floor lamp | point | Lighting |
| [`elec.lamp_table`](#elec-lamp-table) | Table lamp | point | Lighting |
| [`elec.fan`](#elec-fan) | Ceiling fan | point | Fans and air |
| [`elec.ac_outdoor`](#elec-ac-outdoor) | AC outdoor unit | point | Fans and air |
| [`elec.ac_split`](#elec-ac-split) | Split AC (indoor unit) | hosted | Fans and air |
| [`elec.tv`](#elec-tv) | TV on a unit | point | TV and media |
| [`elec.tv_wall`](#elec-tv-wall) | TV (wall mounted) | hosted | TV and media |
| [`elec.socket`](#elec-socket) | Socket outlet | hosted | Power and wiring |
| [`elec.switch`](#elec-switch) | Light switch | hosted | Power and wiring |
| [`elec.db`](#elec-db) | Distribution board | hosted | Power and wiring |
| [`elec.cctv`](#elec-cctv) | CCTV camera | hosted | Power and wiring |
| [`elec.conduit`](#elec-conduit) | Cable / conduit run | linear | Power and wiring |
| [`elec.generator`](#elec-generator) | Generator set | point | Backup and solar |
| [`elec.solar`](#elec-solar) | Solar panel array | point | Backup and solar |
| [`elec.pole`](#elec-pole) | Utility pole | point | Backup and solar |

## Lighting

<a id="elec-light-flush"></a>
### elec.light_flush

**Ceiling light.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `shape` | Shape | `round`, `square` | `round` |  |
| `size` | Size | 0.1 to 1.5 m | `0.4` |  |

Parts, for colouring one at a time: `Housing`, `Diffuser`. Some options add or remove parts.

<a id="elec-downlights"></a>
### elec.downlights

**Downlights (spots).** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `cols` | Columns | 1 to 12 | `3` |  |
| `rows` | Rows | 1 to 12 | `2` |  |
| `spacing` | Spacing | 0.3 to 4 m | `1.2` |  |
| `size` | Lamp diameter | 0.05 to 0.3 m | `0.1` |  |

Parts, for colouring one at a time: `Trims`, `Lamps`. Some options add or remove parts.

<a id="elec-pendant"></a>
### elec.pendant

**Pendant light.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `drop` | Hanging length | 0.2 to 2.5 m | `0.9` |  |
| `size` | Shade diameter | 0.15 to 1.2 m | `0.4` |  |
| `shade` | Shade | `dome`, `cone`, `globe` | `dome` |  |

Parts, for colouring one at a time: `Canopy`, `Cord`, `Shade`, `Bulb`. Some options add or remove parts.

<a id="elec-chandelier"></a>
### elec.chandelier

**Chandelier.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `diameter` | Diameter | 0.3 to 2.5 m | `0.9` |  |
| `arms` | Arms | 3 to 12 | `6` |  |
| `drop` | Hanging length | 0.2 to 2 m | `0.7` |  |

Parts, for colouring one at a time: `Chain`, `Frame`, `Candles`, `Lamps`. Some options add or remove parts.

<a id="elec-light-wall"></a>
### elec.light_wall

**Wall light.** Hosted: sits in a wall and follows it.

Needs `parentId`: the id of the wall that carries it, and `params.offset`, the distance along that wall.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `mount` | Height above floor | 0.3 to 3 m | `1.9` |  |
| `offset` | Position on wall | 0 to 50 m | `1` |  |
| `side` | Wall face | `front`, `back` | `front` |  |

Parts, for colouring one at a time: `Back plate`, `Shade`, `Arm`. Some options add or remove parts.

<a id="elec-lamp-floor"></a>
### elec.lamp_floor

**Floor lamp.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `height` | Height | 0.8 to 2.4 m | `1.6` |  |
| `shade` | Shade diameter | 0.2 to 0.8 m | `0.4` |  |

Parts, for colouring one at a time: `Base`, `Pole`, `Shade`. Some options add or remove parts.

<a id="elec-lamp-table"></a>
### elec.lamp_table

**Table lamp.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `height` | Height | 0.2 to 0.9 m | `0.5` |  |
| `shade` | Shade diameter | 0.12 to 0.6 m | `0.3` |  |

Parts, for colouring one at a time: `Base`, `Shade`. Some options add or remove parts.

## Fans and air

<a id="elec-fan"></a>
### elec.fan

**Ceiling fan.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `span` | Blade span | 0.6 to 1.8 m | `1.2` |  |
| `blades` | Blades | 3 to 6 | `4` |  |
| `rod` | Down rod | 0.05 to 0.9 m | `0.25` |  |
| `light` | Light kit | true or false | `true` |  |

Parts, for colouring one at a time: `Mount`, `Motor`, `Blades`, `Light`. Some options add or remove parts.

<a id="elec-ac-outdoor"></a>
### elec.ac_outdoor

**AC outdoor unit.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.5 to 1.4 m | `0.85` |  |
| `depth` | Depth | 0.25 to 0.8 m | `0.35` |  |
| `height` | Height | 0.4 to 1.2 m | `0.6` |  |

Parts, for colouring one at a time: `Casing`, `Feet`, `Fan grille`. Some options add or remove parts.

<a id="elec-ac-split"></a>
### elec.ac_split

**Split AC (indoor unit).** Hosted: sits in a wall and follows it.

Needs `parentId`: the id of the wall that carries it, and `params.offset`, the distance along that wall.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Width | 0.6 to 1.4 m | `0.9` |  |
| `mount` | Height above floor | 1.6 to 2.6 m | `2` |  |
| `offset` | Position on wall | 0 to 50 m | `1` |  |
| `side` | Wall face | `front`, `back` | `front` |  |

Parts, for colouring one at a time: `Body`, `Louvre`, `Display`. Some options add or remove parts.

## TV and media

<a id="elec-tv"></a>
### elec.tv

**TV on a unit.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `size` | Screen size | 20 to 100 in | `55` | Measured corner to corner. |
| `base` | Stand | `unit`, `stand` | `unit` |  |

Parts, for colouring one at a time: `Screen`, `Body`, `Stand`, `Cabinet`, `Handles`. Some options add or remove parts.

<a id="elec-tv-wall"></a>
### elec.tv_wall

**TV (wall mounted).** Hosted: sits in a wall and follows it.

Needs `parentId`: the id of the wall that carries it, and `params.offset`, the distance along that wall.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `size` | Screen size | 20 to 100 in | `55` |  |
| `mount` | Bottom edge height | 0.3 to 2 m | `0.9` |  |
| `offset` | Position on wall | 0 to 50 m | `1` |  |
| `side` | Wall face | `front`, `back` | `front` |  |

Parts, for colouring one at a time: `Screen`, `Body`, `Bracket`. Some options add or remove parts.

## Power and wiring

<a id="elec-socket"></a>
### elec.socket

**Socket outlet.** Hosted: sits in a wall and follows it.

Needs `parentId`: the id of the wall that carries it, and `params.offset`, the distance along that wall.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `gang` | Gangs | 1 to 3 | `1` |  |
| `mount` | Height above floor | 0.1 to 1.6 m | `0.35` |  |
| `offset` | Position on wall | 0 to 50 m | `1` |  |
| `side` | Wall face | `front`, `back` | `front` |  |

Parts, for colouring one at a time: `Plate`, `Sockets`. Some options add or remove parts.

<a id="elec-switch"></a>
### elec.switch

**Light switch.** Hosted: sits in a wall and follows it.

Needs `parentId`: the id of the wall that carries it, and `params.offset`, the distance along that wall.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `gang` | Gangs | 1 to 4 | `1` |  |
| `mount` | Height above floor | 0.6 to 1.6 m | `1.2` |  |
| `offset` | Position on wall | 0 to 50 m | `1` |  |
| `side` | Wall face | `front`, `back` | `front` |  |

Parts, for colouring one at a time: `Plate`, `Rockers`. Some options add or remove parts.

<a id="elec-db"></a>
### elec.db

**Distribution board.** Hosted: sits in a wall and follows it.

Needs `parentId`: the id of the wall that carries it, and `params.offset`, the distance along that wall.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `ways` | Ways (breakers) | 4 to 48 | `12` |  |
| `mount` | Bottom edge height | 0.8 to 2 m | `1.5` |  |
| `offset` | Position on wall | 0 to 50 m | `1` |  |
| `side` | Wall face | `front`, `back` | `front` |  |

Parts, for colouring one at a time: `Enclosure`, `Breakers`, `Main switch`. Some options add or remove parts.

<a id="elec-cctv"></a>
### elec.cctv

**CCTV camera.** Hosted: sits in a wall and follows it.

Needs `parentId`: the id of the wall that carries it, and `params.offset`, the distance along that wall.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `mount` | Height above floor | 1.8 to 5 m | `2.6` |  |
| `offset` | Position on wall | 0 to 50 m | `1` |  |
| `side` | Wall face | `front`, `back` | `front` |  |

Parts, for colouring one at a time: `Bracket`, `Body`, `Lens`. Some options add or remove parts.

<a id="elec-conduit"></a>
### elec.conduit

**Cable / conduit run.** Linear: drawn between two plan points.

Needs `points`: two plan points in metres.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `diameter` | Diameter | 10 to 150 mm | `25` |  |

Parts, for colouring one at a time: `Conduit`. Some options add or remove parts.

## Backup and solar

<a id="elec-generator"></a>
### elec.generator

**Generator set.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `width` | Length | 0.8 to 6 m | `1.9` |  |
| `depth` | Width | 0.5 to 2.5 m | `0.8` |  |
| `height` | Height | 0.6 to 2.4 m | `1.15` |  |
| `rating` | Rating | 2 to 2000 kVA | `20` |  |

Parts, for colouring one at a time: `Base frame`, `Canopy`, `Doors`, `Exhaust`. Some options add or remove parts.

<a id="elec-solar"></a>
### elec.solar

**Solar panel array.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `cols` | Panels across | 1 to 20 | `3` |  |
| `rows` | Rows | 1 to 10 | `2` |  |
| `tilt` | Tilt | 0 to 60 ° | `15` | Panels lean to face the front (the bottom of the plan). |
| `panelW` | Panel width | 0.6 to 1.5 m | `1.05` |  |
| `panelL` | Panel length | 0.8 to 2.4 m | `1.75` |  |

Parts, for colouring one at a time: `Cells`, `Frames`, `Mounts`. Some options add or remove parts.

<a id="elec-pole"></a>
### elec.pole

**Utility pole.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `height` | Height | 4 to 20 m | `9` |  |
| `arms` | Cross-arms | 0 to 3 | `1` |  |

Parts, for colouring one at a time: `Pole`, `Cross-arms`, `Insulators`. Some options add or remove parts.
