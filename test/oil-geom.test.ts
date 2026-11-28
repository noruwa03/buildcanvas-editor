import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { at, ballAt, frame, radialSpike, tubeAlong, widen } from '../src/packs/oil-geom';
import { samplesBetween, surveyOf, type PathSpec } from '../src/packs/oil-math';

const J: PathSpec = { profile: 'build', td: 2800, kop: 600, bur: 3, hold: 35, dropMd: 0 };

/** Fraction of triangles whose winding agrees with the stored vertex normals. */
function outwardShare(g: THREE.BufferGeometry): number {
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  let ok = 0;
  let total = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), fn = new THREE.Vector3(), vn = new THREE.Vector3();
  for (let i = 0; i + 2 < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    fn.crossVectors(b.clone().sub(a), c.clone().sub(a));
    if (fn.lengthSq() < 1e-18) continue;
    vn.fromBufferAttribute(n, i).add(new THREE.Vector3().fromBufferAttribute(n, i + 1)).add(new THREE.Vector3().fromBufferAttribute(n, i + 2));
    total++;
    if (fn.dot(vn) > 0) ok++;
  }
  return total ? ok / total : 1;
}

describe('widen', () => {
  it('is true scale at the surface and full scale from 100 m, rising smoothly', () => {
    expect(widen(0, 30)).toBe(1);
    expect(widen(8, 30)).toBe(1);
    expect(widen(100, 30)).toBe(30);
    expect(widen(2500, 30)).toBe(30);
    let prev = 1;
    for (let d = 8; d <= 100; d += 4) {
      const w = widen(d, 30);
      expect(w).toBeGreaterThanOrEqual(prev);
      prev = w;
    }
    expect(widen(50, 1)).toBe(1);
  });
});

describe('tubeAlong', () => {
  const st = surveyOf(J);

  it('winds outward on a vertical stretch and on the build', () => {
    for (const [a, b] of [[0, 500], [650, 900], [1000, 2000]] as const) {
      const g = tubeAlong(samplesBetween(st, a, b), () => 0.3, { seg: 12 });
      expect(g.getAttribute('position').count).toBeGreaterThan(30);
      expect(outwardShare(g)).toBe(1);
    }
  });

  it('follows the path: rings centre on it and have the radius asked for', () => {
    const smp = samplesBetween(st, 700, 800);
    const g = tubeAlong(smp, (s) => 0.5 + s.md / 10000, { seg: 8 });
    const pos = g.getAttribute('position');
    const first = smp[0]!;
    const c = at(first);
    // the first triangle's first vertex is on the first ring
    const v = new THREE.Vector3().fromBufferAttribute(pos, 0);
    expect(v.distanceTo(new THREE.Vector3(...c))).toBeCloseTo(0.5 + first.md / 10000, 6);
    // all vertices stay in x within the largest radius, because the well is in one vertical plane
    let maxX = 0;
    for (let i = 0; i < pos.count; i++) maxX = Math.max(maxX, Math.abs(pos.getX(i)));
    expect(maxX).toBeLessThanOrEqual(0.5 + 800 / 10000 + 1e-9);
    // and the departure runs along -z, depth down -y
    const last = smp[smp.length - 1]!;
    expect(at(last)[1]).toBeLessThan(at(first)[1]);
    expect(at(last)[2]).toBeLessThan(at(first)[2]);
  });

  it('shifts a second string sideways without changing its shape', () => {
    const smp = samplesBetween(st, 100, 300);
    const a = tubeAlong(smp, () => 0.1, { seg: 6 });
    const b = tubeAlong(smp, () => 0.1, { seg: 6, dx: 0.25 });
    a.computeBoundingBox();
    b.computeBoundingBox();
    expect(b.boundingBox!.min.x - a.boundingBox!.min.x).toBeCloseTo(0.25, 6);
    expect(b.boundingBox!.min.y).toBeCloseTo(a.boundingBox!.min.y, 9);
  });

  it('closes the ends when asked, and the caps face away from the tube', () => {
    const smp = samplesBetween(st, 100, 300);
    const open = tubeAlong(smp, () => 0.2, { seg: 8 }).getAttribute('position').count;
    const both = tubeAlong(smp, () => 0.2, { seg: 8, caps: 'both' });
    expect(both.getAttribute('position').count).toBe(open + 2 * 8 * 3);
    expect(outwardShare(both)).toBe(1);
  });

  it('gives nothing for fewer than two stations', () => {
    expect(tubeAlong([st[0]!], () => 1).getAttribute('position')).toBeUndefined();
  });

  it('the frame is a unit pair, perpendicular, in the vertical plane', () => {
    for (const s of [st[0]!, st[Math.floor(st.length / 2)]!, st[st.length - 1]!]) {
      const { t, n } = frame(s);
      expect(Math.hypot(...t)).toBeCloseTo(1, 12);
      expect(Math.hypot(...n)).toBeCloseTo(1, 12);
      expect(t[0] * n[0] + t[1] * n[1] + t[2] * n[2]).toBeCloseTo(0, 12);
      expect(t[0]).toBe(0);
    }
  });
});

describe('small shapes', () => {
  it('a spike points away from the hole and a ball sits on the path', () => {
    const st = surveyOf(J);
    const s = st[10]!;
    const g = radialSpike(s, 0, 0.2, 0.5, 0.02);
    g.computeBoundingBox();
    expect(g.boundingBox!.max.x).toBeGreaterThan(0.45);
    const ball = ballAt(s, 0.3);
    ball.computeBoundingSphere();
    const c = at(s);
    expect(ball.boundingSphere!.center.distanceTo(new THREE.Vector3(...c))).toBeLessThan(1e-6);
  });
});
