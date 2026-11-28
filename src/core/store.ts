import { computed, reactive } from 'vue';
import type { Ctx, Entity, PartStyle, SceneDoc, SceneSettings, ToolState, Underlay, Vec2, ViewState } from './types';
import { patchPartStyle, patchStyle } from './style';
import { getDef, makeEntity } from './registry';
import { validateDoc, type Validation } from './validate';
import { planBounds, planOf } from './plan';
import { rotate, type Box2 } from './geom';
import {
  clampLevelHeight, DEFAULT_LEVEL_HEIGHT, defaultLevels, elevationOf, entityLevelId, levelIndex, levelName, MAX_LEVELS, newLevelId,
  type Level,
} from './levels';

export type SceneStore = ReturnType<typeof createStore>;
export type AddSpec = Partial<Entity> & { type: string };

const MAX_HISTORY = 100;

/**
 * The scene store: one flat record of entities, selection, view settings and undo history.
 * It has no DOM and no Three.js, so the same store drives the plan, the 3D view and headless export.
 */
export function createStore() {
  const state = reactive({
    entities: {} as Record<string, Entity>,
    order: [] as string[],
    selection: [] as string[],
    hover: null as string | null,
    /** Part currently highlighted from the parts list, as { id, part }. View-only. */
    hoverPart: null as { id: string; part: string } | null,
    /** Parts hidden in the 3D view, as "<entityId>|<partName>". View-only, not saved in the scene. */
    hiddenParts: [] as string[],
    rev: 0,
    tool: { mode: 'select' } as ToolState,
    view: { explode: 0, isolate: false, xray: false, edges: true, grid: true, snap: true, zone: 'all', levels: 'all', overlays: true } as ViewState,
    settings: {} as SceneSettings,
    /** Storeys, bottom first. Always at least one. */
    levels: defaultLevels() as Level[],
    /** The level the plan shows and new components go to. View state, not saved or undone. */
    activeLevel: 'L1',
    underlay: null as Underlay | null,
    name: 'Untitled scene',
    /** The host's own fields from the document's `meta`, kept so they survive a load and a save. `name` lives in `name`. */
    meta: {} as Record<string, unknown>,
  });

  const undoStack: string[] = [];
  const redoStack: string[] = [];
  let depth = 0;
  let txSnap: string | null = null;
  let txDirty = false;
  const listeners = new Set<(rev: number) => void>();

  /**
   * The scene as it is now, for undo. Name and meta are not part of ordinary undo steps (renaming the scene is not undone by Ctrl+Z).
   * Swapping the whole scene is: its snapshot carries them (`whole`), so undoing it brings back the old name too.
   */
  const snapshot = (whole = false) => JSON.stringify({ ...(whole ? { r: 1, n: state.name, m: state.meta } : {}), e: state.entities, o: state.order, s: state.settings, l: state.levels });
  const isWhole = (s: string) => s.startsWith('{"r":1,');
  function touch() {
    state.rev++;
    for (const l of listeners) l(state.rev);
  }
  function restore(s: string) {
    const d = JSON.parse(s) as { r?: 1; n?: string; m?: Record<string, unknown>; e: Record<string, Entity>; o: string[]; s?: SceneSettings; l?: Level[] };
    if (d.r) {
      state.name = d.n ?? 'Untitled scene';
      state.meta = d.m ?? {};
    }
    state.entities = d.e;
    state.order = d.o;
    state.settings = d.s ?? {};
    state.levels = d.l?.length ? d.l : defaultLevels();
    if (!state.levels.some((l) => l.id === state.activeLevel)) state.activeLevel = state.levels[0]!.id;
    state.selection = state.selection.filter((id) => id in d.e);
    touch();
  }
  function pushUndo(s: string) {
    undoStack.push(s);
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack.length = 0;
  }
  function mutate(fn: () => void) {
    if (depth === 0) pushUndo(snapshot());
    else txDirty = true;
    fn();
    touch();
  }

  /** Group several edits (a drag, a template drop) into one undo step. */
  function begin() {
    if (depth === 0) {
      txSnap = snapshot();
      txDirty = false;
    }
    depth++;
  }
  function commit() {
    depth = Math.max(0, depth - 1);
    if (depth > 0) return;
    if (txDirty && txSnap) pushUndo(txSnap);
    txSnap = null;
    txDirty = false;
    touch();
  }
  function cancel() {
    if (depth > 0 && txSnap) {
      depth = 0;
      const s = txSnap;
      txSnap = null;
      txDirty = false;
      restore(s);
    }
  }
  function transact<T>(fn: () => T): T {
    begin();
    try {
      return fn();
    } finally {
      commit();
    }
  }

  const counters: Record<string, number> = {};
  function newId(type: string) {
    const base = type.split('.')[1] ?? 'item';
    let n = counters[base] ?? 0;
    let id = '';
    do {
      n++;
      id = `${base}_${n}`;
    } while (id in state.entities);
    counters[base] = n;
    return id;
  }

  const get = (id: string) => state.entities[id];
  const list = () => state.order.map((id) => state.entities[id]!).filter(Boolean);
  const childrenOf = (id: string) => list().filter((e) => e.parentId === id);
  /** The level an entity stands on. Hosted components stand where their wall does. */
  const levelIdOf = (e: Entity) => entityLevelId(state.levels, e, get);
  /** Elevation of the floor an entity stands on, in metres. */
  const levelZOf = (e: Entity) => elevationOf(state.levels, levelIdOf(e));
  const onActiveLevel = (e: Entity) => levelIdOf(e) === state.activeLevel;
  const levelElevation = (id: string) => elevationOf(state.levels, id);
  const ctxFor = (entity: Entity): Ctx => ({ entity, get, childrenOf, list, settings: state.settings, levelZ: levelZOf(entity) });

  function add(spec: AddSpec): Entity {
    // With several levels, new components go to the active one unless the caller says otherwise.
    const level = spec.level ?? (state.levels.length > 1 && !spec.parentId ? state.activeLevel : undefined);
    const e = makeEntity(level ? { ...spec, level } : spec, spec.id ?? newId(spec.type));
    mutate(() => {
      state.entities[e.id] = e;
      state.order.push(e.id);
    });
    return state.entities[e.id]!;
  }

  function update(id: string, patch: Partial<Omit<Entity, 'id' | 'type'>>) {
    const e = state.entities[id];
    if (!e) return;
    mutate(() => {
      for (const [k, v] of Object.entries(patch)) {
        if (v === undefined) delete (e as unknown as Record<string, unknown>)[k];
        else (e as unknown as Record<string, unknown>)[k] = v;
      }
    });
  }
  function setParams(id: string, patch: Entity['params']) {
    const e = state.entities[id];
    if (!e) return;
    mutate(() => Object.assign(e.params, patch));
  }
  /** Change the look of one or more components. A key set to undefined is cleared. */
  function setStyle(ids: string[], patch: Partial<PartStyle>) {
    const targets = ids.map((id) => state.entities[id]).filter((e): e is Entity => !!e && !e.locked);
    if (!targets.length) return;
    mutate(() => {
      for (const e of targets) {
        const next = patchStyle(e.style, patch);
        if (next) e.style = next;
        else delete e.style;
      }
    });
  }
  function setPartStyle(id: string, part: string, patch: Partial<PartStyle>) {
    const e = state.entities[id];
    if (!e || e.locked) return;
    mutate(() => {
      const next = patchPartStyle(e.style, part, patch);
      if (next) e.style = next;
      else delete e.style;
    });
  }
  function clearStyle(ids: string[]) {
    mutate(() => {
      for (const id of ids) delete state.entities[id]?.style;
    });
  }
  function setSettings(patch: Partial<SceneSettings>) {
    mutate(() => {
      const next = { ...state.settings } as Record<string, unknown>;
      for (const [k, v] of Object.entries(patch)) {
        if (v === undefined) delete next[k];
        else next[k] = v;
      }
      state.settings = next as SceneSettings;
    });
  }
  function setPoints(id: string, pts: Vec2[]) {
    update(id, { points: pts.map((p) => [p[0], p[1]] as Vec2) });
  }

  function remove(ids: string[]) {
    const gone = new Set(ids);
    for (const e of list()) if (e.parentId && gone.has(e.parentId)) gone.add(e.id);
    if (!gone.size) return;
    mutate(() => {
      for (const id of gone) delete state.entities[id];
      state.order = state.order.filter((id) => !gone.has(id));
      state.selection = state.selection.filter((id) => !gone.has(id));
      if (state.hover && gone.has(state.hover)) state.hover = null;
    });
  }

  function moveBy(ids: string[], dx: number, dy: number) {
    mutate(() => {
      for (const id of ids) {
        const e = state.entities[id];
        const def = e && getDef(e.type);
        if (!e || !def || e.locked || def.kind === 'hosted') continue;
        if (def.kind === 'point') {
          e.x += dx;
          e.y += dy;
        } else if (e.points) e.points = e.points.map((p) => [p[0] + dx, p[1] + dy] as Vec2);
      }
    });
  }

  /**
   * Turn components by an angle (degrees, clockwise in the plan) about a pivot. Point components also turn
   * themselves; walls, pipes, slabs and other drawn shapes have their points swung round the pivot.
   * With no pivot, one point component turns on the spot and anything else turns about the centre of the lot.
   */
  function rotateBy(ids: string[], degrees: number, pivot?: Vec2) {
    const targets = ids.map((id) => state.entities[id]).filter((e): e is Entity => !!e && !e.locked && getDef(e.type)?.kind !== 'hosted');
    if (!targets.length || !Number.isFinite(degrees) || degrees === 0) return;
    let c = pivot;
    if (!c) {
      const pts: Vec2[] = targets.flatMap((e) => (getDef(e.type)!.kind === 'point' ? [[e.x, e.y] as Vec2] : (e.points ?? [])));
      const lone = targets.length === 1 && getDef(targets[0]!.type)!.kind === 'point';
      if (lone) c = [targets[0]!.x, targets[0]!.y];
      else if (pts.length) {
        const xs = pts.map((p) => p[0]);
        const ys = pts.map((p) => p[1]);
        c = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
      } else c = [0, 0];
    }
    const about = (p: Vec2): Vec2 => {
      const r = rotate([p[0] - c![0], p[1] - c![1]], degrees);
      return [+(r[0] + c![0]).toFixed(5), +(r[1] + c![1]).toFixed(5)];
    };
    mutate(() => {
      for (const e of targets) {
        if (getDef(e.type)!.kind === 'point') {
          const r = about([e.x, e.y]);
          e.x = r[0];
          e.y = r[1];
          e.rotation = +((((e.rotation + degrees) % 360) + 360) % 360).toFixed(3);
        } else if (e.points) e.points = e.points.map(about);
      }
    });
  }

  function duplicate(ids: string[]): string[] {
    const made: string[] = [];
    transact(() => {
      const map = new Map<string, string>();
      for (const id of ids) {
        const e = state.entities[id];
        const def = e && getDef(e.type);
        if (!e || !def || def.kind === 'hosted') continue;
        const c = JSON.parse(JSON.stringify(e)) as Entity;
        if (def.kind === 'point') {
          c.x += 0.5;
          c.y += 0.5;
        } else if (c.points) c.points = c.points.map((p) => [p[0] + 0.5, p[1] + 0.5] as Vec2);
        delete c.name;
        const n = add({ ...c, id: undefined });
        map.set(id, n.id);
        made.push(n.id);
      }
      for (const e of list()) {
        if (e.parentId && map.has(e.parentId) && !made.includes(e.id)) {
          const c = JSON.parse(JSON.stringify(e)) as Entity;
          delete c.name;
          made.push(add({ ...c, id: undefined, parentId: map.get(e.parentId) }).id);
        }
      }
      for (const id of ids) {
        const e = state.entities[id];
        if (e && getDef(e.type)?.kind === 'hosted' && !map.has(e.parentId ?? '')) {
          const c = JSON.parse(JSON.stringify(e)) as Entity;
          const w = typeof c.params.width === 'number' ? c.params.width : 1;
          c.params.offset = (typeof c.params.offset === 'number' ? c.params.offset : 0) + w + 0.2;
          delete c.name;
          made.push(add({ ...c, id: undefined }).id);
        }
      }
    });
    return made;
  }

  /* ---------- levels (storeys) ---------- */

  const levelById = (id: string) => state.levels.find((l) => l.id === id);
  const activeLevelIndex = () => levelIndex(state.levels, state.activeLevel);
  const entitiesOnLevel = (id: string) => list().filter((e) => !e.parentId && levelIdOf(e) === id);

  /** Components on the level being edited: what the plan lets you pick, select and place doors on. */
  const activeList = () => list().filter(onActiveLevel);
  /** The id of the level directly below the active one, if there is one. */
  const levelBelowId = (): string | null => state.levels[activeLevelIndex() - 1]?.id ?? null;
  /** Components that snapping reaches: the active level, and the one below it so that floors line up. */
  const snapList = () => {
    const below = levelBelowId();
    return list().filter((e) => onActiveLevel(e) || (below !== null && levelIdOf(e) === below));
  };

  function setActiveLevel(id: string) {
    if (!levelById(id) || id === state.activeLevel) return;
    state.activeLevel = id;
    // Only components on the level being edited stay selected.
    state.selection = state.selection.filter((sid) => {
      const e = state.entities[sid];
      return !!e && levelIdOf(e) === id;
    });
  }

  /**
   * Add a level above another one (the active level by default). With `copy`, the walls, slabs and everything
   * else on that level are copied up to it, which is the quick way to a two or three storey building.
   * Roofs move up with the top of the building.
   */
  function addLevel(opts: { name?: string; height?: number; above?: string; copy?: boolean } = {}): string | null {
    if (state.levels.length >= MAX_LEVELS) return null;
    const above = opts.above && levelById(opts.above) ? opts.above : state.activeLevel;
    const at = levelIndex(state.levels, above);
    const id = newLevelId(state.levels);
    const isTop = at === state.levels.length - 1;
    transact(() => {
      mutate(() => {
        state.levels.splice(at + 1, 0, { id, name: opts.name?.trim() || levelName(at + 1), height: clampLevelHeight(opts.height ?? DEFAULT_LEVEL_HEIGHT) });
      });
      const from = list().filter((e) => !e.parentId && levelIdOf(e) === state.levels[at]!.id);
      if (opts.copy) {
        const map = new Map<string, string>();
        for (const e of from) {
          const def = getDef(e.type);
          if (!def || def.noCopy) continue;
          const c = JSON.parse(JSON.stringify(e)) as Entity;
          delete c.name;
          map.set(e.id, add({ ...c, id: undefined, level: id }).id);
        }
        for (const e of list()) {
          if (e.parentId && map.has(e.parentId) && !map.has(e.id)) {
            const c = JSON.parse(JSON.stringify(e)) as Entity;
            delete c.name;
            add({ ...c, id: undefined, parentId: map.get(e.parentId)! });
          }
        }
      }
      if (isTop) {
        for (const e of from) {
          if (getDef(e.type)?.rides) update(e.id, { level: id });
        }
      }
    });
    state.activeLevel = id;
    state.selection = [];
    return id;
  }

  /**
   * The level `n` storeys above the one being edited (0 is that level), adding levels on top when the scene has fewer.
   * Templates use it to build across storeys. It does not change which level is active, and leaves roofs where they are.
   */
  function levelAbove(n: number): string {
    const want = Math.max(0, Math.min(MAX_LEVELS - 1, activeLevelIndex() + Math.floor(n)));
    while (state.levels.length <= want) {
      mutate(() => {
        state.levels.push({ id: newLevelId(state.levels), name: levelName(state.levels.length), height: DEFAULT_LEVEL_HEIGHT });
      });
    }
    return state.levels[want]!.id;
  }

  function renameLevel(id: string, name: string) {
    const l = levelById(id);
    const n = name.trim();
    if (!l || !n) return;
    mutate(() => {
      l.name = n.slice(0, 60);
    });
  }
  function setLevelHeight(id: string, height: number) {
    const l = levelById(id);
    if (!l || !Number.isFinite(height)) return;
    mutate(() => {
      l.height = clampLevelHeight(height);
    });
  }

  /** Delete a level and everything standing on it. The last level cannot be deleted. */
  function removeLevel(id: string): boolean {
    if (state.levels.length <= 1 || !levelById(id)) return false;
    const idx = levelIndex(state.levels, id);
    const gone = entitiesOnLevel(id).map((e) => e.id);
    transact(() => {
      remove(gone);
      mutate(() => {
        state.levels.splice(idx, 1);
      });
    });
    if (state.activeLevel === id) state.activeLevel = state.levels[Math.max(0, idx - 1)]!.id;
    return true;
  }

  /** Move components to another level (doors and windows follow their wall). */
  function moveToLevel(ids: string[], levelId: string) {
    if (!levelById(levelId)) return;
    const targets = ids.map((id) => state.entities[id]).filter((e): e is Entity => !!e && !e.locked && !e.parentId);
    if (!targets.length) return;
    mutate(() => {
      for (const e of targets) e.level = levelId;
    });
    state.selection = state.selection.filter((id) => ids.includes(id) === false || levelIdOf(state.entities[id]!) === state.activeLevel);
  }

  /** Which levels the 3D view shows. */
  function shownIn3D(e: Entity): boolean {
    if (!state.view.overlays && getDef(e.type)?.overlay) return false;
    const mode = state.view.levels;
    if (mode === 'all') return true;
    const i = levelIndex(state.levels, levelIdOf(e));
    const a = activeLevelIndex();
    return mode === 'only' ? i === a : i <= a;
  }

  function select(ids: string[], additive = false) {
    const valid = ids.filter((id) => id in state.entities);
    state.selection = additive ? [...new Set([...state.selection, ...valid])] : valid;
  }
  function toggleSelect(id: string) {
    state.selection = state.selection.includes(id) ? state.selection.filter((s) => s !== id) : [...state.selection, id];
  }
  const clearSelection = () => {
    state.selection = [];
  };
  function togglePart(id: string, part: string) {
    const k = `${id}|${part}`;
    state.hiddenParts = state.hiddenParts.includes(k) ? state.hiddenParts.filter((x) => x !== k) : [...state.hiddenParts, k];
  }
  const isPartHidden = (id: string, part: string) => state.hiddenParts.includes(`${id}|${part}`);

  function undo() {
    if (depth > 0 || !undoStack.length) return;
    const prev = undoStack.pop()!;
    redoStack.push(snapshot(isWhole(prev)));
    restore(prev);
  }
  function redo() {
    if (depth > 0 || !redoStack.length) return;
    const next = redoStack.pop()!;
    undoStack.push(snapshot(isWhole(next)));
    restore(next);
  }
  const canUndo = computed(() => (state.rev >= 0 ? undoStack.length > 0 : false));
  const canRedo = computed(() => (state.rev >= 0 ? redoStack.length > 0 : false));

  function toJSON(): SceneDoc {
    const doc: SceneDoc = {
      schema: 'buildcanvas.scene',
      version: 1,
      unit: 'm',
      entities: JSON.parse(JSON.stringify(list())) as Entity[],
      meta: { ...JSON.parse(JSON.stringify(state.meta)), name: state.name },
    };
    if (state.levels.length > 1 || state.levels[0]!.name !== 'Ground floor' || state.levels[0]!.height !== DEFAULT_LEVEL_HEIGHT || state.levels[0]!.id !== 'L1') {
      doc.levels = JSON.parse(JSON.stringify(state.levels)) as Level[];
    }
    if (Object.keys(state.settings).length) doc.settings = JSON.parse(JSON.stringify(state.settings)) as SceneSettings;
    return doc;
  }

  /** Put a validated document on screen. The caller decides what happens to the undo history. */
  function apply(doc: SceneDoc) {
    state.entities = {};
    state.order = [];
    for (const e of doc.entities) {
      state.entities[e.id] = e;
      state.order.push(e.id);
    }
    state.settings = doc.settings ?? {};
    state.levels = doc.levels?.length ? doc.levels : defaultLevels();
    state.activeLevel = state.levels[0]!.id;
    const nm = doc.meta?.name;
    state.name = typeof nm === 'string' ? nm : 'Untitled scene';
    const { name: _name, ...rest } = (doc.meta ?? {}) as Record<string, unknown>;
    state.meta = JSON.parse(JSON.stringify(rest)) as Record<string, unknown>;
    state.selection = [];
    state.hover = null;
    state.hoverPart = null;
    state.hiddenParts = [];
    state.tool = { mode: 'select' };
  }

  /** Load an untrusted document. Nothing changes unless it validates. The undo history starts again. */
  function load(raw: unknown): Validation {
    const v = validateDoc(raw);
    if (!v.doc) return v;
    apply(v.doc);
    undoStack.length = 0;
    redoStack.length = 0;
    touch();
    return v;
  }

  /**
   * Swap the whole scene for another document, like `load`, but as one undo step: Ctrl+Z brings the old scene back, name included.
   * Use it where a person asks for a different scene (a new scene, a starter, an example) and `load` where a host sets the scene up.
   */
  function replace(raw: unknown): Validation {
    const v = validateDoc(raw);
    if (!v.doc) return v;
    if (depth === 0) pushUndo(snapshot(true));
    else txDirty = true;
    apply(v.doc);
    touch();
    return v;
  }

  function clear() {
    mutate(() => {
      state.entities = {};
      state.order = [];
      state.selection = [];
      state.settings = {};
      state.levels = defaultLevels();
      state.activeLevel = 'L1';
    });
    state.meta = {};
  }

  function bounds(only?: (e: Entity) => boolean): Box2 | null {
    let b: Box2 | null = null;
    for (const e of list()) {
      if (only && !only(e)) continue;
      const pb = planBounds(planOf(ctxFor(e)));
      if (!pb) continue;
      b = b
        ? { minX: Math.min(b.minX, pb.minX), minY: Math.min(b.minY, pb.minY), maxX: Math.max(b.maxX, pb.maxX), maxY: Math.max(b.maxY, pb.maxY) }
        : pb;
    }
    return b;
  }

  function onChange(cb: (rev: number) => void) {
    listeners.add(cb);
    return () => listeners.delete(cb);
  }

  return {
    state, get, list, childrenOf, ctxFor,
    add, update, setParams, setStyle, setPartStyle, clearStyle, setSettings, setPoints, remove, moveBy, rotateBy, duplicate,
    levelIdOf, levelZOf, levelElevation, onActiveLevel, levelById, activeLevelIndex, entitiesOnLevel, shownIn3D,
    activeList, levelBelowId, snapList,
    setActiveLevel, addLevel, levelAbove, renameLevel, setLevelHeight, removeLevel, moveToLevel,
    select, toggleSelect, clearSelection, togglePart, isPartHidden,
    begin, commit, cancel, transact, undo, redo, canUndo, canRedo,
    toJSON, load, replace, clear, bounds, onChange,
  };
}
