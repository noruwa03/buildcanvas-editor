import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { clipDeep, fitView, FIT_PAD } from '../src/three/framing';

const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
const dirOf = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();

/** The camera the editor builds from a fit, looking at the target with y up. */
function lens(f: { target: THREE.Vector3; dist: number }, dir: THREE.Vector3, fov: number, aspect: number) {
  const cam = new THREE.PerspectiveCamera(fov, aspect, 0.1, 100000);
  cam.position.copy(f.target).addScaledVector(dir, f.dist);
  cam.lookAt(f.target);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  return cam;
}

/** Where the corners of the boxes land on the screen: -1 to 1 across and up. */
function outline(boxes: THREE.Box3[], cam: THREE.PerspectiveCamera) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const v = new THREE.Vector3();
  for (const b of boxes)
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(cam);
      x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x);
      y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
    }
  return { x0, x1, y0, y1 };
}

/** A house on its plot: a low plot, a two-storey block, trees and a mast on the corners. */
const house = () => [
  box(-21, 0, -15, 21, 0.3, 25),
  box(-11, 0, -8, 11, 7, 8),
  box(-5.5, 0, 8, 5.5, 7, 14),
  box(-19, 0, -14, -16, 10.5, -11),
  box(17, 0, 20, 19, 9, 22),
  box(-16, 0, 26, -15, 9, 27),
];
/** A drilling rig: a small pad and a tall mast. */
const rig = () => [box(-12, 0, -12, 12, 0.2, 12), box(-2, 0, -2, 2, 52, 2)];

const VIEWS: Array<[string, THREE.Vector3]> = [
  ['iso', dirOf(1, 0.75, 1)],
  ['top', dirOf(0, 1, 0.0001)],
  ['front', dirOf(0, 0.12, 1)],
  ['side', dirOf(1, 0.12, 0)],
];
const SIZES: Array<[number, number]> = [[1100, 640], [1600, 1000], [420, 640], [800, 800]];
const FOV = 40;

/** The free area of the view, in screen units, for a canvas of this size. */
function free(w: number, h: number) {
  const padX = (2 * FIT_PAD.side) / w, top = (2 * FIT_PAD.top) / h, bottom = (2 * FIT_PAD.bottom) / h;
  return { x0: -1 + padX, x1: 1 - padX, y0: -1 + bottom, y1: 1 - top };
}

