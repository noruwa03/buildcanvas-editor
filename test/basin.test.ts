import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { flatFace, inPoly, liner } from '../src/packs/props';
import type { Vec2 } from '../src/core/types';

/** Geometric normal of every triangle (from the vertex order, which is what back-face culling uses). */
function faces(g: THREE.BufferGeometry) {
  const p = g.getAttribute('position');
  const out: { n: THREE.Vector3; c: THREE.Vector3 }[] = [];
  for (let i = 0; i + 2 < p.count; i += 3) {
    const a = new THREE.Vector3().fromBufferAttribute(p, i);
    const b = new THREE.Vector3().fromBufferAttribute(p, i + 1);
    const c = new THREE.Vector3().fromBufferAttribute(p, i + 2);
    out.push({ n: b.clone().sub(a).cross(c.clone().sub(a)).normalize(), c: a.clone().add(b).add(c).divideScalar(3) });
  }
  return out;
}

const RECT: Vec2[] = [[0, 0], [8, 0], [8, 4], [0, 4]];
const L_SHAPE: Vec2[] = [[0, 0], [6, 0], [6, 2], [3, 2], [3, 5], [0, 5]];
const middle = (pts: Vec2[]): Vec2 => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];

describe('liner', () => {
  for (const [name, pts0] of [['rectangle', RECT], ['L shape', L_SHAPE]] as const) {
    for (const reverse of [false, true]) {
      it(`faces inward on a ${name} drawn ${reverse ? 'clockwise' : 'counter-clockwise'}`, () => {
        const pts = reverse ? [...pts0].reverse() : pts0;
        const g = liner(pts, -1.5, 0);
        const fs = faces(g);
        expect(fs.length).toBe(pts.length * 2);
        for (const f of fs) {
          // A point a little way along the face normal must be inside the outline: the face looks into the pool.
          const q: Vec2 = [f.c.x + f.n.x * 0.05, f.c.z + f.n.z * 0.05];
          expect(inPoly(q, pts)).toBe(true);
          // and the stored vertex normal agrees with the winding
          expect(Math.abs(f.n.y)).toBeLessThan(1e-6);
        }
        const nor = g.getAttribute('normal');
        const pos = g.getAttribute('position');
        for (let i = 0; i < nor.count; i += 3) {
          const f = fs[i / 3]!;
          expect(nor.getX(i) * f.n.x + nor.getZ(i) * f.n.z).toBeGreaterThan(0.99);
          expect(pos.getY(i)).toBeLessThanOrEqual(0);
        }
      });
    }
  }
});

describe('flatFace', () => {
  for (const [name, pts0] of [['rectangle', RECT], ['L shape', L_SHAPE]] as const) {
    for (const reverse of [false, true]) {
      it(`faces up on a ${name} drawn ${reverse ? 'clockwise' : 'counter-clockwise'}`, () => {
        const pts = reverse ? [...pts0].reverse() : pts0;
        const fs = faces(flatFace(pts, -1.2));
        expect(fs.length).toBe(pts.length - 2);
        for (const f of fs) {
          expect(f.n.y).toBeGreaterThan(0.99);
          expect(f.c.y).toBeCloseTo(-1.2);
        }
        expect(inPoly(middle(RECT), RECT)).toBe(true);
      });
    }
  }
});
