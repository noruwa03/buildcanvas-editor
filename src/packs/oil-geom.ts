/**
 * Geometry for things that follow a well path. A well lies in one vertical plane, so a ring round the path needs no
 * frame tracking: it is spanned by the sideways axis (x) and the in-plane normal.
 *
 * Local coordinates of a well: x sideways, y up (so depth is -y), and the well heads along -z, which is plan north before the
 * entity is turned. A point at true vertical depth `tvd` and departure `dep` is at (0, -tvd, -dep).
 */
import * as THREE from 'three';
import type { Station } from './oil-math';

type G = THREE.BufferGeometry;
export type V3 = [number, number, number];

/** Drawn width of a well at a depth: true scale at the surface, `scale` times wider from 100 m down, smoothly in between. */
export function widen(tvd: number, scale: number): number {
  if (scale <= 1) return 1;
  const t = Math.min(1, Math.max(0, (tvd - 8) / 92));
  return 1 + (scale - 1) * t * t * (3 - 2 * t);
}

/** Where a station is, in the well's local coordinates. */
export const at = (s: Station): V3 => [0, -s.tvd, -s.dep];

/** Unit vectors at a station: along the hole (downward), and across it in the vertical plane (towards the heel side). */
export function frame(s: Station): { t: V3; n: V3 } {
  const th = (s.inc * Math.PI) / 180;
  return { t: [0, -Math.cos(th), -Math.sin(th)], n: [0, Math.sin(th), -Math.cos(th)] };
}

export interface TubeOpts {
  /** Segments round. */
  seg?: number;
  /** Sideways shift of the whole tube (x), for a second string beside the first. */
  dx?: number;
  /** Shift along the in-plane normal. */
  dn?: number;
  /** Close the ends with discs. */
  caps?: 'none' | 'top' | 'bottom' | 'both';
  /** Radius of the inside, for a hollow end view: drawn as an inward-facing second wall. */
  inner?: (s: Station) => number;
}

/**
 * A tube along a list of stations with a radius at each. Normals are smooth, the winding faces outward, and the tube is a
 * single non-indexed mesh so that it merges with others.
 */
export function tubeAlong(samples: Station[], radius: (s: Station) => number, o: TubeOpts = {}): G {
  const seg = o.seg ?? 14;
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  if (samples.length < 2) return new THREE.BufferGeometry();
  const rings = samples.map((s) => {
    const f = frame(s);
    const c = at(s);
    const r = Math.max(1e-4, radius(s));
    const dx = o.dx ?? 0;
    const dn = o.dn ?? 0;
    const cx = c[0] + dx;
    const cy = c[1] + f.n[1] * dn;
    const cz = c[2] + f.n[2] * dn;
    const pts: V3[] = [];
    const nrm: V3[] = [];
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      // The outward direction: x sideways, n across.
      const u: V3 = [ca, sa * f.n[1], sa * f.n[2]];
      nrm.push(u);
      pts.push([cx + r * u[0], cy + r * u[1], cz + r * u[2]]);
    }
    return { pts, nrm, c: [cx, cy, cz] as V3, t: f.t, md: s.md };
  });
  const push = (p: V3, n: V3, u: number, v: number) => {
    pos.push(p[0], p[1], p[2]);
    nor.push(n[0], n[1], n[2]);
    uv.push(u, v);
  };
  for (let i = 0; i + 1 < rings.length; i++) {
    const A = rings[i]!;
    const B = rings[i + 1]!;
    for (let j = 0; j < seg; j++) {
      const a0 = A.pts[j]!, a1 = A.pts[j + 1]!, b0 = B.pts[j]!, b1 = B.pts[j + 1]!;
      const na0 = A.nrm[j]!, na1 = A.nrm[j + 1]!, nb0 = B.nrm[j]!, nb1 = B.nrm[j + 1]!;
      const u0 = j / seg;
      const u1 = (j + 1) / seg;
      // Outward winding (checked in the tests): a0, b0, a1 and a1, b0, b1.
      push(a0, na0, u0, A.md); push(b0, nb0, u0, B.md); push(a1, na1, u1, A.md);
      push(a1, na1, u1, A.md); push(b0, nb0, u0, B.md); push(b1, nb1, u1, B.md);
    }
  }
  const cap = (ring: (typeof rings)[number], up: boolean) => {
    const n: V3 = up ? [-ring.t[0], -ring.t[1], -ring.t[2]] : ring.t;
    for (let j = 0; j < seg; j++) {
      const p0 = ring.pts[j]!, p1 = ring.pts[j + 1]!;
      if (up) { push(ring.c, n, 0.5, 0.5); push(p0, n, 1, 0); push(p1, n, 0, 0); }
      else { push(ring.c, n, 0.5, 0.5); push(p1, n, 0, 0); push(p0, n, 1, 0); }
    }
  };
  if (o.caps === 'top' || o.caps === 'both') cap(rings[0]!, true);
  if (o.caps === 'bottom' || o.caps === 'both') cap(rings[rings.length - 1]!, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** A short tube pointing straight out from the hole wall, in the vertical plane or sideways: a perforation. */
export function radialSpike(s: Station, angleDeg: number, r0: number, r1: number, w: number, seg = 5): G {
  const f = frame(s);
  const c = at(s);
  const a = (angleDeg * Math.PI) / 180;
  const u: V3 = [Math.cos(a), Math.sin(a) * f.n[1], Math.sin(a) * f.n[2]];
  const p0: V3 = [c[0] + u[0] * r0, c[1] + u[1] * r0, c[2] + u[2] * r0];
  const p1: V3 = [c[0] + u[0] * r1, c[1] + u[1] * r1, c[2] + u[2] * r1];
  const dir = new THREE.Vector3(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
  const L = dir.length();
  const g = new THREE.CylinderGeometry(w * 0.4, w, Math.max(L, 1e-5), seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  g.translate((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2);
  return g;
}

/** A ball at a station. */
export function ballAt(s: Station, r: number, seg = 14): G {
  const g = new THREE.SphereGeometry(r, seg, Math.max(6, seg / 2));
  const c = at(s);
  g.translate(c[0], c[1], c[2]);
  return g;
}
