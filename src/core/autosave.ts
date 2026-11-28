import type { SceneDoc } from './types';

/**
 * Autosave: keep the scene in the browser so a refresh, a closed tab or a crash does not lose it.
 *
 * - One slot per editor. A scene saved there replaces whatever was saved before, so there is never a pile of old scenes.
 * - A saved scene is kept for 30 days after the last change, then cleared. Saving again starts the 30 days over.
 * - It lives in the page's localStorage under "buildcanvas:autosave:<key>". Nothing leaves the browser.
 *
 * No Vue and no DOM beyond localStorage, so a host can use it too (for example to clear a visitor's saved scene on sign out).
 */

export const AUTOSAVE_DAYS = 30;
export const DAY_MS = 86_400_000;
const PREFIX = 'buildcanvas:autosave:';
const MAX_DAYS = 365;

/** The part of `localStorage` that autosave uses. Pass your own to keep the scene somewhere else. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key?(index: number): string | null;
  readonly length?: number;
}

/** What is stored in the slot. */
export interface AutosaveRecord {
  v: 1;
  /** When it was saved, in milliseconds since 1970. */
  savedAt: number;
  /** When it will be cleared, in milliseconds since 1970. */
  expiresAt: number;
  /** Which start scene the editor was set up with when this was saved ("starter:<id>", "src:<url>", or "" for none). */
  origin: string;
  doc: SceneDoc;
}

export interface AutosaveOptions {
  /** Which slot. Editors on one site that should not share a saved scene need different keys. Default "default". */
  key?: string;
  /** Days a scene is kept after the last change. Default 30. A number, or text from an HTML attribute. */
  days?: number | string;
  /** Where to keep it. Default: the page's localStorage. `null` means there is nowhere to save. */
  storage?: StorageLike | null;
  /** The clock, for tests. */
  now?: () => number;
}

/** 'blocked': the browser does not let the page store anything. 'full': there is no room for this scene. */
export type AutosaveFailure = 'blocked' | 'full';
export type AutosaveResult = { ok: true; changed: boolean; savedAt: number; expiresAt: number } | { ok: false; reason: AutosaveFailure };

export interface Autosave {
  /** The localStorage key of this slot. */
  readonly storageKey: string;
  /** Days a scene is kept. */
  readonly days: number;
  /** False when the browser will not let the page store anything: private windows on some browsers, sandboxed frames, storage switched off. */
  readonly available: boolean;
  /** The saved scene, or null when there is none or it has expired. An expired or unreadable one is removed. */
  read(): AutosaveRecord | null;
  /** Save a scene in the slot, replacing the one that was there. Saving a scene that has not changed keeps the old expiry. */
  write(doc: SceneDoc, origin?: string): AutosaveResult;
  /** Remove the saved scene. */
  clear(): void;
}

/** Days from an option or an attribute: a positive number up to a year, otherwise 30. */
export function normalizeDays(value: unknown): number {
  const n = typeof value === 'string' ? Number.parseFloat(value) : typeof value === 'number' ? value : NaN;
  return Number.isFinite(n) && n > 0 ? Math.min(n, MAX_DAYS) : AUTOSAVE_DAYS;
}

