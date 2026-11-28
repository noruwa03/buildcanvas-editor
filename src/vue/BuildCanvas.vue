<script setup lang="ts">
import { computed, getCurrentInstance, nextTick, onBeforeUnmount, onMounted, ref, toRaw, watch } from 'vue';
import Icon from './ui/Icon.vue';
import Btn from './ui/Btn.vue';
import Segmented from './ui/Segmented.vue';
import Menu, { type MenuItem } from './ui/Menu.vue';
import CommandPalette, { type Command } from './ui/CommandPalette.vue';
import Kbd from './ui/Kbd.vue';
import TooltipLayer from './ui/TooltipLayer.vue';
import { createTooltips } from './ui/tooltip';
import InsertPanel from './panels/InsertPanel.vue';
import LayersPanel from './panels/LayersPanel.vue';
import DesignPanel from './panels/DesignPanel.vue';
import PartsPanel from './panels/PartsPanel.vue';
import DataPanel from './panels/DataPanel.vue';
import AssistantBar from './panels/AssistantBar.vue';
import PlanView from './canvas/PlanView.vue';
import LevelSwitcher from './canvas/LevelSwitcher.vue';
import SelectionBar from './canvas/SelectionBar.vue';
import SectionView from './canvas/SectionView.vue';
import PaneSwitch from './canvas/PaneSwitch.vue';
import Viewport3D from './canvas/Viewport3D.vue';
import ImportDialog from './ImportDialog.vue';
import { createUi, provideBc, type Bc, type EditorApi, type ImportSample, type PaletteItem, type ThemeChoice } from './context';
import ThemePanel from './panels/ThemePanel.vue';
import { isDefaultTheme, sanitizeTheme, themeVars, type ThemeTokens } from '../core/theme';
import { DEFAULT_FONT_URL, ensureFont, ensureStyles } from './styles';
import { copyText, downloadBlob } from './clipboard';
import { createStore } from '../core/store';
import { AUTOSAVE_DAYS, createAutosave, type AutosaveFailure } from '../core/autosave';
import { coerceLayout, panelMode, parseLayout, parseLayouts, type Layout } from '../core/embed';
import { buildStarter, getStarter } from '../starters';
import { flag } from '../core/flag';
import { createEcho } from '../core/echo';
import { getDef, getPacks, registerPack } from '../core/registry';
import { registerBuiltinPacks } from '../packs';
import { hostAt } from '../core/plan';
import { dropSpec } from '../core/drop';
import { levelAtElevation } from '../core/levels';
import { snapNum } from '../core/geom';
import { exportGLB, exportOBJ } from '../three/headless';
import type { AssistantHandler } from '../core/ops';
import type { Pack, SceneDoc, Vec2 } from '../core/types';
import { vTip } from './ui/tooltip';

/**
 * Attributes that are not props (class, style, id, aria-*) normally land on the component's root element. As a web
 * component they belong to the host element, which carries them already. Copying them onto the editor's own root as
 * well would let a page's inline `display: block` replace the editor's flex layout and leave the canvases at zero height.
 */
defineOptions({ inheritAttrs: false });
const inCustomElement = !!(getCurrentInstance() as unknown as { ce?: unknown } | null)?.ce; // Vue 3.5 sets `ce` on a component that is the body of a custom element

const props = withDefaults(
  defineProps<{
    /** The scene. Use with v-model. Replace the object to load a different scene. */
    modelValue?: SceneDoc | null;
    /** Extra component packs to register, on top of the built-in ones. */
    packs?: Pack[];
    /** Pack ids to show in the Insert panel, e.g. ['arch', 'oil']. Default: all registered packs. */
    domains?: string[];
    readonly?: boolean;
    /** Show the export and download buttons. On a web component `downloads="false"` switches it off too. */
    downloads?: boolean | string;
    /** Drawings offered in the import dialog. */
    samples?: ImportSample[];
    /** The view to open in: "plan", "split" (plan and 3D) or "3d". Also reads "plan only", "plan and 3d", "3d only". */
    layout?: string;
    /** The views people can choose from, separated by commas: "plan", "split", "3d". One value locks the view and hides the switch. Default: all three. */
    layouts?: string;
    /** The Insert panel: "open" (default), "closed" (starts hidden, a button opens it) or "off" (not there). */
    insertPanel?: string | boolean;
    /** The Details panel on the right: "open" (default), "closed" or "off". */
    detailPanel?: string | boolean;
    /** Show the top bar. Switch it off for a bare canvas: set the view and panels with the other options. */
    topBar?: boolean | string;
    /** A scene to open with: the address of a scene JSON file, for example "/scenes/house.json". Wins over `starter`. */
    src?: string;
    /** A scene to open with: the id of a built-in or registered starter, for example "benin-modern-house". */
    starter?: string;
    /** Keep the scene in this browser and bring it back next visit. On by default, off when readonly or when v-model provides the scene. */
    autosave?: boolean | string;
    /** Which saved scene this editor uses. Editors on one site that should not share a saved scene need different keys. */
    storageKey?: string;
    /** Days a saved scene is kept after the last change. Default 30. */
    autosaveDays?: number | string;
    /** Name shown in the top bar. Empty hides it. */
    brand?: string;
    /** Show the Import drawing button. */
    allowImport?: boolean | string;
    /** 'light', 'dark' or 'system'. Leave unset to let the person choose (it is remembered). */
    theme?: ThemeChoice;
    /** Stylesheet that provides the Satoshi font. '' skips it and uses the system font. */
    fontUrl?: string;
    /** Overrides the font stack, e.g. "'Inter', sans-serif". It wins over the font chosen in the theme editor. */
    fontFamily?: string;
    /** Colours, corner radius and font for the light and dark themes. Leave unset to let people style it (it is remembered). */
    themeTokens?: ThemeTokens;
    /** Show the theme editor in the Theme menu, so people can restyle the editor. */
    themeEditor?: boolean | string;
    /** Turns on the Ask AI box. Receives the prompt and the scene, returns operations to apply. */
    assistant?: AssistantHandler;
  }>(),
  { modelValue: null, packs: undefined, domains: undefined, readonly: false, downloads: true, samples: undefined, layout: 'split', layouts: undefined, insertPanel: 'open', detailPanel: 'open', topBar: true, src: undefined, starter: undefined, autosave: undefined, storageKey: 'default', autosaveDays: AUTOSAVE_DAYS, brand: 'BuildCanvas', allowImport: true, theme: undefined, fontUrl: DEFAULT_FONT_URL, fontFamily: undefined, themeTokens: undefined, themeEditor: true, assistant: undefined },
);

