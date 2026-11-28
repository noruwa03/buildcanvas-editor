/**
 * <build-canvas>: the editor as a web component, for any framework or none.
 *
 *   import 'buildcanvas/element';
 *   el.value = scene;                 // load
 *   el.addEventListener('change', e => save(e.detail[0]));
 */
import { defineCustomElement } from 'vue';
import BuildCanvas from './vue/BuildCanvas.vue';
import type { EditorApi, ImportSample, ThemeChoice } from './vue/context';
import type { ThemeTokens } from './core/theme';
import type { Entity, Pack, SceneDoc } from './core/types';
import type { AssistantHandler } from './core/ops';

/** The types a page needs to talk to the element, exported from here so it never has to import the Vue entry. */
export type { EditorApi, Entity, ImportSample, Pack, SceneDoc, ThemeChoice, ThemeTokens, AssistantHandler };
export type { AssistantRequest, AssistantResult, SceneOp } from './core/ops';
export type { ComponentDef, TemplateDef, Params, Style, SceneSettings } from './core/types';
export type { Level } from './core/levels';
export type { Paint, Gradient } from './core/paint';

/**
 * Ways to extend the editor besides `el.packs`: your own import readers and icons. With `buildcanvas/standalone` these must come
 * from here, because the bundle keeps its own registries. With `buildcanvas/element` they are the same ones `buildcanvas` exports.
 */
export { registerImportProvider } from './importers';
export type { DrawingImportProvider, ImportDraft, ImportInput, ImportOptions } from './importers';
export { registerIcons } from './icons';

/** Start scenes: the ones an editor can open with (`starter="benin-modern-house"`), and the way to add your own. */
export { getStarters, getStarter, registerStarter, buildStarter } from './starters';
export type { Starter } from './starters';
/** Autosave: read or clear the copy an editor keeps in the browser (30 days, one slot per `storage-key`). */
export { createAutosave, readAutosave, clearAutosave, clearExpiredAutosaves, AUTOSAVE_DAYS } from './core/autosave';
export type { Autosave, AutosaveOptions, AutosaveRecord, AutosaveResult, StorageLike } from './core/autosave';
export type { Layout, PanelMode } from './core/embed';

/*
 * Vue's `esm-bundler` build reads three compile-time flags as bare globals. Vite defines them; webpack (Next.js, Create React App),
 * Angular and friends do not, and Vue then throws "__VUE_PROD_DEVTOOLS__ is not defined" the first time it defines a custom element.
 * Setting them here, before that call, means no bundler configuration is needed.
 */
const flags = globalThis as Record<string, unknown>;
flags.__VUE_OPTIONS_API__ ??= true;
flags.__VUE_PROD_DEVTOOLS__ ??= false;
flags.__VUE_PROD_HYDRATION_MISMATCH_DETAILS__ ??= false;

const Base = defineCustomElement(BuildCanvas);

export class BuildCanvasElement extends Base {
  private editor: EditorApi | null = null;

  constructor() {
    super();
    // A scene assigned before this element was defined (the editor loaded lazily, or scripts running in another order)
    // sits on the instance as a plain property and would hide the `value` accessor below. Move it across.
    if (Object.prototype.hasOwnProperty.call(this, 'value')) {
      const early = (this as { value?: SceneDoc | null }).value;
      delete (this as { value?: unknown }).value;
      this.value = early ?? null;
    }
    this.addEventListener('ready', (e) => {
      this.editor = (e as CustomEvent<[EditorApi]>).detail[0];
    });
  }

  /** The scene document. Assign to load, listen for `change` to save. */
  get value(): SceneDoc | null {
    return this.modelValue ?? null;
  }
  set value(v: SceneDoc | null) {
    this.modelValue = v;
  }

  private api(): EditorApi {
    if (!this.editor) throw new Error('BuildCanvas is not ready yet. Wait for the "ready" event.');
    return this.editor;
  }
  getJson(): SceneDoc {
    return this.api().getJson();
  }
  loadJson(doc: unknown) {
    return this.api().loadJson(doc);
  }
  exportGlb(): Promise<ArrayBuffer> {
    return this.api().exportGlb();
  }
  exportObj(): string {
    return this.api().exportObj();
  }
  fit(): void {
    this.api().fit();
  }
  /** Start a blank scene in place of this one. One undo step; replaces the autosaved copy. */
  newScene(): void {
    this.api().newScene();
  }
  /** Go back to the scene named by `starter` or `src`, as one undo step. Resolves to false when there is none or it could not be loaded. */
  resetToStart(): Promise<boolean> {
    return this.api().resetToStart();
  }
  /** Remove this editor's autosaved copy from the browser. The scene on screen is not touched. */
  clearAutosave(): void {
    this.api().clearAutosave();
  }
  /** 'light', 'dark' or 'system'. */
  setTheme(theme: ThemeChoice): void {
    this.api().setTheme(theme);
  }
  /** Replace the colours, corner radius and font. Same shape as the `themeTokens` property. */
  setThemeTokens(tokens: ThemeTokens): void {
    this.api().setThemeTokens(tokens);
  }
  getThemeTokens(): ThemeTokens {
    return this.api().getThemeTokens();
  }
}

/** Register the element. Safe to call on a server (it does nothing there) and more than once. */
export function defineBuildCanvas(tag = 'build-canvas') {
  if (typeof customElements === 'undefined' || customElements.get(tag)) return;
  // The browser lets a class be registered once. The default tag gets the class itself, any other tag gets a subclass.
  customElements.define(tag, tag === 'build-canvas' ? BuildCanvasElement : class extends BuildCanvasElement {});
}
defineBuildCanvas();
