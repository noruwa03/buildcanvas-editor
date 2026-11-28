/**
 * Oil and gas: the well (casing, tubing, packers, perforations, a directional path, the drill string and a kick), rock
 * layers, the wellhead and pressure-control equipment, the rig and site, the mud system and production facilities.
 *
 * Everything is idealised for planning, teaching and communicating a design. It is not operational advice and it does
 * not replace the engineering a real well needs.
 */
import type { Pack, TemplateApi, TemplateDef, Vec2 } from '../core/types';
import { rad } from './props';
import { pathStats, resolvePath, surveyOf, type PathSpec } from './oil-math';
import { strata, well } from './oil-well';
import { wellheadComponents } from './oil-wellhead';
import { rigComponents } from './oil-rig';
import { processComponents } from './oil-process';

type Params = Record<string, number | string | boolean>;

/** Where a well ends up on the plan, from its path settings and the direction it is drilled. */
function endpoint(p: Params, azimuth: number): { at: Vec2; tvd: number; dep: number } {
  const spec: PathSpec = {
    profile: (p.profile as PathSpec['profile']) ?? 'build',
    td: Number(p.td ?? 2800),
    kop: Number(p.kop ?? 600),
    bur: Number(p.bur ?? 3),
    hold: Number(p.hold ?? 35),
    dropMd: Number(p.dropMd ?? 1900),
  };
  const st = surveyOf(spec);
  const s = pathStats(st, resolvePath(spec));
  const a = rad(azimuth);
  return { at: [Math.sin(a) * s.departure, -Math.cos(a) * s.departure], tvd: s.tvd, dep: s.departure };
}

/** A block of rock under the site big enough for every well in it, with some margin. */
function strataBox(points: Vec2[], margin: number): Vec2[] {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const x0 = Math.min(...xs) - margin;
  const x1 = Math.max(...xs) + margin;
  const y0 = Math.min(...ys) - margin;
  const y1 = Math.max(...ys) + margin;
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}

/** A small builder so each scene reads as a list of things placed on the site, in site metres from its origin. */
function siteBuilder(api: TemplateApi, at: Vec2, origin: Vec2) {
  const level = api.levelAbove(0);
  const ids: string[] = [];
  const P = (x: number, y: number): Vec2 => [at[0] + origin[0] + x, at[1] + origin[1] + y];
  const put = (type: string, x: number, y: number, o: { rotation?: number; name?: string; params?: Params; z?: number } = {}) => {
    const p = P(x, y);
    const e = api.add({ type, level, x: p[0], y: p[1], rotation: o.rotation ?? 0, ...(o.name ? { name: o.name } : {}), ...(o.params ? { params: o.params } : {}), ...(o.z !== undefined ? { z: o.z } : {}) });
    ids.push(e.id);
    return e;
  };
  const poly = (type: string, pts: Vec2[], o: { name?: string; params?: Params } = {}) => {
    const e = api.add({ type, level, points: pts.map(([x, y]) => P(x, y)), ...(o.name ? { name: o.name } : {}), ...(o.params ? { params: o.params } : {}) });
    ids.push(e.id);
    return e;
  };
  const pipe = (service: string, a: Vec2, b: Vec2, z: number, name: string, diameter = 150) => {
    const e = api.add({ type: 'oil.flowline', level, points: [P(a[0], a[1]), P(b[0], b[1])], z, name, params: { service, diameter, burial: 0 } });
    ids.push(e.id);
    return e;
  };
  return { ids, put, poly, pipe };
}

/* ------------------------------------------------------------------------------------------------ land drilling site */

const DRILL_WELL: Params = { stage: 'drilling', profile: 'build', td: 2000, kop: 500, bur: 2.5, hold: 15, strings: '3', casingSet: 'standard', shoeSurf: 400, shoeInt: 1400, shoeProd: 1950, bitMd: 1700, bha: 'motor', kick: 'none' };