const emit = defineEmits<{
  'update:modelValue': [doc: SceneDoc];
  'update:theme': [theme: ThemeChoice];
  'update:themeTokens': [tokens: ThemeTokens];
  change: [doc: SceneDoc];
  select: [ids: string[]];
  ready: [api: EditorApi];
  /** A scene saved in this browser was brought back when the editor opened. */
  restore: [info: { savedAt: number; expiresAt: number }];
  /** The scene named by `src` or `starter` could not be loaded. */
  'load-error': [message: string];
}>();

const downloadsOn = computed(() => flag(props.downloads, true));
const importOn = computed(() => flag(props.allowImport, true));
const themeEditorOn = computed(() => flag(props.themeEditor, true));

registerBuiltinPacks();
const store = createStore();
const st = store.state;
const ui = createUi();

/* ---------- what visitors can see: views and panels ---------- */
const allowedLayouts = computed(() => parseLayouts(props.layouts));
const hasPlan = computed(() => allowedLayouts.value.some((l) => l !== '3d'));
const has3d = computed(() => allowedLayouts.value.some((l) => l !== 'plan'));
const wantedLayout = () => coerceLayout(parseLayout(props.layout) ?? 'split', allowedLayouts.value);
/** Switch view, to the closest allowed one when this one is not. */
function setLayout(l: Layout) {
  ui.layout = coerceLayout(l, allowedLayouts.value);
}
const insertMode = computed(() => panelMode(props.insertPanel));
const detailMode = computed(() => panelMode(props.detailPanel));
const topBarOn = computed(() => flag(props.topBar, true));
ui.layout = wantedLayout();
ui.leftOpen = insertMode.value === 'open';
ui.rightOpen = detailMode.value === 'open';

const root = ref<HTMLElement | null>(null);
const tips = createTooltips();

/**
 * Closing a dialog (import, the command palette) removes the element that had keyboard focus, and the browser drops focus on the page.
 * Ctrl+Z and the other shortcuts only reach the editor while it has focus, so give it back. Otherwise the first thing a person does
 * after an import they do not like, pressing Ctrl+Z, would do nothing.
 */
watch(
  () => [ui.importOpen, ui.commandOpen],
  ([imp, cmd], [wasImp, wasCmd]) => {
    if (!((wasImp && !imp) || (wasCmd && !cmd))) return;
    void nextTick(() => {
      const r = root.value;
      if (!r) return;
      const active = (r.getRootNode() as Document | ShadowRoot).activeElement;
      if (!active || active === document.body || !r.contains(active)) r.focus({ preventScroll: true });
    });
  },
);
const planPane = ref<HTMLElement | null>(null);
const viewPane = ref<HTMLElement | null>(null);
const plan = ref<InstanceType<typeof PlanView> | null>(null);
const section = ref<InstanceType<typeof SectionView> | null>(null);
const view3d = ref<InstanceType<typeof Viewport3D> | null>(null);

/* ---------- theme ---------- */
const THEME_KEY = 'buildcanvas:theme';
function storedTheme(): ThemeChoice | undefined {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' || v === 'system' ? v : undefined;
  } catch {
    return undefined;
  }
}
const themeChoice = ref<ThemeChoice>(props.theme ?? storedTheme() ?? 'light');
const sysDark = ref(false);
let mq: MediaQueryList | null = null;
const onMq = () => (sysDark.value = !!mq?.matches);
const dark = computed(() => themeChoice.value === 'dark' || (themeChoice.value === 'system' && sysDark.value));
const themeVersion = ref(0);
watch(() => props.theme, (t) => t && (themeChoice.value = t));
function setTheme(t: ThemeChoice) {
  themeChoice.value = t;
  emit('update:theme', t);
  if (props.theme === undefined) {
    try {
      localStorage.setItem(THEME_KEY, t);
    } catch {
      /* storage may be blocked */
    }
  }
}

/* Colours, corner radius and font: set by the host (prop) or by people in the theme editor, which are remembered. */
const TOKENS_KEY = 'buildcanvas:theme-tokens';
function storedTokens(): ThemeTokens {
  try {
    const v = localStorage.getItem(TOKENS_KEY);
    return v ? sanitizeTheme(JSON.parse(v)) : {};
  } catch {
    return {};
  }
}
const themeTokens = ref<ThemeTokens>(props.themeTokens ? sanitizeTheme(props.themeTokens) : storedTokens());
watch(
  () => props.themeTokens,
  (t) => {
    if (!t) return;
    themeTokens.value = sanitizeTheme(t);
    themeVersion.value++;
  },
  { deep: true },
);
function setThemeTokens(t: ThemeTokens) {
  const clean = sanitizeTheme(t);
  themeTokens.value = clean;
  themeVersion.value++;
  emit('update:themeTokens', clean);
  if (props.themeTokens !== undefined) return;
  try {
    if (isDefaultTheme(clean)) localStorage.removeItem(TOKENS_KEY);
    else localStorage.setItem(TOKENS_KEY, JSON.stringify(clean));
  } catch {
    /* storage may be blocked */
  }
}
const themeStyle = computed(() => {
  const vars = themeVars(themeTokens.value, dark.value);
  if (props.fontFamily) vars['--bc-font'] = props.fontFamily;
  return vars;
});
const themeItems = computed<MenuItem[]>(() => [
  ...(['light', 'dark', 'system'] as const).map((t) => ({ id: t, label: t[0]!.toUpperCase() + t.slice(1), icon: t === 'light' ? 'sun' : t === 'dark' ? 'moon' : 'monitor', check: themeChoice.value === t, run: () => setTheme(t) })),
  ...(themeEditorOn.value ? [{ id: 'sep', separator: true }, { id: 'customize', label: 'Customize theme…', icon: 'palette', run: () => (ui.themeOpen = !ui.themeOpen) }] : []),
]);

/* ---------- packs ---------- */
const packTick = ref(0);
function registerExtra() {
  for (const p of props.packs ?? []) registerPack(p);
  packTick.value++;
}
registerExtra();
watch(() => props.packs, registerExtra);
const packList = computed(() => {
  void packTick.value;
  const all = getPacks();
  return props.domains?.length ? all.filter((p) => props.domains!.includes(p.id)) : all;
});
const hasSection = computed(() => packList.value.some((p) => p.components.some((c) => c.zone === 'subsurface')));
/** The section pane takes more of the width when the 3D view is beside it, so its labels stay readable. */
const wide = computed(() => ui.pane === 'section' && ui.layout === 'split');

/* ---------- context for the child components ---------- */
let toastId = 0;
function toast(msg: string, kind: 'info' | 'ok' | 'error' = 'info') {
  const id = ++toastId;
  ui.toast = { id, msg, kind };
  window.setTimeout(() => {
    if (ui.toast?.id === id) ui.toast = null;
  }, 3600);
}

