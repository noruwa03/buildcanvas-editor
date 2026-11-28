import type { SceneStore } from '../core/store';
import { dxfProvider } from './dxf';
import { localImageProvider } from './image';
import type { DrawingImportProvider, ImportDraft } from './types';

export * from './types';
export { parseDxf, dxfToDraft } from './dxf';
export { rasterToSegments, rasterToDraft } from './image';
export { cleanSegments, segmentsToDraft } from './vectorize';

const providers: DrawingImportProvider[] = [localImageProvider, dxfProvider];

/** Add or replace an import provider, for example one that sends the file to a vision model. */
export function registerImportProvider(p: DrawingImportProvider) {
  const i = providers.findIndex((x) => x.id === p.id);
  if (i >= 0) providers[i] = p;
  else providers.push(p);
}

export function importProvidersFor(file: { name: string; mime: string }): DrawingImportProvider[] {
  return providers.filter((p) => p.accepts(file));
}

export function getImportProvider(id: string): DrawingImportProvider | undefined {
  return providers.find((p) => p.id === id);
}

/**
 * Add a reviewed draft to the scene as one undoable step. Draft ids are replaced with fresh ones,
 * so importing twice never collides. Returns the ids of the new entities.
 */
export function commitDraft(store: SceneStore, draft: ImportDraft, o: { underlay?: boolean } = {}): string[] {
  const map = new Map<string, string>();
  const ids: string[] = [];
  store.transact(() => {
    for (const e of draft.entities.filter((x) => !x.parentId)) {
      const { id, ...spec } = e;
      const made = store.add(spec);
      map.set(id, made.id);
      ids.push(made.id);
    }
    for (const e of draft.entities.filter((x) => x.parentId)) {
      const parent = map.get(e.parentId!);
      if (!parent) continue;
      const { id, ...spec } = e;
      const made = store.add({ ...spec, parentId: parent });
      map.set(id, made.id);
      ids.push(made.id);
    }
  });
  if (draft.underlay && o.underlay !== false) store.state.underlay = { ...draft.underlay };
  return ids;
}
