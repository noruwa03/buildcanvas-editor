import { describe, expect, it } from 'vitest';
import { createEcho } from '../src/core/echo';
import type { SceneDoc } from '../src/core/types';

const doc = (n: number): SceneDoc => ({
  schema: 'buildcanvas.scene', version: 1, unit: 'm',
  entities: [{ id: 'wall_1', type: 'arch.wall', x: 0, y: 0, z: 0, rotation: 0, params: { height: n }, points: [[0, 0], [4, 0]] }],
});

describe('echo: telling our own document from a new scene', () => {
  it('knows nothing before the editor has sent a document', () => {
    expect(createEcho().isEcho(doc(1))).toBe(false);
  });

  it('recognises the same object handed back', () => {
    const e = createEcho();
    const a = doc(1);
    e.sent(a);
    expect(e.isEcho(a)).toBe(true);
  });

  it('recognises a clone, which is what Svelte 5, Immer and Redux hand back', () => {
    const e = createEcho();
    const a = doc(1);
    e.sent(a);
    expect(e.isEcho(structuredClone(a))).toBe(true);
    expect(e.isEcho(new Proxy(a, {}))).toBe(true);
    expect(e.isEcho(Object.freeze(JSON.parse(JSON.stringify(a))))).toBe(true);
  });

  it('does not mistake a different scene for an echo', () => {
    const e = createEcho();
    e.sent(doc(1));
    expect(e.isEcho(doc(2))).toBe(false);
  });

  it('loads the old document again after another scene was loaded in between', () => {
    const e = createEcho();
    const a = doc(1);
    e.sent(a); // the editor emitted A and the host kept it
    expect(e.isEcho(doc(2))).toBe(false); // the host loads B
    e.forget(); // the editor did load B
    expect(e.isEcho(a)).toBe(false); // the host switches back to A: it must load
    expect(e.isEcho(structuredClone(a))).toBe(false);
  });

  it('survives a document that cannot be serialised', () => {
    const e = createEcho();
    e.sent(doc(1));
    const loop: Record<string, unknown> = {};
    loop.self = loop;
    expect(e.isEcho(loop)).toBe(false);
  });
});
