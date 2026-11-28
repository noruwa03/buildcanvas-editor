import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { isColor, normalizeColor, parseColor } from '../src/core/color';
import { MAX_STOPS, isGradient, normalizePaint, paintCss, sampleGradient } from '../src/core/paint';
import { lookOf, normalizeStyle } from '../src/core/style';
import { createStore } from '../src/core/store';
import { validateDoc } from '../src/core/validate';
import { registerBuiltinPacks } from '../src/packs';
import { bakeGradient } from '../src/three/appearance';
import { exportGLB } from '../src/three/headless';

beforeAll(() => registerBuiltinPacks());

describe('colour parsing: any colour is accepted', () => {
  it('reads hex in 3, 4, 6 and 8 digits', () => {
    expect(parseColor('#f00')).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(parseColor('#ff0000')).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(parseColor('#FF000080')!.a).toBeCloseTo(128 / 255, 5);
    expect(parseColor('#f008')!.a).toBeCloseTo(136 / 255, 5);
  });

  it('reads rgb(), rgba() and hsl(), with commas or spaces', () => {
    expect(parseColor('rgb(10, 20, 30)')).toEqual({ r: 10, g: 20, b: 30, a: 1 });
    expect(parseColor('rgb(10 20 30 / 0.5)')).toEqual({ r: 10, g: 20, b: 30, a: 0.5 });
    expect(parseColor('rgba(100%, 0%, 0%, 1)')).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    const green = parseColor('hsl(120, 100%, 50%)')!;
    expect([Math.round(green.r), Math.round(green.g), Math.round(green.b)]).toEqual([0, 255, 0]);
  });

  it('reads common colour names, ignoring case, and transparent', () => {
    expect(normalizeColor('Teal')).toBe('#008080');
    expect(parseColor('transparent')!.a).toBe(0);
  });

  it('refuses things that are not colours', () => {
    for (const bad of ['', '   ', '#12', '#gggggg', 'rgb(1,2)', 'rgb(a, b, c)', 'notacolour', 'url(x)']) {
      expect(parseColor(bad), bad).toBeNull();
      expect(isColor(bad), bad).toBe(false);
    }
    expect(isColor(12)).toBe(false);
    expect(isColor(undefined)).toBe(false);
  });

  it('stores everything as lowercase hex, with alpha only when it is not opaque', () => {
    expect(normalizeColor('RED')).toBe('#ff0000');
    expect(normalizeColor('rgb(255, 0, 0)')).toBe('#ff0000');
    expect(normalizeColor('rgba(255, 0, 0, 0.5)')).toBe('#ff000080');
    expect(normalizeColor('nonsense', '#123456')).toBe('#123456');
  });
});

