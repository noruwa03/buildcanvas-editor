import type { Entity, MaterialKey } from '../core/types';
import type { SceneStore } from '../core/store';
import { getDef } from '../core/registry';
import { MATERIALS } from '../packs/util';

export interface PartInfo {
  name: string;
  /** The colour the part has before any custom look: its own, or its material's. */
  color: string;
  material: MaterialKey;
  /** The part's own translucency, 0..1. */
  opacity: number;
}

const cache = new Map<string, { sig: string; rows: PartInfo[] }>();

/** The separately visible parts of a component. Cached until its shape changes (not when only its style does). */
export function partInfo(store: SceneStore, e: Entity): PartInfo[] {
  const sig = JSON.stringify([e.type, e.x, e.y, e.z, e.rotation, e.params, e.points, store.state.settings.wellScale]);
  const hit = cache.get(e.id);
  if (hit && hit.sig === sig) return hit.rows;
  const def = getDef(e.type);
  let rows: PartInfo[] = [];
  if (def) {
    try {
      rows = def
        .build(store.ctxFor(e))
        .parts.filter((p) => (p.geometry.getAttribute('position')?.count ?? 0) > 0)
        .map((p) => {
          p.geometry.dispose();
          return { name: p.name, color: p.color ?? MATERIALS[p.material].color, material: p.material, opacity: p.opacity ?? MATERIALS[p.material].opacity ?? 1 };
        });
    } catch {
      rows = [];
    }
  }
  cache.set(e.id, { sig, rows });
  return rows;
}
