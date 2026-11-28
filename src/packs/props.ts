import * as THREE from 'three';
import type { ComponentDef, Ctx, Entity, MaterialKey, ParamDef, Params, Part, PlanShape, Vec2 } from '../core/types';
import { add, clamp, mul } from '../core/geom';
import { boxMM, merge, num, str } from './util';
import { wallFrame } from './wallframe';

export type V3 = [number, number, number];
type G = THREE.BufferGeometry;

/* ------------------------------------------------------------------ geometry helpers (Three.js coordinates, y up) */

/** Ellipsoid centred on (cx, cy, cz). */
export function sph(cx: number, cy: number, cz: number, rx: number, ry = rx, rz = rx, w = 16, h = 10): G {
  const g = new THREE.SphereGeometry(1, w, h);
  g.scale(rx, ry, rz);
  g.translate(cx, cy, cz);
  return g;
}

/** Upright cylinder from y0 to y0 + h. `rTop` makes it a cone frustum. */
export function cyl(cx: number, y0: number, cz: number, r: number, h: number, seg = 24, rTop = r): G {
  const g = new THREE.CylinderGeometry(rTop, r, Math.max(h, 1e-5), seg);
  g.translate(cx, y0 + h / 2, cz);
  return g;
}

/** Upright cone with its base at y0. */
export function cone(cx: number, y0: number, cz: number, r: number, h: number, seg = 24): G {
  const g = new THREE.ConeGeometry(r, Math.max(h, 1e-5), seg);
  g.translate(cx, y0 + h / 2, cz);
  return g;
}

/** Cylinder lying along x, centred on (cx, cy, cz). */
export function cylX(cx: number, cy: number, cz: number, r: number, L: number, seg = 20): G {
  const g = new THREE.CylinderGeometry(r, r, Math.max(L, 1e-5), seg);
  g.rotateZ(Math.PI / 2);
  g.translate(cx, cy, cz);
  return g;
}

/** Cylinder lying along z, centred on (cx, cy, cz). */
export function cylZ(cx: number, cy: number, cz: number, r: number, L: number, seg = 20): G {
  const g = new THREE.CylinderGeometry(r, r, Math.max(L, 1e-5), seg);
  g.rotateX(Math.PI / 2);
  g.translate(cx, cy, cz);
  return g;
}

/** A round rod between two points. */
export function tube(a: V3, b: V3, r: number, seg = 10): G {
  const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const L = dir.length();
  const g = new THREE.CylinderGeometry(r, r, Math.max(L, 1e-5), seg);
  if (L > 1e-9) g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return g;
}

/** A box given by its centre and size, optionally turned about y (then x and z, in radians). */
export function boxC(cx: number, cy: number, cz: number, w: number, h: number, d: number, ry = 0, rx = 0, rz = 0): G {
  const g = new THREE.BoxGeometry(Math.max(w, 1e-5), Math.max(h, 1e-5), Math.max(d, 1e-5));
  if (rx) g.rotateX(rx);
  if (rz) g.rotateZ(rz);
  if (ry) g.rotateY(ry);
  g.translate(cx, cy, cz);
  return g;
}

/** A flat blade (a leaf, a frond, a plank) from a to b, w wide and th thick. */
export function blade(a: V3, b: V3, w: number, th = 0.01): G {
  const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const L = dir.length();
  const g = new THREE.BoxGeometry(Math.max(L, 1e-5), th, w);
  if (L > 1e-9) g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir.normalize()));
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return g;
}

