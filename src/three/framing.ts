import * as THREE from 'three';

/**
 * Framing the scene: where the camera should stand so that everything is in view. Plain maths on boxes and a lens, no WebGL,
 * so it can be tested without a browser.
 */

/** Room kept clear at the edges of the view, in CSS pixels: the toolbars float over the top, so most is kept there. */
export const FIT_PAD = { side: 20, top: 64, bottom: 20 } as const;

/**
 * The boxes to frame: everything above ground, and only the top of what is underground. A borehole, a pile or a well can reach
 * tens or thousands of metres down, and framing all of it would shrink the building above to a dot. The depth that counts is a
 * small share of the scene's width, never less than 1.5 m, so a pool or a septic tank is still in view.
 */
export function clipDeep(boxes: THREE.Box3[]): THREE.Box3[] {
  if (!boxes.length) return boxes;
  const all = new THREE.Box3();
  for (const b of boxes) all.union(b);
  const span = Math.max(all.max.x - all.min.x, all.max.z - all.min.z);
  const floor = -Math.max(1.5, span * 0.04);
  const kept = boxes.filter((b) => b.max.y >= floor).map((b) => (b.min.y < floor ? new THREE.Box3(new THREE.Vector3(b.min.x, floor, b.min.z), b.max.clone()) : b));
  return kept.length ? kept : boxes; // everything is deep: there is no surface to favour
}

export interface FitInput {
  boxes: THREE.Box3[];
  /** Unit vector from the target toward the camera. */
  dir: THREE.Vector3;
  /** The camera's up vector (0, 1, 0). */
  up: THREE.Vector3;
  /** Vertical field of view, in degrees. */
  fov: number;
  /** Width over height of the view. */
  aspect: number;
  /** Size of the view in CSS pixels, to turn the padding into a share of it. */
  width: number;
  height: number;
}

export interface Fit {
  /** The point to look at. */
  target: THREE.Vector3;
  /** How far back to stand from it, along `dir`. */
  dist: number;
}

/**
 * Where to look, and how far back to stand looking along `dir`, so every box is in view and the scene sits in the middle of the
 * free area. It works from the boxes' corners, not from a sphere round the scene, so a wide, low scene (a house on its plot)
 * fills the view instead of floating in the middle of it.
 */
export function fitView(input: FitInput): Fit {
  const { boxes, dir, fov, aspect } = input;
  const all = new THREE.Box3();
  for (const b of boxes) all.union(b);
  const sphere = all.getBoundingSphere(new THREE.Sphere());
  const radius = Math.max(0.25, sphere.radius);

  const w = Math.max(1, input.width);
  const h = Math.max(1, input.height);
  const room = w > 240 && h > 240; // a thumbnail has no room to spare
  const padX = room ? (2 * FIT_PAD.side) / w : 0;
  const padTop = room ? (2 * FIT_PAD.top) / h : 0;
  const padBottom = room ? (2 * FIT_PAD.bottom) / h : 0;
  const halfX = 1 - padX;
  const halfY = 1 - (padTop + padBottom) / 2;
  const lowY = (padBottom - padTop) / 2; // the middle of the free area on the screen: -1 is the bottom, 1 the top
  const lensV = Math.tan(THREE.MathUtils.degToRad(fov) / 2);
  const lensH = lensV * aspect;
  const tanV = lensV * halfY; // the part of the lens that is free
  const tanH = lensH * halfX;

  const right = new THREE.Vector3().crossVectors(input.up, dir);
  if (right.lengthSq() < 1e-8) right.set(1, 0, 0);
  right.normalize();
  const up = new THREE.Vector3().crossVectors(dir, right);

  const corners: THREE.Vector3[] = [];
  for (const b of boxes) for (let i = 0; i < 8; i++) corners.push(new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z));

  const needed = (t: THREE.Vector3) => {
    const c = new THREE.Vector3();
    let far = 0;
    let nearest = 0;
    for (const corner of corners) {
      c.copy(corner).sub(t);
      const toward = c.dot(dir); // how far this corner is toward the camera
      far = Math.max(far, toward + Math.abs(c.dot(right)) / tanH, toward + Math.abs(c.dot(up)) / tanV);
      nearest = Math.max(nearest, toward);
    }
    // A little air round the scene, and never so close that the near corner is inside the lens.
    return Math.max(far * 1.04, nearest + radius * 0.35);
  };

  // Look at the middle of the scene's outline, then nudge the target until the outline, as the lens sees it, is centred.
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const c of corners) {
    const x = c.dot(right), y = c.dot(up);
    x0 = Math.min(x0, x); x1 = Math.max(x1, x);
    y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const target = sphere.center.clone().addScaledVector(right, (x0 + x1) / 2 - sphere.center.dot(right)).addScaledVector(up, (y0 + y1) / 2 - sphere.center.dot(up));
  let dist = needed(target);
  const rel = new THREE.Vector3();
  for (let pass = 0; pass < 5; pass++) {
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const corner of corners) {
      rel.copy(corner).sub(target);
      const depth = dist - rel.dot(dir); // how far in front of the camera this corner is
      if (depth < 1e-3) continue;
      const nx = rel.dot(right) / (depth * lensH);
      const ny = rel.dot(up) / (depth * lensV);
      a0 = Math.min(a0, nx); a1 = Math.max(a1, nx);
      b0 = Math.min(b0, ny); b1 = Math.max(b1, ny);
    }
    const cx = (a0 + a1) / 2;
    const cy = (b0 + b1) / 2;
    if (!Number.isFinite(cx + cy) || (Math.abs(cx) < 0.01 && Math.abs(cy) < 0.01)) break;
    target.addScaledVector(right, cx * dist * lensH).addScaledVector(up, cy * dist * lensV);
    dist = needed(target);
  }
  // The scene is now centred on the axis of the lens; slide the view so it sits in the middle of the free area instead.
  target.addScaledVector(up, -lowY * dist * lensV);
  return { target, dist };
}
