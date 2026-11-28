<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue';
import Icon from './ui/Icon.vue';
import Btn from './ui/Btn.vue';
import PlanShapes from './canvas/PlanShapes.vue';
import { useBc, type ImportSample } from './context';
import { commitDraft, defaultImportOptions, getImportProvider, importProvidersFor, type ImportDraft, type ImportInput, type ImportOptions } from '../importers';
import { readImportInput } from '../importers/browser';
import { getDef, makeEntity } from '../core/registry';
import { planBounds, planOf } from '../core/plan';
import { validateDoc } from '../core/validate';
import type { Entity, PlanShape } from '../core/types';
import { vTip } from './ui/tooltip';

/**
 * Drawing in, draft out. The draft is shown over the original picture so the person can judge it
 * before anything touches the scene. Everything here runs in the browser.
 */
const props = defineProps<{ samples?: ImportSample[] }>();
const emit = defineEmits<{ close: [] }>();
const bc = useBc();

const dialog = ref<HTMLElement | null>(null);
const picker = ref<HTMLInputElement | null>(null);
const stage = ref<'pick' | 'review'>('pick');
const over = ref(false);
const busy = ref(false);
const error = ref('');
const input = shallowRef<ImportInput | null>(null);
const draft = shallowRef<ImportDraft | null>(null);
const sceneFile = shallowRef<{ count: number; raw: unknown } | null>(null);
const providerId = ref('');
const opts = reactive<ImportOptions>({ ...defaultImportOptions });
const keepUnderlay = ref(true);
const underlayOnly = ref(false);

const isImage = computed(() => !!input.value?.raster);
const providers = computed(() => (input.value ? importProvidersFor({ name: input.value.name, mime: input.value.mime }) : []));

onMounted(() => dialog.value?.focus());

const num = (v: unknown, d: number, lo: number, hi: number) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
const cleanOpts = (): ImportOptions => ({
  imageWidthM: num(opts.imageWidthM, 12, 0.5, 500),
  wallThickness: num(opts.wallThickness, 0, 0, 1),
  wallHeight: num(opts.wallHeight, 2.8, 1.5, 12),
  detectOpenings: !!opts.detectOpenings,
  addFloor: !!opts.addFloor,
  sensitivity: num(opts.sensitivity, 0.5, 0, 1),
});

let runId = 0;
async function run() {
  const inp = input.value;
  const provider = getImportProvider(providerId.value);
  if (!inp || !provider) return;
  const mine = ++runId;
  busy.value = true;
  error.value = '';
  try {
    await new Promise((r) => setTimeout(r, 0)); // let the "reading" note paint first
    const d = await provider.run(inp, cleanOpts());
    if (mine === runId) draft.value = d;
  } catch (e) {
    if (mine === runId) {
      draft.value = null;
      error.value = e instanceof Error ? e.message : String(e);
    }
  } finally {
    if (mine === runId) busy.value = false;
  }
}

let timer = 0;
watch(opts, () => {
  if (stage.value !== 'review' || !input.value || sceneFile.value) return;
  clearTimeout(timer);
  timer = window.setTimeout(run, 280);
}, { deep: true });
onBeforeUnmount(() => {
  clearTimeout(timer);
  runId++;
});

function reset() {
  runId++;
  stage.value = 'pick';
  input.value = null;
  draft.value = null;
  sceneFile.value = null;
  error.value = '';
  busy.value = false;
}

