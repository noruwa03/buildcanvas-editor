import * as THREE from 'three';
import { parseColor } from '../core/color';
import { type Gradient, paintHasAlpha, sampleGradient } from '../core/paint';

/**
 * Split long triangles (longest edge first) until every edge is shorter than maxEdge, so that a
 * gradient written into vertex colours looks smooth on big flat faces. Positions and normals are kept;
 * everything else is dropped. A triangle cap keeps a pathological mesh from exploding in size.
 */
export function subdivide(source: THREE.BufferGeometry, maxEdge: number, maxTriangles = 40000): THREE.BufferGeometry {
  const g = source.index ? source.toNonIndexed() : source.clone();
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const nor = (g.getAttribute('normal') as THREE.BufferAttribute | undefined) ?? undefined;
  type V = [number, number, number, number, number, number]; // px py pz nx ny nz
  const read = (i: number): V => [pos.getX(i), pos.getY(i), pos.getZ(i), nor ? nor.getX(i) : 0, nor ? nor.getY(i) : 1, nor ? nor.getZ(i) : 0];
  const dist = (a: V, b: V) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const mid = (a: V, b: V): V => {
    const nx = (a[3] + b[3]) / 2, ny = (a[4] + b[4]) / 2, nz = (a[5] + b[5]) / 2;
    const l = Math.hypot(nx, ny, nz) || 1;
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, nx / l, ny / l, nz / l];
  };

  const out: V[] = [];
  const stack: [V, V, V][] = [];
  for (let i = pos.count - 3; i >= 0; i -= 3) stack.push([read(i), read(i + 1), read(i + 2)]);
  let count = stack.length;
  while (stack.length) {
    const [a, b, c] = stack.pop()!;
    const ab = dist(a, b), bc = dist(b, c), ca = dist(c, a);
    const longest = Math.max(ab, bc, ca);
    if (longest <= maxEdge || count >= maxTriangles) {
      out.push(a, b, c);
      continue;
    }
    count++;
    if (longest === ab) { const m = mid(a, b); stack.push([m, b, c], [a, m, c]); }
    else if (longest === bc) { const m = mid(b, c); stack.push([a, b, m], [a, m, c]); }
    else { const m = mid(c, a); stack.push([a, b, m], [m, b, c]); }
  }
  const P = new Float32Array(out.length * 3), N = new Float32Array(out.length * 3);
  out.forEach((v, i) => {
    P[i * 3] = v[0]; P[i * 3 + 1] = v[1]; P[i * 3 + 2] = v[2];
    N[i * 3] = v[3]; N[i * 3 + 1] = v[4]; N[i * 3 + 2] = v[5];
  });
  const r = new THREE.BufferGeometry();
  r.setAttribute('position', new THREE.BufferAttribute(P, 3));
  r.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  return r;
}

/**
 * Paint a gradient onto a geometry as per-vertex colours.
 *
 * Linear: the angle follows the CSS convention as seen from the front (0 = bottom to top, 90 = left to
 * right, 180 = top to bottom). A part that is flat on the ground uses the plan view instead (top of the
 * screen is -z), so a floor slab shows the same gradient in plan and in 3D. Radial: from the centre of the
 * part's bounding box outwards.
 *
 * Returns a new geometry. The input is not modified.
 */
export function bakeGradient(source: THREE.BufferGeometry, paint: Gradient): THREE.BufferGeometry {
  source.computeBoundingBox();
  const bb = source.boundingBox!;
  const size = bb.getSize(new THREE.Vector3());
  const diag = size.length();
  const geo = subdivide(source, Math.max(0.03, diag / 24));
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const alpha = paintHasAlpha(paint);
  const n = pos.count;
  const col = new Float32Array(n * (alpha ? 4 : 3));
  const c = bb.getCenter(new THREE.Vector3());
  const flat = size.y < Math.max(size.x, size.z) * 0.02;
  const tmp = new THREE.Color();

  // Pre-sample the gradient into a table: much cheaper than per-vertex stop searches on big meshes.
  const STEPS = 256;
  const table = new Float32Array((STEPS + 1) * 4);
  for (let i = 0; i <= STEPS; i++) {
    const s = sampleGradient(paint, i / STEPS);
    tmp.setRGB(s.r / 255, s.g / 255, s.b / 255, THREE.SRGBColorSpace);
    table[i * 4] = tmp.r; table[i * 4 + 1] = tmp.g; table[i * 4 + 2] = tmp.b; table[i * 4 + 3] = s.a;
  }

  let dx = 0, dy = 0, L = 0;
  if (paint.type === 'linear') {
    const a = (paint.angle * Math.PI) / 180;
    dx = Math.sin(a);
    dy = Math.cos(a);
    L = flat ? Math.abs(size.x * dx) + Math.abs(size.z * dy) : Math.abs(size.x * dx) + Math.abs(size.y * dy);
  }
  const half = Math.max(1e-6, (flat ? Math.hypot(size.x, size.z) : diag) / 2);

  for (let i = 0; i < n; i++) {
    const x = pos.getX(i) - c.x, y = pos.getY(i) - c.y, z = pos.getZ(i) - c.z;
    let t: number;
    if (paint.type === 'linear') {
      const h = x;
      const u = flat ? -z : y;
      t = L < 1e-9 ? 0.5 : (h * dx + u * dy) / L + 0.5;
    } else {
      t = (flat ? Math.hypot(x, z) : Math.hypot(x, y, z)) / half;
    }
    const k = Math.round(Math.min(1, Math.max(0, t)) * STEPS) * 4;
    if (alpha) {
      col[i * 4] = table[k]!; col[i * 4 + 1] = table[k + 1]!; col[i * 4 + 2] = table[k + 2]!; col[i * 4 + 3] = table[k + 3]!;
    } else {
      col[i * 3] = table[k]!; col[i * 3 + 1] = table[k + 1]!; col[i * 3 + 2] = table[k + 2]!;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, alpha ? 4 : 3));
  return geo;
}

/** '#rrggbb' and 0..1 alpha for a solid fill string. */
export function solidOf(fill: string): { hex: string; alpha: number } | null {
  const c = parseColor(fill);
  if (!c) return null;
  const h = (v: number) => Math.round(v).toString(16).padStart(2, '0');
  return { hex: `#${h(c.r)}${h(c.g)}${h(c.b)}`, alpha: c.a };
}
