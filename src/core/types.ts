import type { BufferGeometry } from 'three';
import type { Paint } from './paint';
import type { Level } from './levels';

export type Vec2 = [number, number];
export type ParamValue = number | string | boolean;
export type Params = Record<string, ParamValue>;

/** Look of a whole component, or of one named part of it. Every field is optional. */
export interface PartStyle {
  /** A colour or a gradient. */
  fill?: Paint;
  /** 0 (invisible) to 1 (solid). */
  opacity?: number;
  /** 0 (mirror) to 1 (matte). */
  roughness?: number;
  /** 0 (plastic) to 1 (bare metal). */
  metalness?: number;
}
export interface Style extends PartStyle {
  /** Overrides for single parts, keyed by part name. These win over the component-wide look. */
  parts?: Record<string, PartStyle>;
}

/** Scene-wide settings, saved with the scene. */
export interface SceneSettings {
  /** 3D background. Unset follows the theme. */
  background?: Paint;
  /** Ground plane colour. Unset follows the theme. */
  ground?: string;
  /** Draw wells this many times wider than true scale below the first 100 m. Default 30. */
  wellScale?: number;
}

/** One component in the scene. The scene is a flat list of these (see SceneDoc). */
export interface Entity {
  id: string;
  type: string; // "<pack>.<component>", e.g. "arch.wall"
  name?: string;
  /** Plan position in metres (point components). */
  x: number;
  y: number;
  /**
   * Elevation in metres above the floor of the entity's level. Meaning is per component (base, top or
   * centreline). With a single level the floor is the ground.
   */
  z: number;
  /** The level (storey) the component stands on. Unset means the bottom level. Hosted components follow their wall. */
  level?: string;
  /** Degrees, clockwise as seen in the plan. */
  rotation: number;
  params: Params;
  /** Linear components: 2 points. Polygon components: 3 or more. */
  points?: Vec2[];
  /** Hosted components (doors, windows) point at the wall that carries them. */
  parentId?: string;
  hidden?: boolean;
  locked?: boolean;
  /** Custom colours, gradients and finish. Unset means the component's own look. */
  style?: Style;
}

/** The product contract: what an embedder stores, loads and exports. */
export interface SceneDoc {
  schema: 'buildcanvas.scene';
  version: 1;
  unit: 'm';
  entities: Entity[];
  /** Storeys, bottom first. Unset means one level, the ground floor. */
  levels?: Level[];
  settings?: SceneSettings;
  meta?: Record<string, unknown>;
}

export type Kind = 'point' | 'linear' | 'polygon' | 'hosted';

export interface ParamDef {
  key: string;
  label: string;
  type?: 'number' | 'select' | 'bool' | 'color' | 'text';
  /** Section heading in the inspector. Params with the same group are shown together. */
  group?: string;
  /** One line of help shown under the control. */
  hint?: string;
  /** Hide the control unless this returns true, e.g. a hold angle only for a J-profile well. */
  when?: (p: Params) => boolean;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  options?: { value: string; label: string }[];
}

export type PlanShape =
  /**
   * `far`: drawn, but too big to count when the plan is framed, picked or marquee-selected: a well's path to its target,
   * the outline of the rock layers, or a flare's exclusion ring.
   */
  | { t: 'poly'; pts: Vec2[]; closed?: boolean; fill?: string; stroke?: string; sw?: number; dash?: string; far?: boolean }
  | { t: 'circle'; c: Vec2; r: number; fill?: string; stroke?: string; sw?: number; dash?: string; far?: boolean }
  | { t: 'line'; a: Vec2; b: Vec2; stroke?: string; sw?: number; dash?: string; far?: boolean }
  | { t: 'text'; p: Vec2; text: string; size: number; fill?: string; anchor?: 'start' | 'middle' | 'end'; bold?: boolean };

export type MaterialKey =
  | 'wall' | 'floor' | 'concrete' | 'steel' | 'darksteel' | 'brass' | 'wood' | 'fabric' | 'glass' | 'plastic'
  | 'roofing' | 'tile' | 'ceramic' | 'chrome' | 'grass' | 'foliage' | 'bark' | 'soil' | 'water' | 'rubber' | 'light' | 'screen';

/** One separately visible piece of a component. Exploded view pulls parts apart. */
export interface Part {
  name: string;
  geometry: BufferGeometry;
  material: MaterialKey;
  /** Optional hex colour that overrides the material's base colour. */
  color?: string;
  /** 0..1, for fluids, rock and other translucent parts. Default 1. */
  opacity?: number;
  /** Context volumes (rock layers, a borehole wall): clicks in 3D go through them. */
  nopick?: boolean;
  /** Skip the outline lines, which look heavy on big translucent volumes. */
  noEdges?: boolean;
  /** Local-space direction (metres) this part moves when the exploded view is fully open. */
  explode?: [number, number, number];
}

export interface Built {
  parts: Part[];
  /** Three.js coordinates: x, y (up), z. Defaults to the entity's x, z, y. */
  position?: [number, number, number];
  rotationY?: number;
}

export interface Ctx {
  entity: Entity;
  /** Elevation of the floor of the entity's level, in metres. The engine adds it; builders can ignore it. */
  levelZ?: number;
  settings?: SceneSettings;
  get(id: string): Entity | undefined;
  childrenOf(id: string): Entity[];
  /** Every component in the scene. Lets a component look at its surroundings, e.g. a well finding the rock layers it passes through. */
  list?(): Entity[];
}

/** One computed read-only value shown under the parameters, e.g. "Total depth (TVD)  2 481 m". */
export interface CalcRow {
  label: string;
  value: string;
  note?: string;
  tone?: 'ok' | 'warn' | 'danger';
}

