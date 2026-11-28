import type { ComponentDef, Entity, Pack, Vec2 } from './types';

const defs = new Map<string, ComponentDef>();
const packs = new Map<string, Pack>();

/** Register a pack of components. Third parties call this to add their own domains. */
export function registerPack(p: Pack) {
  packs.set(p.id, p);
  for (const c of p.components) defs.set(c.type, c);
}

export const getDef = (type: string) => defs.get(type);
export const getPacks = () => [...packs.values()];
export const getPack = (id: string) => packs.get(id);

/** Build a complete entity from a partial spec, filling defaults from its component definition. */
export function makeEntity(spec: Partial<Entity> & { type: string }, id: string): Entity {
  const def = defs.get(spec.type);
  if (!def) throw new Error(`Unknown component type "${spec.type}"`);
  const e: Entity = {
    id,
    type: spec.type,
    x: spec.x ?? 0,
    y: spec.y ?? 0,
    z: spec.z ?? def.z ?? 0,
    rotation: spec.rotation ?? 0,
    params: { ...def.defaults, ...(spec.params ?? {}) },
  };
  if (spec.name) e.name = spec.name;
  if (spec.points) e.points = spec.points.map((p) => [p[0], p[1]] as Vec2);
  if (spec.parentId) e.parentId = spec.parentId;
  if (spec.level) e.level = spec.level;
  if (spec.hidden) e.hidden = true;
  if (spec.locked) e.locked = true;
  if (spec.style) e.style = JSON.parse(JSON.stringify(spec.style)) as Entity['style'];
  return e;
}

/** Short human label: the entity's name, or "Wall 3" style. */
export function labelOf(e: Entity): string {
  if (e.name) return e.name;
  const def = defs.get(e.type);
  const n = e.id.split('_')[1];
  return `${def?.label ?? e.type}${n ? ' ' + n : ''}`;
}
