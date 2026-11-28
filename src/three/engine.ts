import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Entity, Vec2 } from '../core/types';
import type { SceneStore } from '../core/store';
import { getDef } from '../core/registry';
import { buildEntity, explodeGap, layoutExplode, type BuiltEntity } from './build';
import { MaterialSet, type Variant } from './materials';
import { exportGLB } from './headless';
import { cellFor, makeGrid } from './grid';
import { clipDeep, fitView } from './framing';

export type ViewPreset = 'iso' | 'top' | 'front' | 'right';

/** Colours the 3D view takes from the editor theme. */
export interface Palette {
  dark: boolean;
  grid: string;
  edge: string;
  /** Colour of the move and rotate handles. */
  accent: string;
  /** The ground the theme uses when a pool or pond needs one to be cut out of. */
  ground: string;
}

interface Rec {
  sig: string;
  built: BuiltEntity;
}

export interface PickHit {
  id: string;
  part: string;
  /** Hit point in plan coordinates (x, y). */
  at: Vec2;
  /** Height of the hit point, in metres above the ground. */
  y: number;
}

/** What the selection handles in the 3D view are for. */
export type GizmoHandle = 'rotate' | 'lift';

/**
 * Renders a SceneStore with Three.js. It rebuilds only the entities that changed, keeps highlight,
 * x-ray and exploded state separate from the scene data, and renders on demand.
 */
