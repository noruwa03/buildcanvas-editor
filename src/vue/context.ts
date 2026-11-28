import { inject, provide, shallowReactive, type ComputedRef, type InjectionKey, type Ref } from 'vue';
import type { ComponentDef, Pack, SceneDoc, TemplateDef, Vec2 } from '../core/types';
import type { SceneStore } from '../core/store';
import type { AssistantHandler } from '../core/ops';
import type { Engine } from '../three/engine';
import type { ThemeTokens } from '../core/theme';

/** A drawing the host offers in the import dialog, so people can try it without a file of their own. */
export interface ImportSample {
  label: string;
  /** File name, used to pick a reader (.png, .dxf). */
  name: string;
  /** A data URL or a normal URL. */
  url: string;
  /** Real-world width of the whole picture, if the host knows it. */
  widthM?: number;
}

/** What the host gets from the editor: through the `ready` event, or as the exposed members of the component. */
export interface EditorApi {
  store: SceneStore;
  getJson(): SceneDoc;
  /** Replace the scene. Nothing changes if the document does not validate. */
  loadJson(doc: unknown): { ok: boolean; errors: string[]; warnings: string[] };
  exportGlb(): Promise<ArrayBuffer>;
  exportObj(): string;
  fit(): void;
  setTheme(theme: ThemeChoice): void;
  /** Replace the theme tokens (colours, corner radius, font). Unknown or invalid values are dropped. */
  setThemeTokens(tokens: ThemeTokens): void;
  getThemeTokens(): ThemeTokens;
  /** The 3D engine, for advanced use (camera, picking, screen positions). Null until the 3D view has started. */
  engine(): Engine | null;
  /** Start a blank scene in place of this one. It is one undo step, and replaces the autosaved copy. */
  newScene(): void;
  /** Go back to the scene named by the `starter` or `src` option, as one undo step. False when there is none or it could not be loaded. */
  resetToStart(): Promise<boolean>;
  /** Remove the autosaved copy from this browser. The scene on screen is not touched. */
  clearAutosave(): void;
  /** The component packs the editor currently offers, in the order of the Insert panel. (Not called `packs`, which is a prop and would clash on the web component.) */
  listPacks(): Pack[];
}

export type ThemeChoice = 'light' | 'dark' | 'system';

export type { ThemeTokens };

export type PaletteItem = { kind: 'def'; def: ComponentDef } | { kind: 'tpl'; tpl: TemplateDef };

export interface UiState {
  /** Which canvas panes are shown: the left pane (plan or section), the 3D view, or both. */
  layout: 'split' | 'plan' | '3d';
  /** What the left pane shows. */
  pane: 'plan' | 'section';
  /** The view shown in the section pane (a component's `sections` id), and the component it is about. */
  section: string;
  sectionFocus: string | null;
  left: 'insert' | 'layers';
  tab: 'design' | 'parts' | 'data';
  importOpen: boolean;
  /** The theme editor is open. */
  themeOpen: boolean;
  commandOpen: boolean;
  assistantOpen: boolean;
  leftOpen: boolean;
  rightOpen: boolean;
  compact: boolean;
  /** Space bar held: left drag pans the plan. */
  space: boolean;
  /** The pan tool is switched on: left drag pans the plan. */
  hand: boolean;
  /** A palette item is being dragged; x and y are client coordinates. */
  drag: { item: PaletteItem; x: number; y: number } | null;
  toast: { id: number; msg: string; kind: 'info' | 'ok' | 'error' } | null;
}

export function createUi(): UiState {
  return shallowReactive<UiState>({
    layout: 'split', pane: 'plan', section: '', sectionFocus: null, left: 'insert', tab: 'design', importOpen: false, themeOpen: false, commandOpen: false, assistantOpen: false,
    leftOpen: true, rightOpen: true, compact: false, space: false, hand: false, drag: null, toast: null,
  });
}

export interface Bc {
  store: SceneStore;
  ui: UiState;
  /** The editor's root element. Popovers are placed inside it. */
  root: Ref<HTMLElement | null>;
  readonly: ComputedRef<boolean>;
  downloads: ComputedRef<boolean>;
  packs: ComputedRef<Pack[]>;
  /** The theme in effect right now. */
  dark: ComputedRef<boolean>;
  themeChoice: Ref<ThemeChoice>;
  setTheme(t: ThemeChoice): void;
  /** Theme tokens in effect: the colours, corner radius and font set in the theme editor or by the host. */
  themeTokens: Ref<ThemeTokens>;
  setThemeTokens(t: ThemeTokens): void;
  /** The host app fixed the font with the `fontFamily` prop, so the theme editor's font choice does nothing. */
  fontLocked: ComputedRef<boolean>;
  /** Goes up whenever the theme's colours change, so the 3D view re-reads them. */
  themeVersion: Ref<number>;
  assistant: ComputedRef<AssistantHandler | undefined>;
  toast(msg: string, kind?: 'info' | 'ok' | 'error'): void;
  /** Add a palette item to the scene at a plan point. Returns the new ids, or null if it could not be placed. */
  place(item: PaletteItem, at: Vec2, opts?: { step?: number; host?: Vec2 }): string[] | null;
  /** Ask the plan and the 3D view to frame the scene. */
  fitAll(): void;
  arm(item: PaletteItem): void;
  exportAs(kind: 'glb' | 'obj' | 'json'): Promise<void>;
}

const KEY: InjectionKey<Bc> = Symbol('buildcanvas');
export const provideBc = (bc: Bc) => provide(KEY, bc);
export function useBc(): Bc {
  const bc = inject(KEY);
  if (!bc) throw new Error('BuildCanvas component used outside of an editor.');
  return bc;
}

/**
 * One undo step for a continuous edit (a slider drag, a colour drag). Call start() when the gesture begins
 * and end() when it finishes; extra calls are ignored, so it is safe to wire to several events.
 */
export function useGesture(store: SceneStore) {
  let on = false;
  return {
    start() {
      if (on) return;
      on = true;
      store.begin();
    },
    end() {
      if (!on) return;
      on = false;
      store.commit();
    },
  };
}
