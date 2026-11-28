import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { MaterialKey, Vec2 } from '../core/types';

export const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
export const str = (v: unknown, d: string) => (typeof v === 'string' ? v : d);
/** Millimetre parameter to metres. */
export const mm = (v: unknown, d: number) => num(v, d) / 1000;

export interface MaterialDef {
  color: string;
  roughness: number;
  metalness: number;
  opacity?: number;
  /** Glows by itself: lamps and screens. */
  emissive?: string;
  emissiveIntensity?: number;
}
export const MATERIALS: Record<MaterialKey, MaterialDef> = {
  wall: { color: '#ece8df', roughness: 0.95, metalness: 0 },
  floor: { color: '#d8d0c0', roughness: 0.9, metalness: 0 },
  concrete: { color: '#b7b4ad', roughness: 0.95, metalness: 0 },
  steel: { color: '#8e9aaa', roughness: 0.45, metalness: 0.55 },
  darksteel: { color: '#5b6573', roughness: 0.4, metalness: 0.65 },
  brass: { color: '#c9a24e', roughness: 0.35, metalness: 0.7 },
  wood: { color: '#b88a5c', roughness: 0.7, metalness: 0 },
  fabric: { color: '#7890b0', roughness: 1, metalness: 0 },
  glass: { color: '#a5d4f7', roughness: 0.1, metalness: 0, opacity: 0.35 },
  plastic: { color: '#f4f2ee', roughness: 0.6, metalness: 0 },
  roofing: { color: '#9a5a44', roughness: 0.8, metalness: 0.08 },
  tile: { color: '#d6d2c6', roughness: 0.35, metalness: 0 },
  ceramic: { color: '#f6f6f4', roughness: 0.22, metalness: 0 },
  chrome: { color: '#d8dde4', roughness: 0.16, metalness: 1 },
  grass: { color: '#6aa84f', roughness: 1, metalness: 0 },
  foliage: { color: '#4f8f3e', roughness: 0.9, metalness: 0 },
  bark: { color: '#6b4a32', roughness: 0.95, metalness: 0 },
  soil: { color: '#6e5440', roughness: 1, metalness: 0 },
  water: { color: '#4fb3e8', roughness: 0.05, metalness: 0, opacity: 0.6 },
  rubber: { color: '#2b2d31', roughness: 0.9, metalness: 0 },
  light: { color: '#fff4cf', roughness: 0.4, metalness: 0, emissive: '#ffe9a8', emissiveIntensity: 0.9 },
  screen: { color: '#0c0e12', roughness: 0.15, metalness: 0.3, emissive: '#14233a', emissiveIntensity: 0.5 },
};

/** Box from min and max corners in Three.js coordinates (x, y up, z). */
export function boxMM(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
  const g = new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
}

/** Merge geometries into one, normalising attributes so mixed primitives combine safely. */
export function merge(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const list = geoms.map((g) => {
    const c = g.index ? g.toNonIndexed() : g.clone();
    for (const k of Object.keys(c.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') c.deleteAttribute(k);
    return c;
  });
  return list.length ? (mergeGeometries(list, false) ?? new THREE.BufferGeometry()) : new THREE.BufferGeometry();
}

/** Vertical cylinder standing on y = 0. */
export function cylY(r: number, h: number, seg = 32) {
  const g = new THREE.CylinderGeometry(r, r, h, seg);
  g.translate(0, h / 2, 0);
  return g;
}

export function circlePts(cx: number, cy: number, r: number, n = 24): Vec2[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as Vec2;
  });
}

/**
 * A Shape from plan points. Plan y becomes -y so that extrudePlan lands plan y on Three.js z.
 * The outline is kept counter-clockwise, which lets ExtrudeGeometry fix the orientation of holes.
 */
export function planShape(pts: Vec2[], holes: Vec2[][] = []): THREE.Shape {
  const v = pts.map(([x, y]) => new THREE.Vector2(x, -y));
  if (THREE.ShapeUtils.isClockWise(v)) v.reverse();
  const s = new THREE.Shape(v);
  for (const h of holes) s.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, -y))));
  return s;
}

/** Extrude a planShape upward from y = 0 to y = depth. */
export function extrudePlan(shape: THREE.Shape, depth: number) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 24 });
  g.rotateX(-Math.PI / 2);
  return g;
}

