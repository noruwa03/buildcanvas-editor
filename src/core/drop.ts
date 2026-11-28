import type { ComponentDef, Entity, Vec2 } from './types';
import { round } from './geom';
import type { HostHit } from './plan';

export type DropSpec = Partial<Entity> & { type: string };

/** What a component can look at to suit itself to its surroundings. */
export interface DropScene {
  /** The entities on the level being edited. */
  entities: Entity[];
  levelHeight: number;
}

/** What to create when a palette item is dropped at plan point `p`. Null means "cannot drop here". */
export function dropSpec(def: ComponentDef, p: Vec2, snap: (v: number) => number, host?: HostHit | null, scene?: DropScene): DropSpec | null {
  const spec = baseSpec(def, p, snap, host);
  if (!spec || !def.fit || !scene) return spec;
  const f = def.fit({ at: [snap(p[0]), snap(p[1])], entities: scene.entities, levelHeight: scene.levelHeight });
  return f ? { ...spec, ...f, type: def.type, params: { ...(spec.params ?? {}), ...(f.params ?? {}) } } : spec;
}

/** The params a hosted component gets from the wall it sits on: where along it, and which face. */
export function hostParams(def: ComponentDef, host: HostHit, offset: number): Record<string, number | string> {
  return { offset, ...('side' in def.defaults ? { side: host.side > 0 ? 'front' : 'back' } : {}) };
}

function baseSpec(def: ComponentDef, p: Vec2, snap: (v: number) => number, host?: HostHit | null): DropSpec | null {
  const sx = snap(p[0]);
  const sy = snap(p[1]);
  switch (def.kind) {
    case 'point':
      return { type: def.type, x: sx, y: sy };
    case 'linear': {
      const l = def.dropLength ?? 3;
      return { type: def.type, points: [[sx - l / 2, sy], [sx + l / 2, sy]] };
    }
    case 'polygon': {
      const [w, d] = def.dropSize ?? [4, 3];
      return {
        type: def.type,
        points: [
          [sx - w / 2, sy - d / 2],
          [sx + w / 2, sy - d / 2],
          [sx + w / 2, sy + d / 2],
          [sx - w / 2, sy + d / 2],
        ],
      };
    }
    case 'hosted':
      return host ? { type: def.type, parentId: host.wall.id, params: hostParams(def, host, round(host.offset, 2)) } : null;
  }
}
