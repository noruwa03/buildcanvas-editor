import type { Entity } from './types';

/**
 * A level is one storey of a building: a floor you can draw on. Levels are stacked from the bottom,
 * and each one starts where the one below it ends, so changing a height moves everything above.
 */
export interface Level {
  id: string;
  name: string;
  /** Floor to floor height in metres: from this level's floor up to the floor of the next one. */
  height: number;
}

/** Floor to floor height of a new level. A 2.8 m wall under a 0.2 m slab fits it exactly. */
export const DEFAULT_LEVEL_HEIGHT = 3;
export const MIN_LEVEL_HEIGHT = 0.5;
export const MAX_LEVEL_HEIGHT = 30;
export const MAX_LEVELS = 40;

export function defaultLevels(): Level[] {
  return [{ id: 'L1', name: 'Ground floor', height: DEFAULT_LEVEL_HEIGHT }];
}

const ORDINALS = ['Ground floor', 'First floor', 'Second floor', 'Third floor', 'Fourth floor', 'Fifth floor', 'Sixth floor', 'Seventh floor', 'Eighth floor', 'Ninth floor', 'Tenth floor'];

/** Name for the level at a position counted from the ground, e.g. 1 is "First floor". */
export function levelName(index: number): string {
  return ORDINALS[index] ?? `Level ${index}`;
}

/** An id that no other level uses. */
export function newLevelId(levels: Level[]): string {
  let n = levels.length + 1;
  while (levels.some((l) => l.id === `L${n}`)) n++;
  return `L${n}`;
}

export const clampLevelHeight = (h: number) => Math.min(MAX_LEVEL_HEIGHT, Math.max(MIN_LEVEL_HEIGHT, Number.isFinite(h) ? h : DEFAULT_LEVEL_HEIGHT));

/** Index of a level in the stack. An unknown or missing id means the bottom level. */
export function levelIndex(levels: Level[], id: string | undefined): number {
  if (!id) return 0;
  const i = levels.findIndex((l) => l.id === id);
  return i < 0 ? 0 : i;
}

/** Elevation of each level's floor above the ground, in metres. */
export function levelElevations(levels: Level[]): number[] {
  const out: number[] = [];
  let z = 0;
  for (const l of levels) {
    out.push(z);
    z += l.height;
  }
  return out;
}

export function elevationOf(levels: Level[], id: string | undefined): number {
  return levelElevations(levels)[levelIndex(levels, id)] ?? 0;
}

/** Total height of the stack, in metres. */
export function stackHeight(levels: Level[]): number {
  return levels.reduce((s, l) => s + l.height, 0);
}

/** The level whose floor is the highest one at or below an elevation. */
export function levelAtElevation(levels: Level[], z: number, tolerance = 0.05): string {
  const els = levelElevations(levels);
  let best = 0;
  for (let i = 0; i < els.length; i++) if (els[i]! <= z + tolerance) best = i;
  return levels[best]?.id ?? levels[0]?.id ?? 'L1';
}

/** Which level an entity stands on. Hosted components (doors, windows) stand where their wall does. */
export function entityLevelId(levels: Level[], e: Entity, get: (id: string) => Entity | undefined): string {
  let cur: Entity | undefined = e;
  for (let hops = 0; cur && hops < 4; hops++) {
    if (!cur.parentId) break;
    cur = get(cur.parentId);
  }
  const id = (cur ?? e).level;
  return levels[levelIndex(levels, id)]?.id ?? levels[0]?.id ?? 'L1';
}
