import { describe, expect, it } from 'vitest';
import { buildStarter, getStarter, getStarters, registerStarter } from '../src/starters';
import { AUTOSAVE_DAYS, clearAutosave, createAutosave, readAutosave } from '../src/core/autosave';
import { validateDoc } from '../src/core/validate';

/**
 * The code on docs/guides/embedding.md, run as written. If one of these breaks, change the guide too.
 */
describe('docs/guides/embedding.md', () => {
  it('"Making your own start scenes" registers a scene that builds, validates and opens by id', () => {
    registerStarter({
      id: 'my-room',
      label: 'My room',
      blurb: 'Four walls and a table.',
      group: 'Mine',
      icon: 'sofa',
      build(store) {
        store.add({ type: 'arch.wall', points: [[0, 0], [4, 0]] });
        store.add({ type: 'arch.table', x: 2, y: 2 });
        store.state.name = 'My room';
      },
    });
    expect(getStarter('my-room')?.label).toBe('My room');
    expect(getStarters().some((s) => s.id === 'my-room')).toBe(true);
    const doc = buildStarter('my-room');
    expect(doc?.entities.map((e) => e.type)).toEqual(['arch.wall', 'arch.table']);
    expect(doc?.meta?.name).toBe('My room');
    expect(validateDoc(doc).doc).toBeTruthy();
  });

  it('registering the same id again replaces the scene, and an unknown id gives null', () => {
    registerStarter({ id: 'my-room', label: 'Mine, again', blurb: '', group: 'Mine', icon: 'sofa', build() {} });
    expect(getStarter('my-room')?.label).toBe('Mine, again');
    expect(getStarters().filter((s) => s.id === 'my-room')).toHaveLength(1);
    expect(buildStarter('no-such-scene')).toBeNull();
  });

  it('the built in start scenes the guide lists exist', () => {
    const ids = getStarters().map((s) => s.id);
    for (const id of ['benin-modern-house', 'studio', 'house', 'garden', 'gym', 'shed', 'pump', 'gears', 'shaft', 'drilling', 'producing', 'pad', 'kick']) {
      expect(ids, id).toContain(id);
    }
  });

  it('"Autosave" helpers: readAutosave and clearAutosave work on one key, and the default is 30 days', () => {
    const mem = new Map<string, string>();
    const storage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
      key: (i: number) => [...mem.keys()][i] ?? null,
      get length() {
        return mem.size;
      },
    };
    const now = 1_000_000_000_000;
    const doc = buildStarter('studio')!;
    const save = createAutosave({ key: 'portfolio-house', storage, now: () => now });
    expect(save.write(doc, 'starter:studio').ok).toBe(true);
    expect(mem.has('buildcanvas:autosave:portfolio-house')).toBe(true);
    const rec = readAutosave({ key: 'portfolio-house', storage, now: () => now });
    expect(rec?.expiresAt).toBe(now + AUTOSAVE_DAYS * 86_400_000);
    expect(readAutosave({ key: 'other', storage, now: () => now })).toBeNull();
    clearAutosave({ key: 'portfolio-house', storage });
    expect(readAutosave({ key: 'portfolio-house', storage, now: () => now })).toBeNull();
  });
});
