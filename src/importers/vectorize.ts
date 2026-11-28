import type { Vec2 } from '../core/types';
import { add, clamp, dist, dot, len, mul, round, sub } from '../core/geom';
import type { DraftEntity, ImportOptions, Seg } from './types';

/** A gap bridged between two collinear segments: where it was and how wide. */
export interface Bridge {
  at: Vec2;
  width: number;
}

const dirOf = (s: Seg): Vec2 => {
  const d = sub(s.b, s.a);
  const l = len(d) || 1;
  return [d[0] / l, d[1] / l];
};
const segLen = (s: Seg) => dist(s.a, s.b);
const thick = (a?: number, b?: number) => (a === undefined && b === undefined ? undefined : Math.max(a ?? 0, b ?? 0));

interface MergeOpts {
  offTol: number;
  gap: number;
  /** Gaps at least this wide are reported as bridges. */
  bridgeMin?: number;
}

function tryMerge(p: Seg, q: Seg, o: MergeOpts): { seg: Seg; bridge?: Bridge } | null {
  const dp = dirOf(p);
  const dq = dirOf(q);
  if (Math.abs(dp[0] * dq[1] - dp[1] * dq[0]) > 0.03) return null;
  const ref = segLen(p) >= segLen(q) ? p : q;
  const oth = ref === p ? q : p;
  const d = dirOf(ref);
  const n: Vec2 = [-d[1], d[0]];
  const o0 = ref.a;
  const along = (pt: Vec2) => dot(sub(pt, o0), d);
  const off = (pt: Vec2) => dot(sub(pt, o0), n);
  const oa = off(oth.a);
  const ob = off(oth.b);
  if (Math.abs(oa) > o.offTol || Math.abs(ob) > o.offTol) return null;
  const r0 = 0;
  const r1 = segLen(ref);
  const [t0, t1] = [along(oth.a), along(oth.b)].sort((x, y) => x - y) as [number, number];
  const gap = Math.max(t0 - r1, r0 - t1, 0);
  if (gap > o.gap) return null;
  const lo = t1 - t0;
  const offMean = (((oa + ob) / 2) * lo) / (r1 - r0 + lo || 1);
  const s0 = Math.min(r0, t0);
  const s1 = Math.max(r1, t1);
  const a = add(add(o0, mul(d, s0)), mul(n, offMean));
  const b = add(add(o0, mul(d, s1)), mul(n, offMean));
  const t = thick(p.t, q.t);
  const seg: Seg = { a, b, ...(t !== undefined ? { t } : {}) };
  let bridge: Bridge | undefined;
  if (gap > 0 && o.bridgeMin !== undefined && gap >= o.bridgeMin) {
    const mid = t0 > r1 ? (r1 + t0) / 2 : (t1 + r0) / 2;
    bridge = { at: add(add(o0, mul(d, mid)), mul(n, offMean)), width: gap };
  }
  return { seg, ...(bridge ? { bridge } : {}) };
}

/** Fuse segments that lie on the same line and touch, overlap or are separated by at most `gap`. */
export function mergeCollinear(segs: Seg[], o: MergeOpts, bridges?: Bridge[]): Seg[] {
  const list = segs.map((s) => ({ ...s, a: [...s.a] as Vec2, b: [...s.b] as Vec2 }));
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const m = tryMerge(list[i]!, list[j]!, o);
        if (!m) continue;
        list[i] = m.seg;
        list.splice(j, 1);
        if (m.bridge && bridges) bridges.push(m.bridge);
        changed = true;
        j = i;
      }
    }
  }
  return list;
}