function defaultStorage(): StorageLike | null {
  try {
    const s = (globalThis as { localStorage?: Storage }).localStorage; // reading it throws in a sandboxed frame
    if (!s) return null;
    const probe = PREFIX + 'probe';
    s.setItem(probe, '1'); // some browsers only refuse once something is written
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

const isFull = (e: unknown) => {
  const x = e as { name?: string; code?: number } | null;
  return !!x && (x.name === 'QuotaExceededError' || x.name === 'NS_ERROR_DOM_QUOTA_REACHED' || x.code === 22 || x.code === 1014);
};

/** Header of a record, read from the first characters so a big scene is not parsed just to check its age. */
const HEADER = /^\{"v":1,"savedAt":(\d+),"expiresAt":(\d+)/;

/** Remove every saved scene on this site that has expired, including those of editors that are not on this page. */
export function clearExpiredAutosaves(opts: Pick<AutosaveOptions, 'storage' | 'now'> = {}): number {
  const storage = opts.storage === undefined ? defaultStorage() : opts.storage;
  if (!storage || typeof storage.key !== 'function' || typeof storage.length !== 'number') return 0;
  const now = (opts.now ?? Date.now)();
  const stale: string[] = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (!k || !k.startsWith(PREFIX) || k === PREFIX + 'probe') continue;
      const head = HEADER.exec((storage.getItem(k) ?? '').slice(0, 90));
      if (head && now >= Number(head[2])) stale.push(k);
    }
    for (const k of stale) storage.removeItem(k);
  } catch {
    /* storage went away while we were looking: nothing to clear */
  }
  return stale.length;
}

export function createAutosave(opts: AutosaveOptions = {}): Autosave {
  const storage = opts.storage === undefined ? defaultStorage() : opts.storage;
  const now = opts.now ?? Date.now;
  const days = normalizeDays(opts.days);
  const storageKey = PREFIX + (opts.key?.trim() || 'default');
  /** What this editor last stored, minus the timestamps, to tell a real change from a save of the same scene. */
  let last: { sig: string; savedAt: number; expiresAt: number } | null = null;
  let swept = false;

  /** A host that now keeps scenes for fewer days than when this one was saved shortens it. */
  const expiry = (savedAt: number, expiresAt: number) => Math.min(expiresAt, savedAt + days * DAY_MS);
  const sweep = () => {
    if (swept) return;
    swept = true;
    clearExpiredAutosaves({ storage, now });
  };
  function clear() {
    last = null;
    try {
      storage?.removeItem(storageKey);
    } catch {
      /* nothing to remove */
    }
  }
  function read(): AutosaveRecord | null {
    if (!storage) return null;
    sweep();
    let raw: string | null;
    try {
      raw = storage.getItem(storageKey);
    } catch {
      return null;
    }
    if (!raw) return null;
    let rec: Partial<AutosaveRecord> | null;
    try {
      rec = JSON.parse(raw) as Partial<AutosaveRecord> | null;
    } catch {
      return clear(), null; // cut off by a crash, or edited by hand
    }
    if (!rec || typeof rec !== 'object') return clear(), null;
    if (rec.v !== 1) return null; // written by a newer version of the editor: leave it alone
    const { savedAt, expiresAt, origin, doc } = rec;
    const ok = Number.isFinite(savedAt) && Number.isFinite(expiresAt) && typeof origin === 'string' && !!doc && typeof doc === 'object' && Array.isArray((doc as SceneDoc).entities);
    if (!ok) return clear(), null;
    if (now() >= expiry(savedAt as number, expiresAt as number)) return clear(), null;
    last = { sig: JSON.stringify({ origin, doc }), savedAt: savedAt as number, expiresAt: expiresAt as number };
    return rec as AutosaveRecord;
  }
  function write(doc: SceneDoc, origin = ''): AutosaveResult {
    if (!storage) return { ok: false, reason: 'blocked' };
    sweep();
    const sig = JSON.stringify({ origin, doc });
    if (last && last.sig === sig && now() < expiry(last.savedAt, last.expiresAt)) {
      try {
        if (storage.getItem(storageKey) !== null) return { ok: true, changed: false, savedAt: last.savedAt, expiresAt: last.expiresAt };
      } catch {
        /* fall through and try to write it */
      }
    }
    const savedAt = now();
    const expiresAt = savedAt + days * DAY_MS;
    const text = JSON.stringify({ v: 1, savedAt, expiresAt, origin, doc } satisfies AutosaveRecord);
    try {
      storage.setItem(storageKey, text);
    } catch (e) {
      if (!isFull(e)) return { ok: false, reason: 'blocked' };
      // No room. Other editors' expired scenes may be taking it.
      try {
        clearExpiredAutosaves({ storage, now });
        storage.setItem(storageKey, text);
      } catch (e2) {
        return { ok: false, reason: isFull(e2) ? 'full' : 'blocked' };
      }
    }
    last = { sig, savedAt, expiresAt };
    return { ok: true, changed: true, savedAt, expiresAt };
  }

  return { storageKey, days, available: !!storage, read, write, clear };
}

/** The saved scene of a slot, or null. A shortcut for hosts that only want to look. */
export function readAutosave(opts: AutosaveOptions = {}): AutosaveRecord | null {
  return createAutosave(opts).read();
}

/** Remove the saved scene of a slot, for example when a visitor signs out. */
export function clearAutosave(opts: AutosaveOptions = {}): void {
  createAutosave(opts).clear();
}