/** Extrude a profile (x = lateral, y = up) along local +x for length L. */
export function extrudeAlongX(shape: THREE.Shape, L: number) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: L, bevelEnabled: false, curveSegments: 24 });
  g.rotateY(Math.PI / 2);
  return g;
}

/** I-section outline centred on the origin. x is flange width, y is section depth. */
export function iPoints(depth: number, width: number, tf: number, tw: number): Vec2[] {
  const hw = width / 2;
  const hd = depth / 2;
  const t = tw / 2;
  return [
    [-hw, -hd], [hw, -hd], [hw, -hd + tf], [t, -hd + tf], [t, hd - tf], [hw, hd - tf],
    [hw, hd], [-hw, hd], [-hw, hd - tf], [-t, hd - tf], [-t, -hd + tf], [-hw, -hd + tf],
  ];
}
export function iShape(depth: number, width: number, tf: number, tw: number): THREE.Shape {
  return new THREE.Shape(iPoints(depth, width, tf, tw).map(([x, y]) => new THREE.Vector2(x, y)));
}

/** A straight member between two 3D points with a w x h cross-section. */
export function member(a: THREE.Vector3, b: THREE.Vector3, w: number, h: number) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const g = new THREE.BoxGeometry(dir.length(), h, w);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir.clone().normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}

/** Lay a Y-axis geometry along +X (x from 0 to h). */
export function alongX<T extends THREE.BufferGeometry>(g: T): T {
  g.rotateZ(-Math.PI / 2);
  return g;
}
/** Lay a Y-axis geometry along +Z. */
export function alongZ<T extends THREE.BufferGeometry>(g: T): T {
  g.rotateX(Math.PI / 2);
  return g;
}
export function shift<T extends THREE.BufferGeometry>(g: T, x: number, y: number, z: number): T {
  g.translate(x, y, z);
  return g;
}

/**
 * Hollow cylinder along +Y from y = 0 to y = h, with separate normals on the outer wall,
 * inner wall and the two end rings. rIn = 0 gives a solid cylinder.
 */
export function hollowCyl(rOut: number, rIn: number, h: number, seg = 40): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const hollow = rIn > 1e-6;
  const ring = (r: number, y: number, nx: number, ny: number, nz: number, withAngleNormal: boolean) => {
    const start = pos.length / 3;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      pos.push(r * c, y, r * s);
      if (withAngleNormal) nor.push(c * nx, 0, s * nx);
      else nor.push(nx, ny, nz);
      uv.push(i / seg, y > 0 ? 1 : 0);
    }
    return start;
  };
  const quad = (a: number, b: number, flip: boolean) => {
    // a and b are the starts of two rings with seg + 1 vertices each.
    for (let i = 0; i < seg; i++) {
      const p = a + i;
      const q = b + i;
      if (!flip) idx.push(p, q, p + 1, q, q + 1, p + 1);
      else idx.push(p, p + 1, q, q, p + 1, q + 1);
    }
  };
  // Outer wall, outward normals. Rings are (bottom, top).
  const ob = ring(rOut, 0, 1, 0, 0, true);
  const ot = ring(rOut, h, 1, 0, 0, true);
  quad(ob, ot, false);
  if (hollow) {
    const ib = ring(rIn, 0, -1, 0, 0, true);
    const it = ring(rIn, h, -1, 0, 0, true);
    quad(ib, it, true);
  }
  // Top cap (normal +y) and bottom cap (normal -y).
  const tOut = ring(rOut, h, 0, 1, 0, false);
  const tIn = ring(hollow ? rIn : 0, h, 0, 1, 0, false);
  const bOut = ring(rOut, 0, 0, -1, 0, false);
  const bIn = ring(hollow ? rIn : 0, 0, 0, -1, 0, false);
  for (let i = 0; i < seg; i++) {
    idx.push(tOut + i, tIn + i, tOut + i + 1, tIn + i, tIn + i + 1, tOut + i + 1);
    idx.push(bOut + i, bOut + i + 1, bIn + i, bIn + i, bOut + i + 1, bIn + i + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Plan frame of any two-point component: start, direction, normal, angle and length. */
export function frameOf(points: Vec2[] | undefined) {
  if (!points || points.length < 2) return null;
  const a = points[0]!;
  const b = points[1]!;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const L = Math.hypot(dx, dy);
  if (L < 1e-6) return null;
  const dir: Vec2 = [dx / L, dy / L];
  return { a, b, L, dir, nrm: [-dir[1], dir[0]] as Vec2, angle: Math.atan2(dy, dx) };
}
