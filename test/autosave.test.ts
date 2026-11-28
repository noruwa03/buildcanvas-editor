import { describe, expect, it } from 'vitest';
import { AUTOSAVE_DAYS, DAY_MS, clearAutosave, clearExpiredAutosaves, createAutosave, normalizeDays, readAutosave, type StorageLike } from '../src/core/autosave';
import type { SceneDoc } from '../src/core/types';

/** A localStorage that lives in memory, with the knobs a test needs: a size limit and a way to fail. */
function memory(opts: { limit?: number; failWith?: () => unknown } = {}): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem(k, v) {
      if (opts.failWith) throw opts.failWith();
      const used = [...data].reduce((n, [key, val]) => n + (key === k ? 0 : val.length), 0);
      if (opts.limit !== undefined && used + v.length > opts.limit) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
      data.set(k, v);
    },
    removeItem: (k) => void data.delete(k),
    key: (i) => [...data.keys()][i] ?? null,
    get length() {
      return data.size;
    },
  };
}
const doc = (n: number, name = 'Scene'): SceneDoc => ({
  schema: 'buildcanvas.scene',
  version: 1,
  unit: 'm',
  entities: Array.from({ length: n }, (_, i) => ({ id: `wall_${i}`, type: 'arch.wall', points: [[0, i], [4, i]] }) as never),
  meta: { name },
});
const clock = (start = 1_000_000) => {
  let t = start;
  const fn = () => t;
  return Object.assign(fn, { advance: (ms: number) => (t += ms), days: (d: number) => (t += d * DAY_MS) });
};

