import type { Vec2 } from '../core/types';
import { polygonArea, projectToSegment, round } from '../core/geom';
import { defaultImportOptions, type DraftEntity, type DrawingImportProvider, type ImportDraft, type ImportOptions, type Seg } from './types';
import { cleanSegments, segmentsToDraft } from './vectorize';

export interface DxfDoc {
  lines: { layer: string; a: Vec2; b: Vec2 }[];
  polys: { layer: string; pts: Vec2[]; closed: boolean }[];
  inserts: { layer: string; name: string; at: Vec2 }[];
  /** Count of entity types that were read but not used, such as ARC or TEXT. */
  skipped: Record<string, number>;
  /** $INSUNITS from the header, 0 when absent. */
  insunits: number;
}

const SKIP = new Set(['ARC', 'CIRCLE', 'ELLIPSE', 'SPLINE', 'TEXT', 'MTEXT', 'HATCH', 'DIMENSION', 'LEADER', 'POINT', 'SOLID', 'IMAGE', 'VIEWPORT', 'ATTRIB']);

/** Read an ASCII DXF. Only what a floor plan needs: LINE, LWPOLYLINE, POLYLINE and INSERT. */
export function parseDxf(text: string): DxfDoc {
  if (text.startsWith('AutoCAD Binary DXF')) throw new Error('Binary DXF files are not supported. Save the drawing as ASCII DXF.');
  const rows = text.split(/\r?\n/);
  const doc: DxfDoc = { lines: [], polys: [], inserts: [], skipped: {}, insunits: 0 };
  let section = '';
  let cur: { type: string; layer: string; vals: Map<number, string>; pts: Vec2[]; closed: boolean } | null = null;
  let poly: { layer: string; pts: Vec2[]; closed: boolean } | null = null;

  const flush = () => {
    if (!cur) return;
    const c = cur;
    cur = null;
    const num = (k: number) => parseFloat(c.vals.get(k) ?? '0') || 0;
    switch (c.type) {
      case 'LINE':
        doc.lines.push({ layer: c.layer, a: [num(10), num(20)], b: [num(11), num(21)] });
        break;
      case 'LWPOLYLINE':
        if (c.pts.length >= 2) doc.polys.push({ layer: c.layer, pts: c.pts, closed: (parseInt(c.vals.get(70) ?? '0', 10) & 1) === 1 });
        break;
      case 'POLYLINE':
        poly = { layer: c.layer, pts: [], closed: (parseInt(c.vals.get(70) ?? '0', 10) & 1) === 1 };
        break;
      case 'VERTEX':
        poly?.pts.push([num(10), num(20)]);
        break;
      case 'SEQEND':
        if (poly && poly.pts.length >= 2) doc.polys.push(poly);
        poly = null;
        break;
      case 'INSERT':
        doc.inserts.push({ layer: c.layer, name: c.vals.get(2) ?? '', at: [num(10), num(20)] });
        break;
      default:
        if (SKIP.has(c.type)) doc.skipped[c.type] = (doc.skipped[c.type] ?? 0) + 1;
    }
  };

  let lastVar = '';
  for (let i = 0; i + 1 < rows.length; i += 2) {
    const code = parseInt(rows[i]!.trim(), 10);
    const val = rows[i + 1]!.trim();
    if (Number.isNaN(code)) continue;
    if (code === 0) {
      flush();
      if (val === 'SECTION' || val === 'ENDSEC' || val === 'EOF') {
        if (val !== 'SECTION') section = '';
        continue;
      }
      if (section === 'ENTITIES') cur = { type: val, layer: '0', vals: new Map(), pts: [], closed: false };
      continue;
    }
    if (code === 2 && !cur && !section) {
      section = val;
      continue;
    }
    if (section === 'HEADER') {
      if (code === 9) lastVar = val;
      else if (lastVar === '$INSUNITS' && code === 70) doc.insunits = parseInt(val, 10) || 0;
      continue;
    }
    if (!cur) continue;
    if (code === 8) cur.layer = val;
    else if (cur.type === 'LWPOLYLINE' && code === 10) cur.pts.push([parseFloat(val) || 0, 0]);
    else if (cur.type === 'LWPOLYLINE' && code === 20) {
      const last = cur.pts[cur.pts.length - 1];
      if (last) last[1] = parseFloat(val) || 0;
    } else cur.vals.set(code, val);
  }
  flush();
  return doc;
}

const UNIT_TO_M: Record<number, number> = { 1: 0.0254, 2: 0.3048, 4: 0.001, 5: 0.01, 6: 1, 7: 1000 };
const WALL = /wall|mur|wand|muro/i;
const DOOR = /door|dr(?!aw)|porte|tuer/i;
const WINDOW = /win|glaz|fenetre/i;
const SLAB = /slab|floor|room|area|boundary|raum/i;
const IGNORE = /dim|text|hatch|furn|annot|grid|defpoints|title|border|door|win|stair|symbol|center|axis/i;

