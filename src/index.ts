/**
 * BuildCanvas: an embeddable 3D building editor for Vue 3.
 *
 *   import { BuildCanvas } from 'buildcanvas';
 *   <BuildCanvas v-model="scene" />
 */
export { default as BuildCanvas } from './vue/BuildCanvas.vue';
export type { EditorApi, ImportSample, ThemeChoice } from './vue/context';

// Theming: the colours, corner radius and font people can change in the editor's theme editor, or you set with `themeTokens`
export { sanitizeTheme, themeVars, PRESETS as THEME_PRESETS, FONTS as THEME_FONTS, DEFAULT_COLORS as THEME_DEFAULTS } from './core/theme';
export type { ThemeTokens, ThemeColors, ThemePreset } from './core/theme';

// The scene document and the store behind it
export type {
  Entity, SceneDoc, SceneSettings, Params, ParamValue, Vec2, Pack, ComponentDef, TemplateDef, TemplateApi, ParamDef, PlanShape, Part, Built, Ctx, CalcRow,
  Style, PartStyle, Zone, SectionDef, SectionDrawing, SectionTable, MaterialKey,
} from './core/types';
export type { Level } from './core/levels';
export type { Paint, Gradient, GradientStop } from './core/paint';
export { createStore } from './core/store';
export type { SceneStore } from './core/store';
export { validateDoc } from './core/validate';
export type { Validation } from './core/validate';
export { bomRows, bomCsv } from './core/bom';

// Start scenes: ready-made scenes an editor opens with (`starter="benin-modern-house"`), and the way to add your own
export { getStarters, getStarter, registerStarter, buildStarter } from './starters';
export type { Starter } from './starters';

// Autosave: the editor keeps the scene in the browser for 30 days. These are for a host that wants to read or clear that copy.
export { createAutosave, readAutosave, clearAutosave, clearExpiredAutosaves, AUTOSAVE_DAYS } from './core/autosave';
export type { Autosave, AutosaveOptions, AutosaveRecord, AutosaveResult, StorageLike } from './core/autosave';

// Which canvases an embedded editor offers, and how its side panels start
export { LAYOUTS } from './core/embed';
export type { Layout, PanelMode } from './core/embed';

// Icons: add your own, drawn Lucide style, for the components you add
export { registerIcons } from './icons';

// Components: add your own domain
export { registerPack, getPacks, getPack, getDef } from './core/registry';
export { registerBuiltinPacks, builtinPacks, arch, struct, mech, elec, plumb, leisure, land, oil } from './packs';

// The AI assistant: what your `assistant` function receives and returns, and helpers to build a prompt or tool list from it
export { applyOps, assistantTools, catalog as componentCatalog } from './core/ops';
export type { SceneOp, AssistantHandler, AssistantRequest, AssistantResult, CatalogEntry, ApplyReport } from './core/ops';

// Drawing import: add your own provider (vision model, CAD service)
export { registerImportProvider, importProvidersFor, getImportProvider, commitDraft, defaultImportOptions, rasterToDraft, dxfToDraft, parseDxf } from './importers';
export type { DrawingImportProvider, ImportDraft, ImportInput, ImportOptions, DraftEntity, RasterImage } from './importers';

// Headless: the same scene to a 3D model, no browser needed
export { buildSceneObject, exportGLB, exportOBJ } from './three/headless';

// Importing the package registers the built-in packs (architecture, structural, mechanical, electrical, plumbing, pool and gym, landscape, oil and gas),
// so validateDoc, createStore and the exporters know their components without any setup.
import { registerBuiltinPacks as register } from './packs';
register();