/** Turn two thin parallel lines, the way CAD draws a wall, into one centreline with a thickness. */
export function pairParallel(segs: Seg[], o: { minGap: number; maxGap: number; thinMax: number }): Seg[] {
  const thin = (s: Seg) => s.t === undefined || s.t <= o.thinMax;
  const cands: { i: number; j: number; overlap: number }[] = [];
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      const p = segs[i]!;
      const q = segs[j]!;
      if (!thin(p) || !thin(q)) continue;
      const d = dirOf(p);
      const dq = dirOf(q);
      if (Math.abs(d[0] * dq[1] - d[1] * dq[0]) > 0.03) continue;
      const n: Vec2 = [-d[1], d[0]];
      const oa = dot(sub(q.a, p.a), n);
      const ob = dot(sub(q.b, p.a), n);
      if (Math.abs(oa - ob) > 0.04) continue;
      const gap = Math.abs((oa + ob) / 2);
      if (gap < o.minGap || gap > o.maxGap) continue;
      const [p0, p1] = [0, segLen(p)];
      const [q0, q1] = [dot(sub(q.a, p.a), d), dot(sub(q.b, p.a), d)].sort((x, y) => x - y) as [number, number];
      const overlap = Math.min(p1, q1) - Math.max(p0, q0);
      if (overlap < 0.6 * Math.min(segLen(p), segLen(q))) continue;
      cands.push({ i, j, overlap });
    }
  }
  cands.sort((x, y) => y.overlap - x.overlap);
  const used = new Set<number>();
  const out: Seg[] = [];
  for (const c of cands) {
    if (used.has(c.i) || used.has(c.j)) continue;
    used.add(c.i);
    used.add(c.j);
    const p = segs[c.i]!;
    const q = segs[c.j]!;
    const d = dirOf(p);
    const n: Vec2 = [-d[1], d[0]];
    const qa = dot(sub(q.a, p.a), d);
    const qb = dot(sub(q.b, p.a), d);
    const [q0, q1] = qa <= qb ? [qa, qb] : [qb, qa];
    const off = (dot(sub(q.a, p.a), n) + dot(sub(q.b, p.a), n)) / 4;
    const a = add(add(p.a, mul(d, (0 + q0) / 2)), mul(n, off));
    const b = add(add(p.a, mul(d, (segLen(p) + q1) / 2)), mul(n, off));
    out.push({ a, b, t: Math.abs(dot(sub(q.a, p.a), n)) });
  }
  segs.forEach((s, i) => {
    if (!used.has(i)) out.push(s);
  });
  return out;
}

/** Make near-horizontal and near-vertical lines exactly so, and give nearby parallel lines the same coordinate. */
export function alignAxes(segs: Seg[], tol: number): Seg[] {
  const out = segs.map((s) => ({ ...s, a: [...s.a] as Vec2, b: [...s.b] as Vec2 }));
  const ax: { s: Seg; vert: boolean }[] = [];
  for (const s of out) {
    const d = dirOf(s);
    if (Math.abs(d[1]) < 0.04) {
      s.a[1] = s.b[1] = (s.a[1] + s.b[1]) / 2;
      ax.push({ s, vert: false });
    } else if (Math.abs(d[0]) < 0.04) {
      s.a[0] = s.b[0] = (s.a[0] + s.b[0]) / 2;
      ax.push({ s, vert: true });
    }
  }
  for (const vert of [false, true]) {
    const k = vert ? 0 : 1;
    const group = ax.filter((x) => x.vert === vert).sort((p, q) => p.s.a[k]! - q.s.a[k]!);
    let start = 0;
    for (let i = 1; i <= group.length; i++) {
      if (i === group.length || group[i]!.s.a[k]! - group[i - 1]!.s.a[k]! > tol) {
        const run = group.slice(start, i);
        const total = run.reduce((acc, x) => acc + segLen(x.s), 0) || 1;
        const mean = run.reduce((acc, x) => acc + x.s.a[k]! * segLen(x.s), 0) / total;
        for (const x of run) x.s.a[k] = x.s.b[k] = mean;
        start = i;
      }
    }
  }
  return out;
}

/** Pull each end of a segment onto the line it nearly meets, so corners, tees and crossings close up. */
export function closeJunctions(segs: Seg[], tol: number): Seg[] {
  const out = segs.map((s) => ({ ...s, a: [...s.a] as Vec2, b: [...s.b] as Vec2 }));
  for (let i = 0; i < out.length; i++) {
    const s = out[i]!;
    const d = dirOf(s);
    for (const end of ['a', 'b'] as const) {
      const P = s[end];
      let best: { x: Vec2; d: number } | null = null;
      for (let j = 0; j < out.length; j++) {
        if (j === i) continue;
        const t = out[j]!;
        const e = dirOf(t);
        const cross = d[0] * e[1] - d[1] * e[0];
        if (Math.abs(cross) < 0.2) continue;
        // Intersection of the two infinite lines.
        const w = sub(t.a, s.a);
        const u = (w[0] * e[1] - w[1] * e[0]) / cross;
        const X = add(s.a, mul(d, u));
        if (dist(X, P) > tol) continue;
        const along = dot(sub(X, t.a), e);
        if (along < -tol || along > segLen(t) + tol) continue;
        if (!best || dist(X, P) < best.d) best = { x: X, d: dist(X, P) };
      }
      if (best) s[end] = best.x;
    }
  }
  return out;
}

