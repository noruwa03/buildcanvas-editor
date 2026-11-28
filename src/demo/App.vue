<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import BuildCanvas from '../vue/BuildCanvas.vue';
import Btn from '../vue/ui/Btn.vue';
import Icon from '../vue/ui/Icon.vue';
import TooltipLayer from '../vue/ui/TooltipLayer.vue';
import { createTooltips, vTip } from '../vue/ui/tooltip';
import type { ThemeChoice, ImportSample, EditorApi } from '../vue/context';
import { registerBuiltinPacks } from '../packs';
import { getStarter, getStarters } from '../starters';
import { createAutosave, readAutosave } from '../core/autosave';
import ExamplePicker from './ExamplePicker.vue';
import EmbedOptions, { type EmbedState } from './EmbedOptions.vue';
import { samplePlanPng, samplePlanWidthM } from './sample';

registerBuiltinPacks();

const starters = getStarters();
const DEFAULT_EXAMPLE = 'benin-modern-house';
/** The editor keeps the scene in this slot of the browser's storage. */
const STORAGE_KEY = 'demo';

/**
 * The example on screen. A visitor who comes back finds the scene they left, so the picker starts on the example that scene came
 * from (the saved copy remembers which start scene the editor was set up with). Empty means the blank scene.
 */
function startingExample(): string {
  const saved = readAutosave({ key: STORAGE_KEY });
  if (!saved) return DEFAULT_EXAMPLE;
  const id = saved.origin.startsWith('starter:') ? saved.origin.slice(8) : '';
  return !id || getStarter(id) ? id : DEFAULT_EXAMPLE;
}
const example = ref(startingExample());
/** Browsers can refuse storage (a private window, a sandboxed frame), and then nothing is kept between visits. */
const canSave = createAutosave({ key: STORAGE_KEY }).available;
const blurb = computed(() => getStarter(example.value)?.blurb ?? 'An empty scene. Drag components in, or import a floor plan.');

let editor: EditorApi | null = null;
/** Picking the example that is already open starts it over; any other pick opens that one (the editor does the swap). */
function pickExample(id: string) {
  if (id === example.value) void editor?.resetToStart();
  example.value = id;
}

/* What visitors to an embedding site would see: try the options here, copy the code from the Embed menu. */
const embed = reactive<EmbedState>({ view: 'any', insert: true, detail: true, topBar: true, readonly: false, autosave: true });
const setEmbed = (v: EmbedState) => Object.assign(embed, v);

/** The bar can be folded away so the editor gets the whole window. Remembered between visits. */
const BAR_KEY = 'buildcanvas:demo-bar';
function readBar(): boolean {
  try {
    return localStorage.getItem(BAR_KEY) !== 'hidden';
  } catch {
    return true;
  }
}
const barOpen = ref(readBar());
function toggleBar() {
  barOpen.value = !barOpen.value;
  try {
    localStorage.setItem(BAR_KEY, barOpen.value ? 'shown' : 'hidden');
  } catch {
    /* storage can be blocked in an embed */
  }
}

/* The bar wears the editor's colours, so it follows the editor's theme. */
const THEME_KEY = 'buildcanvas:theme';
function readTheme(): ThemeChoice {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'dark' || v === 'system' ? v : 'light';
  } catch {
    return 'light';
  }
}
const theme = ref<ThemeChoice>(readTheme());
const systemDark = ref(false);
const dark = computed(() => theme.value === 'dark' || (theme.value === 'system' && systemDark.value));
function onTheme(t: ThemeChoice) {
  theme.value = t;
  try {
    localStorage.setItem(THEME_KEY, t);
  } catch {
    /* storage can be blocked in an embed */
  }
}
let mq: MediaQueryList | null = null;
const onMq = () => (systemDark.value = !!mq?.matches);

const shell = ref<HTMLElement | null>(null);
const tips = createTooltips();
onMounted(() => {
  tips.attach(shell.value!);
  mq = window.matchMedia?.('(prefers-color-scheme: dark)') ?? null;
  onMq();
  mq?.addEventListener?.('change', onMq);
});
onBeforeUnmount(() => {
  tips.detach();
  mq?.removeEventListener?.('change', onMq);
});

/** Handy for scripts and the browser console: window.buildcanvas.getJson(), .store, ... */
function onReady(api: EditorApi) {
  (window as unknown as { buildcanvas?: unknown }).buildcanvas = api;
  editor = api;
}

const samples: ImportSample[] = [{ label: 'Try a sample floor plan', name: 'sample-floorplan.png', url: samplePlanPng, widthM: samplePlanWidthM }];
const sandbox = __SANDBOX__;
</script>

<template>
  <div ref="shell" class="bc-root demo-shell" :class="{ 'bc-dark': dark }">
    <div v-if="barOpen" class="flex h-11 shrink-0 items-center gap-2 border-b border-line bg-surface px-2.5">
      <ExamplePicker :starters="starters" :model-value="example" :saving="canSave && embed.autosave && !embed.readonly" @update:model-value="pickExample" />
      <span class="hidden min-w-0 flex-1 truncate text-xs text-ink-3 md:block">{{ blurb }}</span>
      <span class="flex-1 md:hidden" />
      <EmbedOptions :model-value="embed" :starter="example" @update:model-value="setEmbed" />
      <Btn icon v-tip="'Hide this bar'" aria-label="Hide the examples bar" @click="toggleBar"><Icon name="chevron-up" :size="16" /></Btn>
    </div>
    <button v-else type="button" class="flex h-[18px] w-full shrink-0 cursor-pointer items-center justify-center gap-1 border-b border-line bg-surface text-[10px] font-semibold uppercase tracking-wider text-ink-3 hover:bg-hover hover:text-ink" v-tip="'Show the examples bar'" aria-label="Show the examples bar" @click="toggleBar">
      <Icon name="chevron-down" :size="12" />Examples
    </button>

    <!-- In the hosted sandbox the page may only load Google Fonts, so it skips the Satoshi request and uses the system font. -->
    <BuildCanvas
      class="demo-editor"
      :starter="example || undefined"
      :storage-key="STORAGE_KEY"
      :layouts="embed.view === 'any' ? undefined : embed.view"
      :layout="embed.view === 'any' ? 'split' : embed.view"
      :insert-panel="embed.insert ? 'open' : 'off'"
      :detail-panel="embed.detail ? 'open' : 'off'"
      :top-bar="embed.topBar"
      :readonly="embed.readonly"
      :autosave="embed.autosave"
      :theme="theme"
      :samples="samples"
      :downloads="!sandbox"
      :font-url="sandbox ? '' : undefined"
      @update:theme="onTheme"
      @ready="onReady"
    />
    <TooltipLayer :tips="tips" :root="shell" />
  </div>
</template>

<style>
html, body { margin: 0; height: 100%; background: #f4f6f9; }
#app { height: 100%; }
.demo-shell { min-height: 0 !important; }
.demo-editor { flex: 1; min-height: 0 !important; height: auto !important; }
</style>
