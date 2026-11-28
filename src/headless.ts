/**
 * The server-side entry. Turns scene JSON into a 3D model with no DOM and no WebGL.
 *
 *   import { exportGLB } from 'buildcanvas/headless';
 *   const glb = await exportGLB(sceneJson);
 */
export { buildSceneObject, exportGLB, exportOBJ } from './three/headless';
export type { BuildOptions } from './three/headless';
export { validateDoc } from './core/validate';
export type { Validation } from './core/validate';
export { createStore } from './core/store';
export type { SceneStore } from './core/store';
export { bomRows, bomCsv } from './core/bom';
export { registerPack, getPacks, getDef } from './core/registry';
export { registerBuiltinPacks, builtinPacks } from './packs';
export { rasterToDraft, dxfToDraft, parseDxf, commitDraft, defaultImportOptions } from './importers';
export { applyOps, assistantTools, catalog as componentCatalog } from './core/ops';
export { getStarters, getStarter, registerStarter, buildStarter } from './starters';
export type { Starter } from './starters';
export type { SceneOp, ApplyReport, CatalogEntry } from './core/ops';
export type { SceneDoc, Entity, Pack } from './core/types';

// Importing the package registers every built-in pack (architecture, structural, mechanical, electrical, plumbing, pool and gym, landscape, oil and gas),
// so validateDoc, createStore and the exporters know their components without any setup.
import { registerBuiltinPacks as register } from './packs';
register();