describe('framing the scene', () => {
  const sizes = VIEWS.flatMap(([v, d]) => SIZES.map(([w, h]) => ({ v, d, w, h })));

  it.each(sizes)('a house on its plot, $v view, $w x $h: everything is inside the free area, centred, and it fills it', ({ d, w, h }) => {
    const boxes = house();
    const fit = fitView({ boxes, dir: d, up: new THREE.Vector3(0, 1, 0), fov: FOV, aspect: w / h, width: w, height: h });
    const o = outline(boxes, lens(fit, d, FOV, w / h));
    const f = free(w, h);
    const eps = 0.03;
    expect(o.x0).toBeGreaterThanOrEqual(f.x0 - eps);
    expect(o.x1).toBeLessThanOrEqual(f.x1 + eps);
    expect(o.y0).toBeGreaterThanOrEqual(f.y0 - eps);
    expect(o.y1).toBeLessThanOrEqual(f.y1 + eps);
    // Tight: along the limiting side it uses most of the free area (a perspective view is never perfectly square on).
    const fillX = (o.x1 - o.x0) / (f.x1 - f.x0);
    const fillY = (o.y1 - o.y0) / (f.y1 - f.y0);
    expect(Math.max(fillX, fillY)).toBeGreaterThan(0.85);
    // Centred in the free area.
    expect((o.x0 + o.x1) / 2 - (f.x0 + f.x1) / 2).toBeCloseTo(0, 1);
    expect((o.y0 + o.y1) / 2 - (f.y0 + f.y1) / 2).toBeCloseTo(0, 1);
  });

  // A tall mast is the hard case: from above, the camera must stay well clear of its tip, so the view is held back a little.
  it.each(sizes)('a drilling rig, $v view, $w x $h: everything is inside the free area and the view is not wasted', ({ d, w, h }) => {
    const boxes = rig();
    const fit = fitView({ boxes, dir: d, up: new THREE.Vector3(0, 1, 0), fov: FOV, aspect: w / h, width: w, height: h });
    const o = outline(boxes, lens(fit, d, FOV, w / h));
    const f = free(w, h);
    const eps = 0.03;
    expect(o.x0).toBeGreaterThanOrEqual(f.x0 - eps);
    expect(o.x1).toBeLessThanOrEqual(f.x1 + eps);
    expect(o.y0).toBeGreaterThanOrEqual(f.y0 - eps);
    expect(o.y1).toBeLessThanOrEqual(f.y1 + eps);
    expect(Math.max((o.x1 - o.x0) / (f.x1 - f.x0), (o.y1 - o.y0) / (f.y1 - f.y0))).toBeGreaterThan(0.5);
    expect(Math.abs((o.x0 + o.x1) / 2 - (f.x0 + f.x1) / 2)).toBeLessThan(0.1);
    expect(Math.abs((o.y0 + o.y1) / 2 - (f.y0 + f.y1) / 2)).toBeLessThan(0.1);
  });

  it('keeps the top of a tall mast clear of the toolbars that float over the view', () => {
    const [w, h] = [1000, 640];
    const dir = dirOf(1, 0.75, 1);
    const fit = fitView({ boxes: rig(), dir, up: new THREE.Vector3(0, 1, 0), fov: FOV, aspect: w / h, width: w, height: h });
    const o = outline(rig(), lens(fit, dir, FOV, w / h));
    const topPx = ((1 - o.y1) / 2) * h; // distance of the mast top from the top edge of the view
    expect(topPx).toBeGreaterThan(FIT_PAD.top - 12);
  });

  it('fills a wide view better than a sphere round the scene would', () => {
    // The old way: a sphere round everything, 8% air. A house on a plot is wide and low, so most of that sphere is empty.
    const boxes = house();
    const all = new THREE.Box3();
    boxes.forEach((b) => all.union(b));
    const r = all.getBoundingSphere(new THREE.Sphere()).radius;
    const [w, h] = [1600, 1000];
    const vFov = THREE.MathUtils.degToRad(FOV);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * (w / h));
    const sphereDist = (r / Math.sin(Math.min(vFov, hFov) / 2)) * 1.08;
    const fit = fitView({ boxes, dir: dirOf(1, 0.75, 1), up: new THREE.Vector3(0, 1, 0), fov: FOV, aspect: w / h, width: w, height: h });
    expect(fit.dist).toBeLessThan(sphereDist * 0.75);
  });

  it('does not go inside the scene when looking straight down a tall, thin one', () => {
    const boxes = [box(-1, -1, -1, 1, 3000, 1)];
    const dir = dirOf(0, 1, 0.0001);
    const fit = fitView({ boxes, dir, up: new THREE.Vector3(0, 1, 0), fov: FOV, aspect: 1.7, width: 1000, height: 600 });
    const camHeight = fit.target.clone().addScaledVector(dir, fit.dist).y;
    expect(camHeight).toBeGreaterThan(3000); // above the top of it, not inside
    expect(Number.isFinite(fit.dist)).toBe(true);
  });

  it('handles a thumbnail and a single point without numbers going wrong', () => {
    for (const [w, h] of [[120, 90], [1, 1]] as const) {
      const fit = fitView({ boxes: [box(2, 3, 4, 2, 3, 4)], dir: dirOf(1, 1, 1), up: new THREE.Vector3(0, 1, 0), fov: FOV, aspect: w / h, width: w, height: h });
      for (const v of [fit.dist, fit.target.x, fit.target.y, fit.target.z]) expect(Number.isFinite(v)).toBe(true);
      expect(fit.dist).toBeGreaterThan(0);
    }
  });

  it('has no padding to give a view too small to spare it, so the scene still fits edge to edge', () => {
    const [w, h] = [200, 150];
    const dir = dirOf(1, 0.75, 1);
    const boxes = house();
    const fit = fitView({ boxes, dir, up: new THREE.Vector3(0, 1, 0), fov: FOV, aspect: w / h, width: w, height: h });
    const o = outline(boxes, lens(fit, dir, FOV, w / h));
    expect(Math.max(o.x1 - o.x0, o.y1 - o.y0) / 2).toBeGreaterThan(0.85);
    expect(Math.max(Math.abs(o.x0), Math.abs(o.x1), Math.abs(o.y0), Math.abs(o.y1))).toBeLessThan(1.02);
  });
});

describe('leaving out the depths', () => {
  it('cuts a deep borehole off at a shallow depth, so the house above it is what gets framed', () => {
    const boxes = [...house(), box(-18.6, -80, -10.8, -18.2, 0.8, -10.4)];
    const clipped = clipDeep(boxes);
    expect(clipped).toHaveLength(boxes.length);
    const all = new THREE.Box3();
    clipped.forEach((b) => all.union(b));
    expect(all.min.y).toBeCloseTo(-1.68, 2); // 4% of the 42 m width
    expect(all.max.y).toBeCloseTo(10.5, 5);
    // The original boxes are not changed.
    expect(boxes[boxes.length - 1]!.min.y).toBe(-80);
  });

  it('keeps a pool and a septic tank whole, and gives a small scene at least 1.5 m of depth', () => {
    const small = [box(0, 0, 0, 10, 3, 8), box(2, -1.2, 2, 5, 0.1, 4), box(6, -40, 6, 6.5, 0, 6.5)];
    const clipped = clipDeep(small);
    expect(clipped[1]!.min.y).toBe(-1.2);
    expect(clipped[2]!.min.y).toBeCloseTo(-1.5, 5);
  });

  it('drops what lies wholly below the cut-off', () => {
    const boxes = [box(0, 0, 0, 40, 5, 40), box(0, -30, 0, 3, -10, 3)];
    expect(clipDeep(boxes)).toHaveLength(1);
  });

  it('leaves a scene that is all underground as it is, since there is no surface to favour', () => {
    const deep = [box(0, -300, 0, 2, -100, 2), box(0, -900, 0, 2, -400, 2)];
    expect(clipDeep(deep)).toBe(deep);
    expect(clipDeep([])).toEqual([]);
  });

  it('frames the building much closer when the borehole is cut off', () => {
    const [w, h] = [1100, 640];
    const dir = dirOf(1, 0.75, 1);
    const boxes = [...house(), box(-18.6, -80, -10.8, -18.2, 0.8, -10.4)];
    const common = { dir, up: new THREE.Vector3(0, 1, 0), fov: FOV, aspect: w / h, width: w, height: h };
    const withDepth = fitView({ ...common, boxes });
    const without = fitView({ ...common, boxes: clipDeep(boxes) });
    expect(without.dist).toBeLessThan(withDepth.dist * 0.7);
  });
});
