/**
 * Scene operations: the small, validated vocabulary an AI assistant (or any script) uses to edit a scene.
 *
 * The editor never calls a model itself. The host passes an `assistant` function; it receives the prompt
 * plus the current scene and a catalogue of what can be added, and returns a message and a list of
 * operations. Operations are checked against the component registry and applied as ONE undo step.
 */
import type { Entity, Params, SceneDoc, Style, Vec2 } from './types';
import { getDef, getPacks } from './registry';
import type { SceneStore } from './store';
import { normalizeStyle } from './style';

export type SceneOp =
  | { op: 'add'; type: string; id?: string; name?: string; x?: number; y?: number; z?: number; rotation?: number; params?: Params; points?: Vec2[]; style?: Style; /** For doors and windows: the id of the wall that carries them. */ parentId?: string }
  | { op: 'update'; id: string; name?: string; x?: number; y?: number; z?: number; rotation?: number; params?: Params; points?: Vec2[]; style?: Style | null }
  | { op: 'remove'; id: string }
  | { op: 'select'; ids: string[] };

export interface CatalogEntry {
  type: string;
  label: string;
  pack: string;
  category: string;
  kind: string;
  params: { key: string; label: string; type: string; min?: number; max?: number; unit?: string; options?: string[]; default: unknown }[];
}

export interface AssistantRequest {
  prompt: string;
  scene: SceneDoc;
  selection: string[];
  catalog: CatalogEntry[];
}
export interface AssistantResult {
  message?: string;
  ops?: SceneOp[];
}
export type AssistantHandler = (req: AssistantRequest) => Promise<AssistantResult> | AssistantResult;

/** Everything that can be added to a scene, in a compact form to put in a model's prompt. */
export function catalog(): CatalogEntry[] {
  return getPacks().flatMap((p) =>
    p.components.map((c) => ({
      type: c.type, label: c.label, pack: c.pack, category: c.category, kind: c.kind,
      params: c.params.map((pd) => ({
        key: pd.key, label: pd.label, type: pd.type ?? 'number',
        ...(pd.min !== undefined ? { min: pd.min } : {}), ...(pd.max !== undefined ? { max: pd.max } : {}),
        ...(pd.unit ? { unit: pd.unit } : {}), ...(pd.options ? { options: pd.options.map((o) => o.value) } : {}),
        default: c.defaults[pd.key],
      })),
    })),
  );
}

/**
 * Tool definitions in the JSON-schema shape used by most model APIs, so a host can hand an LLM the same
 * operations the editor understands. Pass the result straight to a tool-calling API.
 */
export function assistantTools() {
  const params = { type: 'object', description: 'Component parameters, by key, as listed in the catalogue.', additionalProperties: true };
  const num = { type: 'number' };
  const pts = { type: 'array', items: { type: 'array', items: num, minItems: 2, maxItems: 2 }, description: 'Plan points in metres.' };
  return [
    { name: 'add_component', description: 'Add a component to the scene. Doors and windows need parentId, the id of the wall they sit on, and params.offset, the distance along that wall in metres.', input_schema: { type: 'object', required: ['type'], properties: { type: { type: 'string' }, id: { type: 'string', description: 'Optional. Choose an id so later operations in the same batch can refer to this component.' }, name: { type: 'string' }, x: num, y: num, z: num, rotation: num, params, points: pts, style: { type: 'object' }, parentId: { type: 'string', description: 'Doors and windows only: the id of the wall.' } } } },
    { name: 'update_component', description: 'Change a component by id.', input_schema: { type: 'object', required: ['id'], properties: { id: { type: 'string' }, name: { type: 'string' }, x: num, y: num, z: num, rotation: num, params, points: pts, style: { type: ['object', 'null'] } } } },
    { name: 'remove_component', description: 'Delete a component by id.', input_schema: { type: 'object', required: ['id'], properties: { id: { type: 'string' } } } },
  ];
}