describe('paint: a solid colour or a gradient', () => {
  it('cleans a solid colour and drops a bad one', () => {
    expect(normalizePaint('ORANGE')).toBe('#ffa500');
    expect(normalizePaint('nope')).toBeUndefined();
    expect(normalizePaint(42)).toBeUndefined();
    expect(normalizePaint(null)).toBeUndefined();
  });

  it('sorts stops, clamps their position and drops stops with a bad colour', () => {
    const g = normalizePaint({
      type: 'linear',
      angle: 90,
      stops: [{ at: 1.7, color: 'blue' }, { at: -2, color: 'red' }, { at: 0.5, color: 'not a colour' }, { at: 'x', color: 'green' }],
    });
    expect(g).toEqual({ type: 'linear', angle: 90, stops: [{ at: 0, color: '#ff0000' }, { at: 1, color: '#0000ff' }] });
  });

  it('needs two usable stops', () => {
    expect(normalizePaint({ type: 'linear', angle: 0, stops: [{ at: 0, color: 'red' }] })).toBeUndefined();
    expect(normalizePaint({ type: 'radial', stops: [] })).toBeUndefined();
    expect(normalizePaint({ type: 'conic', stops: [{ at: 0, color: 'red' }, { at: 1, color: 'blue' }] })).toBeUndefined();
    expect(normalizePaint({ type: 'linear' })).toBeUndefined();
  });

  it('keeps at most eight stops', () => {
    const stops = Array.from({ length: 12 }, (_, i) => ({ at: i / 11, color: '#808080' }));
    const g = normalizePaint({ type: 'radial', stops });
    expect(isGradient(g) && g.stops.length).toBe(MAX_STOPS);
    expect(MAX_STOPS).toBe(8);
  });

  it('turns any angle into 0 to 360, and defaults to top to bottom', () => {
    const stops = [{ at: 0, color: 'red' }, { at: 1, color: 'blue' }];
    expect(normalizePaint({ type: 'linear', angle: -90, stops })).toMatchObject({ angle: 270 });
    expect(normalizePaint({ type: 'linear', angle: 450, stops })).toMatchObject({ angle: 90 });
    expect(normalizePaint({ type: 'linear', stops })).toMatchObject({ angle: 180 });
    expect(normalizePaint({ type: 'radial', stops })).toEqual({ type: 'radial', stops: [{ at: 0, color: '#ff0000' }, { at: 1, color: '#0000ff' }] });
  });

  it('samples a gradient between stops', () => {
    const g = normalizePaint({ type: 'linear', angle: 90, stops: [{ at: 0, color: '#000000' }, { at: 1, color: '#ffffff' }] });
    if (!isGradient(g)) throw new Error('not a gradient');
    expect(sampleGradient(g, 0).r).toBe(0);
    expect(sampleGradient(g, 1).r).toBe(255);
    expect(sampleGradient(g, 0.5).r).toBeGreaterThan(120);
    expect(sampleGradient(g, 0.5).r).toBeLessThan(135);
    expect(paintCss(g)).toMatch(/^linear-gradient\(90deg, rgb/);
  });
});

describe('style: colour and finish for a component or one of its parts', () => {
  it('clamps opacity, roughness and metalness to 0..1 and drops what is not a number', () => {
    expect(normalizeStyle({ opacity: 1.5, roughness: -3, metalness: 0.456789 })).toEqual({ opacity: 1, roughness: 0, metalness: 0.4568 });
    expect(normalizeStyle({ opacity: Number.NaN, roughness: 'x' })).toBeUndefined();
  });

  it('cleans parts and drops empty ones', () => {
    const s = normalizeStyle({ fill: 'red', parts: { Frame: { fill: 'blue', metalness: 1 }, Glass: { fill: 'nope' }, Junk: 7 } });
    expect(s).toEqual({ fill: '#ff0000', parts: { Frame: { fill: '#0000ff', metalness: 1 } } });
  });

  it('returns nothing when nothing is usable', () => {
    expect(normalizeStyle({})).toBeUndefined();
    expect(normalizeStyle('red')).toBeUndefined();
    expect(normalizeStyle(null)).toBeUndefined();
    expect(normalizeStyle({ parts: [] })).toBeUndefined();
  });

  it('lets a part override the component-wide look', () => {
    const style = normalizeStyle({ fill: 'red', roughness: 0.2, parts: { Frame: { fill: 'blue' } } });
    expect(lookOf(style, 'Frame')).toEqual({ fill: '#0000ff', roughness: 0.2 });
    expect(lookOf(style, 'Other')).toEqual({ fill: '#ff0000', roughness: 0.2 });
    expect(lookOf(undefined, 'Frame')).toEqual({});
  });
});

describe('the scene document keeps and repairs appearance', () => {
  const doc = (extra: Record<string, unknown>) => ({ schema: 'buildcanvas.scene', version: 1, unit: 'm', entities: [], ...extra });

  it('keeps a cleaned style on a component and says when it had nothing usable', () => {
    const good = validateDoc(doc({ entities: [{ id: 'w', type: 'arch.wall', points: [[0, 0], [3, 0]], style: { fill: 'RED', opacity: 2 } }] }));
    expect(good.doc!.entities[0]!.style).toEqual({ fill: '#ff0000', opacity: 1 });
    expect(good.warnings).toEqual([]);

    const bad = validateDoc(doc({ entities: [{ id: 'w', type: 'arch.wall', points: [[0, 0], [3, 0]], style: { fill: 'nope' } }] }));
    expect(bad.doc!.entities[0]!.style).toBeUndefined();
    expect(bad.warnings.join(' ')).toMatch(/nothing usable/);
  });

  it('keeps scene settings: gradient background, solid ground, well scale 1 to 200', () => {
    const v = validateDoc(doc({
      settings: { background: { type: 'linear', angle: 180, stops: [{ at: 0, color: '#fff' }, { at: 1, color: '#000' }] }, ground: 'GREEN', wellScale: 500 },
    }));
    expect(v.doc!.settings).toEqual({
      background: { type: 'linear', angle: 180, stops: [{ at: 0, color: '#ffffff' }, { at: 1, color: '#000000' }] },
      ground: '#008000',
      wellScale: 200,
    });
    expect(validateDoc(doc({ settings: { wellScale: 0 } })).doc!.settings).toEqual({ wellScale: 1 });
  });

  it('drops a ground that is a gradient or not a colour', () => {
    const grad = { type: 'linear', angle: 0, stops: [{ at: 0, color: '#fff' }, { at: 1, color: '#000' }] };
    expect(validateDoc(doc({ settings: { ground: grad } })).doc!.settings).toBeUndefined();
    expect(validateDoc(doc({ settings: { ground: 'nope', background: 'nope' } })).doc!.settings).toBeUndefined();
  });

  it('round-trips through the store', () => {
    const store = createStore();
    const w = store.add({ type: 'arch.wall', points: [[0, 0], [4, 0]] });
    store.setStyle([w.id], { fill: '#336699', opacity: 0.8 });
    store.setPartStyle(w.id, 'Wall', { metalness: 0.5 });
    store.setSettings({ ground: '#d8e0d0' });
    const json = store.toJSON();
    const again = createStore();
    expect(again.load(json).errors).toEqual([]);
    expect(again.toJSON()).toEqual(json);
  });
});

describe('store: style changes are undoable', () => {
  it('sets, overrides a part, clears, and undoes each as one step', () => {
    const store = createStore();
    const w = store.add({ type: 'arch.wall', points: [[0, 0], [4, 0]] });
    store.setStyle([w.id], { fill: '#ff0000' });
    expect(store.get(w.id)!.style).toEqual({ fill: '#ff0000' });
    store.setPartStyle(w.id, 'Wall', { fill: '#00ff00' });
    expect(store.get(w.id)!.style).toEqual({ fill: '#ff0000', parts: { Wall: { fill: '#00ff00' } } });
    store.clearStyle([w.id]);
    expect(store.get(w.id)!.style).toBeUndefined();
    store.undo();
    expect(store.get(w.id)!.style).toEqual({ fill: '#ff0000', parts: { Wall: { fill: '#00ff00' } } });
    store.undo();
    expect(store.get(w.id)!.style).toEqual({ fill: '#ff0000' });
    store.undo();
    expect(store.get(w.id)!.style).toBeUndefined();
  });

  it('removing a key with undefined clears just that key', () => {
    const store = createStore();
    const w = store.add({ type: 'arch.wall', points: [[0, 0], [4, 0]] });
    store.setStyle([w.id], { fill: '#ff0000', roughness: 0.3 });
    store.setStyle([w.id], { fill: undefined });
    expect(store.get(w.id)!.style).toEqual({ roughness: 0.3 });
  });
});

describe('gradients in 3D are painted onto vertex colours', () => {
  const stops = [{ at: 0, color: '#ff0000' }, { at: 1, color: '#0000ff' }];
  /** The colour at the vertex that is smallest or largest along an axis. */
  function colourAt(geo: THREE.BufferGeometry, axis: 'x' | 'y' | 'z', end: 'min' | 'max') {
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const col = geo.getAttribute('color') as THREE.BufferAttribute;
    let best = 0;
    for (let i = 1; i < pos.count; i++) {
      const a = pos.getComponent(i, axis === 'x' ? 0 : axis === 'y' ? 1 : 2);
      const b = pos.getComponent(best, axis === 'x' ? 0 : axis === 'y' ? 1 : 2);
      if (end === 'min' ? a < b : a > b) best = i;
    }
    return [col.getX(best), col.getY(best), col.getZ(best)];
  }

  it('angle 90 runs left to right', () => {
    const geo = bakeGradient(new THREE.BoxGeometry(2, 1, 1), { type: 'linear', angle: 90, stops });
    const left = colourAt(geo, 'x', 'min');
    const right = colourAt(geo, 'x', 'max');
    expect(left[0]).toBeGreaterThan(0.9);
    expect(left[2]).toBeLessThan(0.1);
    expect(right[0]).toBeLessThan(0.1);
    expect(right[2]).toBeGreaterThan(0.9);
  });

  it('angle 0 runs bottom to top and 180 top to bottom', () => {
    const up = bakeGradient(new THREE.BoxGeometry(1, 2, 1), { type: 'linear', angle: 0, stops });
    expect(colourAt(up, 'y', 'min')[0]).toBeGreaterThan(0.9);
    expect(colourAt(up, 'y', 'max')[2]).toBeGreaterThan(0.9);
    const down = bakeGradient(new THREE.BoxGeometry(1, 2, 1), { type: 'linear', angle: 180, stops });
    expect(colourAt(down, 'y', 'max')[0]).toBeGreaterThan(0.9);
    expect(colourAt(down, 'y', 'min')[2]).toBeGreaterThan(0.9);
  });

  it('a flat part follows the plan: angle 180 starts at the top of the plan, which is the smallest z', () => {
    const slab = bakeGradient(new THREE.BoxGeometry(2, 0.01, 2), { type: 'linear', angle: 180, stops });
    expect(colourAt(slab, 'z', 'min')[0]).toBeGreaterThan(0.9);
    expect(colourAt(slab, 'z', 'max')[2]).toBeGreaterThan(0.9);
  });

  it('a radial gradient starts at the middle', () => {
    const geo = bakeGradient(new THREE.BoxGeometry(2, 2, 2), { type: 'radial', stops });
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const col = geo.getAttribute('color') as THREE.BufferAttribute;
    let centre = 0;
    let far = 0;
    const r = (i: number) => Math.hypot(pos.getX(i), pos.getY(i), pos.getZ(i));
    for (let i = 0; i < pos.count; i++) {
      if (r(i) < r(centre)) centre = i;
      if (r(i) > r(far)) far = i;
    }
    // The middle of a box face is nearer the centre than its corners.
    expect(col.getX(centre)).toBeGreaterThan(col.getX(far));
    expect(col.getZ(far)).toBeGreaterThan(col.getZ(centre));
  });

  it('does not change the geometry it was given', () => {
    const src = new THREE.BoxGeometry(1, 1, 1);
    const before = src.getAttribute('position').count;
    bakeGradient(src, { type: 'linear', angle: 90, stops });
    expect(src.getAttribute('position').count).toBe(before);
    expect(src.getAttribute('color')).toBeUndefined();
  });
});

describe('what reaches an exported .glb', () => {
  /** The JSON chunk of a binary glTF. */
  function gltfJson(glb: ArrayBuffer) {
    const dv = new DataView(glb);
    const len = dv.getUint32(12, true);
    return JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, len))) as {
      meshes: { primitives: { attributes: Record<string, number> }[] }[];
      materials: { pbrMetallicRoughness: { baseColorFactor?: number[]; metallicFactor?: number; roughnessFactor?: number }; alphaMode?: string }[];
    };
  }
  const attributes = (j: ReturnType<typeof gltfJson>) => new Set(j.meshes.flatMap((m) => m.primitives.flatMap((p) => Object.keys(p.attributes))));

  it('a gradient becomes vertex colours, a plain wall has none', async () => {
    const store = createStore();
    const w = store.add({ type: 'arch.wall', points: [[0, 0], [5, 0]] });
    expect(attributes(gltfJson(await exportGLB(store))).has('COLOR_0')).toBe(false);
    store.setStyle([w.id], { fill: { type: 'linear', angle: 90, stops: [{ at: 0, color: '#ff0000' }, { at: 1, color: '#0000ff' }] } });
    expect(attributes(gltfJson(await exportGLB(store))).has('COLOR_0')).toBe(true);
  });

  it('a solid colour, opacity, roughness and metalness become material factors', async () => {
    const store = createStore();
    const w = store.add({ type: 'arch.wall', points: [[0, 0], [5, 0]] });
    store.setStyle([w.id], { fill: '#33aa66', opacity: 0.5, roughness: 0.2, metalness: 0.9 });
    const m = gltfJson(await exportGLB(store)).materials.find((x) => x.pbrMetallicRoughness.metallicFactor === 0.9);
    expect(m).toBeDefined();
    expect(m!.pbrMetallicRoughness.roughnessFactor).toBeCloseTo(0.2, 5);
    expect(m!.pbrMetallicRoughness.baseColorFactor![3]).toBeCloseTo(0.5, 5);
    expect(m!.alphaMode).toBe('BLEND');
  });
});