describe('autosave', () => {
  it('saves a scene and reads it back', () => {
    const storage = memory();
    const a = createAutosave({ storage, key: 'site', now: clock() });
    expect(a.read()).toBeNull();
    const r = a.write(doc(3), 'starter:benin');
    expect(r).toMatchObject({ ok: true, changed: true });
    const back = a.read()!;
    expect(back.doc.entities).toHaveLength(3);
    expect(back.origin).toBe('starter:benin');
    expect(back.v).toBe(1);
    expect(storage.data.has('buildcanvas:autosave:site')).toBe(true);
  });

  it('keeps a scene for 30 days after the last change, then clears it', () => {
    const storage = memory();
    const now = clock();
    const a = createAutosave({ storage, now });
    expect(a.days).toBe(30);
    expect(AUTOSAVE_DAYS).toBe(30);
    a.write(doc(2));
    now.days(29.9);
    expect(a.read()).not.toBeNull();
    now.days(0.2);
    expect(a.read()).toBeNull();
    expect(storage.data.size).toBe(0); // removed, not just hidden
  });

  it('starts the 30 days again with every change', () => {
    const storage = memory();
    const now = clock();
    const a = createAutosave({ storage, now });
    a.write(doc(2));
    now.days(20);
    expect(a.write(doc(3))).toMatchObject({ ok: true, changed: true });
    now.days(20); // 40 days after the first save, 20 after the last
    expect(a.read()?.doc.entities).toHaveLength(3);
  });

  it('does not extend the 30 days when the scene has not changed', () => {
    const storage = memory();
    const now = clock();
    const a = createAutosave({ storage, now });
    const first = a.write(doc(2)) as { savedAt: number };
    now.days(10);
    const again = a.write(doc(2));
    expect(again).toMatchObject({ ok: true, changed: false, savedAt: first.savedAt });
    now.days(20.5);
    expect(a.read()).toBeNull();
  });

  it('saves again if the stored copy was removed behind its back', () => {
    const storage = memory();
    const a = createAutosave({ storage });
    a.write(doc(2));
    storage.data.clear(); // another tab chose "Clear saved copy"
    expect(a.write(doc(2))).toMatchObject({ ok: true, changed: true });
    expect(a.read()).not.toBeNull();
  });

  it('keeps one scene per slot: a new scene replaces the previous one', () => {
    const storage = memory();
    const a = createAutosave({ storage, key: 'portfolio' });
    a.write(doc(2, 'First'), 'starter:one');
    a.write(doc(5, 'Second'), 'starter:two');
    expect(storage.data.size).toBe(1);
    const back = a.read()!;
    expect(back.doc.meta?.name).toBe('Second');
    expect(back.origin).toBe('starter:two');
  });

  it('keeps separate slots for separate keys', () => {
    const storage = memory();
    createAutosave({ storage, key: 'a' }).write(doc(1));
    createAutosave({ storage, key: 'b' }).write(doc(4));
    expect(createAutosave({ storage, key: 'a' }).read()?.doc.entities).toHaveLength(1);
    expect(createAutosave({ storage, key: 'b' }).read()?.doc.entities).toHaveLength(4);
  });

  it('clear() empties the slot', () => {
    const storage = memory();
    const a = createAutosave({ storage });
    a.write(doc(2));
    a.clear();
    expect(a.read()).toBeNull();
    expect(storage.data.size).toBe(0);
  });

  it('shortens a saved scene when the host now keeps scenes for fewer days', () => {
    const storage = memory();
    const now = clock();
    createAutosave({ storage, now, days: 30 }).write(doc(2));
    now.days(8);
    expect(createAutosave({ storage, now, days: 7 }).read()).toBeNull();
  });

  it('removes unreadable data and leaves data from a newer version alone', () => {
    const storage = memory();
    storage.data.set('buildcanvas:autosave:default', '{"v":1,"savedAt":1,"exp');
    expect(createAutosave({ storage }).read()).toBeNull();
    expect(storage.data.size).toBe(0);
    storage.data.set('buildcanvas:autosave:default', JSON.stringify({ v: 1, savedAt: 1, expiresAt: 9e15, origin: '', doc: { nope: true } }));
    expect(createAutosave({ storage }).read()).toBeNull();
    expect(storage.data.size).toBe(0);
    const future = JSON.stringify({ v: 2, savedAt: 1, expiresAt: 9e15, origin: '', doc: doc(1) });
    storage.data.set('buildcanvas:autosave:default', future);
    expect(createAutosave({ storage }).read()).toBeNull();
    expect(storage.data.get('buildcanvas:autosave:default')).toBe(future);
  });

  it('sweeps expired scenes of other editors on the same site, and nothing else', () => {
    const storage = memory();
    const now = clock();
    createAutosave({ storage, now, key: 'old' }).write(doc(2));
    storage.setItem('something-else', 'x');
    now.days(31);
    createAutosave({ storage, now, key: 'fresh' }).write(doc(1));
    expect(storage.data.has('buildcanvas:autosave:old')).toBe(false);
    expect(storage.data.has('something-else')).toBe(true);
    expect(storage.data.has('buildcanvas:autosave:fresh')).toBe(true);
  });

  it('clearExpiredAutosaves reports how many it removed', () => {
    const storage = memory();
    const now = clock();
    createAutosave({ storage, now, key: 'a' }).write(doc(1));
    createAutosave({ storage, now, key: 'b' }).write(doc(1));
    now.days(40);
    expect(clearExpiredAutosaves({ storage, now })).toBe(2);
  });

  it('reports that storage is blocked instead of throwing', () => {
    const blocked = memory({ failWith: () => Object.assign(new Error('denied'), { name: 'SecurityError' }) });
    const a = createAutosave({ storage: blocked });
    expect(a.write(doc(1))).toEqual({ ok: false, reason: 'blocked' });
    const none = createAutosave({ storage: null });
    expect(none.available).toBe(false);
    expect(none.read()).toBeNull();
    expect(none.write(doc(1))).toEqual({ ok: false, reason: 'blocked' });
    none.clear(); // does not throw
  });

  it('reports a scene that is too big to store, and makes room by dropping expired scenes first', () => {
    const now = clock();
    const storage = memory({ limit: 2500 });
    expect(createAutosave({ storage, now }).write(doc(200))).toEqual({ ok: false, reason: 'full' });
    const small = createAutosave({ storage, now, key: 'old' });
    expect(small.write(doc(8))).toMatchObject({ ok: true });
    now.days(31);
    // The old scene is expired and fills most of the space: the new one gets it.
    expect(createAutosave({ storage, now, key: 'new' }).write(doc(10))).toMatchObject({ ok: true });
    expect(storage.data.has('buildcanvas:autosave:old')).toBe(false);
  });

  it('has convenience helpers for hosts', () => {
    const storage = memory();
    createAutosave({ storage, key: 'x' }).write(doc(2));
    expect(readAutosave({ storage, key: 'x' })?.doc.entities).toHaveLength(2);
    clearAutosave({ storage, key: 'x' });
    expect(readAutosave({ storage, key: 'x' })).toBeNull();
  });

  it('turns the days option into a safe number', () => {
    expect(normalizeDays(undefined)).toBe(30);
    expect(normalizeDays('7')).toBe(7);
    expect(normalizeDays('abc')).toBe(30);
    expect(normalizeDays(0)).toBe(30);
    expect(normalizeDays(-3)).toBe(30);
    expect(normalizeDays(5000)).toBe(365);
    expect(normalizeDays(0.5)).toBe(0.5);
  });
});