/**
 * A drawing in the "Well section" pane. Coordinates are the drawing's own units, with y pointing down (depth), and text
 * sizes are in the same units. Shapes are the same as the plan's, drawn with the same colour tokens.
 */
export interface SectionDrawing {
  shapes: PlanShape[];
  /** [minX, minY, maxX, maxY]: what the pane fits to. */
  bounds: [number, number, number, number];
  /** One line under the drawing, e.g. "Measured depth, straightened. Not to scale across." */
  note?: string;
}

/** A table in the Well section pane, e.g. a directional survey. */
export interface SectionTable {
  columns: string[];
  rows: string[][];
  note?: string;
}

/** One view of a component in the Well section pane: a drawing or a table. */
export interface SectionDef {
  id: string;
  label: string;
  icon?: string;
  draw?(ctx: Ctx): SectionDrawing;
  table?(ctx: Ctx): SectionTable;
  /** What the pointer is over, in the drawing's own coordinates: shown in a corner of the pane, e.g. "Depth 1,200 m". */
  readout?(at: Vec2, ctx: Ctx): string | null;
}

/** Where a component lives. Surface equipment and subsurface (well) objects can be shown separately. */
export type Zone = 'surface' | 'subsurface';

export interface ComponentDef {
  type: string;
  label: string;
  pack: string;
  category: string;
  kind: Kind;
  /** Either "lucide:<icon-name>" or the inner markup of a 24x24 stroke icon. */
  icon: string;
  /** Extra words the Insert search matches, e.g. ["christmas tree", "valves"]. */
  tags?: string[];
  /** Default "surface". Wells and strata are "subsurface". */
  zone?: Zone;
  /** Computed values (read-only) shown in the inspector. */
  calc?(e: Entity, ctx: Ctx): CalcRow[];
  /** Plan draw order and the vertical stacking order of the exploded view. */
  layer: number;
  defaults: Params;
  params: ParamDef[];
  /** Default elevation when created. */
  z?: number;
  /** Label for the elevation field, e.g. "Base level" or "Axis level". */
  zLabel?: string;
  /** Linear components: default length when dropped instead of drawn. */
  dropLength?: number;
  /** Polygon components: default [width, depth] when dropped. */
  dropSize?: [number, number];
  /** Linear components: keep drawing from the last point (walls). */
  chain?: boolean;
  /** Geometry. Pure: no DOM access, so it also runs headless in Node. */
  build(ctx: Ctx): Built;
  /** Plan symbol. Local coordinates for `point`, world coordinates for every other kind. */
  plan(ctx: Ctx): PlanShape[];
  /** One line of key dimensions for the parts list. */
  summary?(e: Entity): string;
  /** Skip when a level is copied to a new one (roofs, for example, belong to the top level). */
  noCopy?: boolean;
  /** Moves up to the new top level when a level is added above it (a roof stays on top of the building). */
  rides?: boolean;
  /**
   * Roofs and ceilings: drawn as outlines in the plan so they do not hide what is underneath, only selected by a
   * marquee that surrounds them, and hidden together by the "Roofs and ceilings" switch in the 3D view.
   */
  overlay?: boolean;
  /**
   * Suits itself to its surroundings when it is placed: a roof to the walls under it, a ceiling to its room,
   * stairs to the height of the level. Returns the parts of the entity to override, or null to keep the defaults.
   */
  fit?(env: FitEnv): Partial<Entity> | null;
  /** The ground has a hole of this shape in it (a swimming pool, a pond), so the ground colour does not cover it. */
  hole?(ctx: Ctx): Vec2[] | null;
  /** Views for the Well section pane. The pane shows these for the selected component that has them. */
  sections?: SectionDef[];
}

/** What `ComponentDef.fit` can see when something is placed. */
export interface FitEnv {
  /** Where it is being placed, in plan metres. */
  at: Vec2;
  /** The entities on the level being edited. */
  entities: Entity[];
  /** Floor to floor height of the level being edited. */
  levelHeight: number;
}

export interface TemplateApi {
  add(spec: Partial<Entity> & { type: string }): Entity;
  /** The id of the level `n` storeys above the one being edited (0 is that level), added if the scene has fewer. */
  levelAbove(n: number): string;
}

/** A one-drop recipe that creates several linked components. */
export interface TemplateDef {
  id: string;
  label: string;
  pack: string;
  category: string;
  /** Either "lucide:<icon-name>" or the inner markup of a 24x24 stroke icon. */
  icon: string;
  size: [number, number];
  /** How the editor should show the result, e.g. a well site opens on its surface equipment. Applied only while the 3D view shows everything. */
  view?: { zone?: 'all' | Zone };
  create(api: TemplateApi, at: Vec2): string[];
}

export interface Pack {
  id: string;
  label: string;
  components: ComponentDef[];
  templates?: TemplateDef[];
}

export interface Underlay {
  src: string;
  w: number;
  h: number;
  /** Metres per image pixel. */
  mPerPx: number;
  x: number;
  y: number;
  opacity: number;
  visible: boolean;
}

export interface ViewState {
  explode: number;
  isolate: boolean;
  xray: boolean;
  edges: boolean;
  grid: boolean;
  snap: boolean;
  /** Which objects the 3D view shows. */
  zone: 'all' | Zone;
  /** Which levels the 3D view shows: all of them, the active one and those below it, or only the active one. */
  levels: 'all' | 'upto' | 'only';
  /** Show roofs and ceilings in 3D. Turn off to look inside. */
  overlays: boolean;
}

export type ToolState = { mode: 'select' } | { mode: 'draw'; type: string } | { mode: 'template'; id: string };