const drillingSite: TemplateDef = {
  id: 'oil.site.drilling',
  label: 'Land drilling site',
  pack: 'oil',
  category: 'Templates',
  icon: 'lucide:drill',
  size: [90, 62],
  view: { zone: 'surface' },
  create(api, at) {
    const b = siteBuilder(api, at, [-16, 8]);
    const e = endpoint(DRILL_WELL, 90);
    b.poly('oil.pad', [[-38, -34], [50, -34], [50, 26], [-38, 26]], { name: 'Well pad' });
    b.poly('oil.strata', strataBox([[0, 0], e.at, [-38, -34], [50, 26]], 120), { name: 'Rock layers', params: { preset: 'clastic', depth: Math.ceil((e.tvd + 250) / 100) * 100 } });
    b.put('oil.well', 0, 0, { rotation: 90, name: 'Well 1', params: DRILL_WELL });
    b.put('oil.rig', 0, 0, { name: 'Drilling rig', params: { mast: 'derrick', mastHeight: 42, floorHeight: 8, block: 0.3, stairs: true } });
    b.put('oil.bop', 0, 0, { rotation: 270, name: 'BOP stack', params: { rating: '5k', rams: '3', annular: true, spool: true, closed: 'none' } });
    b.put('oil.accumulator', -14, -10, { name: 'Accumulator unit' });
    b.put('oil.choke', 0, -17, { rotation: 270, name: 'Choke manifold' });
    b.put('oil.mgs', 6.25, -24, { name: 'Mud gas separator' });
    b.put('oil.flare', 34, -18, { name: 'Flare', params: { kind: 'stack', height: 20, lit: false, flame: 5, exclusion: 60 } });
    b.put('oil.pipe-rack', -4.5, 12, { rotation: 90, name: 'Pipe rack 1' });
    b.put('oil.pipe-rack', 4.5, 12, { rotation: 90, name: 'Pipe rack 2', params: { pipe: 'dc8', base: 5, layers: 3 } });
    b.put('oil.mudpump', 14, 12, { rotation: 180, name: 'Mud pump 1' });
    b.put('oil.mudpump', 14, 17, { rotation: 180, name: 'Mud pump 2' });
    b.put('oil.mudtank', 25, 4, { name: 'Shaker tank', params: { length: 12, width: 3, height: 2.4, compartments: 2, fill: 70, cutaway: false } });
    b.put('oil.shaker', 25, 4, { name: 'Shale shaker', z: 2.95 });
    b.put('oil.mudtank', 25, 8, { name: 'Active mud tank', params: { length: 12, width: 3, height: 2.4, compartments: 3, fill: 75, cutaway: false } });
    b.put('oil.mudtank', 25, 12, { name: 'Reserve mud tank', params: { length: 12, width: 3, height: 2.4, compartments: 2, fill: 40, cutaway: false } });
    b.put('oil.generator', -28, 0, { name: 'Generator 1' });
    b.put('oil.generator', -28, 4, { name: 'Generator 2' });
    b.put('oil.tank', -28, 14, { name: 'Diesel tank', params: { diameter: 3, height: 4, roof: 'flat', fill: 65, contents: 'diesel', stairs: false, cutaway: false, dyke: false } });
    b.put('oil.cabin', -30, -14, { name: 'Company man', params: { use: 'companyman', length: 6, width: 2.5, height: 2.7, ac: true } });
    b.put('oil.cabin', -30, -10.5, { name: 'Toolpusher', params: { use: 'toolpusher', length: 6, width: 2.5, height: 2.7, ac: true } });
    b.put('oil.cabin', -30, -7, { name: 'Mud lab', params: { use: 'lab', length: 6, width: 2.5, height: 2.7, ac: false } });
    b.pipe('kill', [0, -1.9], [0, -14.8], 0.95, 'Choke line', 100);
    b.pipe('kill', [0, -19.2], [0, -24], 0.65, 'Manifold to gas separator (1)', 150);
    b.pipe('kill', [0, -24], [4, -24], 0.65, 'Manifold to gas separator (2)', 150);
    b.pipe('flare', [9.5, -24], [34, -24], 0.6, 'Gas to flare (1)', 200);
    b.pipe('flare', [34, -24], [34, -19.4], 0.6, 'Gas to flare (2)', 200);
    b.pipe('mud', [11, 10.9], [9, 10.9], 1.55, 'Mud to the rig (1)', 127);
    b.pipe('mud', [9, 10.9], [9, 5.2], 1.55, 'Mud to the rig (2)', 127);
    b.pipe('mud', [9, 5.2], [5.6, 5.2], 1.55, 'Mud to the rig (3)', 127);
    return b.ids;
  },
};