export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.02, 4000);
  readonly controls: OrbitControls;
  private mats = new MaterialSet();
  private records = new Map<string, Rec>();
  private root = new THREE.Group();
  private grid = makeGrid();
  private ground: THREE.Mesh;
  /** Solid ground colour, shown only when the scene sets one. */
  private groundFill: THREE.Mesh;
  private hemi: THREE.HemisphereLight;
  private palette: Palette = { dark: false, grid: '#c9ced6', edge: '#1f2937', accent: '#2383e2', ground: '#eef0f3' };
  /** The ring and handles around the selection: turn it, or lift it. */
  private gizmo = new THREE.Group();
  private gRing: THREE.Mesh;
  private gRot: THREE.Mesh;
  private gLift: THREE.Group;
  private gHit: THREE.Mesh[] = [];
  private gMat: THREE.MeshBasicMaterial;
  /** Set by the host: the handles are for editing, so a view-only embed turns them off. */
  gizmoEnabled = false;
  /** Plan direction of the rotate handle on the ring. Follows the item's own rotation. */
  private gizmoDir: Vec2 = [0, -1];
  /** Height of the selection, in metres: the lift pole is this tall plus a little. */
  private liftHeight = 1;
  private sun: THREE.DirectionalLight;
  private pickables: THREE.Mesh[] = [];
  private raycaster = new THREE.Raycaster();
  private ro: ResizeObserver;
  private frame = 0;
  private disposed = false;
  private pmrem: THREE.PMREMGenerator;
  private envTex: THREE.Texture;
  private groundKey = '';
  /** Side of the ground plane, and the ground cut-outs (pool and pond outlines) that the tint plane must leave open. */
  private groundSide = 160;
  private holes: Vec2[][] = [];
  private holeKey = '';
  /** The first time the view has a real size it frames the scene; after that the camera is the user's. */
  private framed = false;
  /** An empty scene has nothing to frame, so the first thing that appears frames the camera. */
  private hadContent = false;

  constructor(
    private store: SceneStore,
    readonly el: HTMLElement,
  ) {
    // The canvas is transparent: the page behind it (a CSS gradient) is the sky, so the theme and the
    // scene's background setting never need a re-render of the scene itself.
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;outline:none';
    el.appendChild(this.renderer.domElement);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTex = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTex;
    this.scene.environmentIntensity = 0.7;
    this.hemi = new THREE.HemisphereLight('#ffffff', '#9aa3b2', 0.55);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#ffffff', 1.5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.scene.add(this.sun, this.sun.target);
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.16 }));
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.y = -0.002;
    this.ground.receiveShadow = true;
    this.groundFill = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color: '#eef0f3', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.groundFill.rotation.x = -Math.PI / 2;
    this.groundFill.position.y = -0.004;
    this.groundFill.renderOrder = -2;
    this.groundFill.raycast = () => {};
    this.groundFill.visible = false;
    this.scene.add(this.groundFill, this.grid, this.ground, this.root);

    // Handles drawn on top of everything, sized to the selection (ring) and to the screen (grips).
    this.gMat = new THREE.MeshBasicMaterial({ color: this.palette.accent, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false });
    const ringGeo = new THREE.RingGeometry(0.985, 1, 128);
    ringGeo.rotateX(-Math.PI / 2);
    this.gRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: this.palette.accent, transparent: true, opacity: 0.7, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
    this.gRot = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), this.gMat);
    // The lift arrow stands on a pole above the selection, clear of the body so that pressing the item itself still moves it.
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.6, 24), this.gMat);
    cone.name = 'cone';
    cone.position.y = 4.5;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1, 8), this.gMat);
    stem.name = 'stem';
    this.gLift = new THREE.Group();
    this.gLift.add(stem, cone);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitRot = new THREE.Mesh(new THREE.SphereGeometry(1.7, 10, 8), hitMat);
    hitRot.userData.handle = 'rotate';
    this.gRot.add(hitRot);
    const hitLift = new THREE.Mesh(new THREE.SphereGeometry(1.9, 10, 8), hitMat);
    hitLift.position.y = 4.5;
    hitLift.userData.handle = 'lift';
    this.gLift.add(hitLift);
    this.gHit = [hitRot, hitLift];
    for (const o of [this.gRing, this.gRot, cone, stem]) {
      o.renderOrder = 999;
      o.raycast = () => {};
    }
    this.gizmo.add(this.gRing, this.gRot, this.gLift);
    this.gizmo.visible = false;
    this.scene.add(this.gizmo);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = false;
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    this.controls.addEventListener('change', () => {
      this.grid.material.uniforms.uCell!.value = cellFor(this.camera.position.distanceTo(this.controls.target));
      this.scaleGizmo();
      this.requestRender();
    });
    this.camera.position.set(8, 6, 8);

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(el);
    this.resize();
    this.sync();
  }

  /** Rebuild whatever changed since the last call, then refresh highlight and explode state. */
  sync() {
    const list = this.store.list();
    const kids = new Map<string, Entity[]>();
    for (const e of list) if (e.parentId) (kids.get(e.parentId) ?? kids.set(e.parentId, []).get(e.parentId)!).push(e);
    const seen = new Set<string>();
    for (const e of list) {
      seen.add(e.id);
      const sig = this.signature(e, kids);
      const rec = this.records.get(e.id);
      if (rec && rec.sig === sig) continue;
      if (rec) this.dropRec(rec);
      const built = buildEntity(this.store.ctxFor(e), this.mats, { edges: true });
      if (!built) {
        this.records.delete(e.id);
        continue;
      }
      this.root.add(built.group);
      this.records.set(e.id, { sig, built });
    }
    for (const [id, rec] of this.records) {
      if (!seen.has(id)) {
        this.dropRec(rec);
        this.records.delete(id);
      }
    }
    this.syncHoles(list);
    const has = this.records.size > 0;
    if (has && !this.hadContent && this.framed) this.fit();
    this.hadContent = has;
    this.applyView();
  }

  /** Cut the ground tint open where a pool or pond sits, so the water and the basin show through. */
  private syncHoles(list: Entity[]) {
    const holes: Vec2[][] = [];
    for (const e of list) {
      if (e.hidden) continue;
      const def = getDef(e.type);
      if (!def?.hole || this.store.levelZOf(e) !== 0) continue;
      const pts = def.hole(this.store.ctxFor(e));
      if (pts && pts.length >= 3) holes.push(pts.map(([x, y]): Vec2 => [x, y]));
    }
    const key = JSON.stringify(holes);
    if (key === this.holeKey) return;
    this.holeKey = key;
    this.holes = holes;
    this.groundFill.geometry.dispose();
    this.groundFill.geometry = this.groundGeo(this.groundSide);
  }

  /** The ground tint: a plain square, or a square with holes. The plane is turned flat, so plan y is -y in the shape. */
  private groundGeo(side: number): THREE.BufferGeometry {
    if (!this.holes.length) return new THREE.PlaneGeometry(side, side);
    const h = side / 2;
    const shape = new THREE.Shape([new THREE.Vector2(-h, -h), new THREE.Vector2(h, -h), new THREE.Vector2(h, h), new THREE.Vector2(-h, h)]);
    for (const pts of this.holes) shape.holes.push(new THREE.Path(pts.map(([x, y]) => new THREE.Vector2(x, -y))));
    return new THREE.ShapeGeometry(shape);
  }

  private signature(e: Entity, kids: Map<string, Entity[]>): string {
    const own = [e.type, e.x, e.y, e.z, e.rotation, e.params, e.points, e.parentId, e.style, this.store.state.settings.wellScale, this.store.levelZOf(e)];
    const host = e.parentId ? this.store.get(e.parentId) : undefined;
    const hostSig = host ? [host.points, host.params, host.z] : null;
    const kidSig = (kids.get(e.id) ?? []).map((k) => [k.id, k.type, k.params]);
    return JSON.stringify([own, hostSig, kidSig]);
  }

  private dropRec(rec: Rec) {
    this.root.remove(rec.built.group);
    for (const p of rec.built.parts) {
      p.mesh.geometry.dispose();
      p.edges?.geometry.dispose();
    }
  }

  /** Apply selection, hover, x-ray, isolate, edges, explode and hidden parts. Cheap enough to call on every change. */
  applyView() {
    const st = this.store.state;
    const v = st.view;
    const sel = new Set(st.selection);
    let only: Set<string> | null = null;
    if (v.isolate && sel.size) {
      only = new Set();
      for (const id of sel) {
        only.add(id);
        const e = this.store.get(id);
        if (e?.parentId) only.add(e.parentId);
        for (const c of this.store.childrenOf(id)) only.add(c.id);
      }
    }
    const items: BuiltEntity[] = [];
    this.pickables = [];
    for (const [id, rec] of this.records) {
      const e = this.store.get(id);
      const zoneOk = v.zone === 'all' || (getDef(e?.type ?? '')?.zone ?? 'surface') === v.zone;
      const shown = !!e && !e.hidden && zoneOk && this.store.shownIn3D(e) && (!only || only.has(id));
      rec.built.group.visible = shown;
      if (!shown) continue;
      items.push(rec.built);
      const selected = sel.has(id);
      const hovered = st.hover === id;
      for (const p of rec.built.parts) {
        const hiddenPart = st.hiddenParts.includes(`${id}|${p.name}`);
        p.mesh.visible = !hiddenPart;
        if (hiddenPart) continue;
        const partHover = !!st.hoverPart && st.hoverPart.id === id && st.hoverPart.part === p.name;
        let variant: Variant = 'normal';
        if (selected) variant = v.xray ? 'xray-selected' : 'selected';
        else if (hovered || partHover) variant = v.xray ? 'xray-selected' : 'hover';
        else if (v.xray) variant = 'xray';
        p.mesh.material = this.mats.resolve(p.spec, variant);
        if (p.edges) p.edges.visible = v.edges;
        if (!p.nopick) this.pickables.push(p.mesh);
      }
    }
    layoutExplode(items, v.explode, explodeGap(this.store));
    this.updateGizmo();
    this.grid.visible = v.grid;
    this.syncGround();
    this.requestRender();
  }

  /**
   * The ground tint. It is off unless the scene sets a ground colour, with one exception: a pool or pond is a hole in
   * the ground, and with a see-through ground it would read as a glass tank standing on the grid. So when a scene has
   * such a hole and no ground colour, the theme's own ground is used, nearly opaque.
   */
  private syncGround() {
    const gc = this.store.state.settings.ground;
    const holes = this.holes.length > 0;
    this.groundFill.visible = !!gc || holes;
    const m = this.groundFill.material as THREE.MeshBasicMaterial;
    m.color.set((gc || this.palette.ground).slice(0, 7));
    m.opacity = holes ? 0.97 : 0.85;
    // Writing depth lets the ground hide the outlines of anything below it, such as the walls of a pool.
    m.depthWrite = holes;
  }

  /** Take the grid, edge and light colours from the editor theme. */
  setPalette(p: Palette) {
    this.palette = p;
    this.syncGround();
    this.gMat.color.set(p.accent);
    (this.gRing.material as THREE.MeshBasicMaterial).color.set(p.accent);
    this.grid.material.uniforms.uColor!.value.set(p.grid);
    this.grid.material.uniforms.uStrength!.value = p.dark ? 0.8 : 1;
    this.mats.setEdge(p.edge, p.dark ? 0.55 : 0.45);
    this.scene.environmentIntensity = p.dark ? 0.35 : 0.7;
    this.hemi.intensity = p.dark ? 0.35 : 0.55;
    (this.ground.material as THREE.ShadowMaterial).opacity = p.dark ? 0.4 : 0.16;
    this.requestRender();
  }

  requestRender() {
    if (this.frame || this.disposed) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      if (this.disposed) return;
      this.renderer.render(this.scene, this.camera);
    });
  }

  private resize() {
    const w = Math.max(1, this.el.clientWidth);
    const h = Math.max(1, this.el.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (!this.framed && w > 40 && h > 40) {
      this.framed = true;
      this.fit();
    }
    this.requestRender();
  }

  /** World-space bounds of the visible scene, or of the given entities. */
  bounds(ids?: string[]): THREE.Box3 {
    const box = new THREE.Box3();
    for (const [id, rec] of this.records) {
      if (!rec.built.group.visible || (ids && !ids.includes(id))) continue;
      rec.built.group.updateMatrixWorld(true);
      for (const p of rec.built.parts) if (p.mesh.visible) box.expandByObject(p.mesh, true);
    }
    return box;
  }

  /** The boxes "frame the scene" looks at: one for each visible object. The Subsurface view frames everything; the others skip the depths. */
  private frameBoxes(): THREE.Box3[] {
    const boxes: THREE.Box3[] = [];
    for (const rec of this.records.values()) {
      if (!rec.built.group.visible) continue;
      const one = new THREE.Box3();
      for (const p of rec.built.parts) if (p.mesh.visible) one.expandByObject(p.mesh, true);
      if (!one.isEmpty()) boxes.push(one);
    }
    return this.store.state.view.zone === 'subsurface' ? boxes : clipDeep(boxes);
  }

  /** Frame the scene (or some entities) from a given direction. */
  fit(ids?: string[], dir?: THREE.Vector3) {
    this.root.updateMatrixWorld(true);
    const boxes = ids?.length ? [this.bounds(ids)] : this.frameBoxes();
    const box = new THREE.Box3();
    for (const b of boxes) box.union(b);
    if (box.isEmpty()) {
      this.controls.target.set(0, 0, 0);
      this.camera.position.set(6, 5, 6);
      this.updateEnv(4);
      this.controls.update();
      this.requestRender();
      return;
    }
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const r = Math.max(0.25, sphere.radius);
    const d = dir ?? this.camera.position.clone().sub(this.controls.target);
    if (d.lengthSq() < 1e-6) d.set(1, 0.75, 1);
    d.normalize();
    const { target, dist } = fitView({
      boxes,
      dir: d,
      up: this.camera.up,
      fov: this.camera.fov,
      aspect: this.camera.aspect,
      width: this.el.clientWidth,
      height: this.el.clientHeight,
    });
    this.controls.target.copy(target);
    this.camera.position.copy(target).addScaledVector(d, dist);
    this.camera.near = Math.max(0.005, dist / 800);
    this.camera.far = dist * 60;
    this.camera.updateProjectionMatrix();
    this.updateEnv(r * 2, sphere.center, r);
    this.controls.update();
    this.requestRender();
  }

  preset(name: ViewPreset) {
    const dirs: Record<ViewPreset, THREE.Vector3> = {
      iso: new THREE.Vector3(1, 0.75, 1),
      top: new THREE.Vector3(0, 1, 0.0001),
      front: new THREE.Vector3(0, 0.12, 1),
      right: new THREE.Vector3(1, 0.12, 0),
    };
    this.fit(undefined, dirs[name].clone());
  }

  /** Size the grid and the shadow volume to the scene. */
  private updateEnv(extent: number, center = new THREE.Vector3(), radius = 2) {
    const size = Math.max(40, extent * 8);
    const key = `${Math.round(size)}`;
    if (key !== this.groundKey) {
      this.groundKey = key;
      this.groundSide = size * 4;
      for (const m of [this.grid, this.ground]) {
        m.geometry.dispose();
        m.geometry = new THREE.PlaneGeometry(size * 4, size * 4);
      }
      this.groundFill.geometry.dispose();
      this.groundFill.geometry = this.groundGeo(size * 4);
    }
    const u = this.grid.material.uniforms;
    u.uFade!.value = Math.max(30, extent * 2.2);
    u.uCenter!.value.copy(center);
    u.uCell!.value = cellFor(this.camera.position.distanceTo(this.controls.target));
    const s = radius * 1.7;
    const cam = this.sun.shadow.camera;
    cam.left = -s;
    cam.right = s;
    cam.top = s;
    cam.bottom = -s;
    cam.near = 0.1;
    cam.far = radius * 8;
    cam.updateProjectionMatrix();
    this.sun.position.copy(center).add(new THREE.Vector3(0.6, 1, 0.45).normalize().multiplyScalar(radius * 4));
    this.sun.target.position.copy(center);
    this.sun.shadow.normalBias = radius * 0.004;
    this.sun.shadow.bias = -0.0004;
  }

  private ndc(clientX: number, clientY: number) {
    const r = this.renderer.domElement.getBoundingClientRect();
    return new THREE.Vector2(((clientX - r.left) / Math.max(1, r.width)) * 2 - 1, -((clientY - r.top) / Math.max(1, r.height)) * 2 + 1);
  }

  /** The entity and part under a screen position, or null. */
  pick(clientX: number, clientY: number): PickHit | null {
    this.raycaster.setFromCamera(this.ndc(clientX, clientY), this.camera);
    const hits = this.raycaster.intersectObjects(this.pickables, false);
    // Skip glass when something solid is right behind it.
    const hit = hits.find((h) => (h.object as THREE.Mesh).userData.part !== 'Glass') ?? hits[0];
    if (!hit) return null;
    const u = hit.object.userData as { entityId: string; part: string };
    return { id: u.entityId, part: u.part, at: [hit.point.x, hit.point.z], y: hit.point.y };
  }

  /** Where a screen position meets the horizontal plane at a height (the ground by default), in plan coordinates. */
  groundAt(clientX: number, clientY: number, height = 0): Vec2 | null {
    this.raycaster.setFromCamera(this.ndc(clientX, clientY), this.camera);
    const out = new THREE.Vector3();
    const hit = this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -height), out);
    return hit ? [out.x, out.z] : null;
  }

  /**
   * How far a pointer movement of (dx, dy) pixels lifts something standing at a plan point, in metres.
   * It follows the way "up" appears on screen, so it behaves from any angle, even looking straight down.
   */
  heightDelta(dx: number, dy: number, at: Vec2, y = 0): number {
    this.camera.updateMatrixWorld(true);
    const a = this.toClient(new THREE.Vector3(at[0], y, at[1]));
    const b = this.toClient(new THREE.Vector3(at[0], y + 1, at[1]));
    if (a && b) {
      const ax = b[0] - a[0];
      const ay = b[1] - a[1];
      const l2 = ax * ax + ay * ay;
      if (l2 > 16) return (dx * ax + dy * ay) / l2;
    }
    // Looking straight down, "up" has no direction on screen: use the vertical drag scaled to the distance.
    const d = this.camera.position.distanceTo(new THREE.Vector3(at[0], y, at[1]));
    const h = this.renderer.domElement.clientHeight || 1;
    return (-dy * (2 * d * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2))) / h;
  }

  /** A grid step that suits how far the camera is from what it looks at, for moving things in 3D. */
  snapStep(): number {
    const d = this.camera.position.distanceTo(this.controls.target);
    const steps = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5];
    return steps.find((x) => x >= d * 0.012) ?? 5;
  }

  /** Move the camera towards (k > 1) or away from (k < 1) what it looks at. */
  zoomBy(k: number) {
    const off = this.camera.position.clone().sub(this.controls.target);
    const d = THREE.MathUtils.clamp(off.length() / k, Math.max(0.05, this.controls.minDistance), Math.min(8000, this.controls.maxDistance));
    off.setLength(d);
    this.camera.position.copy(this.controls.target).add(off);
    this.controls.update();
    this.requestRender();
  }

  /** Page coordinates of a point in the 3D scene, or null when it is behind the camera. */
  toClient(v: THREE.Vector3): Vec2 | null {
    const p = v.clone().project(this.camera);
    if (p.z > 1) return null;
    const r = this.renderer.domElement.getBoundingClientRect();
    return [r.left + (p.x * 0.5 + 0.5) * r.width, r.top + (-p.y * 0.5 + 0.5) * r.height];
  }

  /** Where a component is on screen (page coordinates of the middle of its bounds). */
  screenOf(id: string): Vec2 | null {
    this.camera.updateMatrixWorld(true);
    const b = this.bounds([id]);
    return b.isEmpty() ? null : this.toClient(b.getCenter(new THREE.Vector3()));
  }

  /** Where a selection handle is on screen, or null when no handle is showing. */
  gizmoScreen(handle: GizmoHandle): Vec2 | null {
    const hit = this.gHit.find((h) => h.userData.handle === handle);
    if (!hit || !this.gizmo.visible) return null;
    this.gizmo.updateMatrixWorld(true);
    this.camera.updateMatrixWorld(true);
    return this.toClient(hit.getWorldPosition(new THREE.Vector3()));
  }

  /** The selection handle under a screen position, if any. */
  gizmoAt(clientX: number, clientY: number): GizmoHandle | null {
    if (!this.gizmo.visible) return null;
    this.raycaster.setFromCamera(this.ndc(clientX, clientY), this.camera);
    this.gizmo.updateMatrixWorld(true);
    const hits = this.raycaster.intersectObjects(this.gHit.filter((h) => h.parent?.visible), false);
    return (hits[0]?.object.userData.handle as GizmoHandle | undefined) ?? null;
  }

  /** Show or hide the ring and handles to match the selection. Called whenever the view is refreshed. */
  private updateGizmo() {
    const st = this.store.state;
    const ids = st.selection.filter((id) => this.records.get(id)?.built.group.visible);
    const types = ids.map((id) => getDef(this.store.get(id)?.type ?? '')?.kind);
    const movable = ids.filter((id, i) => types[i] !== 'hosted' && !this.store.get(id)?.locked);
    if (!this.gizmoEnabled || !movable.length) {
      this.gizmo.visible = false;
      return;
    }
    const box = this.bounds(movable);
    if (box.isEmpty()) {
      this.gizmo.visible = false;
      return;
    }
    const c = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const radius = Math.max(0.4, Math.hypot(size.x, size.z) / 2 + 0.12 * Math.max(0.5, Math.min(2, size.x)));
    this.gizmo.position.set(c.x, box.min.y + 0.01, c.z);
    this.gRing.scale.set(radius, 1, radius);
    const lone = movable.length === 1 ? this.store.get(movable[0]!) : null;
    const dir: Vec2 = lone && getDef(lone.type)?.kind === 'point' ? [Math.sin((lone.rotation * Math.PI) / 180), -Math.cos((lone.rotation * Math.PI) / 180)] : [0, -1];
    this.gizmoDir = dir;
    this.gRot.position.set(dir[0] * radius, 0, dir[1] * radius);
    // The lift arrow stands on the ring opposite the rotate grip, so neither covers the item itself.
    this.gLift.position.set(-dir[0] * radius, 0, -dir[1] * radius);
    this.liftHeight = size.y + 0.05;
    this.gizmo.visible = true;
    this.scaleGizmo();
  }

  /** Keep the grips the same size on screen, wherever the camera is. */
  private scaleGizmo() {
    if (!this.gizmo.visible) return;
    const d = this.camera.position.distanceTo(this.gizmo.position);
    const s = Math.max(0.0005, d * 0.0105);
    this.gRot.scale.setScalar(s);
    this.gLift.scale.setScalar(s);
    const stem = this.gLift.getObjectByName('stem');
    const cone = this.gLift.getObjectByName('cone');
    if (stem && cone) {
      // A pole from the ring up past the top of the selection, with the arrow on its end. Sizes are in grip units.
      const L = this.liftHeight / s + 3.2;
      stem.scale.set(1, L, 1);
      stem.position.y = L / 2;
      cone.position.y = L + 1.3;
      this.gHit[1]!.position.y = L + 1.3;
    }
  }

  /** Part names that currently exist for an entity. */
  partsOf(id: string): string[] {
    return this.records.get(id)?.built.parts.map((p) => p.name) ?? [];
  }

  async exportGLB(): Promise<ArrayBuffer> {
    return exportGLB(this.store, { explode: this.store.state.view.explode });
  }

  /** Is anything in the scene built from this type? Used by tests. */
  stats() {
    let meshes = 0;
    for (const r of this.records.values()) meshes += r.built.parts.length;
    return { entities: this.records.size, meshes, types: [...new Set([...this.records.keys()].map((id) => getDef(this.store.get(id)?.type ?? '')?.type ?? '?'))] };
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.ro.disconnect();
    this.controls.dispose();
    for (const rec of this.records.values()) this.dropRec(rec);
    this.records.clear();
    this.gizmo.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.dispose();
    });
    this.gMat.dispose();
    (this.gRing.material as THREE.Material).dispose();
    this.grid.geometry.dispose();
    this.grid.material.dispose();
    this.ground.geometry.dispose();
    this.groundFill.geometry.dispose();
    (this.groundFill.material as THREE.Material).dispose();
    this.envTex.dispose();
    this.pmrem.dispose();
    this.mats.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