async function loadFile(file: File | Blob, name: string, widthM?: number) {
  reset();
  busy.value = true;
  try {
    if (file.size > 40_000_000) throw new Error('That file is larger than 40 MB. Export a smaller picture or a DXF.');
    const inp = await readImportInput(file, name);
    input.value = inp;
    if (inp.mime === 'application/json' || name.toLowerCase().endsWith('.json')) {
      let raw: unknown;
      try {
        raw = JSON.parse(new TextDecoder().decode(inp.bytes));
      } catch {
        throw new Error('That JSON file could not be read.');
      }
      const v = validateDoc(raw);
      if (!v.doc) throw new Error(v.errors[0] ?? 'That is not a BuildCanvas scene file.');
      sceneFile.value = { count: v.doc.entities.length, raw };
      stage.value = 'review';
      return;
    }
    const found = importProvidersFor({ name: inp.name, mime: inp.mime });
    if (!found.length) throw new Error(`${name} is not a format this editor can read yet. Try a PNG, JPG or DXF file.`);
    providerId.value = found[0]!.id;
    if (widthM) opts.imageWidthM = widthM;
    stage.value = 'review';
    await run();
  } catch (e) {
    reset();
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}

function onPick(e: Event) {
  const el = e.target as HTMLInputElement;
  const f = el.files?.[0];
  el.value = '';
  if (f) void loadFile(f, f.name);
}
function onDrop(e: DragEvent) {
  over.value = false;
  const f = e.dataTransfer?.files?.[0];
  if (f) void loadFile(f, f.name);
}

function sampleBlob(url: string): Promise<Blob> {
  const m = /^data:([^;,]*)(;base64)?,([\s\S]*)$/.exec(url);
  if (m) {
    const type = m[1] || 'application/octet-stream';
    if (!m[2]) return Promise.resolve(new Blob([decodeURIComponent(m[3]!)], { type }));
    const bin = atob(m[3]!);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return Promise.resolve(new Blob([bytes], { type }));
  }
  return fetch(url).then((r) => {
    if (!r.ok) throw new Error('The sample could not be loaded.');
    return r.blob();
  });
}
async function loadSample(s: ImportSample) {
  try {
    await loadFile(await sampleBlob(s.url), s.name, s.widthM);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
}

/* ---------- preview ---------- */

type Group = 'wall' | 'door' | 'window' | 'slab' | 'other';
const GROUP_OF: Record<string, Group> = { 'arch.wall': 'wall', 'arch.door': 'door', 'arch.window': 'window', 'arch.slab': 'slab' };
const LOOK: Record<Group, { stroke: string; fill: string; sw: number; dash?: string }> = {
  slab: { stroke: '#16a34a', fill: 'rgba(22,163,74,0.10)', sw: 1.4, dash: '6 4' },
  wall: { stroke: '#1d4ed8', fill: 'rgba(29,78,216,0.40)', sw: 1.2 },
  door: { stroke: '#d97706', fill: 'rgba(217,119,6,0.45)', sw: 1.2 },
  window: { stroke: '#0891b2', fill: 'rgba(8,145,178,0.45)', sw: 1.2 },
  other: { stroke: '#7c3aed', fill: 'rgba(124,58,237,0.25)', sw: 1.2 },
};
const ORDER: Group[] = ['slab', 'wall', 'door', 'window', 'other'];

const preview = computed(() => {
  const d = draft.value;
  if (!d) return null;
  const map = new Map<string, Entity>();
  for (const de of d.entities) {
    try {
      const { id, ...spec } = de;
      map.set(id, makeEntity(spec, id));
    } catch {
      /* a type this editor does not know is simply not drawn */
    }
  }
  const all = [...map.values()];
  const groups: Record<Group, PlanShape[]> = { wall: [], door: [], window: [], slab: [], other: [] };
  for (const e of all) {
    if (!getDef(e.type)) continue;
    const ctx = { entity: e, get: (i: string) => map.get(i), childrenOf: (i: string) => all.filter((x) => x.parentId === i) };
    try {
      groups[GROUP_OF[e.type] ?? 'other'].push(...planOf(ctx));
    } catch {
      /* skip a shape that cannot be drawn */
    }
  }
  const u = d.underlay;
  const sb = planBounds(Object.values(groups).flat());
  const boxes = [sb, u ? { minX: u.x, minY: u.y, maxX: u.x + u.w * u.mPerPx, maxY: u.y + u.h * u.mPerPx } : null].filter((b): b is NonNullable<typeof b> => !!b);
  if (!boxes.length) return { groups, u, viewBox: '0 0 10 10' };
  const minX = Math.min(...boxes.map((b) => b.minX));
  const minY = Math.min(...boxes.map((b) => b.minY));
  const maxX = Math.max(...boxes.map((b) => b.maxX));
  const maxY = Math.max(...boxes.map((b) => b.maxY));
  const pad = Math.max(maxX - minX, maxY - minY) * 0.02;
  return { groups, u, viewBox: `${minX - pad} ${minY - pad} ${maxX - minX + pad * 2} ${maxY - minY + pad * 2}` };
});

const summary = computed(() => {
  const s = draft.value?.stats;
  if (!s) return '';
  const part = (n: number, one: string, many = one + 's') => (n ? `${n} ${n === 1 ? one : many}` : '');
  return [part(s.walls, 'wall'), part(s.doors, 'door'), part(s.windows, 'window'), part(s.slabs, 'floor slab')].filter(Boolean).join(', ') || 'Nothing found';
});
const addable = computed(() => !!sceneFile.value || (!!draft.value && (underlayOnly.value ? !!draft.value.underlay : draft.value.entities.length > 0)));

function commit() {
  if (sceneFile.value) {
    const v = bc.store.load(sceneFile.value.raw);
    if (!v.doc) {
      error.value = v.errors[0] ?? 'The scene could not be loaded.';
      return;
    }
    bc.toast(`Opened ${v.doc.entities.length} components`, 'ok');
    emit('close');
    void bc.fitAll();
    return;
  }
  const d = draft.value;
  if (!d) return;
  if (underlayOnly.value && d.underlay) {
    bc.store.state.underlay = { ...d.underlay };
    bc.toast('The drawing is under the plan now. Trace it with the wall tool.', 'ok');
  } else {
    const ids = commitDraft(bc.store, d, { underlay: keepUnderlay.value });
    bc.toast(`Added ${ids.length} components. Check them against the drawing.`, 'ok');
  }
  emit('close');
  void bc.fitAll();
}
</script>

<template>
  <div class="animate-fade absolute inset-0 z-[60] grid place-items-center bg-black/35 p-4" @pointerdown.self="emit('close')">
    <div ref="dialog" class="animate-pop flex max-h-full w-[860px] max-w-full flex-col overflow-hidden rounded-xl border border-line bg-raised shadow-pop" role="dialog" aria-modal="true" aria-label="Import a drawing" tabindex="-1" @keydown.esc.stop.prevent="emit('close')">
      <header class="flex h-12 shrink-0 items-center gap-2 border-b border-line px-4 text-[14px] font-semibold text-ink">
        <Icon name="upload" :size="16" class="text-ink-2" /> Import a drawing
        <span class="flex-1" />
        <Btn icon v-tip="'Close'" aria-label="Close" @click="emit('close')"><Icon name="x" :size="16" /></Btn>
      </header>

      <div class="bc-scroll grid min-h-0 flex-1 gap-4 overflow-y-auto p-4" :class="stage === 'review' && !sceneFile ? 'md:grid-cols-[1.4fr_1fr]' : ''">
        <template v-if="stage === 'pick'">
          <div class="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed px-6 py-10 text-center text-[13px] text-ink-2 transition-colors" :class="over ? 'border-accent bg-accent-soft' : 'border-line-strong'" @dragover.prevent="over = true" @dragleave="over = false" @drop.prevent="onDrop">
            <span class="grid h-12 w-12 place-items-center rounded-xl bg-sunken text-ink-2"><Icon name="image" :size="24" /></span>
            <div>
              <strong class="text-[14px] text-ink">Drop a floor plan here</strong><br />
              PNG, JPG or DXF. The file stays in your browser.
            </div>
            <div class="flex flex-wrap justify-center gap-2">
              <Btn variant="solid" size="md" :disabled="busy" @click="picker?.click()"><Icon name="upload" :size="14" /> Choose a file</Btn>
              <Btn v-for="s in props.samples" :key="s.name" variant="outline" size="md" :disabled="busy" @click="loadSample(s)"><Icon name="image" :size="14" /> {{ s.label }}</Btn>
            </div>
            <input ref="picker" type="file" accept="image/*,.dxf,.json,application/json" hidden @change="onPick" />
            <p class="max-w-[440px] text-xs leading-snug text-ink-3">Works best on clean drawings with straight walls. You get a draft to check against your picture. Curved walls, hand sketches and scanned photos need tracing by hand.</p>
            <div v-if="busy" class="text-xs text-ink-3">Reading the file…</div>
          </div>
          <div v-if="error" class="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">{{ error }}</div>
        </template>

        <template v-else-if="sceneFile">
          <div class="rounded-lg border border-line bg-sunken px-3 py-2.5 text-[13px]">
            <strong>{{ input?.name }}</strong> is a BuildCanvas scene with {{ sceneFile.count }} components. Opening it replaces what is on the canvas now and clears undo.
          </div>
          <div v-if="error" class="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">{{ error }}</div>
        </template>

        <template v-else>
          <div class="min-w-0">
            <div class="relative aspect-[4/3] w-full overflow-hidden rounded-lg border border-line bg-canvas">
              <svg v-if="preview" class="absolute inset-0 h-full w-full" :viewBox="preview.viewBox" preserveAspectRatio="xMidYMid meet" role="img" aria-label="The traced result over your drawing">
                <image v-if="preview.u" :href="preview.u.src" :x="preview.u.x" :y="preview.u.y" :width="preview.u.w * preview.u.mPerPx" :height="preview.u.h * preview.u.mPerPx" opacity="0.55" preserveAspectRatio="none" />
                <template v-for="g in ORDER" :key="g">
                  <PlanShapes :shapes="preview.groups[g]" :uid="'imp-' + g" :stroke="LOOK[g].stroke" :fill="LOOK[g].fill" :sw="LOOK[g].sw" :dash="LOOK[g].dash" no-text />
                </template>
              </svg>
              <div v-else class="grid h-full place-items-center text-xs text-ink-3">{{ busy ? '' : 'No preview yet.' }}</div>
              <div v-if="busy" class="absolute inset-0 grid place-items-center bg-canvas/70 text-xs text-ink-2">Reading the drawing…</div>
            </div>
            <div class="mt-2 flex flex-wrap gap-3 text-[11px] text-ink-2">
              <span class="inline-flex items-center gap-1.5"><i class="h-2.5 w-2.5 rounded-sm" style="background: rgba(29, 78, 216, 0.5)" />Wall</span>
              <span class="inline-flex items-center gap-1.5"><i class="h-2.5 w-2.5 rounded-sm" style="background: rgba(217, 119, 6, 0.6)" />Door</span>
              <span class="inline-flex items-center gap-1.5"><i class="h-2.5 w-2.5 rounded-sm" style="background: rgba(8, 145, 178, 0.6)" />Window</span>
              <span v-if="draft?.stats.slabs" class="inline-flex items-center gap-1.5"><i class="h-2.5 w-2.5 rounded-sm" style="background: rgba(22, 163, 74, 0.3)" />Floor</span>
            </div>
          </div>

          <div class="flex min-w-0 flex-col gap-2.5 text-[13px]">
            <p class="font-semibold">{{ input?.name }}</p>
            <p v-if="draft" class="-mt-1 text-xs text-ink-3">Found: {{ summary }}.</p>
            <div v-if="error" class="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">{{ error }}</div>

            <label v-if="providers.length > 1" class="flex flex-col gap-1">
              <span class="text-xs text-ink-2">Method</span>
              <select v-model="providerId" class="h-8 rounded-ui border border-line bg-sunken px-2 text-[13px] text-ink" aria-label="Import method" @change="run">
                <option v-for="p in providers" :key="p.id" :value="p.id">{{ p.label }}</option>
              </select>
            </label>
            <label v-if="isImage" class="flex flex-col gap-1">
              <span class="text-xs text-ink-2">How wide is the whole picture in real life? (m)</span>
              <input v-model.number="opts.imageWidthM" class="h-8 rounded-ui border border-line bg-sunken px-2 text-[13px] text-ink" type="number" min="0.5" max="500" step="0.5" aria-label="Real width of the picture in metres" />
            </label>
            <label class="flex flex-col gap-1">
              <span class="text-xs text-ink-2">Wall height (m)</span>
              <input v-model.number="opts.wallHeight" class="h-8 rounded-ui border border-line bg-sunken px-2 text-[13px] text-ink" type="number" min="1.5" max="12" step="0.1" aria-label="Wall height in metres" />
            </label>
            <label class="flex flex-col gap-1">
              <span class="text-xs text-ink-2">Wall thickness (m). 0 measures it from the drawing.</span>
              <input v-model.number="opts.wallThickness" class="h-8 rounded-ui border border-line bg-sunken px-2 text-[13px] text-ink" type="number" min="0" max="1" step="0.05" aria-label="Wall thickness in metres" />
            </label>
            <label v-if="isImage" class="flex flex-col gap-1">
              <span class="text-xs text-ink-2">Sensitivity</span>
              <input v-model.number="opts.sensitivity" type="range" min="0.1" max="0.9" step="0.05" class="bc-range" :style="{ '--pct': ((opts.sensitivity - 0.1) / 0.8) * 100 + '%' }" aria-label="Sensitivity" />
            </label>
            <label class="flex items-center gap-2 text-xs"><input v-model="opts.detectOpenings" type="checkbox" class="accent-[var(--bc-accent)]" /> Turn gaps in walls into doors and windows</label>
            <label class="flex items-center gap-2 text-xs"><input v-model="opts.addFloor" type="checkbox" class="accent-[var(--bc-accent)]" /> Add a floor under the walls</label>
            <label v-if="draft?.underlay" class="flex items-center gap-2 text-xs"><input v-model="keepUnderlay" type="checkbox" :disabled="underlayOnly" class="accent-[var(--bc-accent)]" /> Keep the drawing under the plan as a guide</label>
            <label v-if="draft?.underlay" class="flex items-center gap-2 text-xs"><input v-model="underlayOnly" type="checkbox" class="accent-[var(--bc-accent)]" /> Only use it as a guide. I will trace it myself.</label>

            <div v-if="draft?.warnings.length" class="rounded-lg border border-warn/40 bg-warn/10 px-3 py-2 text-xs text-warn">
              Check these:
              <ul class="mt-1 list-disc pl-4"><li v-for="(w, i) in draft.warnings" :key="i">{{ w }}</li></ul>
            </div>
            <div v-if="draft?.notes.length" class="rounded-lg border border-line bg-sunken px-3 py-2 text-xs text-ink-2">
              <ul class="list-disc pl-4"><li v-for="(n, i) in draft.notes" :key="i">{{ n }}</li></ul>
            </div>
          </div>
        </template>
      </div>

      <footer class="flex h-14 shrink-0 items-center gap-2 border-t border-line px-4">
        <Btn v-if="stage === 'review'" variant="outline" size="md" @click="reset">Choose another file</Btn>
        <span class="flex-1" />
        <Btn variant="outline" size="md" @click="emit('close')">Cancel</Btn>
        <Btn v-if="stage === 'review'" variant="solid" size="md" :disabled="busy || !addable" @click="commit"><Icon name="check" :size="14" /> {{ sceneFile ? 'Open scene' : underlayOnly ? 'Place under the plan' : 'Add to scene' }}</Btn>
      </footer>
    </div>
  </div>
</template>