/* ------------------------------------------------------------------------------------------------ producing well site */

const PRODUCER: Params = { stage: 'completed', profile: 'build', td: 2400, kop: 600, bur: 3, hold: 25, strings: '3', casingSet: 'standard', shoeSurf: 500, shoeInt: 1700, shoeProd: 2350, toc: 1700, cement: true, zones: '1', packerMd: 2230, perfMd: 2270, perfLen: 60 };

const producingSite: TemplateDef = {
  id: 'oil.site.producing',
  label: 'Producing well site',
  pack: 'oil',
  category: 'Templates',
  icon: 'lucide:fuel',
  size: [66, 40],
  view: { zone: 'surface' },
  create(api, at) {
    const b = siteBuilder(api, at, [-8, 0]);
    const e = endpoint(PRODUCER, 90);
    b.poly('oil.pad', [[-24, -26], [44, -26], [44, 20], [-24, 20]], { name: 'Well pad' });
    b.poly('oil.strata', strataBox([[0, 0], e.at, [-24, -26], [44, 20]], 120), { name: 'Rock layers', params: { preset: 'clastic', depth: Math.ceil((e.tvd + 250) / 100) * 100 } });
    b.put('oil.well', 0, 0, { rotation: 90, name: 'Producer 1', params: PRODUCER });
    b.put('oil.tree', 0, 0, { name: 'Christmas tree', params: { rating: '5k', lmv: true, umv: true, wing: true, killWing: false, swab: false, actuated: true, choke: true, pressure: 120 } });
    b.put('oil.separator', 16, 0, { name: 'Production separator', params: { diameter: 1.8, length: 6, phases: '3', liquid: 50, rate: 800, cutaway: false } });
    b.put('oil.tank', 34, -8, { name: 'Oil tank', params: { diameter: 7, height: 6, roof: 'cone', fill: 60, contents: 'crude', stairs: true, cutaway: false, dyke: true } });
    b.put('oil.tank', 34, 9, { name: 'Water tank', params: { diameter: 4.5, height: 5, roof: 'dome', fill: 40, contents: 'water', stairs: false, cutaway: false, dyke: false } });
    b.put('oil.flare', -12, -16, { name: 'Flare', params: { kind: 'stack', height: 15, lit: true, flame: 4, exclusion: 40 } });
    b.pipe('oil', [2, 0], [12.4, 0], 2.42, 'Tree to separator', 100);
    b.pipe('oil', [19.2, 0], [22, 0], 0.3, 'Separator to oil tank (1)', 100);
    b.pipe('oil', [22, 0], [22, -8], 0.3, 'Separator to oil tank (2)', 100);
    b.pipe('oil', [22, -8], [30.4, -8], 0.5, 'Separator to oil tank (3)', 100);
    b.pipe('gas', [18.8, 0], [18.8, -16], 4.2, 'Gas to flare (1)', 100);
    b.pipe('flare', [18.8, -16], [-10.5, -16], 4.2, 'Gas to flare (2)', 100);
    return b.ids;
  },
};

/* ------------------------------------------------------------------------------------------------ multi-well pad */

