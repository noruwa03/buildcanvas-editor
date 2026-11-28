/** Small shared pieces for the oil and gas equipment: paint colours, parameter helpers and a gate valve. */
import * as THREE from 'three';
import type { ParamDef } from '../core/types';
import { boxC, cyl, cylX, cylZ } from './props';

export type G = THREE.BufferGeometry;

export const PAINT = {
  orange: '#e2711d',
  red: '#c0392b',
  blue: '#3d5a80',
  grey: '#9aa5b1',
  light: '#dfe4e8',
  white: '#eef1f3',
  yellow: '#f2b705',
  green: '#2f9e44',
  dark: '#4a525c',
  open: '#2f9e44',
  closed: '#d9480f',
};

export const size = (key: string, label: string, min: number, max: number, step = 0.1, unit = 'm', extra: Partial<ParamDef> = {}): ParamDef => ({ key, label, min, max, step, unit, ...extra });

/** Scale and lift a list of fresh geometries in place. */
export function lift(list: G[], k = 1, y0 = 0): G[] {
  for (const g of list) {
    if (k !== 1) g.scale(k, k, k);
    if (y0) g.translate(0, y0, 0);
  }
  return list;
}

/**
 * A gate valve: a body with flanges, a bonnet, a stem and a handwheel. `run` is the way the pipe runs through it; the stem
 * is across that: along z for a vertical run (like a master valve), upward for a horizontal run. The handwheel is a
 * separate list so that open and closed valves can be coloured apart.
 */
export function gateValve(x: number, y: number, z: number, run: 'x' | 'y' | 'z', o: { len?: number; w?: number; sign?: 1 | -1; wheel?: number } = {}): { body: G[]; wheel: G[] } {
  const len = o.len ?? 0.4;
  const w = o.w ?? 0.3;
  const wr = o.wheel ?? 0.15;
  const sg = o.sign ?? 1;
  const bonnet = 0.22;
  const stem = 0.2;
  const body: G[] = [];
  const wheel: G[] = [];
  if (run === 'y') {
    body.push(boxC(x, y, z, w, len, w), cyl(x, y - len / 2 - 0.04, z, w * 0.62, 0.05, 16), cyl(x, y + len / 2 - 0.01, z, w * 0.62, 0.05, 16));
    body.push(cylZ(x, y, z + sg * (w / 2 + bonnet / 2), w * 0.34, bonnet, 14), cylZ(x, y, z + sg * (w / 2 + bonnet + stem / 2), 0.016, stem, 8));
    const wz = z + sg * (w / 2 + bonnet + stem);
    wheel.push(cylZ(x, y, wz, wr, 0.03, 20), cylZ(x, y, wz, 0.035, 0.09, 10));
  } else {
    const ax = run === 'x';
    body.push(ax ? boxC(x, y, z, len, w, w) : boxC(x, y, z, w, w, len));
    for (const s of [-1, 1]) body.push(ax ? cylX(x + (s * (len + 0.05)) / 2, y, z, w * 0.62, 0.05, 16) : cylZ(x, y, z + (s * (len + 0.05)) / 2, w * 0.62, 0.05, 16));
    body.push(cyl(x, y + w / 2, z, w * 0.34, bonnet, 14), cyl(x, y + w / 2 + bonnet, z, 0.016, stem, 8));
    const wy = y + w / 2 + bonnet + stem;
    wheel.push(cyl(x, wy, z, wr, 0.03, 20), cyl(x, wy - 0.03, z, 0.035, 0.09, 10));
  }
  return { body, wheel };
}

/** Handrail round a rectangle in plan at height y, with posts. `open` skips one side ('n', 's', 'e' or 'w'). */
export function handrail(x0: number, z0: number, x1: number, z1: number, y: number, o: { h?: number; open?: 'n' | 's' | 'e' | 'w'; post?: number; r?: number } = {}): G[] {
  const h = o.h ?? 1.0;
  const r = o.r ?? 0.025;
  const out: G[] = [];
  const edges: { a: [number, number]; b: [number, number]; side: string }[] = [
    { a: [x0, z0], b: [x1, z0], side: 'n' },
    { a: [x1, z0], b: [x1, z1], side: 'e' },
    { a: [x1, z1], b: [x0, z1], side: 's' },
    { a: [x0, z1], b: [x0, z0], side: 'w' },
  ];
  for (const ed of edges) {
    if (ed.side === o.open) continue;
    const L = Math.hypot(ed.b[0] - ed.a[0], ed.b[1] - ed.a[1]);
    const n = Math.max(1, Math.round(L / (o.post ?? 2)));
    for (let i = 0; i <= n; i++) {
      const px = ed.a[0] + ((ed.b[0] - ed.a[0]) * i) / n;
      const pz = ed.a[1] + ((ed.b[1] - ed.a[1]) * i) / n;
      out.push(cyl(px, y, pz, r, h, 6));
    }
    for (const hh of [h, h * 0.5]) {
      const g = new THREE.CylinderGeometry(r * 0.8, r * 0.8, L, 6);
      g.rotateZ(ed.a[1] === ed.b[1] ? Math.PI / 2 : 0);
      if (ed.a[0] === ed.b[0]) g.rotateX(Math.PI / 2);
      g.translate((ed.a[0] + ed.b[0]) / 2, y + hh, (ed.a[1] + ed.b[1]) / 2);
      out.push(g);
    }
  }
  return out;
}