export interface ApplyReport {
  applied: number;
  errors: string[];
  /** Ids created by "add" operations, in order. */
  created: string[];
}

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Validate and apply operations as a single undo step. Bad operations are skipped and reported. */
export function applyOps(store: SceneStore, ops: SceneOp[]): ApplyReport {
  const report: ApplyReport = { applied: 0, errors: [], created: [] };
  const cleanParams = (def: NonNullable<ReturnType<typeof getDef>>, raw: Params | undefined, where: string): Params => {
    const out: Params = {};
    for (const [k, v] of Object.entries(raw ?? {})) {
      const pd = def.params.find((p) => p.key === k);
      if (!pd) report.errors.push(`${where}: "${k}" is not a parameter of ${def.label}.`);
      else if (pd.type === 'select') {
        if (typeof v === 'string' && pd.options?.some((o) => o.value === v)) out[k] = v;
        else report.errors.push(`${where}: "${k}" must be one of ${pd.options?.map((o) => o.value).join(', ')}.`);
      } else if (pd.type === 'bool') {
        if (typeof v === 'boolean') out[k] = v;
        else report.errors.push(`${where}: "${k}" must be true or false.`);
      } else if (pd.type === 'color' || pd.type === 'text') {
        if (typeof v === 'string') out[k] = v;
      } else if (fin(v)) out[k] = Math.min(pd.max ?? Infinity, Math.max(pd.min ?? -Infinity, v));
      else report.errors.push(`${where}: "${k}" must be a number.`);
    }
    return out;
  };
  const pts = (v: unknown): Vec2[] | undefined =>
    Array.isArray(v) && v.every((p) => Array.isArray(p) && p.length === 2 && fin(p[0]) && fin(p[1])) ? (v as Vec2[]).map((p) => [p[0], p[1]] as Vec2) : undefined;

  store.transact(() => {
    ops.forEach((o, i) => {
      const where = `op ${i + 1} (${o?.op})`;
      try {
        if (o.op === 'add') {
          const def = getDef(o.type);
          if (!def) return void report.errors.push(`${where}: unknown component "${o.type}".`);
          const spec: Parameters<SceneStore['add']>[0] = { type: o.type, params: cleanParams(def, o.params, where) };
          if (typeof o.name === 'string') spec.name = o.name;
          // An id the caller chooses lets a later operation in the same batch refer to this component (a door on a new wall).
          if (typeof o.id === 'string' && o.id) {
            const want = o.id.slice(0, 80);
            if (store.get(want)) return void report.errors.push(`${where}: a component with id "${want}" already exists.`);
            spec.id = want;
          }
          for (const k of ['x', 'y', 'z', 'rotation'] as const) if (fin(o[k])) spec[k] = o[k]!;
          if (def.kind === 'linear' || def.kind === 'polygon') {
            const p = pts(o.points);
            if (!p || p.length < (def.kind === 'linear' ? 2 : 3)) return void report.errors.push(`${where}: ${def.label} needs plan points.`);
            spec.points = def.kind === 'linear' ? p.slice(0, 2) : p;
          }
          if (def.kind === 'hosted') {
            // A door or window sits on a wall. `offset` (in params) is how far along it, in metres.
            const host = typeof o.parentId === 'string' ? store.get(o.parentId) : undefined;
            if (!host) return void report.errors.push(`${where}: ${def.label} needs "parentId", the id of the wall it sits on.`);
            if (getDef(host.type)?.kind !== 'linear') return void report.errors.push(`${where}: "${o.parentId}" is not a wall, so ${def.label} cannot sit on it.`);
            spec.parentId = host.id;
          }
          const st = normalizeStyle(o.style);
          if (st) spec.style = st;
          const made = store.add(spec);
          report.created.push(made.id);
          report.applied++;
        } else if (o.op === 'update') {
          const e = store.get(o.id);
          if (!e) return void report.errors.push(`${where}: no component with id "${o.id}".`);
          const def = getDef(e.type)!;
          const patch: Partial<Entity> = {};
          if (typeof o.name === 'string') patch.name = o.name;
          for (const k of ['x', 'y', 'z', 'rotation'] as const) if (fin(o[k])) patch[k] = o[k]!;
          const p = pts(o.points);
          if (p && (def.kind === 'linear' || def.kind === 'polygon')) patch.points = def.kind === 'linear' ? p.slice(0, 2) : p;
          if (o.style === null) patch.style = undefined;
          else if (o.style !== undefined) {
            const st = normalizeStyle(o.style);
            if (st) patch.style = st;
          }
          store.update(o.id, patch);
          if (o.params) store.setParams(o.id, cleanParams(def, o.params, where));
          report.applied++;
        } else if (o.op === 'remove') {
          if (!store.get(o.id)) return void report.errors.push(`${where}: no component with id "${o.id}".`);
          store.remove([o.id]);
          report.applied++;
        } else if (o.op === 'select') {
          store.select(o.ids);
          report.applied++;
        } else report.errors.push(`${where}: unknown operation.`);
      } catch (err) {
        report.errors.push(`${where}: ${err instanceof Error ? err.message : String(err)}`);
      }
    });
  });
  return report;
}
