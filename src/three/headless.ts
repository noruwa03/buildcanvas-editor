import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js';
import type { SceneDoc } from '../core/types';
import { createStore, type SceneStore } from '../core/store';
import { registerBuiltinPacks } from '../packs';
import { buildEntity, explodeGap, layoutExplode } from './build';
import { MaterialSet } from './materials';

export interface BuildOptions {
  /** 0 = assembled, 1 = fully exploded. */
  explode?: number;
  /** Include entities marked hidden. */
  includeHidden?: boolean;
}

/** Accepts a live store or a plain scene document, validating the latter. */
function toStore(source: SceneStore | SceneDoc): SceneStore {
  if ('toJSON' in source) return source;
  registerBuiltinPacks(); // idempotent. A custom pack registered first must not hide the built-in ones
  const store = createStore();
  const v = store.load(source);
  if (!v.doc) throw new Error(`Invalid BuildCanvas scene: ${v.errors.join(' ')}`);
  return store;
}

/**
 * Build the 3D scene as a plain THREE.Group. This is the "headless renderer": it needs no DOM,
 * no canvas and no WebGL, so a server can turn stored scene JSON into a model.
 */
export function buildSceneObject(source: SceneStore | SceneDoc, opts: BuildOptions = {}): THREE.Group {
  registerBuiltinPacks(); // idempotent. A custom pack registered first must not hide the built-in ones
  const store = toStore(source);
  const mats = new MaterialSet();
  const root = new THREE.Group();
  root.name = 'buildcanvas-scene';
  const built = [];
  for (const e of store.list()) {
    if (e.hidden && !opts.includeHidden) continue;
    const b = buildEntity(store.ctxFor(e), mats, { edges: false });
    if (!b) continue;
    root.add(b.group);
    built.push(b);
  }
  layoutExplode(built, opts.explode ?? 0, explodeGap(store));
  return root;
}

/** Wavefront OBJ text of the scene. */
export function exportOBJ(source: SceneStore | SceneDoc, opts: BuildOptions = {}): string {
  const root = buildSceneObject(source, opts);
  root.updateMatrixWorld(true);
  return new OBJExporter().parse(root);
}

/** Binary glTF (.glb) of the scene. */
export async function exportGLB(source: SceneStore | SceneDoc, opts: BuildOptions = {}): Promise<ArrayBuffer> {
  ensureFileReader();
  const root = buildSceneObject(source, opts);
  root.updateMatrixWorld(true);
  const out = await new GLTFExporter().parseAsync(root, { binary: true, onlyVisible: true });
  return out as ArrayBuffer;
}

function toBase64(buf: ArrayBuffer): string {
  const u = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}

/** GLTFExporter reads blobs through FileReader, which Node does not have. A browser always has it. */
function ensureFileReader() {
  const g = globalThis as unknown as { FileReader?: unknown };
  if (typeof g.FileReader !== 'undefined') return;
  class NodeFileReader {
    result: ArrayBuffer | string | null = null;
    onloadend: (() => void) | null = null;
    private done(r: ArrayBuffer | string) {
      this.result = r;
      queueMicrotask(() => this.onloadend?.());
    }
    readAsArrayBuffer(b: Blob) {
      void b.arrayBuffer().then((buf) => this.done(buf));
    }
    readAsDataURL(b: Blob) {
      void b.arrayBuffer().then((buf) => this.done(`data:${b.type || 'application/octet-stream'};base64,${toBase64(buf)}`));
    }
  }
  g.FileReader = NodeFileReader;
}
