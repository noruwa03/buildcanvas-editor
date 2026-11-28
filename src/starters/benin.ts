import type { AddSpec, SceneStore } from '../core/store';
import type { Entity, Params, Style, Vec2 } from '../core/types';

/**
 * Benin modern house: a contemporary courtyard villa on a walled plot.
 *
 * It borrows its plan from the compounds of Benin City. Rooms ring an open court, the roofs lean inward so that rain runs
 * into a stone basin in the middle, and a veranda on slender columns runs round the court. The finish is modern: cream
 * plaster outside, red-earth walls round the court, brass on the columns and the doors, a flat-roofed entrance block with
 * a balcony, a pool, a gatehouse and the services a house needs (power, water, drainage, solar).
 *
 * It is inspired by that tradition, not a copy of any building. Plan axes: x runs east, y runs south, the street is south.
 */

const K = {
  plaster: '#efe3cb',
  light: '#f5eee1',
  earth: '#b4593a',
  brass: '#c79a3f',
  coral: '#e0644c',
  roof: '#5d4a41',
  wood: '#a77a50',
  dark: '#4a2f20',
  sand: '#dcc9a6',
  steel: '#b4b9bc',
  black: '#2a2624',
};
const BRASS: Style = { fill: K.brass, metalness: 0.55, roughness: 0.35 };
const tone = (fill: string, rest: Omit<Style, 'fill'> = {}): Style => ({ fill, ...rest });
const FRAME_DARK: Style = { parts: { Frame: { fill: '#3a2f2a', metalness: 0.3, roughness: 0.45 } } };
const DOOR_ROOM: Style = { parts: { Frame: { fill: '#efe5d2' }, Leaf: { fill: K.wood } } };
const DOOR_BRASS: Style = { parts: { Frame: { fill: K.brass, metalness: 0.55, roughness: 0.35 }, Leaf: { fill: K.dark } } };

type Rest = Partial<Omit<Entity, 'id' | 'type'>>;

const rect = (x0: number, y0: number, x1: number, y1: number): Vec2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** The unit direction, the normal and the length of a wall. Components on the "front" face stand on the normal side. */
function frame(w: Entity) {
  const [a, b] = w.points as [Vec2, Vec2];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const d: Vec2 = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  const n: Vec2 = [-d[1], d[0]];
  return { a, d, n, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as Vec2 };
}
/** How far along the wall, from its first point, the plan point p lies. */
const along = (w: Entity, p: Vec2) => {
  const f = frame(w);
  return r3((p[0] - f.a[0]) * f.d[0] + (p[1] - f.a[1]) * f.d[1]);
};
/** True when the plan point lies on the front (normal) side of the wall. */
const inFront = (w: Entity, p: Vec2) => {
  const f = frame(w);
  return (p[0] - f.mid[0]) * f.n[0] + (p[1] - f.mid[1]) * f.n[1] > 0;
};

/** Where things are, for the faces that wall-mounted items and door swings point to. */
const ROOM = {
  kitchen: [-8.25, -5.9], dining: [-2, -5.9], lounge: [6.2, -5.9],
  bed1: [-8.9, -1.5], bath1: [-8.9, 2.3], bed2: [8.9, -1.5], bath2: [8.9, 2.3],
  study: [-8.25, 5.9], hall: [0, 5.9], cinema: [8.25, 5.9], foyer: [0, 11],
  courtN: [0, -3], courtS: [0, 3], courtW: [-6, 0], courtE: [6, 0],
  suite: [2.4, 11.5], landing: [-2.4, 11], outside: [0, 20],
} satisfies Record<string, Vec2>;

// ---- roof geometry shared by the four inward-sloping roofs and the walls under them
const PITCH = 12;
const T = Math.tan((PITCH * Math.PI) / 180);
const EAVE = 3.05; // top of the roof at its low edge, which hangs 0.3 m past the veranda columns
const SPAN = 6.25; // from the outer face of the wall to that low edge
const r2 = (n: number) => Math.round(n * 100) / 100;
const SHEET = 0.12 / Math.cos((PITCH * Math.PI) / 180); // the roof sheet's thickness, measured straight up
/** Where a wall's top stops so it ends inside the roof sheet over it, `d` metres in from the roof's low edge. */
const wallTop = (d: number) => r2(EAVE + d * T - SHEET / 2);
const H_OUT = wallTop(SPAN - 0.15); // the outer walls: their centre line is 0.15 m in from the roof's high edge
const H_IN = wallTop(1.9); // the walls round the courtyard, and the partitions that meet them