const PAD_WELLS: { x: number; az: number; name: string; p: Params }[] = [
  { x: -9, az: 0, name: 'Well A (north)', p: { stage: 'completed', profile: 'build', td: 2200, kop: 500, bur: 3, hold: 25, strings: '3', shoeSurf: 450, shoeInt: 1500, shoeProd: 2150, toc: 1500, zones: '1', packerMd: 2030, perfMd: 2070, perfLen: 50 } },
  { x: -3, az: 90, name: 'Well B (east)', p: { stage: 'completed', profile: 'build', td: 2400, kop: 700, bur: 3, hold: 35, strings: '3', shoeSurf: 550, shoeInt: 1700, shoeProd: 2350, toc: 1700, zones: '1', packerMd: 2230, perfMd: 2270, perfLen: 60 } },
  { x: 3, az: 180, name: 'Well C (south)', p: { stage: 'completed', profile: 'build', td: 2300, kop: 600, bur: 2.5, hold: 20, strings: '3', shoeSurf: 500, shoeInt: 1600, shoeProd: 2250, toc: 1600, zones: '2', packerMd: 2020, perfMd: 2080, perfLen: 40, perf2Md: 2180, perf2Len: 40 } },
  { x: 9, az: 90, name: 'Well D (vertical, pumped)', p: { stage: 'completed', profile: 'vertical', td: 2000, strings: '3', shoeSurf: 400, shoeInt: 1300, shoeProd: 1950, toc: 1300, zones: '1', packerMd: 1790, perfMd: 1830, perfLen: 50 } },
];

const multiWellPad: TemplateDef = {
  id: 'oil.site.pad',
  label: 'Multi-well pad',
  pack: 'oil',
  category: 'Templates',
  icon: 'lucide:grid-2x2',
  size: [64, 44],
  view: { zone: 'surface' },
  create(api, at) {
    const b = siteBuilder(api, at, [0, -4]);
    const ends = PAD_WELLS.map((w) => endpoint(w.p, w.az));
    const reach: Vec2[] = PAD_WELLS.map((w, i) => [w.x + ends[i]!.at[0], ends[i]!.at[1]]);
    b.poly('oil.pad', [[-32, -14], [34, -14], [34, 34], [-32, 34]], { name: 'Well pad' });
    b.poly('oil.strata', strataBox([...reach, [-32, -14], [34, 34]], 120), { name: 'Rock layers', params: { preset: 'clastic', depth: Math.ceil((Math.max(...ends.map((q) => q.tvd)) + 250) / 100) * 100 } });
    PAD_WELLS.forEach((w) => b.put('oil.well', w.x, 0, { rotation: w.az, name: w.name, params: w.p }));
    for (const w of PAD_WELLS.slice(0, 3)) b.put('oil.tree', w.x, 0, { name: `Tree, ${w.name.split(' (')[0]}`, params: { rating: '5k', lmv: true, umv: true, wing: true, killWing: false, swab: false, actuated: true, choke: true, pressure: 110 } });
    b.put('oil.pumpjack', 9, 0, { rotation: 90, name: 'Pumpjack, Well D', params: { size: 'medium', crank: 60, spm: 6, motor: true } });
    // Flowlines from each tree to a header, then to the separator.
    for (const w of PAD_WELLS.slice(0, 3)) {
      b.pipe('oil', [w.x + 2, 0], [w.x + 2, 7], 2.42, `Flowline, ${w.name.split(' (')[0]}`, 100);
    }
    b.pipe('oil', [9, 0.9], [9, 7], 0.55, 'Flowline, Well D', 75);
    b.pipe('oil', [-7, 7], [9, 7], 2.42, 'Header', 150);
    b.pipe('oil', [0, 7], [0, 12.7], 3.4, 'Header to separator', 150);
    b.put('oil.separator', 0, 16, { rotation: 90, name: 'Production separator', params: { diameter: 1.8, length: 6, phases: '3', liquid: 50, rate: 2400, cutaway: false } });
    b.put('oil.tank', -20, 22, { name: 'Oil tank 1', params: { diameter: 7, height: 6, roof: 'cone', fill: 55, contents: 'crude', stairs: true, cutaway: false, dyke: false } });
    b.put('oil.tank', -20, 8, { name: 'Oil tank 2', params: { diameter: 7, height: 6, roof: 'cone', fill: 30, contents: 'crude', stairs: true, cutaway: false, dyke: false } });
    b.put('oil.tank', 14, 26, { name: 'Water tank', params: { diameter: 5, height: 5, roof: 'dome', fill: 45, contents: 'water', stairs: false, cutaway: false, dyke: false } });
    b.put('oil.flare', 24, 14, { name: 'Flare', params: { kind: 'stack', height: 15, lit: true, flame: 4, exclusion: 40 } });
    b.pipe('flare', [2, 16], [24, 16], 4.2, 'Gas to flare', 100);
    return b.ids;
  },
};

