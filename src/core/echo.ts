import type { SceneDoc } from './types';

/**
 * Remembers the last document the editor sent out, so that when the host hands a document back through
 * `v-model` the editor can tell "that is what I just sent you" (ignore it) from "this is a different scene" (load it).
 *
 * The usual echo is the very same object. A framework that clones state or wraps it in proxies (Svelte 5 `$state`,
 * Immer, Redux) hands back a different object with the same content, which is still the same scene: reloading it
 * would throw away the undo history and the selection after every edit.
 *
 * Call `forget()` whenever the editor loads a scene from outside, so that handing the old document back later
 * (switching between two saved scenes, say) loads it instead of being ignored.
 */
export function createEcho() {
  let last: SceneDoc | null = null;
  let json: string | null = null;
  return {
    sent(doc: SceneDoc) {
      last = doc;
      json = null;
    },
    forget() {
      last = null;
      json = null;
    },
    isEcho(doc: object): boolean {
      if (!last) return false;
      if (doc === last) return true;
      try {
        json ??= JSON.stringify(last);
        return JSON.stringify(doc) === json;
      } catch {
        return false;
      }
    },
  };
}