export function buildBeninHouse(store: SceneStore): void {
  const G = store.levelAbove(0);
  const U = store.levelAbove(1);
  const R = store.levelAbove(2);
  store.renameLevel(R, 'Roof terrace');

  const put = (type: string, o: Rest = {}) => store.add({ type, level: G, ...o } as AddSpec);
  const upper = (type: string, o: Rest = {}) => store.add({ type, level: U, ...o } as AddSpec);
  const at = (type: string, x: number, y: number, o: Rest = {}) => put(type, { x, y, ...o });

  const wall = (a: Vec2, b: Vec2, o: { h?: number; t?: number; name?: string; style?: Style; level?: string; z?: number } = {}) =>
    store.add({
      type: 'arch.wall',
      level: o.level ?? G,
      points: [a, b],
      params: { thickness: o.t ?? 0.2, height: o.h ?? 3 },
      ...(o.name ? { name: o.name } : {}),
      ...(o.style ? { style: o.style } : {}),
      ...(o.z ? { z: o.z } : {}),
    } as AddSpec);

  /** A component that stands on a wall. `toward` is a plan point on the side it should face. */
  const mount = (w: Entity, type: string, p: Vec2, toward: Vec2 | null, params: Params = {}, o: { name?: string; style?: Style } = {}) =>
    store.add({
      type,
      parentId: w.id,
      params: { offset: along(w, p), ...(toward ? { side: inFront(w, toward) ? 'front' : 'back' } : {}), ...params },
      ...(o.name ? { name: o.name } : {}),
      ...(o.style ? { style: o.style } : {}),
    } as AddSpec);
  const door = (w: Entity, p: Vec2, width: number, swingTo: Vec2, name: string, style: Style = DOOR_ROOM, height = 2.1) =>
    mount(w, 'arch.door', p, null, { width, height, flip: inFront(w, swingTo) }, { name, style });
  const win = (w: Entity, p: Vec2, width: number, o: { sill?: number; height?: number; name?: string } = {}) =>
    mount(w, 'arch.window', p, null, { width, sill: o.sill ?? 0.9, height: o.height ?? 1.4 }, { name: o.name ?? 'Window', style: FRAME_DARK });

  const floor = (name: string, x0: number, y0: number, x1: number, y1: number, fill: string) =>
    put('arch.slab', { name, points: rect(x0, y0, x1, y1), style: tone(fill) });
  const potted = (x: number, y: number, plant = 'fiddle', height = 1.3, o: Rest = {}) =>
    put('land.potted', { x, y, params: { plant, height }, ...o });
  const lamp = (x: number, y: number, z: number, name = 'Table lamp', shade = 0.3) => put('elec.lamp_table', { x, y, z, name, params: { shade } });
  const ceiling = (type: string, x0: number, y0: number, x1: number, y1: number, params: Params = {}, name = 'Ceiling') =>
    put(type, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: 2.8, name, params: { width: r3(x1 - x0), depth: r3(y1 - y0), ...params } });
  const fan = (x: number, y: number, name = 'Ceiling fan') => put('elec.fan', { x, y, z: 2.8, name, params: { span: 1.2, blades: 4 } });
  const unit = (x: number, y: number, w: number, d: number, h: number, name: string, fill: string, o: Rest = {}) =>
    put('arch.table', { x, y, name, params: { width: w, depth: d, height: h }, style: tone(fill), ...o });

  store.state.name = 'Benin modern house';
  store.setSettings({
    ground: K.sand,
    background: { type: 'linear', angle: 180, stops: [{ at: 0, color: '#fbf6ec' }, { at: 1, color: '#eadcc3' }] },
  });

  /* ------------------------------------------------------------------------------- the plot: ground, walls, gate */
  // The lawn, the paving and the deck tile the plot without overlapping, because each is a solid slab.
  put('land.paving', { name: 'Forecourt and drive', params: { style: 'blocks', thickness: 0.06 }, style: tone('#b9694a'), points: [[-9, 14.2], [11.15, 14.2], [11.15, 21], [3.5, 21], [3.5, 24.85], [-3.5, 24.85], [-3.5, 21], [-9, 21]] });
  put('land.lawn', { name: 'West lawn', points: [[-20.85, -4], [-11.15, -4], [-11.15, 8.15], [-5.65, 8.15], [-5.65, 14.2], [-9, 14.2], [-9, 21], [-3.5, 21], [-3.5, 24.85], [-20.85, 24.85]] });
  put('land.lawn', { name: 'East lawn', points: [[5.65, 8.15], [20.85, 8.15], [20.85, 24.85], [3.5, 24.85], [3.5, 21], [11.15, 21], [11.15, 14.2], [5.65, 14.2]] });
  put('land.lawn', { name: 'Back lawn', points: rect(-11.15, -14.85, 20.85, -8.15) });
  put('land.lawn', { name: 'Utility yard', params: { style: 'gravel' }, points: rect(-20.85, -14.85, -11.15, -4) });
  // Deck round the pool: four strips, so the pool and its border stay open to the water.
  const deck = (name: string, p: Vec2[]) => put('land.paving', { name, params: { style: 'tiles', thickness: 0.04 }, style: tone('#e4d6bb'), points: p });
  deck('Pool deck north', rect(11.15, -8.15, 20.85, -5.5));
  deck('Pool deck south', rect(11.15, 3.5, 20.85, 8.15));
  deck('Pool deck west', rect(11.15, -5.5, 14.3, 3.5));
  deck('Pool deck east', rect(18.7, -5.5, 20.85, 3.5));
  put('leisure.pool', { name: 'Swimming pool', points: rect(14.6, -5.2, 18.4, 3.2), params: { depth: 1.6, finish: 'aqua', coping: 0.3 } });

  wall([-21, -15], [21, -15], { t: 0.3, h: 2.4, name: 'North boundary wall', style: tone(K.earth) });
  const east = wall([21, -15], [21, 25], { t: 0.3, h: 2.4, name: 'East boundary wall', style: tone(K.earth) });
  const south = wall([21, 25], [-21, 25], { t: 0.3, h: 2.4, name: 'Street boundary wall', style: tone(K.earth) });
  const west = wall([-21, 25], [-21, -15], { t: 0.3, h: 2.4, name: 'West boundary wall', style: tone(K.earth) });
  mount(south, 'land.gate', [0, 25], null, { style: 'double', width: 4.4, height: 2.4 }, { name: 'Main gate', style: { parts: { 'Gate leaves': { fill: K.dark }, Pillars: { fill: K.earth }, 'Pillar caps': BRASS } } });
  mount(south, 'elec.cctv', [-4.4, 25], ROOM.outside, { mount: 2.3 }, { name: 'Gate camera west' });
  mount(south, 'elec.cctv', [4.4, 25], ROOM.outside, { mount: 2.3 }, { name: 'Gate camera east' });
  mount(east, 'elec.cctv', [21, -12.5], [10, -12.5], { mount: 2.3 }, { name: 'Boundary camera' });
  mount(west, 'elec.cctv', [-21, 18], [-10, 18], { mount: 2.3 }, { name: 'Boundary camera west' });

  /* -------------------------------------------------------------------------------------------- ground floor slabs */
  const finish = {
    kitchen: '#c8c3b9', dining: '#dccdb2', lounge: '#e6dbc8', bedroom: '#b98f63', bath: '#ced3d1',
    study: '#a77c55', hall: '#eadfc9', cinema: '#6d5b51', foyer: '#e3d6be',
  };
  floor('Kitchen', -11, -8, -5.5, -3.8, finish.kitchen);
  floor('Dining room', -5.5, -8, 1.5, -3.8, finish.dining);
  floor('Family lounge', 1.5, -8, 11, -3.8, finish.lounge);
  floor('Bedroom 1', -11, -3.8, -6.8, 0.8, finish.bedroom);
  floor('Bathroom 1', -11, 0.8, -6.8, 3.8, finish.bath);
  floor('Bedroom 2', 6.8, -3.8, 11, 0.8, finish.bedroom);
  floor('Bathroom 2', 6.8, 0.8, 11, 3.8, finish.bath);
  floor('Study', -11, 3.8, -5.5, 8, finish.study);
  floor('Hall', -5.5, 3.8, 5.5, 8, finish.hall);
  floor('Cinema', 5.5, 3.8, 11, 8, finish.cinema);
  floor('Entrance foyer', -5.5, 8, 5.5, 14, finish.foyer);

  /* ------------------------------------------------------------------------------------------------------- walls */
  const outer = tone(K.plaster);
  const court = tone(K.earth);
  const part = tone(K.light);
  const HI = H_IN;
  const wallN = wall([-11, -8], [11, -8], { t: 0.3, h: H_OUT, name: 'North wall', style: outer });
  const wallE = wall([11, -8], [11, 8], { t: 0.3, h: H_OUT, name: 'East wall', style: outer });
  const wallS1 = wall([11, 8], [5.5, 8], { t: 0.3, h: H_OUT, name: 'South wall east', style: outer });
  const hallWall = wall([-5.5, 8], [5.5, 8], { t: 0.2, h: 3, name: 'Hall to foyer wall', style: part });
  const wallS3 = wall([-5.5, 8], [-11, 8], { t: 0.3, h: H_OUT, name: 'South wall west', style: outer });
  const wallW = wall([-11, 8], [-11, -8], { t: 0.3, h: H_OUT, name: 'West wall', style: outer });

  const inNW = wall([-11, -3.8], [-6.8, -3.8], { h: HI, name: 'Kitchen to bedroom 1', style: part });
  const inNC = wall([-6.8, -3.8], [6.8, -3.8], { h: HI, name: 'North court wall', style: court });
  const inNE = wall([6.8, -3.8], [11, -3.8], { h: HI, name: 'Lounge to bedroom 2', style: part });
  const inSW = wall([-11, 3.8], [-6.8, 3.8], { h: HI, name: 'Bathroom 1 to study', style: part });
  const inSC = wall([-6.8, 3.8], [6.8, 3.8], { h: HI, name: 'South court wall', style: court });
  const inSE = wall([6.8, 3.8], [11, 3.8], { h: HI, name: 'Bathroom 2 to cinema', style: part });
  const inW = wall([-6.8, -3.8], [-6.8, 3.8], { h: HI, name: 'West court wall', style: court });
  const inE = wall([6.8, -3.8], [6.8, 3.8], { h: HI, name: 'East court wall', style: court });

  const pKD = wall([-5.5, -8], [-5.5, -3.8], { t: 0.15, h: HI, name: 'Kitchen to dining', style: part });
  const pDL = wall([1.5, -8], [1.5, -3.8], { t: 0.15, h: HI, name: 'Dining to lounge', style: part });
  const pB1 = wall([-11, 0.8], [-6.8, 0.8], { t: 0.15, h: HI, name: 'Bedroom 1 to bathroom', style: part });
  const pB2 = wall([6.8, 0.8], [11, 0.8], { t: 0.15, h: HI, name: 'Bedroom 2 to bathroom', style: part });
  const pSH = wall([-5.5, 3.8], [-5.5, 8], { t: 0.15, h: HI, name: 'Study to hall', style: part });
  const pHC = wall([5.5, 3.8], [5.5, 8], { t: 0.15, h: HI, name: 'Hall to cinema', style: part });

  // Entrance block: two storeys, flat roof, balcony.
  const blockW = wall([-5.5, 14], [-5.5, 8], { t: 0.3, h: 3, name: 'Block west wall', style: outer });
  const blockS = wall([5.5, 14], [-5.5, 14], { t: 0.3, h: 3, name: 'Front wall', style: court });
  const blockE = wall([5.5, 8], [5.5, 14], { t: 0.3, h: 3, name: 'Block east wall', style: outer });

  /* ---------------------------------------------------------------------------------------- doors and windows */
  // Outer walls. Each wall's first point decides which way "along" counts, and which side is the front.
  win(wallN, [-7.85, -8], 1.4, { sill: 1.1, height: 1.1, name: 'Kitchen window' });
  win(wallN, [-2, -8], 2.2, { sill: 0.8, height: 1.5, name: 'Dining window' });
  win(wallN, [3.4, -8], 1.6, { name: 'Lounge window west' });
  win(wallN, [10.1, -8], 1.2, { name: 'Lounge window east' });
  win(wallE, [11, -5.9], 1.4, { name: 'Lounge window side' });
  win(wallE, [11, -1.6], 1.4, { name: 'Bedroom 2 window' });
  win(wallE, [11, 2], 0.6, { sill: 1.5, height: 0.6, name: 'Bathroom 2 window' });
  win(wallS3, [-8.25, 8], 1.8, { name: 'Study window' });
  win(wallW, [-11, 5.9], 1.4, { name: 'Study window west' });
  win(wallW, [-11, 2], 0.6, { sill: 1.5, height: 0.6, name: 'Bathroom 1 window' });
  win(wallW, [-11, -1.6], 1.4, { name: 'Bedroom 1 window' });
  win(wallW, [-11, -6], 1.2, { name: 'Kitchen window west' });
  // Court walls: the doors to the veranda.
  door(inNC, [-6.1, -3.8], 0.9, ROOM.courtN, 'Kitchen door', DOOR_BRASS);
  door(inNC, [-2, -3.8], 2.4, ROOM.courtN, 'Dining patio door', DOOR_BRASS, 2.3);
  door(inNC, [3.4, -3.8], 2.4, ROOM.courtN, 'Lounge patio door', DOOR_BRASS, 2.3);
  door(inSC, [0, 3.8], 2.4, ROOM.courtS, 'Courtyard door', DOOR_BRASS, 2.3);
  door(inW, [-6.8, -0.1], 0.9, ROOM.courtW, 'Bedroom 1 door', DOOR_BRASS);
  door(inE, [6.8, -0.1], 0.9, ROOM.courtE, 'Bedroom 2 door', DOOR_BRASS);
  door(hallWall, [0, 8], 2, ROOM.foyer, 'Foyer door', DOOR_BRASS, 2.3);
  // Rooms.
  door(pKD, [-5.5, -5.2], 0.9, ROOM.dining, 'Kitchen to dining door');
  door(pDL, [1.5, -5.9], 2.2, ROOM.lounge, 'Dining to lounge doors', DOOR_ROOM, 2.3);
  door(pB1, [-7.9, 0.8], 0.8, ROOM.bath1, 'Bathroom 1 door');
  door(pB2, [7.9, 0.8], 0.8, ROOM.bath2, 'Bathroom 2 door');
  door(pSH, [-5.5, 5.2], 0.9, ROOM.hall, 'Study door');
  door(pHC, [5.5, 5.2], 0.9, ROOM.hall, 'Cinema door');
  // Entrance block, ground floor: the brass door with a tall light on each side.
  door(blockS, [0, 14], 1.8, ROOM.outside, 'Front door', DOOR_BRASS, 2.5);
  win(blockS, [-2.6, 14], 0.7, { sill: 0.3, height: 2.0, name: 'Front light west' });
  win(blockS, [2.6, 14], 0.7, { sill: 0.3, height: 2.0, name: 'Front light east' });
  win(blockW, [-5.5, 11], 1.4, { name: 'Foyer window west' });
  win(blockE, [5.5, 11], 1.4, { name: 'Foyer window east' });

  /* --------------------------------------------------------------------- veranda, court, basin and the four roofs */
  // Two round brass columns at the court corners and along the long sides; the roofs rest on them.
  const colH = r3(EAVE + 0.3 * T - 0.12 - 0.01);
  const columns: Vec2[] = [[-5.2, -2.2], [-2.6, -2.2], [0, -2.2], [2.6, -2.2], [5.2, -2.2], [-5.2, 2.2], [-2.6, 2.2], [0, 2.2], [2.6, 2.2], [5.2, 2.2], [-5.2, 0], [5.2, 0]];
  columns.forEach(([x, y], i) => put('struct.column', { x, y, name: `Veranda column ${i + 1}`, params: { section: 'round', width: 300, height: colH }, style: BRASS }));

  const courtPave = (name: string, p: Vec2[]) => put('land.paving', { name, params: { style: 'tiles', thickness: 0.04 }, style: tone('#cdbb98'), points: p });
  courtPave('Court paving north', rect(-6.7, -3.7, 6.7, -1.32));
  courtPave('Court paving south', rect(-6.7, 1.32, 6.7, 3.7));
  courtPave('Court paving west', rect(-6.7, -1.32, -2.52, 1.32));
  courtPave('Court paving east', rect(2.52, -1.32, 6.7, 1.32));
  put('land.pond', { name: 'Rain-water basin', points: rect(-2.2, -1, 2.2, 1), params: { depth: 0.5, freeboard: 0.1, coping: 0.3 } });
  at('land.palm', -3.7, 0, { name: 'Court palm west', params: { height: 5.6, canopy: 3.2, trunk: 0.24, lean: 0.4 } });
  at('land.palm', 3.7, 0, { name: 'Court palm east', params: { height: 5, canopy: 3, trunk: 0.22, lean: 0.4 }, rotation: 180 });
  for (const [x, y] of [[-4.3, -1.5], [4.3, -1.5], [-4.3, 1.5], [4.3, 1.5]] as Vec2[]) at('land.planter', x, y, { name: 'Court planter', params: { width: 1.3, depth: 0.5, height: 0.45, shrubs: 4 }, style: { parts: { Box: { fill: K.coral } } } });
  at('land.bench', -2.8, -3.35, { name: 'Veranda bench north', rotation: 180, params: { width: 1.8 } });
  at('land.bench', 2.8, 3.35, { name: 'Veranda bench south', rotation: 0, params: { width: 1.8 } });
  potted(-6.2, -3.2, 'areca', 1.5, { name: 'Veranda plant' });
  potted(6.2, 3.2, 'fiddle', 1.5, { name: 'Veranda plant' });
  potted(-6.2, 3.2, 'flowers', 0.9, { name: 'Veranda flowers' });
  potted(6.2, -3.2, 'flowers', 0.9, { name: 'Veranda flowers' });
  for (const [w, x, y, to] of [[inNC, -4.2, -3.8, ROOM.courtN], [inNC, 0, -3.8, ROOM.courtN], [inSC, -4.2, 3.8, ROOM.courtS], [inSC, 4.2, 3.8, ROOM.courtS]] as [Entity, number, number, Vec2][])
    mount(w, 'elec.light_wall', [x, y], to, { mount: 2 }, { name: 'Veranda wall light' });

  // The four roofs. Each is a shed roof that falls towards the court; where two meet they form a valley.
  const roofStyle = tone(K.roof, { roughness: 0.55 });
  const shed = (name: string, x: number, y: number, rotation: number, width: number) =>
    put('arch.roof_shed', { name, x, y, z: EAVE, rotation, params: { width, depth: SPAN, pitch: PITCH, overhang: 0, thickness: 0.12, gableFill: false }, style: roofStyle });
  shed('North roof', 0, -5.025, 0, 22.3);
  shed('South roof', 0, 5.025, 180, 22.3);
  shed('West roof', -8.025, 0, 270, 16.3);
  shed('East roof', 8.025, 0, 90, 16.3);

  /* ------------------------------------------------------------------------------------------------ kitchen */
  at('plumb.kitchen_sink', -7.85, -7.5, { name: 'Kitchen sink', params: { width: 2, bowls: 2 } });
  at('plumb.washer', -6.4, -7.5, { name: 'Washing machine' });
  unit(-10.4, -7.45, 0.75, 0.7, 1.85, 'Refrigerator', K.steel, { style: tone(K.steel, { metalness: 0.6, roughness: 0.35 }) });
  unit(-9.45, -7.5, 1, 0.65, 0.9, 'Cooker', K.black);
  unit(-8.2, -5.5, 2.4, 0.9, 0.92, 'Kitchen island', '#8a5a37');
  for (const x of [-9, -8.2, -7.4]) at('arch.chair', x, -4.75, { name: 'Stool', rotation: 180, params: { width: 0.4, depth: 0.4, height: 0.7 } });
  at('elec.pendant', -8.8, -5.5, { z: 2.8, name: 'Island pendant', params: { drop: 1.1, size: 0.35 } });
  at('elec.pendant', -7.6, -5.5, { z: 2.8, name: 'Island pendant', params: { drop: 1.1, size: 0.35 } });
  ceiling('arch.ceiling_flat', -10.9, -7.9, -5.6, -3.9, {}, 'Kitchen ceiling');
  at('elec.light_flush', -9.8, -4.9, { z: 2.8, name: 'Ceiling light' });
  potted(-10.4, -4.4, 'areca', 1.4);
  mount(wallN, 'elec.socket', [-5.9, -8], ROOM.kitchen, { gang: 2, mount: 1.1 }, { name: 'Counter sockets' });
  mount(pKD, 'elec.switch', [-5.5, -4.4], ROOM.kitchen, { mount: 1.2 }, { name: 'Light switch' });

  /* ------------------------------------------------------------------------------------------------- dining */
  unit(-2, -5.8, 2.4, 1, 0.75, 'Dining table', '#6b4429');
  for (const x of [-2.8, -2, -1.2]) {
    at('arch.chair', x, -6.65, { name: 'Dining chair', rotation: 0, params: { width: 0.45, depth: 0.45, height: 0.95 } });
    at('arch.chair', x, -4.95, { name: 'Dining chair', rotation: 180, params: { width: 0.45, depth: 0.45, height: 0.95 } });
  }
  at('arch.chair', -3.45, -5.8, { name: 'Dining chair', rotation: 270, params: { width: 0.45, depth: 0.45, height: 0.95 } });
  at('arch.chair', -0.55, -5.8, { name: 'Dining chair', rotation: 90, params: { width: 0.45, depth: 0.45, height: 0.95 } });
  unit(-2, -7.62, 2.2, 0.5, 0.85, 'Sideboard', '#6b4429');
  lamp(-2.9, -7.62, 0.85, 'Sideboard lamp');
  lamp(-1.1, -7.62, 0.85, 'Sideboard lamp');
  at('elec.chandelier', -2, -5.8, { z: 2.8, name: 'Dining chandelier', params: { diameter: 1.1, arms: 8, drop: 0.8 }, style: { fill: K.brass, metalness: 0.5 } });
  ceiling('arch.ceiling_flat', -5.4, -7.9, 1.4, -3.9, {}, 'Dining ceiling');
  mount(wallN, 'elec.ac_split', [0.4, -8], ROOM.dining, { width: 0.9, mount: 2.2 }, { name: 'Dining air conditioner' });
  mount(wallN, 'elec.socket', [-4.6, -8], ROOM.dining, { mount: 0.35 }, { name: 'Socket' });
  potted(0.9, -7.4, 'fiddle', 1.6);
  potted(-5, -4.3, 'snake', 1);

  /* ------------------------------------------------------------------------------------------------- lounge */
  at('elec.tv', 7.6, -7.55, { name: 'Lounge TV', params: { size: 65, base: 'unit' } });
  at('arch.sofa', 7.6, -4.85, { name: 'Lounge sofa', rotation: 180, params: { width: 3 }, style: tone(K.coral, { roughness: 0.9 }) });
  at('arch.sofa', 2.35, -5.9, { name: 'Side sofa', rotation: 270, params: { width: 2.1 }, style: tone('#d8a548', { roughness: 0.9 }) });
  at('arch.sofa', 10.3, -5.9, { name: 'Armchair', rotation: 90, params: { width: 1 }, style: tone('#d8a548', { roughness: 0.9 }) });
  unit(7.6, -6.1, 1.4, 0.7, 0.4, 'Coffee table', K.brass, { style: BRASS });
  at('elec.lamp_floor', 10.2, -7.4, { name: 'Floor lamp' });
  at('elec.lamp_floor', 2.2, -7.4, { name: 'Floor lamp' });
  fan(4.6, -5.9, 'Lounge fan west');
  fan(9, -5.9, 'Lounge fan east');
  ceiling('arch.ceiling_tray', 1.6, -7.9, 10.8, -3.9, { border: 0.5, step: 0.18, cove: true }, 'Lounge tray ceiling');
  mount(wallN, 'elec.ac_split', [5.4, -8], ROOM.lounge, { width: 0.9, mount: 2.2 }, { name: 'Lounge air conditioner' });
  mount(wallN, 'elec.socket', [6.2, -8], ROOM.lounge, { gang: 2, mount: 0.35 }, { name: 'TV sockets' });
  potted(10.3, -4.5, 'fiddle', 1.7);
  potted(2.2, -4.45, 'areca', 1.4);
  mount(inNE, 'elec.switch', [8.4, -3.8], ROOM.lounge, { gang: 3, mount: 1.2 }, { name: 'Lounge switches' });

  /* ----------------------------------------------------------------------------------------- bedroom 1 and bath */
  bedroom(-1);
  bathroom(-1);
  /* ----------------------------------------------------------------------------------------- bedroom 2 and bath */
  bedroom(1);
  bathroom(1);

  /** Both bedrooms are the same room, turned about the court. side -1 is the west wing, 1 is the east wing. */
  function bedroom(side: -1 | 1) {
    const sx = (x: number) => side * x; // mirror a west-wing x
    const head = side === -1 ? 270 : 90;
    const w = side === -1 ? inW : inE;
    const outerWall = side === -1 ? wallW : wallE;
    const room: Vec2 = side === -1 ? ROOM.bed1 : ROOM.bed2;
    const n = side === -1 ? 'Bedroom 1' : 'Bedroom 2';
    at('arch.bed', sx(9.75), -1.6, { name: `${n} bed`, rotation: head, params: { width: 1.8, depth: 2, height: 0.55 }, style: { parts: { Pillows: { fill: '#f6efe2' }, Mattress: { fill: '#f0e6d4' }, Frame: { fill: K.dark } } } });
    for (const y of [-2.85, -0.35]) {
      unit(sx(10.55), y, 0.45, 0.4, 0.5, `${n} bedside table`, K.dark);
      lamp(sx(10.55), y, 0.5, `${n} bedside lamp`, 0.25);
    }
    unit(sx(8.8), 0.4, 2.6, 0.6, 2.1, `${n} wardrobe`, K.wood);
    at('arch.sofa', sx(7.4), -3.2, { name: `${n} armchair`, rotation: side === -1 ? 180 : 180, params: { width: 0.9 }, style: tone('#d8a548', { roughness: 0.9 }) });
    mount(w, 'elec.tv_wall', [sx(6.8), -1.9], room, { size: 50, mount: 1 }, { name: `${n} TV` });
    fan(sx(8.85), -1.6, `${n} fan`);
    ceiling('arch.ceiling_flat', side === -1 ? -10.9 : 6.9, -3.7, side === -1 ? -6.9 : 10.9, 0.7, {}, `${n} ceiling`);
    mount(outerWall, 'elec.ac_split', [sx(11), -0.2], room, { width: 0.8, mount: 2.3 }, { name: `${n} air conditioner` });
    potted(sx(7.3), -3.3 + 0.6, 'snake', 1.1, { name: `${n} plant` });
    mount(side === -1 ? pB1 : pB2, 'elec.socket', [sx(7.4), 0.8], room, { mount: 0.35 }, { name: 'Socket' });
  }

  function bathroom(side: -1 | 1) {
    const sx = (x: number) => side * x;
    const room: Vec2 = side === -1 ? ROOM.bath1 : ROOM.bath2;
    const outerWall = side === -1 ? wallW : wallE;
    const n = side === -1 ? 'Bathroom 1' : 'Bathroom 2';
    at('plumb.shower', sx(10.3), 3.25, { name: `${n} shower`, rotation: 0 });
    at('plumb.wc', sx(8.7), 3.35, { name: `${n} toilet`, rotation: 180 });
    at('plumb.basin', sx(7.4), 3.45, { name: `${n} basin`, rotation: 180, params: { style: 'vanity', width: 0.9 } });
    mount(outerWall, 'plumb.heater', [sx(11), 3.3], room, { mount: 1.7 }, { name: `${n} water heater` });
    at('elec.light_flush', sx(8.85), 2.3, { z: 2.8, name: `${n} light`, params: { size: 0.35 } });
    ceiling('arch.ceiling_flat', side === -1 ? -10.9 : 6.9, 0.9, side === -1 ? -6.9 : 10.9, 3.7, { cornice: false }, `${n} ceiling`);
  }

  /* --------------------------------------------------------------------------------------------------- study */
  unit(-8.2, 7.4, 1.8, 0.75, 0.75, 'Study desk', K.dark);
  at('arch.chair', -8.2, 6.55, { name: 'Desk chair', rotation: 0, params: { width: 0.5, depth: 0.5, height: 1 } });
  lamp(-9, 7.4, 0.75, 'Desk lamp');
  unit(-10.6, 5.7, 0.35, 2.8, 2.1, 'Bookshelf', K.wood);
  at('arch.sofa', -6.5, 5, { name: 'Reading chair', rotation: 90, params: { width: 0.95 }, style: tone('#d8a548', { roughness: 0.9 }) });
  at('elec.lamp_floor', -6.3, 6.4, { name: 'Reading lamp' });
  fan(-8.2, 5.9, 'Study fan');
  ceiling('arch.ceiling_coffered', -10.9, 3.9, -5.6, 7.9, { cell: 0.9 }, 'Study coffered ceiling');
  mount(wallS3, 'elec.ac_split', [-6.4, 8], ROOM.study, { width: 0.8, mount: 2.3 }, { name: 'Study air conditioner' });
  mount(pSH, 'elec.socket', [-5.5, 7.3], ROOM.study, { mount: 0.35 }, { name: 'Desk socket' });
  potted(-10.3, 7.2, 'fiddle', 1.5);

  /* ---------------------------------------------------------------------------------------------------- hall */
  unit(-3.2, 7.7, 2, 0.45, 0.85, 'Hall console', K.dark);
  unit(3.2, 7.7, 2, 0.45, 0.85, 'Hall console', K.dark);
  lamp(-3.9, 7.7, 0.85, 'Console lamp');
  lamp(3.9, 7.7, 0.85, 'Console lamp');
  unit(0, 6, 1, 1, 0.75, 'Centre table', K.brass, { style: BRASS });
  put('land.potted', { x: 0, y: 6, z: 0.75, name: 'Centre flowers', params: { plant: 'flowers', height: 0.7, pot: 0.3 } });
  at('elec.chandelier', -2.7, 5.9, { z: 2.8, name: 'Hall chandelier west', params: { diameter: 1.2, arms: 8, drop: 0.7 }, style: { fill: K.brass, metalness: 0.5 } });
  at('elec.chandelier', 2.7, 5.9, { z: 2.8, name: 'Hall chandelier east', params: { diameter: 1.2, arms: 8, drop: 0.7 }, style: { fill: K.brass, metalness: 0.5 } });
  ceiling('arch.ceiling_coffered', -5.4, 3.9, 5.4, 7.9, { cell: 1.2 }, 'Hall coffered ceiling');
  mount(pSH, 'elec.db', [-5.5, 4.6], ROOM.hall, { ways: 18, mount: 1.4 }, { name: 'Main distribution board' });
  potted(5, 4.4, 'areca', 1.6);
  potted(-5, 4.4, 'areca', 1.6);
  potted(5, 7.4, 'fiddle', 1.7);
  potted(-5, 7.4, 'fiddle', 1.7);

  /* ------------------------------------------------------------------------------------------------- cinema */
  mount(wallE, 'elec.tv_wall', [11, 5.9], ROOM.cinema, { size: 85, mount: 0.8 }, { name: 'Cinema screen' });
  at('arch.sofa', 7.3, 5.9, { name: 'Cinema sofa', rotation: 270, params: { width: 2.6 }, style: tone('#7a2f26', { roughness: 0.9 }) });
  at('arch.sofa', 7.3, 4.3, { name: 'Cinema armchair', rotation: 270, params: { width: 0.95 }, style: tone('#7a2f26', { roughness: 0.9 }) });
  at('arch.sofa', 7.3, 7.5, { name: 'Cinema armchair', rotation: 270, params: { width: 0.95 }, style: tone('#7a2f26', { roughness: 0.9 }) });
  at('elec.downlights', 8.25, 5.9, { z: 2.8, name: 'Cinema downlights', params: { cols: 3, rows: 2, spacing: 1.2 } });
  ceiling('arch.ceiling_beams', 5.65, 3.9, 10.85, 7.9, { spacing: 1.1 }, 'Cinema beam ceiling');
  mount(wallS1, 'elec.ac_split', [8, 8], ROOM.cinema, { width: 0.9, mount: 2.3 }, { name: 'Cinema air conditioner' });
  potted(10.3, 4.3, 'fiddle', 1.5);

  /* --------------------------------------------------------------------------------- foyer and the upper floor */
  at('arch.stairs', -4.75, 11.1, { name: 'Main stairs', rotation: 270, params: { width: 1.1, steps: 17, rise: 0.1765, run: 0.27 }, style: tone(K.wood) });
  unit(3.5, 8.45, 1.6, 0.4, 0.85, 'Foyer console', K.dark);
  lamp(3.0, 8.45, 0.85, 'Foyer lamp');
  at('arch.sofa', 3.2, 13.3, { name: 'Foyer bench', rotation: 180, params: { width: 1.6 }, style: tone('#d8a548', { roughness: 0.9 }) });
  at('elec.chandelier', 0.5, 11, { z: 2.8, name: 'Foyer chandelier', params: { diameter: 1.4, arms: 10, drop: 1 }, style: { fill: K.brass, metalness: 0.5 } });
  ceiling('arch.ceiling_flat', -5.3, 8.15, 5.3, 13.85, {}, 'Foyer ceiling');
  mount(blockS, 'elec.light_wall', [-1.6, 14], ROOM.outside, { mount: 2.2 }, { name: 'Porch light' });
  mount(blockS, 'elec.light_wall', [1.6, 14], ROOM.outside, { mount: 2.2 }, { name: 'Porch light' });
  mount(blockS, 'elec.cctv', [-5, 14], ROOM.outside, { mount: 2.6 }, { name: 'Porch camera' });
  potted(4.6, 9.1, 'fiddle', 1.8);
  potted(-3.3, 13.3, 'areca', 1.4);
  potted(4.6, 13.3, 'snake', 1.1);
  mount(blockE, 'elec.socket', [5.5, 12.5], ROOM.foyer, { mount: 0.35 }, { name: 'Foyer socket' });

  // First floor: a landing with a lounge, and the main bedroom with its bathroom.
  const upSlab: Vec2[] = [[-5.5, 8], [5.5, 8], [5.5, 14], [-4.1, 14], [-4.1, 8.8], [-5.5, 8.8]];
  store.add({ type: 'arch.slab', level: U, name: 'First floor', points: upSlab, style: tone('#b98f63') } as AddSpec);
  store.add({ type: 'arch.slab', level: U, name: 'Balcony', points: rect(-5.5, 14, 5.5, 15.8), style: tone('#e3d6be') } as AddSpec);
  const uN = wall([-5.5, 8], [5.5, 8], { t: 0.3, h: 3, level: U, name: 'First floor north wall', style: outer });
  const uE = wall([5.5, 8], [5.5, 14], { t: 0.3, h: 3, level: U, name: 'First floor east wall', style: outer });
  const uS = wall([5.5, 14], [-5.5, 14], { t: 0.3, h: 3, level: U, name: 'First floor front wall', style: court });
  const uW = wall([-5.5, 14], [-5.5, 8], { t: 0.3, h: 3, level: U, name: 'First floor west wall', style: outer });
  const uP = wall([-0.3, 8], [-0.3, 14], { t: 0.15, h: 3, level: U, name: 'Landing to bedroom', style: part });
  const eW = wall([2.9, 8], [2.9, 10.4], { t: 0.12, h: 3, level: U, name: 'Ensuite west wall', style: part });
  wall([2.9, 10.4], [5.5, 10.4], { t: 0.12, h: 3, level: U, name: 'Ensuite south wall', style: part });
  door(uS, [2.8, 14], 2, ROOM.outside, 'Bedroom balcony door', DOOR_BRASS, 2.3);
  door(uS, [-2.8, 14], 2, ROOM.outside, 'Landing balcony door', DOOR_BRASS, 2.3);
  win(uW, [-5.5, 11.8], 1.4, { name: 'Landing window' });
  win(uE, [5.5, 12.2], 1.4, { name: 'Bedroom window' });
  win(uE, [5.5, 9.3], 0.6, { sill: 1.5, height: 0.6, name: 'Ensuite window' });
  door(uP, [-0.3, 11.2], 0.9, ROOM.suite, 'Bedroom door');
  door(eW, [2.9, 9.2], 0.8, ROOM.suite, 'Ensuite door');
  // Landing lounge.
  mount(uP, 'elec.tv_wall', [-0.3, 12.2], ROOM.landing, { size: 55, mount: 1 }, { name: 'Landing TV' });
  upper('arch.sofa', { x: -2.9, y: 12.2, rotation: 270, name: 'Landing sofa', params: { width: 2.2 }, style: tone(K.coral, { roughness: 0.9 }) });
  upper('arch.table', { x: -2.5, y: 9.7, name: 'Landing table', params: { width: 0.8, depth: 0.8, height: 0.5 }, style: tone(K.brass, { metalness: 0.55 }) });
  upper('land.potted', { x: -3.4, y: 13.4, name: 'Landing plant', params: { plant: 'fiddle', height: 1.5 } });
  upper('elec.fan', { x: -2.4, y: 11.2, z: 2.8, name: 'Landing fan', params: { span: 1.1 } });
  upper('arch.ceiling_flat', { x: -2.25, y: 11.1, z: 2.8, name: 'Landing ceiling', params: { width: 4.4, depth: 5.7 } });
  // Main bedroom.
  upper('arch.bed', { x: 4.2, y: 12.2, rotation: 90, name: 'Main bed', params: { width: 1.9, depth: 2.1, height: 0.55 }, style: { parts: { Pillows: { fill: '#f6efe2' }, Mattress: { fill: '#f0e6d4' }, Frame: { fill: K.dark } } } });
  for (const y of [10.9, 13.5]) {
    upper('arch.table', { x: 5.15, y, name: 'Bedside table', params: { width: 0.4, depth: 0.45, height: 0.5 }, style: tone(K.dark) });
    upper('elec.lamp_table', { x: 5.15, y, z: 0.5, name: 'Bedside lamp', params: { shade: 0.25 } });
  }
  upper('arch.table', { x: 1.3, y: 8.45, name: 'Main wardrobe', params: { width: 2.4, depth: 0.6, height: 2.1 }, style: tone(K.wood) });
  upper('arch.sofa', { x: 0.8, y: 13.2, rotation: 180, name: 'Bedroom chair', params: { width: 0.95 }, style: tone('#d8a548', { roughness: 0.9 }) });
  upper('elec.fan', { x: 2.4, y: 12, z: 2.8, name: 'Bedroom fan', params: { span: 1.2 } });
  upper('arch.ceiling_tray', { x: 2.65, y: 12.2, z: 2.8, name: 'Bedroom tray ceiling', params: { width: 5.1, depth: 3.6, border: 0.4, step: 0.15 } });
  mount(uN, 'elec.ac_split', [1.3, 8], ROOM.suite, { width: 0.9, mount: 2.3 }, { name: 'Bedroom air conditioner' });
  // Ensuite.
  upper('plumb.shower', { x: 3.5, y: 8.7, name: 'Ensuite shower' });
  upper('plumb.wc', { x: 4.55, y: 8.5, name: 'Ensuite toilet' });
  upper('plumb.basin', { x: 5.05, y: 9.6, rotation: 90, name: 'Ensuite basin', params: { style: 'vanity', width: 0.8 } });
  // Balcony: a rail, a little table and plants, standing on slim brass columns that rise from the porch.
  for (const [a, b] of [[[-5.35, 15.7], [5.35, 15.7]], [[-5.35, 14.15], [-5.35, 15.7]], [[5.35, 14.15], [5.35, 15.7]]] as [Vec2, Vec2][])
    upper('land.fence', { points: [a, b], name: 'Balcony rail', params: { style: 'railing', height: 1.05 }, style: BRASS });
  upper('land.fence', { points: [[-4.1, 8.8], [-4.1, 14]], name: 'Stair rail', params: { style: 'railing', height: 1 }, style: BRASS });
  upper('land.patio', { x: 0, y: 15, name: 'Balcony table', params: { table: 0.8, chairs: 2, umbrella: false } });
  upper('land.potted', { x: -4.6, y: 15.2, name: 'Balcony plant', params: { plant: 'areca', height: 1.2 } });
  upper('land.potted', { x: 4.6, y: 15.2, name: 'Balcony plant', params: { plant: 'flowers', height: 0.8 } });
  for (const x of [-4.6, -1.55, 1.55, 4.6]) at('struct.column', x, 15.55, { name: 'Porch column', params: { section: 'round', width: 320, height: 2.8 }, style: BRASS });
  // Flat roof with a parapet, and solar panels on it.
  upper('arch.roof_flat', { x: 0, y: 11, z: 3, name: 'Block roof', params: { width: 11.3, depth: 6.3, overhang: 0.15, thickness: 0.15, parapet: 0.55 }, style: tone(K.plaster) });
  // The roof is a level of its own, so the plan of the bedroom floor stays clear of what stands on the roof.
  const roofTop = (type: string, o: Rest) => store.add({ type, level: R, ...o } as AddSpec);
  roofTop('elec.solar', { x: 0, y: 11.4, z: 0.15, name: 'Roof solar array', params: { cols: 4, rows: 2, tilt: 12 } });
  roofTop('plumb.tank', { x: 4.1, y: 8.9, z: 0.15, name: 'Roof water tank', params: { diameter: 1.3, height: 1.4 } });
  roofTop('elec.ac_outdoor', { x: -4.2, y: 8.9, z: 0.15, name: 'Outdoor AC unit', params: { width: 0.9 } });
  roofTop('elec.ac_outdoor', { x: -3, y: 8.9, z: 0.15, name: 'Outdoor AC unit', params: { width: 0.9 } });
  roofTop('land.potted', { x: -4.6, y: 13.2, z: 0.15, name: 'Terrace plant', params: { plant: 'succulent', height: 0.8, pot: 0.45 } });
  roofTop('land.potted', { x: 4.6, y: 13.2, z: 0.15, name: 'Terrace plant', params: { plant: 'succulent', height: 0.8, pot: 0.45 } });

  /* ------------------------------------------------------------------------------------- the pool and the deck */
  for (const [x, y, name] of [[12.6, -3.6, 'Lounger'], [12.6, -1.2, 'Lounger'], [19.7, -1.2, 'Lounger']] as [number, number, string][])
    at('leisure.lounger', x, y, { name, rotation: 0 });
  at('leisure.parasol', 12.9, -2.4, { name: 'Pool parasol', params: { diameter: 2.6 } });
  at('leisure.lounger', 15.3, -7, { name: 'Lounger', rotation: 90 });
  at('leisure.lounger', 17.7, -7, { name: 'Lounger', rotation: 90 });
  at('leisure.parasol', 16.5, -7.5, { name: 'Pool parasol', params: { diameter: 3 } });
  at('land.pergola', 16.2, 6, { name: 'Pool pergola', params: { width: 5.4, depth: 3.4, height: 2.7, slats: 12 }, style: { parts: { Posts: { fill: K.brass }, Beams: { fill: K.dark }, Slats: { fill: K.dark } } } });
  at('land.patio', 15.2, 6, { name: 'Patio set', params: { table: 1.3, chairs: 4, umbrella: false } });
  at('land.bbq', 19.2, 6.8, { name: 'BBQ grill', rotation: 180 });
  at('plumb.tap', 20.4, 4.6, { name: 'Outdoor tap' });
  at('land.lamp_post', 13.2, 4.6, { name: 'Deck light', params: { style: 'bollard', height: 0.8 } });
  at('land.lamp_post', 19.6, -5.9, { name: 'Deck light', params: { style: 'bollard', height: 0.8 } });
  at('land.lamp_post', 12.3, -7.7, { name: 'Deck light', params: { style: 'bollard', height: 0.8 } });
  at('land.palm', 12.4, 7.4, { name: 'Deck palm', params: { height: 5, canopy: 3.6 } });
  at('land.palm', 20, -7.6, { name: 'Deck palm', params: { height: 6, canopy: 4 } });
  for (const [x, y] of [[11.7, 0.6], [11.7, -5.2]] as Vec2[]) potted(x, y, 'flowers', 0.9, { name: 'Deck plant' });
  at('elec.ac_outdoor', 11.5, -2.2, { name: 'Outdoor AC unit', rotation: 90 });
  at('elec.ac_outdoor', 11.5, -0.9, { name: 'Outdoor AC unit', rotation: 90 });

  /* ---------------------------------------------------------------------------- gatehouse, carport, drive and trees */
  const gz = 0.08; // a little plinth, so the floor shows above the lawn it stands on
  put('arch.slab', { name: 'Gatehouse floor', points: rect(5.2, 22.2, 7.6, 24.6), z: gz, style: tone('#d9c7a3') });
  const gN = wall([5.2, 22.2], [7.6, 22.2], { h: 2.6, name: 'Gatehouse north', style: outer, z: gz });
  const gE = wall([7.6, 22.2], [7.6, 24.6], { h: 2.6, name: 'Gatehouse east', style: outer, z: gz });
  wall([7.6, 24.6], [5.2, 24.6], { h: 2.6, name: 'Gatehouse south', style: outer, z: gz });
  const gW = wall([5.2, 24.6], [5.2, 22.2], { h: 2.6, name: 'Gatehouse west', style: outer, z: gz });
  door(gW, [5.2, 23.4], 0.8, [4.5, 23.4], 'Gatehouse door', DOOR_BRASS);
  win(gN, [6.4, 22.2], 1, { sill: 1, height: 0.9, name: 'Gatehouse window' });
  win(gE, [7.6, 23.4], 1, { sill: 1, height: 0.9, name: 'Gatehouse window side' });
  put('arch.roof_pyramid', { name: 'Gatehouse roof', x: 6.4, y: 23.4, z: gz + 2.6, params: { width: 3.2, depth: 3.2, pitch: 28, overhang: 0.4 }, style: roofStyle });
  at('arch.table', 6.5, 23.6, { name: 'Guard desk', z: gz, params: { width: 1, depth: 0.5, height: 0.8 }, style: tone(K.wood) });
  at('arch.chair', 6.5, 23.0, { name: 'Guard chair', z: gz, rotation: 180 });
  at('elec.light_flush', 6.4, 23.4, { z: gz + 2.55, name: 'Gatehouse light', params: { size: 0.3 } });

  at('land.pergola', 7.8, 17.6, { name: 'Carport', params: { width: 3.8, depth: 6.2, height: 2.6, roof: true, slats: 6 }, style: { parts: { Posts: { fill: K.brass }, Beams: { fill: K.dark } } } });
  at('land.car', 7.8, 17.6, { name: 'SUV', rotation: 180, params: { body: 'suv', color: '#27312d' } });
  at('land.car', -5.2, 18.2, { name: 'Sedan', rotation: 90, params: { body: 'sedan', color: '#ece5d8' } });
  for (const [x, y] of [[-4.5, 23.2], [4.5, 20.2], [-4.5, 19.2], [-8.6, 15.4], [10.4, 14.9]] as Vec2[])
    at('land.lamp_post', x, y, { name: 'Drive light', params: { style: 'lantern', height: 3 }, style: { parts: { Pole: { fill: K.black } } } });
  for (const x of [-4.6, -1.55, 1.55, 4.6]) at('land.lamp_post', x, 14.9, { name: 'Porch bollard', params: { style: 'bollard', height: 0.7 } });
  put('land.path', { points: [[-9, 16.8], [-14.5, 16.8]], name: 'West path', params: { width: 1.3, style: 'blocks' } });
  put('land.path', { points: [[11.4, 12], [14.5, 12]], name: 'East path', params: { width: 1.3, style: 'blocks' } });
  put('land.bed', { name: 'Front bed west', points: rect(-9, 24, -4.2, 24.8), params: { planting: 'flowers', height: 0.4 } });
  put('land.bed', { name: 'Drive bed', points: rect(11.5, 18.2, 12.7, 20.6), params: { planting: 'shrubs', height: 0.6 } });
  put('land.bed', { name: 'Back bed', points: rect(-9, -13.6, 9, -12.2), params: { planting: 'both', height: 0.5 } });

  // Trees: a big shade tree in the front lawn, fruit trees and palms in the west garden, palms along the back.
  at('land.tree', -14.8, 19.2, { name: 'Shade tree', params: { height: 9, canopy: 7.5, trunk: 0.5, shape: 'umbrella' } });
  at('land.tree', 15.5, 17.5, { name: 'Shade tree east', params: { height: 8, canopy: 6.5, trunk: 0.45, shape: 'round' } });
  at('land.tree', -16.2, 9.5, { name: 'Mango tree', params: { height: 10, canopy: 8, trunk: 0.6, shape: 'round' } });
  at('land.tree', -14.2, 3.2, { name: 'Orange tree', params: { height: 4.6, canopy: 3.6, trunk: 0.25, shape: 'round' } });
  at('land.tree', -18.6, 2.2, { name: 'Lemon tree', params: { height: 4.2, canopy: 3.2, trunk: 0.22, shape: 'oval' } });
  at('land.tree', -13.6, 14.6, { name: 'Pawpaw tree', params: { height: 4.8, canopy: 2.6, trunk: 0.2, shape: 'oval' } });
  for (const [x, y, h] of [[-19.4, 14.2, 7], [-17.6, 22.4, 6.4], [-11.2, 23.2, 6.6], [18.8, 22.6, 6.8], [19.4, 12.8, 6.2], [13.4, 23.4, 5.8]] as [number, number, number][])
    at('land.palm', x, y, { name: 'Palm', rotation: Math.abs(Math.round(x * 37)) % 360, params: { height: h, canopy: 4.4 } });
  for (const [x, y, h] of [[-9.5, -13.4, 6.4], [-3.2, -13.8, 7], [3.6, -13.5, 6.6], [9.8, -13.7, 7.2], [-19.6, -2, 5.8]] as [number, number, number][])
    at('land.palm', x, y, { name: 'Back palm', rotation: Math.abs(Math.round(x * 53)) % 360, params: { height: h, canopy: 4.2 } });
  for (const [x, y] of [[-12.4, 0.5], [-12.4, 6.3], [-10.2, 16.2], [11.2, 9.4], [9.8, 21.8], [-9.5, 21.8], [-18.4, 18.2], [-16.8, -2.8]] as Vec2[])
    at('land.shrub', x, y, { name: 'Flowering shrub', params: { height: 1.1, width: 1.4, flowers: true } });
  at('land.fountain', -15.3, -0.9, { name: 'Garden fountain', params: { diameter: 2.6, height: 1.8, tiers: 2 } });
  at('land.bench', -12.9, 11.5, { name: 'Garden bench', rotation: 90, params: { width: 1.7 } });
  at('land.bench', -17.5, 6.4, { name: 'Garden bench', rotation: 270, params: { width: 1.7 } });
  at('land.lamp_post', -13, 7.2, { name: 'Garden light', params: { style: 'lantern', height: 2.6 } });
  at('land.lamp_post', -13.8, 20, { name: 'Garden light', params: { style: 'lantern', height: 2.6 } });
  put('land.hedge', { name: 'West hedge', points: [[-20.1, 4], [-20.1, 24]], params: { width: 0.8, height: 1.6 } });
  put('land.hedge', { name: 'East hedge', points: [[20.1, 10], [20.1, 24]], params: { width: 0.8, height: 1.6 } });
  put('land.hedge', { name: 'Back hedge', points: [[-9, -14.2], [9, -14.2]], params: { width: 0.8, height: 1.5 } });

  /* --------------------------------------------------------------------------------- utilities: water, power, waste */
  at('plumb.tank_stand', -14.5, -12.3, { name: 'Overhead water tank', params: { diameter: 1.9, height: 1.8, stand: 4 } });
  at('plumb.borehole', -18.4, -10.6, { name: 'Borehole', params: { depth: 80, apron: 1.6 } });
  at('plumb.tank', -17.5, -13, { name: 'Ground water tank', params: { diameter: 1.8, height: 1.6 } });
  at('elec.generator', -18, -6.3, { name: 'Generator', rotation: 90, params: { rating: 30, width: 2.2, depth: 0.9 } });
  at('plumb.septic', -14.2, -6.8, { name: 'Septic tank', params: { width: 3, depth: 2, tankDepth: 2 } });
  at('plumb.manhole', -14.2, -5.1, { name: 'Manhole' });
  at('plumb.manhole', -11.9, -9.2, { name: 'Inspection chamber' });
  at('elec.pole', -15.5, 26.9, { name: 'Utility pole', params: { height: 9, arms: 2 } });
  const pipe = (name: string, a: Vec2, b: Vec2, service: string, diameter: number) =>
    put('plumb.pipe', { name, points: [a, b], z: -0.5, params: { service, diameter } });
  pipe('Cold supply 1', [-14.5, -12.3], [-14.5, -9.2], 'cold', 32);
  pipe('Cold supply 2', [-14.5, -9.2], [-7.85, -9.2], 'cold', 32);
  pipe('Cold supply 3', [-7.85, -9.2], [-7.85, -7.6], 'cold', 25);
  pipe('Kitchen drain', [-9.8, -7.1], [-14.2, -7.1], 'drain', 110);
  pipe('Bathroom drain', [-10.3, 3.5], [-14.2, 3.5], 'drain', 110);
  pipe('Septic link', [-14.2, 3.5], [-14.2, -5.1], 'drain', 110);
  put('elec.conduit', { name: 'Generator feed', points: [[-18, -6.3], [-11.8, -6.3]], z: -0.5, params: { diameter: 50 } });
  // A conduit is a straight run, so the mains feed is two: from the pole up the west lawn, then across to the board in the hall.
  put('elec.conduit', { name: 'Mains feed', points: [[-15.5, 26.9], [-15.5, 4.6]], z: -0.5, params: { diameter: 50 } });
  put('elec.conduit', { name: 'Mains feed to board', points: [[-15.5, 4.6], [-5.9, 4.6]], z: -0.5, params: { diameter: 50 } });

  store.state.activeLevel = G;
}