export function dxfToDraft(doc: DxfDoc, name: string, opts: ImportOptions): ImportDraft {
  const warnings: string[] = [];
  const notes: string[] = [];
  const all: Vec2[] = [...doc.lines.flatMap((l) => [l.a, l.b]), ...doc.polys.flatMap((p) => p.pts), ...doc.inserts.map((i) => i.at)];
  if (!all.length) {
    return { source: name, provider: 'local-dxf', entities: [], stats: { walls: 0, doors: 0, windows: 0, slabs: 0 }, warnings: ['The drawing has no lines, polylines or blocks that can be used.'], notes };
  }
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const extent = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  let k = UNIT_TO_M[doc.insunits];
  if (k === undefined) {
    k = extent > 200 ? 0.001 : 1;
    notes.push(`The file does not state its units. Assumed ${k === 0.001 ? 'millimetres' : 'metres'} from the size of the drawing.`);
  } else notes.push(`Units from the file: ${{ 1: 'inches', 2: 'feet', 4: 'millimetres', 5: 'centimetres', 6: 'metres', 7: 'kilometres' }[doc.insunits]}.`);

  // CAD has y pointing up and plans here have y pointing down, so flip. Shift so the drawing starts near the origin.
  const ox = Math.min(...xs) * k;
  const oy = Math.max(...ys) * k;
  const T = (p: Vec2): Vec2 => [p[0] * k - ox, oy - p[1] * k];

  const polySegs = (pts: Vec2[], closed: boolean) => pts.slice(0, closed ? undefined : -1).map((p, i) => ({ a: T(p), b: T(pts[(i + 1) % pts.length]!) }));
  const candidates = [
    ...doc.lines.map((l) => ({ layer: l.layer, a: T(l.a), b: T(l.b) })),
    ...doc.polys.flatMap((p) => polySegs(p.pts, p.closed).map((s) => ({ layer: p.layer, ...s }))),
  ];
  const onWall = candidates.filter((c) => WALL.test(c.layer));
  let raw: Seg[];
  if (onWall.length) raw = onWall.map(({ a, b }) => ({ a, b }));
  else {
    raw = candidates.filter((c) => !IGNORE.test(c.layer)).map(({ a, b }) => ({ a, b }));
    warnings.push('No layer name contains "wall", so every line was treated as a wall. Check the result.');
  }
  const { segs, bridges } = cleanSegments(raw, { detectOpenings: opts.detectOpenings });

  const slabs: DraftEntity[] = [];
  doc.polys.forEach((p) => {
    if (!p.closed || p.pts.length < 3 || !SLAB.test(p.layer)) return;
    const pts = p.pts.map((q) => T(q)).map((q): Vec2 => [round(q[0], 2), round(q[1], 2)]);
    if (polygonArea(pts) > 1) slabs.push({ id: `s${slabs.length + 1}`, type: 'arch.slab', name: 'Floor', points: pts });
  });

  const d = segmentsToDraft(segs, bridges, { ...opts, addFloor: opts.addFloor && !slabs.length });
  const entities = [...slabs, ...d.entities];
  const stats = { ...d.stats, slabs: d.stats.slabs + slabs.length };

  if (opts.detectOpenings) {
    for (const ins of doc.inserts) {
      const isDoor = DOOR.test(ins.layer) || DOOR.test(ins.name);
      const isWin = !isDoor && (WINDOW.test(ins.layer) || WINDOW.test(ins.name));
      if (!isDoor && !isWin) continue;
      const at = T(ins.at);
      let best = -1;
      let bd = 0.6;
      let along = 0;
      segs.forEach((s, i) => {
        const pr = projectToSegment(at, s.a, s.b);
        if (pr.d < bd) {
          bd = pr.d;
          best = i;
          along = pr.along;
        }
      });
      if (best < 0) {
        warnings.push(`Block "${ins.name}" is not on a wall and was skipped.`);
        continue;
      }
      const n = stats.doors + stats.windows + 1;
      entities.push({
        id: `${isDoor ? 'd' : 'o'}${n}`,
        type: isDoor ? 'arch.door' : 'arch.window',
        parentId: `w${best + 1}`,
        params: { offset: round(along, 2), width: isDoor ? 0.9 : 1.2, ...(isDoor ? {} : { sill: 0.9, height: 1.2 }) },
      });
      if (isDoor) stats.doors++;
      else stats.windows++;
    }
  }

  const skipped = Object.entries(doc.skipped).map(([t, n]) => `${n} ${t}`);
  if (skipped.length) notes.push(`Not used: ${skipped.join(', ')}. Arcs and text carry no wall information.`);
  return { source: name, provider: 'local-dxf', entities, stats, warnings: [...warnings, ...d.warnings], notes: [...notes, ...d.notes] };
}

export const dxfProvider: DrawingImportProvider = {
  id: 'local-dxf',
  label: 'DXF drawing (no upload)',
  accepts: (f) => /\.dxf$/i.test(f.name),
  run: (input, opts) => dxfToDraft(parseDxf(new TextDecoder().decode(input.bytes)), input.name, { ...defaultImportOptions, ...opts }),
};