export interface CleanResult {
  segs: Seg[];
  bridges: Bridge[];
}

/**
 * Turn raw line work (metres) into a tidy wall layout: fuse broken lines, pair double lines, square up
 * near-axis lines, close corners, and find gaps that look like doors and windows.
 */
export function cleanSegments(raw: Seg[], o: { detectOpenings: boolean; minLength?: number }): CleanResult {
  const minLen = o.minLength ?? 0.3;
  let segs = raw.filter((s) => segLen(s) >= minLen * 0.5);
  segs = mergeCollinear(segs, { offTol: 0.08, gap: 0.08 });
  segs = pairParallel(segs, { minGap: 0.07, maxGap: 0.45, thinMax: 0.05 });
  segs = alignAxes(segs, 0.12);
  segs = closeJunctions(segs, 0.3);
  const bridges: Bridge[] = [];
  segs = mergeCollinear(segs, { offTol: 0.1, gap: o.detectOpenings ? 2.4 : 0.1, bridgeMin: 0.55 }, bridges);
  segs = segs.filter((s) => segLen(s) >= minLen);
  return { segs, bridges: o.detectOpenings ? bridges : [] };
}

/** Walls, doors and windows as draft entities. Openings are hosted on the wall they fall on. */
export function segmentsToDraft(
  segs: Seg[],
  bridges: Bridge[],
  o: Pick<ImportOptions, 'wallHeight' | 'wallThickness' | 'addFloor'>,
) {
  const entities: DraftEntity[] = [];
  const notes: string[] = [];
  const warnings: string[] = [];
  const r = (v: number) => round(v, 2);
  segs.forEach((s, i) => {
    const t = o.wallThickness > 0 ? o.wallThickness : clamp(s.t !== undefined && s.t > 0.05 ? s.t : 0.2, 0.08, 0.45);
    entities.push({
      id: `w${i + 1}`,
      type: 'arch.wall',
      points: [[r(s.a[0]), r(s.a[1])], [r(s.b[0]), r(s.b[1])]],
      params: { thickness: r(t), height: o.wallHeight },
    });
  });
  let doors = 0;
  let windows = 0;
  for (const b of bridges) {
    let best = -1;
    let bd = Infinity;
    segs.forEach((s, i) => {
      const d = dirOf(s);
      const w = sub(b.at, s.a);
      const along = dot(w, d);
      const perp = Math.abs(w[0] * -d[1] + w[1] * d[0]);
      if (along >= 0 && along <= segLen(s) && perp < bd) {
        bd = perp;
        best = i;
      }
    });
    if (best < 0 || bd > 0.2) continue;
    const s = segs[best]!;
    const offset = r(dot(sub(b.at, s.a), dirOf(s)));
    const isDoor = b.width <= 1.3;
    const width = r(Math.round(Math.min(b.width, 2.4) / 0.05) * 0.05);
    if (isDoor) doors++;
    else windows++;
    entities.push({
      id: `${isDoor ? 'd' : 'o'}${doors + windows}`,
      type: isDoor ? 'arch.door' : 'arch.window',
      parentId: `w${best + 1}`,
      params: { offset, width, ...(isDoor ? {} : { sill: 0.9, height: 1.2 }) },
    });
  }
  let slabs = 0;
  if (o.addFloor && segs.length >= 3) {
    const xs = segs.flatMap((s) => [s.a[0], s.b[0]]);
    const ys = segs.flatMap((s) => [s.a[1], s.b[1]]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    entities.unshift({ id: 'floor', type: 'arch.slab', name: 'Floor', points: [[r(x0), r(y0)], [r(x1), r(y0)], [r(x1), r(y1)], [r(x0), r(y1)]] });
    slabs = 1;
    notes.push('The floor slab is the bounding box of the walls. Reshape it to the real room outline.');
  }
  if (windows) warnings.push(`${windows} wide gap${windows > 1 ? 's were' : ' was'} classed as a window. Check ${windows > 1 ? 'them' : 'it'}.`);
  return { entities, stats: { walls: segs.length, doors, windows, slabs }, notes, warnings };
}
