import type { Entity, SceneDoc, SceneSettings, Vec2 } from './types';
import { getDef } from './registry';
import { isColor, normalizeColor } from './color';
import { normalizePaint } from './paint';
import { normalizeStyle } from './style';
import { clampLevelHeight, DEFAULT_LEVEL_HEIGHT, defaultLevels, levelName, MAX_LEVELS, type Level } from './levels';

export interface Validation {
  doc: SceneDoc | null;
  errors: string[];
  warnings: string[];
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isPt = (v: unknown): v is Vec2 => Array.isArray(v) && v.length === 2 && fin(v[0]) && fin(v[1]);

/**
 * Check an untrusted document before it reaches the editor. Hard problems become errors and
 * nothing loads; fixable ones (unknown component, bad number) become warnings and are repaired.
 */
export function validateDoc(raw: unknown): Validation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!isObj(raw)) return { doc: null, errors: ['Document is not an object.'], warnings };
  if (raw.schema !== 'buildcanvas.scene') errors.push('Not a BuildCanvas scene (schema must be "buildcanvas.scene").');
  if (raw.version !== 1) errors.push(`Unsupported scene version: ${String(raw.version)}.`);
  if (!Array.isArray(raw.entities)) errors.push('"entities" must be an array.');
  if (errors.length) return { doc: null, errors, warnings };

  // Levels first, so entities can be checked against them.
  let levels: Level[] | undefined;
  if (raw.levels !== undefined) {
    if (!Array.isArray(raw.levels)) warnings.push('"levels" must be an array, ignored.');
    else {
      const ids = new Set<string>();
      const made: Level[] = [];
      raw.levels.slice(0, MAX_LEVELS).forEach((l: unknown, i) => {
        if (!isObj(l)) return void warnings.push(`levels[${i}]: not an object, skipped.`);
        let id = typeof l.id === 'string' && l.id ? l.id : `L${i + 1}`;
        if (ids.has(id)) {
          warnings.push(`levels[${i}]: duplicate id "${id}", renamed.`);
          id = `L${i + 1}_${ids.size}`;
        }
        ids.add(id);
        made.push({
          id,
          name: typeof l.name === 'string' && l.name.trim() ? l.name.trim().slice(0, 60) : levelName(made.length),
          height: fin(l.height) ? clampLevelHeight(l.height) : DEFAULT_LEVEL_HEIGHT,
        });
      });
      if (made.length) levels = made;
    }
  }
  // A document with no `levels` has the one default level, so entities may name it.
  const levelIds = new Set((levels ?? defaultLevels()).map((l) => l.id));

  const out: Entity[] = [];
  const seen = new Set<string>();
  const list = raw.entities as unknown[];

  list.forEach((item, i) => {
    const where = `entities[${i}]`;
    if (!isObj(item)) return void warnings.push(`${where}: not an object, skipped.`);
    const type = item.type;
    if (typeof type !== 'string' || !getDef(type)) return void warnings.push(`${where}: unknown component "${String(type)}", skipped.`);
    const def = getDef(type)!;
    let id = typeof item.id === 'string' && item.id ? item.id : '';
    if (!id || seen.has(id)) {
      const fresh = `${type.split('.')[1]}_x${i}`;
      warnings.push(`${where}: ${id ? `duplicate id "${id}"` : 'missing id'}, renamed to "${fresh}".`);
      id = fresh;
    }
    seen.add(id);

    const num = (k: string) => {
      const v = item[k];
      if (v === undefined) return 0;
      if (fin(v)) return v;
      warnings.push(`${where}: "${k}" is not a finite number, set to 0.`);
      return 0;
    };
    const e: Entity = {
      id,
      type,
      x: num('x'),
      y: num('y'),
      z: item.z === undefined ? (def.z ?? 0) : num('z'),
      rotation: num('rotation'),
      params: { ...def.defaults },
    };
    if (typeof item.name === 'string') e.name = item.name;
    if (typeof item.level === 'string' && item.level) {
      if (levelIds.has(item.level)) e.level = item.level;
      else warnings.push(`${where}: level "${item.level}" does not exist, moved to the bottom level.`);
    }
    if (item.hidden === true) e.hidden = true;
    if (item.locked === true) e.locked = true;
    if (item.style !== undefined) {
      const st = normalizeStyle(item.style);
      if (st) e.style = st;
      else warnings.push(`${where}: "style" has nothing usable, ignored.`);
    }

    if (isObj(item.params)) {
      for (const [k, v] of Object.entries(item.params)) {
        const pd = def.params.find((p) => p.key === k);
        if (pd?.type === 'select') {
          if (typeof v === 'string' && pd.options?.some((o) => o.value === v)) e.params[k] = v;
          else warnings.push(`${where}: "${k}" is not a valid option, default used.`);
        } else if (pd?.type === 'bool' || typeof def.defaults[k] === 'boolean') {
          if (typeof v === 'boolean') e.params[k] = v;
        } else if (pd?.type === 'color') {
          if (typeof v === 'string' && isColor(v)) e.params[k] = normalizeColor(v);
          else warnings.push(`${where}: param "${k}" is not a colour, default used.`);
        } else if (pd?.type === 'text') {
          if (typeof v === 'string') e.params[k] = v.slice(0, 4000);
        } else if (fin(v)) e.params[k] = v;
        else if (typeof v === 'string' && !(k in def.defaults)) e.params[k] = v;
        else warnings.push(`${where}: param "${k}" is not valid, default used.`);
      }
    }

    if (def.kind === 'linear' || def.kind === 'polygon') {
      const min = def.kind === 'linear' ? 2 : 3;
      const pts = item.points;
      if (!Array.isArray(pts) || pts.length < min || !pts.every(isPt) || (def.kind === 'linear' && pts.length !== 2)) {
        return void warnings.push(`${where}: "${type}" needs ${def.kind === 'linear' ? 'exactly 2' : 'at least 3'} valid points, skipped.`);
      }
      e.points = (pts as Vec2[]).map((p) => [p[0], p[1]] as Vec2);
    }
    if (def.kind === 'hosted') {
      if (typeof item.parentId !== 'string') return void warnings.push(`${where}: hosted "${type}" has no parentId, skipped.`);
      e.parentId = item.parentId;
    }
    out.push(e);
  });

  // Hosted components must point at a wall that made it through.
  const ids = new Set(out.map((e) => e.id));
  const kept = out.filter((e) => {
    if (getDef(e.type)?.kind !== 'hosted') return true;
    const host = out.find((h) => h.id === e.parentId);
    if (host && getDef(host.type)?.kind === 'linear') return true;
    warnings.push(`${e.id}: host "${e.parentId}" ${ids.has(e.parentId ?? '') ? 'is not a wall' : 'not found'}, skipped.`);
    return false;
  });

  const doc: SceneDoc = { schema: 'buildcanvas.scene', version: 1, unit: 'm', entities: kept };
  if (levels) doc.levels = levels;
  if (isObj(raw.settings)) {
    const st: SceneSettings = {};
    const bg = normalizePaint(raw.settings.background);
    if (bg !== undefined) st.background = bg;
    if (typeof raw.settings.ground === 'string' && isColor(raw.settings.ground)) st.ground = normalizeColor(raw.settings.ground);
    if (fin(raw.settings.wellScale)) st.wellScale = Math.min(200, Math.max(1, raw.settings.wellScale));
    if (Object.keys(st).length) doc.settings = st;
  }
  if (isObj(raw.meta)) doc.meta = raw.meta;
  return { doc, errors, warnings };
}
