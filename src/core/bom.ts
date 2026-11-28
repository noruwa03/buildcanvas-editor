import type { Entity } from './types';
import { getDef, labelOf } from './registry';
import type { SceneStore } from './store';

export interface BomRow {
  id: string;
  pack: string;
  type: string;
  label: string;
  name: string;
  detail: string;
}

/** One line of key dimensions for an entity. */
export function describe(e: Entity): string {
  const def = getDef(e.type);
  if (!def) return '';
  if (def.summary) return def.summary(e);
  return def.params
    .slice(0, 3)
    .map((p) => `${p.label} ${e.params[p.key]}${p.unit ? ' ' + p.unit : ''}`)
    .join(', ');
}

/** Parts list: every component in the scene with its key dimensions. */
export function bomRows(store: SceneStore): BomRow[] {
  return store.list().map((e) => {
    const def = getDef(e.type);
    return { id: e.id, pack: def?.pack ?? '?', type: e.type, label: def?.label ?? e.type, name: labelOf(e), detail: describe(e) };
  });
}

export function bomCsv(rows: BomRow[]): string {
  const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
  return ['id,pack,type,name,dimensions', ...rows.map((r) => [r.id, r.pack, r.type, r.name, r.detail].map(q).join(','))].join('\n');
}