async function fitAll() {
  await nextTick();
  plan.value?.fit();
  view3d.value?.fit();
}

function place(item: PaletteItem, at: Vec2, opts: { step?: number; host?: Vec2 } = {}): string[] | null {
  if (props.readonly) return null;
  const step = opts.step ?? 0.1;
  const snap = (v: number) => (st.view.snap ? snapNum(v, step) : v);
  if (item.kind === 'tpl') {
    let ids: string[] = [];
    store.transact(() => {
      ids = item.tpl.create({ add: (s) => store.add(s), levelAbove: (n) => store.levelAbove(n) }, [snap(at[0]), snap(at[1])]);
    });
    store.select(ids);
    const zone = item.tpl.view?.zone;
    if (zone && st.view.zone === 'all' && zone !== 'all') {
      st.view.zone = zone;
      toast('Showing the surface equipment. Subsurface and All in the 3D toolbar show the well and the rock.');
    }
    return ids;
  }
  const host = item.def.kind === 'hosted' ? hostAt(store.activeList(), opts.host ?? at, 0.8) : null;
  const spec = dropSpec(item.def, at, snap, host, { entities: store.activeList(), levelHeight: store.levelById(st.activeLevel)?.height ?? 3 });
  if (!spec) {
    toast(`Drop the ${item.def.label.toLowerCase()} onto a wall.`);
    return null;
  }
  const made = store.add(spec);
  store.select([made.id]);
  return [made.id];
}

function arm(item: PaletteItem) {
  if (props.readonly) return;
  if (!hasPlan.value) {
    toast('Drag it onto the 3D view to place it.');
    return;
  }
  const t = st.tool;
  const same = item.kind === 'def' ? t.mode === 'draw' && t.type === item.def.type : t.mode === 'template' && t.id === item.tpl.id;
  if (same) {
    st.tool = { mode: 'select' };
    return;
  }
  st.tool = item.kind === 'def' ? { mode: 'draw', type: item.def.type } : { mode: 'template', id: item.tpl.id };
  store.clearSelection();
  if (ui.layout === '3d') setLayout('split');
  if (ui.pane === 'section') ui.pane = 'plan';
  if (ui.compact) ui.leftOpen = false;
}

const slug = computed(() => st.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'scene');
async function exportAs(kind: 'glb' | 'obj' | 'json') {
  try {
    if (kind === 'json') downloadBlob(new Blob([JSON.stringify(store.toJSON(), null, 2)], { type: 'application/json' }), `${slug.value}.json`);
    else if (kind === 'obj') downloadBlob(new Blob([exportOBJ(store)], { type: 'text/plain' }), `${slug.value}.obj`);
    else downloadBlob(new Blob([await exportGLB(store)], { type: 'model/gltf-binary' }), `${slug.value}.glb`);
    toast(`Saved ${slug.value}.${kind}`, 'ok');
  } catch (err) {
    toast(err instanceof Error ? err.message : 'Export failed', 'error');
  }
}

const bc: Bc = {
  store,
  ui,
  root,
  readonly: computed(() => props.readonly),
  downloads: downloadsOn,
  packs: packList,
  dark,
  themeChoice,
  setTheme,
  themeTokens,
  setThemeTokens,
  fontLocked: computed(() => !!props.fontFamily),
  themeVersion,
  assistant: computed(() => props.assistant),
  toast,
  place,
  fitAll: () => void fitAll(),
  arm,
  exportAs,
};
provideBc(bc);

/* ---------- the scene document in and out ---------- */
const echo = createEcho();
let loading = false;

function loadScene(doc: unknown) {
  loading = true;
  try {
    const v = store.load(doc);
    if (v.doc) echo.forget(); // a scene came in from outside: the document we last sent is no longer on screen
    return v;
  } finally {
    loading = false;
  }
}
function loadExternal(doc: SceneDoc | null | undefined) {
  if (!doc || echo.isEcho(toRaw(doc))) return; // our own document handed back (as the same object, a clone or a proxy)
  const v = loadScene(doc);
  if (!v.doc) {
    console.warn('[BuildCanvas] The scene was not loaded:', v.errors.join(' '));
    toast('That scene could not be loaded.', 'error');
    return;
  }
  if (v.warnings.length) console.warn('[BuildCanvas] The scene was loaded with repairs:', v.warnings.join(' '));
  void fitAll();
}
loadExternal(props.modelValue);
watch(() => props.modelValue, loadExternal);

let emitTimer = 0;
let dirty = false;
function flush() {
  window.clearTimeout(emitTimer);
  emitTimer = 0;
  if (!dirty) return;
  dirty = false;
  const doc = store.toJSON();
  echo.sent(doc);
  emit('update:modelValue', doc);
  emit('change', doc);
  autosaveSoon(doc);
}
function schedule() {
  dirty = true;
  if (!emitTimer) emitTimer = window.setTimeout(flush, 140);
}
const offChange = store.onChange(() => {
  if (!loading) schedule();
});
onBeforeUnmount(() => {
  offChange();
  flush();
  window.clearTimeout(emitTimer);
});

/* ---------- the scene to open with, and autosave ---------- */
/** Where this editor's scene comes from, as the host set it up. A saved copy belongs to one setup: a host that changes it gets its new scene. */
const startOrigin = computed(() => (props.src ? `src:${props.src}` : props.starter ? `starter:${props.starter}` : ''));
const starterIdOf = (origin: string) => (origin.startsWith('starter:') ? origin.slice(8) : undefined);
/** Off in readonly (nothing to save, and a visitor should see the host's scene) and when v-model provides the scene (the host keeps it). */
const autosaveOn = computed(() => flag(props.autosave, true) && !props.readonly && props.modelValue == null);
const autosaver = computed(() => createAutosave({ key: props.storageKey, days: props.autosaveDays }));
type SaveState = { kind: 'idle' } | { kind: 'saved'; at: number; expiresAt: number } | { kind: 'error'; reason: AutosaveFailure };
const saveState = ref<SaveState>({ kind: 'idle' });
const mounted = ref(false);
const sceneLoading = ref(false);

let saveTimer = 0;
let saveFirst = 0;
let pending: SceneDoc | null = null;
/** Save soon: after 0.7 s without changes, and never more than 4 s behind. */
function autosaveSoon(doc: SceneDoc) {
  if (!autosaveOn.value) return;
  pending = doc;
  const now = Date.now();
  if (!saveFirst) saveFirst = now;
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(autosaveNow, Math.max(0, Math.min(700, saveFirst + 4000 - now)));
}
function autosaveNow() {
  window.clearTimeout(saveTimer);
  saveTimer = 0;
  saveFirst = 0;
  const doc = pending;
  pending = null;
  if (!doc || !autosaveOn.value) return;
  const r = autosaver.value.write(doc, startOrigin.value);
  saveState.value = r.ok ? { kind: 'saved', at: r.savedAt, expiresAt: r.expiresAt } : { kind: 'error', reason: r.reason };
}
/** The scene was swapped for another one (new, starter, example): the saved copy is replaced now, not after the next edit. */
function autosaveScene() {
  if (!autosaveOn.value) return;
  pending = store.toJSON();
  autosaveNow();
}
function onPageHide() {
  flush();
  autosaveNow();
}
function onVisibility() {
  if (document.visibilityState === 'hidden') onPageHide();
}

