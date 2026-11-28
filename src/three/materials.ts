import * as THREE from 'three';
import type { MaterialKey } from '../core/types';
import { MATERIALS } from '../packs/util';

export type Variant = 'normal' | 'hover' | 'selected' | 'xray' | 'xray-selected';

/** Everything that makes one material different from another. Variants (hover, x-ray) are added on top. */
export interface MatSpec {
  key: MaterialKey;
  /** '#rrggbb'. Unset uses the material's own colour. */
  color?: string;
  roughness?: number;
  metalness?: number;
  /** 0..1, multiplies the material's own opacity. */
  opacity?: number;
  /** Per-vertex colours in the geometry: 3 = rgb, 4 = rgba (gradients). */
  vcol?: 0 | 3 | 4;
}

const idOf = (s: MatSpec, v: Variant) =>
  `${s.key}|${s.color ?? ''}|${s.roughness ?? ''}|${s.metalness ?? ''}|${s.opacity ?? ''}|${s.vcol ?? 0}|${v}`;

/** Shared, cached materials. One set serves a whole scene, so parts that look alike share a material. */
export class MaterialSet {
  private cache = new Map<string, THREE.MeshStandardMaterial>();
  readonly edge = new THREE.LineBasicMaterial({ color: '#1f2937', transparent: true, opacity: 0.45 });

  get(key: MaterialKey, color?: string, variant: Variant = 'normal'): THREE.MeshStandardMaterial {
    return this.resolve({ key, ...(color ? { color } : {}) }, variant);
  }

  resolve(spec: MatSpec, variant: Variant = 'normal'): THREE.MeshStandardMaterial {
    const id = idOf(spec, variant);
    let m = this.cache.get(id);
    if (m) return m;
    const d = MATERIALS[spec.key];
    const baseOpacity = (d.opacity ?? 1) * (spec.opacity ?? 1);
    const see = baseOpacity < 0.98 || spec.vcol === 4;
    m = new THREE.MeshStandardMaterial({
      color: spec.vcol ? '#ffffff' : spec.color ?? d.color,
      roughness: spec.roughness ?? d.roughness,
      metalness: spec.metalness ?? d.metalness,
      transparent: see,
      opacity: baseOpacity,
      depthWrite: !see,
      side: see ? THREE.DoubleSide : THREE.FrontSide,
      vertexColors: !!spec.vcol,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    if (d.emissive) {
      m.emissive = new THREE.Color(d.emissive);
      m.emissiveIntensity = d.emissiveIntensity ?? 1;
    }
    if (variant === 'hover') {
      m.emissive = new THREE.Color('#60a5fa');
      m.emissiveIntensity = 0.28;
    } else if (variant === 'selected') {
      m.emissive = new THREE.Color('#2563eb');
      m.emissiveIntensity = 0.5;
    } else if (variant === 'xray') {
      m.transparent = true;
      m.opacity = Math.min(baseOpacity, see ? 0.1 : 0.16);
      m.depthWrite = false;
    } else if (variant === 'xray-selected') {
      m.transparent = true;
      m.opacity = Math.min(baseOpacity, 0.55);
      m.depthWrite = false;
      m.emissive = new THREE.Color('#2563eb');
      m.emissiveIntensity = 0.5;
    }
    this.cache.set(id, m);
    return m;
  }

  /** Re-colour the shared edge lines, e.g. when the theme changes. */
  setEdge(color: string, opacity: number) {
    this.edge.color.set(color);
    this.edge.opacity = opacity;
  }

  dispose() {
    for (const m of this.cache.values()) m.dispose();
    this.cache.clear();
    this.edge.dispose();
  }
}
