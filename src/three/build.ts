import * as THREE from 'three';
import type { Ctx, Entity } from '../core/types';
import { getDef } from '../core/registry';
import { rad } from '../core/geom';
import { planBounds, planOf } from '../core/plan';
import type { SceneStore } from '../core/store';
import type { MaterialSet, MatSpec } from './materials';
import { lookOf } from '../core/style';
import { isGradient } from '../core/paint';
import { bakeGradient, solidOf } from './appearance';

export interface BuiltPart {
  name: string;
  mesh: THREE.Mesh;
  /** Where the part moves, in the component's local space, when the exploded view is fully open. */
  dir: THREE.Vector3;
  material: import('../core/types').MaterialKey;
  color?: string;
  /** What the part looks like once the scene's custom colours are applied. */
  spec: MatSpec;
  /** Clicks in 3D go through this part. */
  nopick: boolean;
  edges: THREE.LineSegments | null;
}

export interface BuiltEntity {
  id: string;
  layer: number;
  group: THREE.Group;
  /** Position of the group when the exploded view is closed. */
  base: THREE.Vector3;
  parts: BuiltPart[];
}

/** Build the Three.js objects for one entity. Pure: no renderer or DOM needed, so it runs in Node too. */
export function buildEntity(ctx: Ctx, mats: MaterialSet, opts: { edges: boolean }): BuiltEntity | null {
  const e = ctx.entity;
  const def = getDef(e.type);
  if (!def) return null;
  let built;
  try {
    built = def.build(ctx);
  } catch (err) {
    console.warn(`[buildcanvas] ${e.type} "${e.id}" failed to build:`, err);
    return null;
  }
  const group = new THREE.Group();
  group.name = e.id;
  group.userData = { entityId: e.id, type: e.type };
  const pos = built.position ?? [e.x, e.z, e.y];
  // The component is built relative to the floor of its level; the level lifts it to the right storey.
  group.position.set(pos[0], pos[1] + (ctx.levelZ ?? 0), pos[2]);
  group.rotation.y = built.rotationY ?? -rad(e.rotation);

  const parts: BuiltPart[] = [];
  for (const p of built.parts) {
    const g = p.geometry;
    if (!g.getAttribute('position') || g.getAttribute('position').count === 0) continue;
    if (!g.getAttribute('normal')) g.computeVertexNormals();

    // Custom look: the component-wide style, overridden by this part's own.
    const look = lookOf(e.style, p.name);
    const spec: MatSpec = { key: p.material };
    if (p.color) spec.color = p.color;
    let opacity = (p.opacity ?? 1) * (look.opacity ?? 1);
    let meshGeo = g;
    if (look.fill !== undefined) {
      if (isGradient(look.fill)) {
        meshGeo = bakeGradient(g, look.fill);
        spec.vcol = meshGeo.getAttribute('color')!.itemSize === 4 ? 4 : 3;
      } else {
        const solid = solidOf(look.fill);
        if (solid) {
          spec.color = solid.hex;
          opacity *= solid.alpha;
        }
      }
    }
    if (opacity < 1) spec.opacity = +opacity.toFixed(3);
    if (look.roughness !== undefined) spec.roughness = look.roughness;
    if (look.metalness !== undefined) spec.metalness = look.metalness;

    const mesh = new THREE.Mesh(meshGeo, mats.resolve(spec));
    mesh.name = p.name;
    mesh.userData = { entityId: e.id, part: p.name };
    mesh.castShadow = p.material !== 'glass' && opacity > 0.6;
    mesh.receiveShadow = true;
    let edges: THREE.LineSegments | null = null;
    if (opts.edges && !p.noEdges) {
      edges = new THREE.LineSegments(new THREE.EdgesGeometry(g, 28), mats.edge);
      edges.raycast = () => {};
      edges.userData.isEdge = true;
      mesh.add(edges);
    }
    group.add(mesh);
    const d = p.explode ?? [0, 0, 0];
    parts.push({
      name: p.name, mesh, dir: new THREE.Vector3(d[0], d[1], d[2]), material: p.material,
      ...(p.color ? { color: p.color } : {}), spec, nopick: !!p.nopick, edges,
    });
  }
  if (!parts.length) return null;
  return { id: e.id, layer: def.layer, group, base: group.position.clone(), parts };
}

/** Vertical gap between layers in the exploded view, scaled to the size of the scene. */
export function explodeGap(store: SceneStore): number {
  const b = store.bounds();
  if (!b) return 1;
  const diag = Math.hypot(b.maxX - b.minX, b.maxY - b.minY);
  return Math.min(2.5, Math.max(0.25, diag * 0.12));
}

/** Position parts and layers for an exploded view. k = 0 closes it, k = 1 opens it fully. */
export function layoutExplode(items: BuiltEntity[], k: number, gap: number) {
  for (const it of items) {
    it.group.position.y = it.base.y + (it.layer - 1) * gap * k;
    for (const p of it.parts) p.mesh.position.set(p.dir.x * k, p.dir.y * k, p.dir.z * k);
  }
}

/** Plan bounds of an entity, used to frame it. */
export function entityBounds(store: SceneStore, e: Entity) {
  return planBounds(planOf(store.ctxFor(e)));
}