/** Flat-shaded convex solid from vertices and faces (vertex index loops). Faces are turned to face outward. */
export function solid(verts: V3[], faces: number[][]): G {
  const c = new THREE.Vector3();
  for (const v of verts) c.add(new THREE.Vector3(...v));
  c.divideScalar(Math.max(1, verts.length));
  const pos: number[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const d = new THREE.Vector3();
  const n = new THREE.Vector3();
  const m = new THREE.Vector3();
  const tri = (i: number, j: number, k: number) => {
    a.set(...verts[i]!);
    b.set(...verts[j]!);
    d.set(...verts[k]!);
    n.crossVectors(b.clone().sub(a), d.clone().sub(a));
    if (n.lengthSq() < 1e-14) return;
    m.copy(a).add(b).add(d).divideScalar(3).sub(c);
    if (n.dot(m) < 0) pos.push(a.x, a.y, a.z, d.x, d.y, d.z, b.x, b.y, b.z);
    else pos.push(a.x, a.y, a.z, b.x, b.y, b.z, d.x, d.y, d.z);
  };
  for (const f of faces) for (let i = 1; i < f.length - 1; i++) tri(f[0]!, f[i]!, f[i + 1]!);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}

/** Normal of a planar polygon, pointing up when it can. */
function polyNormal(p: V3[]): THREE.Vector3 {
  const n = new THREE.Vector3();
  for (let i = 0; i < p.length; i++) {
    const a = p[i]!;
    const b = p[(i + 1) % p.length]!;
    n.x += (a[1] - b[1]) * (a[2] + b[2]);
    n.y += (a[2] - b[2]) * (a[0] + b[0]);
    n.z += (a[0] - b[0]) * (a[1] + b[1]);
  }
  if (n.lengthSq() < 1e-14) return new THREE.Vector3(0, 1, 0);
  n.normalize();
  return n.y < 0 ? n.negate() : n;
}

/** A planar convex polygon given by its top surface, thickened by `t` downward. Used for roof planes. */
export function slab(top: V3[], t: number): G {
  const n = polyNormal(top);
  const N = top.length;
  const verts: V3[] = [...top, ...top.map((v): V3 => [v[0] - n.x * t, v[1] - n.y * t, v[2] - n.z * t])];
  const faces: number[][] = [top.map((_, i) => i), top.map((_, i) => N + i)];
  for (let i = 0; i < N; i++) faces.push([i, (i + 1) % N, N + ((i + 1) % N), N + i]);
  return solid(verts, faces);
}

/** A convex polygon in the x-y plane (x across, y up) given as [x, y] pairs, with thickness along z centred on z = 0. */
export function prismXY(pts: Vec2[], z0: number, z1: number): G {
  const N = pts.length;
  const verts: V3[] = [...pts.map(([x, y]): V3 => [x, y, z0]), ...pts.map(([x, y]): V3 => [x, y, z1])];
  const faces: number[][] = [pts.map((_, i) => i), pts.map((_, i) => N + i)];
  for (let i = 0; i < N; i++) faces.push([i, (i + 1) % N, N + ((i + 1) % N), N + i]);
  return solid(verts, faces);
}

/** A convex polygon in the z-y plane (z across, y up), with thickness along x from x0 to x1. */
export function prismZY(pts: Vec2[], x0: number, x1: number): G {
  const N = pts.length;
  const verts: V3[] = [...pts.map(([z, y]): V3 => [x0, y, z]), ...pts.map(([z, y]): V3 => [x1, y, z])];
  const faces: number[][] = [pts.map((_, i) => i), pts.map((_, i) => N + i)];
  for (let i = 0; i < N; i++) faces.push([i, (i + 1) % N, N + ((i + 1) % N), N + i]);
  return solid(verts, faces);
}

/** Turn every face inside out. Gives a hollow shell a visible inner side. */
export function flip(g: G): G {
  const src = g.index ? g.toNonIndexed() : g.clone();
  const pos = src.getAttribute('position');
  const nor = src.getAttribute('normal');
  const uv = src.getAttribute('uv');
  for (let i = 0; i + 2 < pos.count; i += 3) {
    for (const att of [pos, nor, uv]) {
      if (!att) continue;
      for (let k = 0; k < att.itemSize; k++) {
        const t = att.getComponent(i + 1, k);
        att.setComponent(i + 1, k, att.getComponent(i + 2, k));
        att.setComponent(i + 2, k, t);
      }
    }
  }
  if (nor) for (let i = 0; i < nor.count; i++) nor.setXYZ(i, -nor.getX(i), -nor.getY(i), -nor.getZ(i));
  return src;
}

/** A thin hollow dome (upper half of an ellipsoid), open at the bottom, visible from both sides. y from 0 up to ry. */
export function domeShell(rx: number, ry: number, rz: number, th = 0.01, seg = 24): G {
  const outer = new THREE.SphereGeometry(1, seg, Math.max(6, seg / 2), 0, Math.PI * 2, 0, Math.PI / 2);
  outer.scale(rx, ry, rz);
  const inner = flip(new THREE.SphereGeometry(1, seg, Math.max(6, seg / 2), 0, Math.PI * 2, 0, Math.PI / 2));
  inner.scale(Math.max(0.01, rx - th), Math.max(0.01, ry - th), Math.max(0.01, rz - th));
  return merge([outer, inner]);
}

/** A thin hollow cone frustum (a lamp shade or a bucket), open at both ends, visible from both sides. */
export function openFrustum(cx: number, y0: number, cz: number, rBottom: number, rTop: number, h: number, th = 0.008, seg = 28): G {
  const outer = new THREE.CylinderGeometry(rTop, rBottom, Math.max(h, 1e-5), seg, 1, true);
  const inner = flip(new THREE.CylinderGeometry(Math.max(0.005, rTop - th), Math.max(0.005, rBottom - th), Math.max(h, 1e-5), seg, 1, true));
  const g = merge([outer, inner]);
  g.translate(cx, y0 + h / 2, cz);
  return g;
}

/** A ring (torus) lying flat, centred on (cx, cy, cz). */
export function ring(cx: number, cy: number, cz: number, R: number, r: number, seg = 40): G {
  const g = new THREE.TorusGeometry(R, r, 8, seg);
  g.rotateX(Math.PI / 2);
  g.translate(cx, cy, cz);
  return g;
}

/** Eight or so points on a circle, as plan pairs. */
export function ngon(r: number, n = 16, cx = 0, cy = 0): Vec2[] {
  return Array.from({ length: n }, (_, i) => [cx + Math.cos((i / n) * Math.PI * 2) * r, cy + Math.sin((i / n) * Math.PI * 2) * r] as Vec2);
}

export const rad = (deg: number) => (deg * Math.PI) / 180;
export const tanDeg = (deg: number) => Math.tan(rad(clamp(deg, 0.5, 89)));

/** A tiny deterministic random generator, so scattered plants and tiles stay put from one build to the next. */
export function rng(seed: number) {
  let s = (Math.floor(seed) >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A number from a string, for seeding. */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** True when a plan point is inside a polygon. */
export function inPoly(p: Vec2, pts: Vec2[]): boolean {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i]!;
    const b = pts[j]!;
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}

/**
 * Boxes along every edge of a plan polygon, set outward from the edge: a pool wall, a kerb, a pond rim.
 * `off` is the gap between the edge and the box, `thick` its thickness, y0..y1 its height range.
 */
export function edgeBoxes(pts: Vec2[], o: { off: number; thick: number; y0: number; y1: number; ext?: number }): G[] {
  const out: G[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % pts.length]!;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const L = Math.hypot(dx, dy);
    if (L < 1e-6) continue;
    let nx = -dy / L;
    let ny = dx / L;
    const mid: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (inPoly([mid[0] + nx * 0.01, mid[1] + ny * 0.01], pts)) {
      nx = -nx;
      ny = -ny;
    }
    const k = o.off + o.thick / 2;
    out.push(boxC(mid[0] + nx * k, (o.y0 + o.y1) / 2, mid[1] + ny * k, L + (o.ext ?? o.thick * 2), o.y1 - o.y0, o.thick, -Math.atan2(dy, dx)));
  }
  return out;
}

/**
 * An inward-facing liner round a plan polygon, from y0 up to y1: the inside of a pool or pond wall.
 * Only the inner faces exist, so seen from above through the see-through ground the near wall disappears
 * and the basin reads as sunken instead of as a box standing on the ground.
 */
export function liner(pts: Vec2[], y0: number, y1: number): G {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  let u = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % pts.length]!;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const L = Math.hypot(dx, dy);
    if (L < 1e-6) continue;
    // Which side is inside? The right-hand normal (dy, -dx) is the one the triangle winding below faces.
    const mid: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const rightIsIn = inPoly([mid[0] + (dy / L) * 0.01, mid[1] - (dx / L) * 0.01], pts);
    const n: V3 = rightIsIn ? [dy / L, 0, -dx / L] : [-dy / L, 0, dx / L];
    const A: V3 = [a[0], y1, a[1]];
    const B: V3 = [b[0], y1, b[1]];
    const C: V3 = [b[0], y0, b[1]];
    const D: V3 = [a[0], y0, a[1]];
    const tris = rightIsIn ? [A, B, C, A, C, D] : [A, C, B, A, D, C];
    const uvs: Record<string, [number, number]> = { A: [u, y1], B: [u + L, y1], C: [u + L, y0], D: [u, y0] };
    const key = new Map<V3, string>([[A, 'A'], [B, 'B'], [C, 'C'], [D, 'D']]);
    for (const v of tris) {
      pos.push(v[0], v[1], v[2]);
      nor.push(n[0], n[1], n[2]);
      uv.push(...uvs[key.get(v)!]!);
    }
    u += L;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** A flat face of a plan polygon at height y, facing up. */
export function flatFace(pts: Vec2[], y: number): G {
  const v = pts.map(([x, z]) => new THREE.Vector2(x, z));
  const tris = THREE.ShapeUtils.triangulateShape(v, []);
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  for (const t of tris) {
    let [i, j, k] = [t[0]!, t[1]!, t[2]!];
    // Wind each triangle so that it faces up, whichever way round the outline was drawn.
    const ux = v[j]!.x - v[i]!.x;
    const uz = v[j]!.y - v[i]!.y;
    const vx = v[k]!.x - v[i]!.x;
    const vz = v[k]!.y - v[i]!.y;
    if (uz * vx - ux * vz < 0) [j, k] = [k, j];
    for (const q of [i, j, k]) {
      pos.push(v[q]!.x, y, v[q]!.y);
      nor.push(0, 1, 0);
      uv.push(v[q]!.x, v[q]!.y);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/* ------------------------------------------------------------------ plan helpers */

export const P_INK = 'var(--bc-p-ink)';
export const P_LINE = 'var(--bc-p-line)';
export const P_FAINT = 'var(--bc-p-faint)';
export const rectPts = (w: number, d: number, cx = 0, cy = 0): Vec2[] => [[cx - w / 2, cy - d / 2], [cx + w / 2, cy - d / 2], [cx + w / 2, cy + d / 2], [cx - w / 2, cy + d / 2]];
export const rectShape = (w: number, d: number, o: Partial<Extract<PlanShape, { t: 'poly' }>> & { cx?: number; cy?: number } = {}): PlanShape => {
  const { cx, cy, ...rest } = o;
  return { t: 'poly', closed: true, pts: rectPts(w, d, cx ?? 0, cy ?? 0), fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1, ...rest };
};
export const circ = (r: number, o: Partial<Extract<PlanShape, { t: 'circle' }>> & { cx?: number; cy?: number } = {}): PlanShape => {
  const { cx, cy, ...rest } = o;
  return { t: 'circle', c: [cx ?? 0, cy ?? 0], r, fill: 'var(--bc-p-fill-2)', stroke: P_INK, sw: 1, ...rest };
};
export const ln = (a: Vec2, b: Vec2, o: { stroke?: string; sw?: number; dash?: string } = {}): PlanShape => ({ t: 'line', a, b, stroke: P_LINE, sw: 0.8, ...o });

/* ------------------------------------------------------------------ the point-component factory */

export interface PropGet {
  n(key: string): number;
  s(key: string): string;
  b(key: string): boolean;
}

export function getter(e: Entity, defaults: Params): PropGet {
  const v = (k: string) => e.params[k] ?? defaults[k];
  return {
    n: (k) => num(v(k), typeof defaults[k] === 'number' ? (defaults[k] as number) : 0),
    s: (k) => str(v(k), typeof defaults[k] === 'string' ? (defaults[k] as string) : ''),
    b: (k) => (typeof v(k) === 'boolean' ? (v(k) as boolean) : !!defaults[k]),
  };
}

/** One named, separately visible piece of a prop. */
export interface PartSpec {
  name: string;
  material: MaterialKey;
  g: G | G[];
  color?: string;
  opacity?: number;
  nopick?: boolean;
  noEdges?: boolean;
  explode?: V3;
}

export interface PropSpec {
  type: string;
  label: string;
  pack: string;
  category: string;
  icon: string;
  tags?: string[];
  layer?: number;
  /** Default elevation above the floor. */
  z?: number;
  zLabel?: string;
  defaults: Params;
  params: ParamDef[];
  /** Geometry in local metres: x and z across the plan, y up from the elevation. */
  parts(p: PropGet, e: Entity): PartSpec[];
  /** Plan symbol in local metres. */
  plan(p: PropGet, e: Entity): PlanShape[];
  summary?(p: PropGet, e: Entity): string;
  calc?: ComponentDef['calc'];
  overlay?: boolean;
  fit?: ComponentDef['fit'];
  noCopy?: boolean;
  rides?: boolean;
  zone?: ComponentDef['zone'];
}

function toParts(list: PartSpec[]): Part[] {
  return list
    .map((s, i): Part => ({
      name: s.name,
      material: s.material,
      geometry: Array.isArray(s.g) ? merge(s.g) : s.g,
      ...(s.color ? { color: s.color } : {}),
      ...(s.opacity !== undefined ? { opacity: s.opacity } : {}),
      ...(s.nopick ? { nopick: true } : {}),
      ...(s.noEdges ? { noEdges: true } : {}),
      explode: s.explode ?? [0, 0.14 * (i + 1), 0],
    }))
    .filter((p) => (p.geometry.getAttribute('position')?.count ?? 0) > 2);
}

/** A point component (placed once, can be rotated) built from a list of parts. */
export function prop(s: PropSpec): ComponentDef {
  return {
    type: s.type,
    label: s.label,
    pack: s.pack,
    category: s.category,
    kind: 'point',
    layer: s.layer ?? 6,
    icon: s.icon,
    ...(s.tags ? { tags: s.tags } : {}),
    ...(s.z !== undefined ? { z: s.z } : {}),
    ...(s.zLabel ? { zLabel: s.zLabel } : {}),
    ...(s.zone ? { zone: s.zone } : {}),
    ...(s.overlay ? { overlay: true } : {}),
    ...(s.fit ? { fit: s.fit } : {}),
    ...(s.noCopy ? { noCopy: true } : {}),
    ...(s.rides ? { rides: true } : {}),
    ...(s.calc ? { calc: s.calc } : {}),
    defaults: s.defaults,
    params: s.params,
    ...(s.summary ? { summary: (e: Entity) => s.summary!(getter(e, s.defaults), e) } : {}),
    build({ entity: e }) {
      return { parts: toParts(s.parts(getter(e, s.defaults), e)) };
    },
    plan({ entity: e }) {
      return s.plan(getter(e, s.defaults), e);
    },
  };
}

/* ------------------------------------------------------------------ wall-mounted components */

export interface MountFrame {
  host: Entity;
  /** Where the item sits on the wall surface, in plan metres. */
  face: Vec2;
  dir: Vec2;
  /** Pointing away from the wall, on the side the item is on. */
  out: Vec2;
  /** Rotation about y so local +z points away from the wall. */
  rotY: number;
  t: number;
  sd: 1 | -1;
  w: number;
}

/** Where a wall-mounted item stands: on the wall's surface, facing away from it. Null when its wall is gone. */
export function mountFrame(ctx: Ctx, width: number): MountFrame | null {
  const e = ctx.entity;
  const host = e.parentId ? ctx.get(e.parentId) : undefined;
  const f = wallFrame(host);
  if (!host || !f) return null;
  const t = num(host.params.thickness, 0.2);
  const w = Math.max(0.01, width);
  const off = clamp(num(e.params.offset, f.L / 2), w / 2, Math.max(w / 2, f.L - w / 2));
  const sd: 1 | -1 = e.params.side === 'back' ? -1 : 1;
  const c = add(f.a, mul(f.dir, off));
  const out: Vec2 = mul(f.nrm, sd);
  return { host, face: add(c, mul(out, t / 2)), dir: f.dir, out, rotY: -f.angle + (sd < 0 ? Math.PI : 0), t, sd, w };
}

export const MOUNT_PARAMS: ParamDef[] = [
  { key: 'offset', label: 'Position on wall', min: 0, max: 50, step: 0.05, unit: 'm' },
  { key: 'side', label: 'Wall face', type: 'select', options: [{ value: 'front', label: 'Front' }, { value: 'back', label: 'Back' }] },
];

export interface MountSpec extends Omit<PropSpec, 'parts' | 'plan' | 'z' | 'zLabel'> {
  /** Width along the wall, used to keep the item on the wall. */
  width(p: PropGet): number;
  /** Local metres: x along the wall, y up from the floor of the wall's level, z out from the wall surface. */
  parts(p: PropGet, e: Entity): PartSpec[];
  /** Local metres: x along the wall, y out from the wall surface. */
  plan(p: PropGet, e: Entity): PlanShape[];
}

/** A component that hangs on a wall: sockets, switches, wall lights, a wall-hung TV, a split air conditioner. */
export function mounted(s: MountSpec): ComponentDef {
  const defaults = { offset: 1, side: 'front', ...s.defaults };
  const params = [...s.params, ...MOUNT_PARAMS.filter((m) => !s.params.some((q) => q.key === m.key))];
  return {
    type: s.type,
    label: s.label,
    pack: s.pack,
    category: s.category,
    kind: 'hosted',
    layer: s.layer ?? 6,
    icon: s.icon,
    ...(s.tags ? { tags: s.tags } : {}),
    defaults,
    params,
    ...(s.calc ? { calc: s.calc } : {}),
    ...(s.summary ? { summary: (e: Entity) => s.summary!(getter(e, defaults), e) } : {}),
    build(ctx) {
      const p = getter(ctx.entity, defaults);
      const m = mountFrame(ctx, s.width(p));
      if (!m) return { parts: [] };
      return { parts: toParts(s.parts(p, ctx.entity)), position: [m.face[0], m.host.z, m.face[1]], rotationY: m.rotY };
    },
    plan(ctx) {
      const p = getter(ctx.entity, defaults);
      const m = mountFrame(ctx, s.width(p));
      if (!m) return [];
      // Local x runs along the wall, local y out of it, whichever face the item is on.
      const to = (q: Vec2): Vec2 => add(add(m.face, mul(m.dir, q[0])), mul(m.out, q[1]));
      return s.plan(p, ctx.entity).map((sh): PlanShape => {
        switch (sh.t) {
          case 'poly':
            return { ...sh, pts: sh.pts.map(to) };
          case 'circle':
            return { ...sh, c: to(sh.c) };
          case 'line':
            return { ...sh, a: to(sh.a), b: to(sh.b) };
          case 'text':
            return { ...sh, p: to(sh.p) };
        }
      });
    },
  };
}

export { boxMM, merge, num, str };