/* ------------------------------------------------------------------------------------------------ a kick, shut in */

const KICK_WELL: Params = { stage: 'drilling', profile: 'build', td: 2600, kop: 600, bur: 3, hold: 30, strings: '3', casingSet: 'standard', shoeSurf: 450, shoeInt: 1500, shoeProd: 2550, bitMd: 2200, bha: 'motor', kick: 'gas', pitGain: 3, mud: 1200, sidpp: 20, sicp: 36, scr: 35, lot: 1700 };

const kickScene: TemplateDef = {
  id: 'oil.site.kick',
  label: 'Kick, shut in at the BOP',
  pack: 'oil',
  category: 'Templates',
  icon: 'lucide:siren',
  size: [60, 44],
  view: { zone: 'surface' },
  create(api, at) {
    const b = siteBuilder(api, at, [-10, 6]);
    const e = endpoint(KICK_WELL, 90);
    b.poly('oil.pad', [[-26, -32], [34, -32], [34, 20], [-26, 20]], { name: 'Well pad' });
    b.poly('oil.strata', strataBox([[0, 0], e.at, [-26, -32], [34, 20]], 120), { name: 'Rock layers', params: { preset: 'clastic', depth: Math.ceil((e.tvd + 250) / 100) * 100 } });
    b.put('oil.well', 0, 0, { rotation: 90, name: 'Well with a gas kick', params: KICK_WELL });
    b.put('oil.rig', 0, 0, { name: 'Drilling rig', params: { mast: 'derrick', mastHeight: 42, floorHeight: 8, block: 0.5, stairs: true } });
    b.put('oil.bop', 0, 0, { rotation: 270, name: 'BOP stack (pipe rams closed)', params: { rating: '5k', rams: '3', annular: true, spool: true, closed: 'pipe' } });
    b.put('oil.accumulator', -14, -10, { name: 'Accumulator unit' });
    b.put('oil.choke', 0, -17, { rotation: 270, name: 'Choke manifold' });
    b.put('oil.mgs', 6.25, -24, { name: 'Mud gas separator' });
    b.put('oil.mudtank', 25, 6, { name: 'Active mud tank', params: { length: 12, width: 3, height: 2.4, compartments: 3, fill: 85, cutaway: true } });
    b.pipe('kill', [0, -1.9], [0, -14.8], 0.95, 'Choke line', 100);
    b.pipe('kill', [0, -19.2], [0, -24], 0.65, 'Manifold to gas separator (1)', 150);
    b.pipe('kill', [0, -24], [4, -24], 0.65, 'Manifold to gas separator (2)', 150);
    return b.ids;
  },
};

export const oil: Pack = {
  id: 'oil',
  label: 'Oil and gas',
  components: [well, strata, ...wellheadComponents, ...rigComponents, ...processComponents],
  templates: [drillingSite, producingSite, multiWellPad, kickScene],
};