const failLoad = (message: string) => {
  console.warn('[BuildCanvas]', message);
  toast(message, 'error');
  emit('load-error', message);
};
/** Swap the whole scene for another document as one undo step, and tell the host. */
function replaceScene(doc: unknown) {
  const v = store.replace(doc);
  if (v.doc) echo.forget();
  return v;
}

let startTicket = 0;
/** The scene the host set the editor up with (`src` or `starter`), as a document. */
async function fetchStart(): Promise<{ doc: unknown; zone?: 'all' | 'surface' | 'subsurface' } | null> {
  if (props.src) {
    const url = props.src;
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`.trim());
      return { doc: await res.json() };
    } catch (e) {
      failLoad(`The scene at ${url} could not be loaded (${e instanceof Error ? e.message : 'unknown error'}).`);
      return null;
    }
  }
  const starter = getStarter(props.starter);
  const doc = starter ? buildStarter(starter.id) : null;
  if (!starter || !doc) {
    failLoad(`There is no starter called "${props.starter}".`);
    return null;
  }
  return { doc, zone: starter.zone };
}
/** Open the scene the host set up. `load` at start-up (no undo history), `replace` when a person or the host asks for it again. */
async function openStart(mode: 'load' | 'replace'): Promise<boolean> {
  if (!startOrigin.value) return false;
  const ticket = ++startTicket;
  sceneLoading.value = !!props.src;
  let got: Awaited<ReturnType<typeof fetchStart>> = null;
  try {
    got = await fetchStart();
  } finally {
    if (ticket === startTicket) sceneLoading.value = false;
  }
  if (!got || ticket !== startTicket) return false; // failed, or a newer request took over
  const v = mode === 'replace' ? replaceScene(got.doc) : loadScene(got.doc);
  if (!v.doc) {
    failLoad(`That scene could not be loaded: ${v.errors.join(' ')}`);
    return false;
  }
  if (v.warnings.length) console.warn('[BuildCanvas] The scene was loaded with repairs:', v.warnings.join(' '));
  st.view.zone = got.zone ?? 'all';
  if (mode === 'replace') autosaveScene();
  void fitAll();
  return true;
}
function newScene() {
  if (props.readonly) return;
  startTicket++; // drop a start scene that is still on its way
  sceneLoading.value = false;
  const v = replaceScene({ schema: 'buildcanvas.scene', version: 1, unit: 'm', entities: [], meta: { name: 'Untitled scene' } });
  if (!v.doc) return;
  st.view.zone = 'all';
  autosaveScene();
  void fitAll();
}
async function resetToStart(): Promise<boolean> {
  if (props.readonly || !startOrigin.value) return false;
  return openStart('replace');
}
function clearSaved() {
  autosaver.value.clear();
  saveState.value = { kind: 'idle' };
}

const ago = (ms: number) => {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} minute${m === 1 ? '' : 's'} ago`;
  const h = Math.round(m / 60);
  if (h < 36) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.round(h / 24);
  return `${d} days ago`;
};
const when = (ms: number) => {
  const d = new Date(ms);
  const sameDay = d.toDateString() === new Date().toDateString();
  return d.toLocaleString([], sameDay ? { hour: 'numeric', minute: '2-digit' } : { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
};

/** What to show when the editor opens: the saved copy of the last visit, else the scene the host set up, else an empty scene. */
async function startScene() {
  if (props.modelValue != null) return; // the host handed us the scene
  if (autosaveOn.value) {
    const rec = autosaver.value.read();
    // A saved copy belongs to one setup. If the host now asks for another scene, that scene wins and replaces the copy once someone edits it.
    if (rec && (!startOrigin.value || rec.origin === startOrigin.value)) {
      const v = loadScene(rec.doc);
      if (v.doc) {
        st.view.zone = getStarter(starterIdOf(rec.origin))?.zone ?? 'all';
        saveState.value = { kind: 'saved', at: rec.savedAt, expiresAt: rec.expiresAt };
        void fitAll();
        toast(`Picked up where you left off (saved ${ago(rec.savedAt)}).`);
        emit('restore', { savedAt: rec.savedAt, expiresAt: rec.expiresAt });
        return;
      }
      autosaver.value.clear(); // this version cannot read it
    }
    if (!autosaver.value.available) saveState.value = { kind: 'error', reason: 'blocked' };
  }
  await openStart('load');
}
// The host changed the start scene while the editor is open: that is a new scene, so it replaces the saved copy too.
watch(startOrigin, (now, before) => {
  if (!mounted.value || now === before || props.modelValue != null) return;
  if (now) void openStart('replace');
  else newScene();
});
const autosaveActive = computed(() => mounted.value && autosaveOn.value);
const saveLabel = computed(() => (saveState.value.kind === 'saved' ? 'Saved' : saveState.value.kind === 'error' ? 'Not saved' : 'Autosave on'));
const saveIcon = computed(() => (saveState.value.kind === 'saved' ? 'cloud-check' : saveState.value.kind === 'error' ? 'cloud-off' : 'cloud'));
const saveTip = computed(() => {
  const s = saveState.value;
  const days = autosaver.value.days;
  if (s.kind === 'saved') return { text: `Autosaved ${when(s.at)}`, desc: `Kept in this browser for ${days} days after your last change.` };
  if (s.kind === 'error') {
    return { text: 'Not saved', desc: s.reason === 'full' ? 'This scene is too big to keep in the browser. Export it to keep a copy.' : 'This browser is not letting the page store anything, so changes are lost when you leave.' };
  }
  return { text: 'Autosave is on', desc: `Your changes are kept in this browser for ${days} days.` };
});
const sceneItems = computed<MenuItem[]>(() => [
  { id: 'new', label: 'New blank scene', icon: 'file-plus', run: () => (newScene(), toast('Started a blank scene. Undo brings the last one back.', 'ok')) },
  ...(startOrigin.value ? [{ id: 'reset', label: 'Reset to the starter', icon: 'rotate-ccw', run: () => void resetToStart().then((ok) => ok && toast('Back to the starter. Undo brings your changes back.', 'ok')) }] : []),
  { id: 'sep', separator: true },
  { id: 'clear', label: 'Clear the saved copy', icon: 'eraser', disabled: saveState.value.kind !== 'saved', run: () => (clearSaved(), toast('Removed the saved copy from this browser. The scene on screen stays as it is.', 'ok')) },
]);

watch(() => st.selection.join('|'), () => {
  emit('select', [...st.selection]);
  // Picking something on another floor (in 3D, or from the Layers list) takes you to that floor.
  const first = store.get(st.selection[0] ?? '');
  if (first && !store.onActiveLevel(first)) store.setActiveLevel(store.levelIdOf(first));
  if (st.selection.length && ui.tab === 'data') ui.tab = 'design';
});

const api: EditorApi = {
  store,
  getJson: () => store.toJSON(),
  loadJson(doc) {
    const v = loadScene(doc);
    if (v.doc) {
      autosaveScene(); // a scene the host loads replaces the saved one
      void fitAll();
    }
    return { ok: !!v.doc, errors: v.errors, warnings: v.warnings };
  },
  newScene,
  resetToStart,
  clearAutosave: clearSaved,
  exportGlb: () => exportGLB(store),
  exportObj: () => exportOBJ(store),
  fit: () => void fitAll(),
  setTheme,
  setThemeTokens,
  getThemeTokens: () => themeTokens.value,
  engine: () => view3d.value?.engine() ?? null,
  listPacks: () => packList.value,
};
defineExpose(api);

function onName(e: Event) {
  const v = (e.target as HTMLInputElement).value.trim();
  st.name = v || 'Untitled scene';
  schedule();
}

/* ---------- dragging from the Insert panel ---------- */
function isOver(el: HTMLElement | null, x: number, y: number) {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}
function onPaletteDrop(item: PaletteItem, x: number, y: number) {
  if (props.readonly) return;
  if (plan.value && ui.pane === 'plan' && isOver(planPane.value, x, y)) {
    place(item, plan.value.screenToWorld(x, y), { step: plan.value.gridStep() });
  } else if (view3d.value && isOver(viewPane.value, x, y)) {
    const hit = view3d.value.surfaceHit(x, y);
    if (hit) {
      // Dropping on an upper floor puts the item on that level.
      store.setActiveLevel(levelAtElevation(st.levels, hit.y));
      place(item, hit.at, { step: 0.1 });
    } else toast('Drop it onto the floor or a wall in the 3D view.');
  }
}
const dragLabel = computed(() => (ui.drag ? (ui.drag.item.kind === 'def' ? ui.drag.item.def.label : ui.drag.item.tpl.label) : ''));
const dragIcon = computed(() => (ui.drag ? (ui.drag.item.kind === 'def' ? ui.drag.item.def.icon : ui.drag.item.tpl.icon) : ''));
const ghostStyle = computed(() => {
  const d = ui.drag;
  const r = root.value?.getBoundingClientRect();
  return d && r ? { left: d.x - r.left + 12 + 'px', top: d.y - r.top + 12 + 'px' } : {};
});

/* ---------- keyboard ---------- */
function onKey(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null;
  const typing = !!t && (t.matches('input:not([type=range]):not([type=checkbox]), textarea, select') || t.isContentEditable);
  const mod = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();
  if (mod && k === 'k') {
    e.preventDefault();
    ui.commandOpen = !ui.commandOpen;
    return;
  }
  if (e.key === 'Escape') {
    if (ui.importOpen || ui.commandOpen) return;
    if (ui.themeOpen) {
      ui.themeOpen = false;
      return;
    }
    if (ui.assistantOpen) {
      ui.assistantOpen = false;
      return;
    }
    if (typing) {
      t!.blur();
      root.value?.focus({ preventScroll: true });
      return;
    }
    if (plan.value?.cancelDraw()) return e.preventDefault();
    if (st.selection.length) store.clearSelection();
    return;
  }
  if (ui.importOpen || ui.commandOpen || typing) return;
  if (k === ' ' && !t?.closest('button, a, [role="tab"]')) {
    e.preventDefault();
    ui.space = true;
    return;
  }
  if (mod && k === 'j' && props.assistant) {
    e.preventDefault();
    ui.assistantOpen = !ui.assistantOpen;
    return;
  }
  if (e.key === 'PageUp' || e.key === 'PageDown') {
    e.preventDefault();
    stepLevel(e.key === 'PageUp' ? 1 : -1);
    return;
  }
  if (props.readonly) {
    if (k === 'f' && !mod) void fitAll();
    return;
  }
  if (mod && k === 'z') {
    e.preventDefault();
    if (e.shiftKey) store.redo();
    else store.undo();
  } else if (mod && k === 'y') {
    e.preventDefault();
    store.redo();
  } else if (mod && k === 'd') {
    e.preventDefault();
    if (st.selection.length) store.select(store.duplicate([...st.selection]));
  } else if (mod && k === 'a') {
    e.preventDefault();
    store.select(store.activeList().filter((x) => !x.hidden).map((x) => x.id));
  } else if ((k === 'delete' || k === 'backspace') && st.selection.length) {
    e.preventDefault();
    store.remove([...st.selection]);
  } else if (k === 'enter') {
    if (plan.value?.finishDraw()) e.preventDefault();
  } else if (k === 'f' && !mod) {
    void fitAll();
  } else if (k === 'v' && !mod) {
    st.tool = { mode: 'select' };
    ui.hand = false;
  } else if (k === 'r' && !mod) {
    rotateSelection(e.shiftKey ? -90 : 90);
  } else if ((k === '[' || k === ']') && !mod) {
    rotateSelection(k === ']' ? 15 : -15);
  } else if (k === 'h' && !mod) {
    ui.hand = !ui.hand;
  } else if (k.startsWith('arrow') && st.selection.length && !mod) {
    e.preventDefault();
    const s = e.shiftKey ? 0.5 : 0.05;
    const dx = k === 'arrowleft' ? -s : k === 'arrowright' ? s : 0;
    const dy = k === 'arrowup' ? -s : k === 'arrowdown' ? s : 0;
    store.moveBy([...st.selection], dx, dy);
  }
}
function rotateSelection(deg: number) {
  const ids = st.selection.filter((id) => {
    const e = store.get(id);
    return !!e && !e.locked && getDef(e.type)?.kind !== 'hosted';
  });
  if (ids.length) store.rotateBy(ids, deg);
}
function stepLevel(d: number) {
  const l = st.levels[store.activeLevelIndex() + d];
  if (l) store.setActiveLevel(l.id);
}

/* ---------- +/- zoom on whichever canvas the pointer is over ---------- */
let hoverPane: 'plan' | '3d' | null = null;
function onHoverKey(e: KeyboardEvent) {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || !hoverPane || ui.importOpen || ui.commandOpen) return;
  const t = (e.composedPath()[0] ?? e.target) as HTMLElement | null;
  if (t && (t.matches?.('input:not([type=range]):not([type=checkbox]), textarea, select') || t.isContentEditable)) return;
  const zin = e.key === '+' || e.key === '=' || e.key === 'Add';
  const zout = e.key === '-' || e.key === '_' || e.key === 'Subtract';
  if (!zin && !zout) return;
  e.preventDefault();
  e.stopPropagation();
  const k = zin ? 1.25 : 0.8;
  if (hoverPane === 'plan') (ui.pane === 'section' ? section.value : plan.value)?.zoomAtCursor(k);
  else view3d.value?.zoomBy(k);
}
function enterPane(p: 'plan' | '3d') {
  if (!hoverPane) document.addEventListener('keydown', onHoverKey, true);
  hoverPane = p;
}
function leavePane() {
  hoverPane = null;
  document.removeEventListener('keydown', onHoverKey, true);
}
onBeforeUnmount(leavePane);

function onKeyUp(e: KeyboardEvent) {
  if (e.key === ' ') ui.space = false;
}
function onFocusOut(e: FocusEvent) {
  if (!root.value?.contains(e.relatedTarget as Node | null)) ui.space = false;
}
function onRootDown(e: PointerEvent) {
  const t = e.target as HTMLElement;
  if (!t.closest('input, textarea, select, button, [tabindex="-1"], [tabindex="0"]')) root.value?.focus({ preventScroll: true });
}

/* ---------- size and layout ---------- */
let ro: ResizeObserver | null = null;
function measure() {
  const w = root.value?.getBoundingClientRect().width ?? 0;
  const compact = w > 0 && w < 860;
  if (compact !== ui.compact) {
    ui.compact = compact;
    ui.leftOpen = !compact && insertMode.value === 'open';
    ui.rightOpen = !compact && detailMode.value === 'open';
    if (compact && ui.layout === 'split') setLayout(allowedLayouts.value.includes('plan') ? 'plan' : '3d');
  }
}
onMounted(() => {
  mounted.value = true;
  window.addEventListener('pagehide', onPageHide);
  document.addEventListener('visibilitychange', onVisibility);
  tips.attach(root.value!);
  ensureStyles(root.value!);
  ensureFont(props.fontUrl);
  measure();
  ro = new ResizeObserver(measure);
  ro.observe(root.value!);
  mq = window.matchMedia?.('(prefers-color-scheme: dark)') ?? null;
  onMq();
  mq?.addEventListener?.('change', onMq);
  void startScene();
  emit('ready', api);
});
onBeforeUnmount(() => {
  autosaveNow(); // the unmount hook above has already flushed the last change into it
  window.removeEventListener('pagehide', onPageHide);
  document.removeEventListener('visibilitychange', onVisibility);
  tips.detach();
  ro?.disconnect();
  mq?.removeEventListener?.('change', onMq);
});
watch(() => props.fontUrl, (u) => ensureFont(u));
watch(() => props.layout, () => (ui.layout = wantedLayout()));
watch(allowedLayouts, () => setLayout(ui.layout));
watch(insertMode, (m) => (ui.leftOpen = m === 'open' && !ui.compact));
watch(detailMode, (m) => (ui.rightOpen = m === 'open' && !ui.compact));
watch(() => props.readonly, (r) => {
  if (r) st.tool = { mode: 'select' };
});
// The 3D pane is rebuilt when it becomes visible, so re-frame once it has a size.
watch(() => [ui.layout, ui.pane], () => void fitAll());

/* ---------- top bar and command palette ---------- */
const layouts = [
  { value: 'plan', icon: 'panel-left', title: 'Plan only' },
  { value: 'split', icon: 'columns-2', title: 'Plan and 3D' },
  { value: '3d', icon: 'box', title: '3D only' },
];
const layoutOptions = computed(() => layouts.filter((l) => allowedLayouts.value.includes(l.value as Layout)));
const exportItems = computed<MenuItem[]>(() => [
  { id: 'glb', label: '3D model (.glb)', icon: 'box', run: () => void exportAs('glb') },
  { id: 'obj', label: 'Wavefront (.obj)', icon: 'boxes', run: () => void exportAs('obj') },
  { id: 'json', label: 'Scene (.json)', icon: 'braces', run: () => void exportAs('json') },
  { id: 'sep', separator: true },
  { id: 'copy', label: 'Copy scene JSON', icon: 'copy', run: async () => toast((await copyText(JSON.stringify(store.toJSON(), null, 2))) ? 'Scene JSON copied' : 'Could not copy', 'ok') },
]);

const commands = computed<Command[]>(() => {
  const out: Command[] = [];
  const act = (id: string, title: string, icon: string, run: () => void, hint?: string, keywords = '') => out.push({ id, title, group: 'Actions', icon, run, ...(hint ? { hint } : {}), keywords });
  if (!props.readonly) {
    act('undo', 'Undo', 'undo-2', () => store.undo(), 'Ctrl Z');
    act('redo', 'Redo', 'redo-2', () => store.redo(), 'Ctrl Shift Z');
    if (importOn.value) act('import', 'Import a drawing…', 'upload', () => (ui.importOpen = true), '', 'floor plan dxf image');
  }
  act('fit', 'Fit the scene', 'maximize', () => void fitAll(), 'F');
  act('theme-light', 'Theme: light', 'sun', () => setTheme('light'));
  act('theme-dark', 'Theme: dark', 'moon', () => setTheme('dark'));
  act('theme-system', 'Theme: follow the system', 'monitor', () => setTheme('system'));
  if (themeEditorOn.value) act('theme-edit', 'Theme: customize colours, corners and font', 'palette', () => (ui.themeOpen = true));
  for (const l of layoutOptions.value) if (allowedLayouts.value.length > 1) act('layout-' + l.value, l.value === 'plan' ? 'Show the plan only' : l.value === 'split' ? 'Show plan and 3D' : 'Show 3D only', l.icon, () => setLayout(l.value as Layout));
  act('xray', 'Toggle x-ray', 'scan-eye', () => (st.view.xray = !st.view.xray));
  act('edges', 'Toggle edges', 'cuboid', () => (st.view.edges = !st.view.edges));
  act('grid', 'Toggle grid', 'grid-3x3', () => (st.view.grid = !st.view.grid));
  if (leftAvailable.value) act('left', 'Show or hide the Insert panel', 'panel-left', () => (ui.leftOpen = !ui.leftOpen));
  if (rightAvailable.value) {
    act('right', 'Show or hide the Details panel', 'panel-right', () => (ui.rightOpen = !ui.rightOpen));
    act('data', 'Open scene data', 'braces', () => ((ui.tab = 'data'), (ui.rightOpen = true)));
  }
  if (!props.readonly) {
    act('scene-new', 'New blank scene', 'file-plus', () => (newScene(), toast('Started a blank scene. Undo brings the last one back.', 'ok')), '', 'clear empty start over');
    if (startOrigin.value) act('scene-reset', 'Reset to the starter scene', 'rotate-ccw', () => void resetToStart().then((ok) => ok && toast('Back to the starter. Undo brings your changes back.', 'ok')), '', 'start over original');
    if (autosaveActive.value && saveState.value.kind === 'saved') act('autosave-clear', 'Clear the autosaved copy', 'eraser', () => (clearSaved(), toast('Removed the saved copy from this browser. The scene on screen stays as it is.', 'ok')), '', 'forget remove saved');
  }
  if (downloadsOn.value) {
    act('glb', 'Export 3D model (.glb)', 'download', () => void exportAs('glb'));
    act('obj', 'Export Wavefront (.obj)', 'download', () => void exportAs('obj'));
    act('json', 'Export scene (.json)', 'download', () => void exportAs('json'));
  }
  if (props.assistant) act('ai', 'Ask the assistant', 'sparkles', () => (ui.assistantOpen = true), 'Ctrl J');
  for (const l of st.levels) act('lvl-' + l.id, `Go to level: ${l.name}`, 'layers', () => store.setActiveLevel(l.id), '', 'floor storey');
  if (!props.readonly) {
    act('lvl-add', 'Add a level above', 'plus', () => void store.addLevel(), '', 'floor storey upstairs');
    act('lvl-copy', 'Copy this floor up to a new level', 'copy-plus', () => void store.addLevel({ copy: true }), '', 'floor storey upstairs duplicate');
    act('rot-r', 'Rotate selection 90° clockwise', 'rotate-cw', () => rotateSelection(90), 'R');
    act('rot-l', 'Rotate selection 90° anticlockwise', 'rotate-ccw', () => rotateSelection(-90), 'Shift R');
  }
  act('lv-all', '3D: show all levels', 'layers', () => (st.view.levels = 'all'));
  act('lv-upto', '3D: show this level and below', 'layers', () => (st.view.levels = 'upto'));
  act('lv-only', '3D: show only this level', 'layers', () => (st.view.levels = 'only'));
  if (!props.readonly) {
    for (const p of packList.value) for (const def of p.components) out.push({ id: 'add-' + def.type, title: `Insert ${def.label.toLowerCase()}`, group: 'Insert', icon: def.icon, hint: p.label, keywords: `${def.category} ${(def.tags ?? []).join(' ')}`, run: () => arm({ kind: 'def', def }) });
  }
  for (const e of store.list()) out.push({ id: 'sel-' + e.id, title: e.name ?? e.id.replace('_', ' '), group: 'Scene', icon: 'mouse-pointer-2', keywords: e.type, run: () => store.select([e.id]) });
  return out;
});
const showTools = computed(() => !props.readonly);
const leftAvailable = computed(() => showTools.value && insertMode.value !== 'off');
const rightAvailable = computed(() => detailMode.value !== 'off');
</script>

<template>
  <div
    ref="root"
    class="bc-root"
    :class="{ 'bc-dark': dark }"
    :style="themeStyle"
    tabindex="0"
    role="application"
    aria-label="BuildCanvas editor"
    @keydown="onKey"
    @keyup="onKeyUp"
    @focusout="onFocusOut"
    @pointerdown="onRootDown"
    v-bind="inCustomElement ? {} : $attrs"
  >
    <!-- top bar -->
    <header v-if="topBarOn" class="flex h-11 shrink-0 items-center gap-1 border-b border-line bg-surface px-2">
      <Btn v-if="leftAvailable" icon :active="ui.leftOpen" v-tip="'Toggle the Insert panel'" aria-label="Toggle the Insert panel" @click="ui.leftOpen = !ui.leftOpen"><Icon name="panel-left" :size="16" /></Btn>
      <div v-if="brand" class="ml-1 flex items-center gap-1.5 text-[13px] font-semibold text-ink" :class="ui.compact ? 'hidden' : ''">
        <span class="grid h-6 w-6 place-items-center rounded-md bg-ink text-bg"><Icon name="cuboid" :size="14" /></span>
        <span>{{ brand }}</span><span class="text-ink-3">/</span>
      </div>
      <input class="h-7 min-w-0 max-w-[220px] flex-1 rounded-md border border-transparent bg-transparent px-1.5 text-[13px] font-medium text-ink hover:border-line focus:border-line-strong focus:bg-sunken" type="text" :value="st.name" :disabled="readonly" aria-label="Scene name" @change="onName" />
      <Menu v-if="autosaveActive" :items="sceneItems" placement="bottom-start">
        <template #trigger="{ toggle }">
          <Btn size="xs" class="!px-1.5" :class="saveState.kind === 'error' ? '!text-ink-3' : ''" v-tip="saveTip" :aria-label="saveLabel + '. Scene options'" @click="toggle">
            <Icon :name="saveIcon" :size="14" :class="saveState.kind === 'saved' ? 'text-accent' : ''" />
            <span :class="ui.compact ? 'hidden' : ''">{{ saveLabel }}</span>
          </Btn>
        </template>
      </Menu>

      <template v-if="showTools">
        <span class="mx-1 h-4 w-px bg-line" />
        <Btn icon :disabled="!store.canUndo.value" v-tip="{ text: 'Undo', keys: 'Mod+Z' }" aria-label="Undo" @click="store.undo()"><Icon name="undo-2" :size="16" /></Btn>
        <Btn icon :disabled="!store.canRedo.value" v-tip="{ text: 'Redo', keys: 'Mod+Shift+Z' }" aria-label="Redo" @click="store.redo()"><Icon name="redo-2" :size="16" /></Btn>
      </template>

      <div class="flex-1" />

      <Segmented v-if="allowedLayouts.length > 1" :model-value="ui.layout" :options="layoutOptions" label="View layout" @update:model-value="setLayout($event as Layout)" />

      <div class="flex-1" />

      <Btn v-if="showTools && importOn" :class="ui.compact ? '!px-0 w-7' : ''" v-tip="{ text: 'Import a drawing', desc: 'Turn a floor plan or CAD drawing into walls.' }" @click="ui.importOpen = true"><Icon name="upload" :size="15" /><span :class="ui.compact ? 'hidden' : ''">Import</span></Btn>
      <Menu v-if="downloadsOn" :items="exportItems">
        <template #trigger="{ toggle }"><Btn :class="ui.compact ? '!px-0 w-7' : ''" v-tip="'Export'" @click="toggle"><Icon name="download" :size="15" /><span :class="ui.compact ? 'hidden' : ''">Export</span></Btn></template>
      </Menu>
      <Btn v-if="assistant && showTools" :active="ui.assistantOpen" v-tip="{ text: 'Ask the assistant', keys: 'Mod+J' }" @click="ui.assistantOpen = !ui.assistantOpen"><Icon name="sparkles" :size="15" class="text-accent" /><span :class="ui.compact ? 'hidden' : ''">Ask AI</span></Btn>
      <Btn icon v-tip="{ text: 'Search and commands', keys: 'Mod+K' }" aria-label="Search and commands" @click="ui.commandOpen = true"><Icon name="command" :size="15" /></Btn>
      <Menu :items="themeItems">
        <template #trigger="{ toggle }"><Btn icon v-tip="'Theme'" aria-label="Theme" @click="toggle"><Icon :name="dark ? 'moon' : 'sun'" :size="16" /></Btn></template>
      </Menu>
      <Btn v-if="rightAvailable" icon :active="ui.rightOpen" v-tip="'Toggle the details panel'" aria-label="Toggle the details panel" @click="ui.rightOpen = !ui.rightOpen"><Icon name="panel-right" :size="16" /></Btn>
    </header>

    <div class="relative min-h-0 flex-1">
     <div class="absolute inset-0 flex">
      <!-- left: insert + layers -->
      <aside v-if="leftAvailable" v-show="ui.leftOpen" class="flex w-[264px] shrink-0 flex-col border-r border-line bg-surface" :class="ui.compact ? 'absolute inset-y-0 left-0 z-20 shadow-pop' : ''" aria-label="Components">
        <div class="flex shrink-0 gap-1 border-b border-line px-2.5 pt-2" role="tablist">
          <button v-for="t in [{ id: 'insert', label: 'Insert', icon: 'plus' }, { id: 'layers', label: 'Layers', icon: 'layers' }]" :key="t.id" type="button" role="tab" :aria-selected="ui.left === t.id" class="-mb-px flex h-8 cursor-pointer items-center gap-1.5 border-b-2 px-2 text-xs font-semibold" :class="ui.left === t.id ? 'border-ink text-ink' : 'border-transparent text-ink-3 hover:text-ink'" @click="ui.left = t.id as 'insert' | 'layers'"><Icon :name="t.icon" :size="14" />{{ t.label }}</button>
        </div>
        <InsertPanel v-if="ui.left === 'insert'" @drop="onPaletteDrop" @arm="arm" />
        <LayersPanel v-else />
      </aside>

      <!-- canvas -->
      <main class="relative flex min-w-0 flex-1">
        <div v-if="hasPlan" v-show="ui.layout !== '3d'" ref="planPane" class="relative min-w-0 overflow-hidden" :class="[ui.layout === 'split' ? 'border-r border-line' : '', wide ? 'flex-[3]' : 'flex-1']" @pointerenter="enterPane('plan')" @pointerleave="leavePane">
          <PlanView v-show="ui.pane === 'plan'" ref="plan" />
          <SectionView v-if="ui.pane === 'section'" ref="section" />
          <div v-if="ui.pane === 'plan'" class="pointer-events-none absolute left-3 top-3 flex flex-col items-start gap-2">
            <div v-if="hasSection" class="pointer-events-auto"><PaneSwitch /></div>
            <span v-else class="rounded-md border border-line bg-raised px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-ink-3 shadow-float">Plan</span>
            <LevelSwitcher />
          </div>
          <div v-if="ui.pane === 'plan'" class="pointer-events-none absolute inset-x-0 bottom-14 flex justify-center"><SelectionBar /></div>
        </div>
        <div v-if="has3d" v-show="ui.layout !== 'plan'" ref="viewPane" class="relative min-w-0 overflow-hidden" :class="wide ? 'flex-[2]' : 'flex-1'" @pointerenter="enterPane('3d')" @pointerleave="leavePane">
          <Viewport3D ref="view3d" />
          
        </div>
        <AssistantBar v-if="ui.assistantOpen && assistant" />
        <div v-if="sceneLoading" class="absolute inset-0 z-10 grid place-items-center bg-bg/70" role="status" aria-live="polite">
          <div class="flex items-center gap-2 rounded-lg border border-line bg-raised px-3 py-2 text-[13px] font-medium text-ink shadow-float"><Icon name="loader-circle" :size="15" class="animate-spin text-accent" />Loading the scene…</div>
        </div>
      </main>

      <!-- right: design, parts, data -->
      <aside v-if="rightAvailable" v-show="ui.rightOpen" class="flex w-[300px] shrink-0 flex-col border-l border-line bg-surface" :class="ui.compact ? 'absolute inset-y-0 right-0 z-20 shadow-pop' : ''" aria-label="Details">
        <div class="flex shrink-0 gap-1 border-b border-line px-2.5 pt-2" role="tablist">
          <button v-for="t in [{ id: 'design', label: 'Design', icon: 'palette' }, { id: 'parts', label: 'Parts', icon: 'boxes' }, { id: 'data', label: 'Data', icon: 'braces' }]" :key="t.id" type="button" role="tab" :aria-selected="ui.tab === t.id" class="-mb-px flex h-8 cursor-pointer items-center gap-1.5 border-b-2 px-2 text-xs font-semibold" :class="ui.tab === t.id ? 'border-ink text-ink' : 'border-transparent text-ink-3 hover:text-ink'" @click="ui.tab = t.id as 'design' | 'parts' | 'data'"><Icon :name="t.icon" :size="14" />{{ t.label }}</button>
        </div>
        <DesignPanel v-if="ui.tab === 'design'" />
        <PartsPanel v-else-if="ui.tab === 'parts'" />
        <DataPanel v-else />
      </aside>
     </div>
    </div>

    <ThemePanel v-if="ui.themeOpen && themeEditorOn" />
    <ImportDialog v-if="ui.importOpen" :samples="samples" @close="ui.importOpen = false" />
    <CommandPalette v-if="ui.commandOpen" :commands="commands" @close="ui.commandOpen = false" />

    <div v-if="ui.drag" class="pointer-events-none absolute z-50 flex items-center gap-2 rounded-lg border border-accent bg-raised px-2.5 py-1.5 text-xs font-medium shadow-pop" :style="ghostStyle"><Icon :raw="dragIcon" :size="15" class="text-accent" /><span>{{ dragLabel }}</span></div>
    <div v-if="ui.toast" :key="ui.toast.id" class="animate-pop pointer-events-none absolute bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-lg px-3.5 py-2 text-[13px] font-medium shadow-pop" :class="ui.toast.kind === 'error' ? 'bg-danger text-white' : ui.toast.kind === 'ok' ? 'bg-ink text-bg' : 'bg-ink text-bg'" role="status">{{ ui.toast.msg }}</div>
    <TooltipLayer :tips="tips" :root="root" />
  </div>
</template>
