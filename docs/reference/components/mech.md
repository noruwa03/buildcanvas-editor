# Mechanical (`mech`)

8 components, 2 templates. [All packs](./README.md)

| Type | Name | Kind | Category |
| --- | --- | --- | --- |
| [`mech.base`](#mech-base) | Base plate | polygon | Structure |
| [`mech.motor`](#mech-motor) | Electric motor | point | Drives |
| [`mech.pump`](#mech-pump) | Centrifugal pump | point | Drives |
| [`mech.valve`](#mech-valve) | Gate valve | point | Piping |
| [`mech.pipe`](#mech-pipe) | Pipe run | linear | Piping |
| [`mech.shaft`](#mech-shaft) | Shaft | linear | Rotating parts |
| [`mech.bearing`](#mech-bearing) | Pillow block bearing | point | Rotating parts |
| [`mech.gear`](#mech-gear) | Spur gear | point | Rotating parts |

## Templates

One drop that creates several linked components.

| Id | Name | Category | Footprint |
| --- | --- | --- | --- |
| `mech.pumpset` | Pump set with piping | Templates | 2.2 by 1.2 m |
| `mech.gearpair` | Gear pair on plate | Templates | 0.8 by 0.5 m |

## Structure

<a id="mech-base"></a>
### mech.base

**Base plate.** Polygon: drawn as an outline of three or more plan points.

Needs `points`: three or more plan points in metres.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `thickness` | Thickness | 6 to 120 mm | `30` |  |

Parts, for colouring one at a time: `Plate`. Some options add or remove parts.

## Drives

<a id="mech-motor"></a>
### mech.motor

**Electric motor.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `diameter` | Frame diameter | 100 to 500 mm | `220` |  |
| `length` | Length | 200 to 900 mm | `420` |  |
| `axis` | Shaft height | 100 to 400 mm | `180` |  |

Parts, for colouring one at a time: `Housing`, `Cooling fins`, `Drive-end bell`, `Fan cover`, `Shaft`, `Feet`, `Terminal box`. Some options add or remove parts.

<a id="mech-pump"></a>
### mech.pump

**Centrifugal pump.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `casing` | Casing diameter | 160 to 600 mm | `300` |  |
| `suction` | Suction pipe OD | 50 to 250 mm | `100` |  |
| `discharge` | Discharge pipe OD | 40 to 200 mm | `80` |  |
| `axis` | Shaft height | 100 to 400 mm | `180` |  |

Parts, for colouring one at a time: `Shaft`, `Coupling`, `Bearing housing`, `Pedestal`, `Impeller`, `Casing`, `Suction nozzle`, `Discharge nozzle`. Some options add or remove parts.

## Piping

<a id="mech-valve"></a>
### mech.valve

**Gate valve.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `diameter` | Pipe OD | 40 to 300 mm | `100` |  |

Parts, for colouring one at a time: `Body`, `Inlet flange`, `Outlet flange`, `Bonnet`, `Stem`, `Handwheel`. Some options add or remove parts.

<a id="mech-pipe"></a>
### mech.pipe

**Pipe run.** Linear: drawn between two plan points.

Needs `points`: two plan points in metres.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `diameter` | Outside diameter | 20 to 400 mm | `100` |  |
| `wall` | Wall thickness | 1 to 20 mm | `4` |  |
| `flanged` | Flanged ends | true or false | `true` |  |

Parts, for colouring one at a time: `Pipe`, `Flange A`, `Flange B`. Some options add or remove parts.

## Rotating parts

<a id="mech-shaft"></a>
### mech.shaft

**Shaft.** Linear: drawn between two plan points.

Needs `points`: two plan points in metres.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `diameter` | Diameter | 8 to 200 mm | `40` |  |

Parts, for colouring one at a time: `Shaft`, `Key`. Some options add or remove parts.

<a id="mech-bearing"></a>
### mech.bearing

**Pillow block bearing.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `bore` | Bore (shaft diameter) | 12 to 120 mm | `40` |  |

Parts, for colouring one at a time: `Housing`, `Outer ring`, `Balls`, `Inner ring`. Some options add or remove parts.

<a id="mech-gear"></a>
### mech.gear

**Spur gear.** Point: dropped or clicked onto the plan, has a position and a rotation.

| Key | Label | Values | Default | Note |
| --- | --- | --- | --- | --- |
| `module` | Module | 1 to 20 mm | `8` |  |
| `teeth` | Teeth | 8 to 120 | `24` |  |
| `thickness` | Face width | 5 to 200 mm | `40` |  |
| `bore` | Bore | 5 to 120 mm | `40` |  |

Parts, for colouring one at a time: `Gear body`, `Hub`. Some options add or remove parts.
