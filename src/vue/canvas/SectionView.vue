<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import Icon from '../ui/Icon.vue';
import Btn from '../ui/Btn.vue';
import Segmented from '../ui/Segmented.vue';
import PaneSwitch from './PaneSwitch.vue';
import PlanShapes from './PlanShapes.vue';
import { copyText } from '../clipboard';
import { useBc } from '../context';
import { getDef, labelOf } from '../../core/registry';
import type { Ctx, Entity, SectionDef, SectionDrawing, SectionTable, Vec2 } from '../../core/types';
import { clamp } from '../../core/geom';
import { vTip } from '../ui/tooltip';

/**
 * The left pane's second view. It draws what the selected component offers in `sections`: for a well that is the
 * wellbore schematic, the well path as a vertical section, and the directional survey as a table.
 */
const bc = useBc();
const { store, ui } = bc;
const st = store.state;

const wrap = ref<HTMLElement | null>(null);
const size = reactive({ w: 600, h: 400 });
const view = reactive({ tx: 300, ty: 200, sc: 0.1 });
const panning = ref(false);
const pointer = ref<{ sx: number; sy: number; world: Vec2 } | null>(null);
let touched = false;
let ro: ResizeObserver | null = null;
let pan: { sx: number; sy: number; tx: number; ty: number } | null = null;

/* ---------- what to show ---------- */

const candidates = computed<Entity[]>(() => store.list().filter((e) => !e.hidden && getDef(e.type)?.sections?.length));

/** The selected component if it has views, otherwise the one last looked at, otherwise the first one in the scene. */
const focus = computed<Entity | null>(() => {
  const sel = st.selection.length === 1 ? store.get(st.selection[0]!) : undefined;
  if (sel && getDef(sel.type)?.sections?.length) return sel;
  const kept = ui.sectionFocus ? store.get(ui.sectionFocus) : undefined;
  if (kept && !kept.hidden && getDef(kept.type)?.sections?.length) return kept;
  return candidates.value[0] ?? null;
});
watch(focus, (e) => {
  if (e && ui.sectionFocus !== e.id) ui.sectionFocus = e.id;
}, { immediate: true });

const defs = computed<SectionDef[]>(() => (focus.value ? getDef(focus.value.type)?.sections ?? [] : []));
const active = computed<SectionDef | null>(() => defs.value.find((d) => d.id === ui.section) ?? defs.value[0] ?? null);
const ctx = computed<Ctx | null>(() => (focus.value ? store.ctxFor(focus.value) : null));

const error = ref('');
const drawing = computed<SectionDrawing | null>(() => {
  error.value = '';
  const a = active.value;
  const c = ctx.value;
  if (!a?.draw || !c) return null;
  try {
    return a.draw(c);
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
    return null;
  }
});
const table = computed<SectionTable | null>(() => {
  const a = active.value;
  const c = ctx.value;
  if (!a?.table || !c) return null;
  try {
    return a.table(c);
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
    return null;
  }
});

const readout = computed(() => {
  const a = active.value;
  const c = ctx.value;
  const p = pointer.value;
  if (!a?.readout || !c || !p) return null;
  try {
    return a.readout(p.world, c);
  } catch {
    return null;
  }
});

/* ---------- view: fit, pan and zoom ---------- */

function fit() {
  touched = false;
  const d = drawing.value;
  if (!d) return;
  const [x0, y0, x1, y1] = d.bounds;
  const pad = 36;
  const bw = Math.max(1e-6, x1 - x0);
  const bh = Math.max(1e-6, y1 - y0);
  view.sc = Math.min((size.w - pad * 2) / bw, (size.h - pad * 2 - 40) / bh);
  view.tx = size.w / 2 - ((x0 + x1) / 2) * view.sc;
  view.ty = size.h / 2 + 18 - ((y0 + y1) / 2) * view.sc;
}

function zoomAt(sx: number, sy: number, k: number) {
  touched = true;
  const base = Math.max(1e-9, view.sc);
  const ns = clamp(base * k, base * 0.001, base * 1000);
  const f = ns / base;
  view.tx = sx - (sx - view.tx) * f;
  view.ty = sy - (sy - view.ty) * f;
  view.sc = ns;
}
const zoomBy = (k: number) => zoomAt(size.w / 2, size.h / 2, k);
/** Zoom about the pointer when it is over the drawing, otherwise about the middle. Called for the + and - keys. */
function zoomAtCursor(k: number) {
  const p = pointer.value;
  zoomAt(p ? p.sx : size.w / 2, p ? p.sy : size.h / 2, k);
}
defineExpose({ zoomAtCursor, zoomBy, fit });

function local(e: PointerEvent | WheelEvent): Vec2 {
  const r = wrap.value!.getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
}
function onWheel(e: WheelEvent) {
  e.preventDefault();
  const [sx, sy] = local(e);
  zoomAt(sx, sy, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)));
}
function onDown(e: PointerEvent) {
  if (e.button !== 0 && e.button !== 1) return;
  const [sx, sy] = local(e);
  pan = { sx, sy, tx: view.tx, ty: view.ty };
  panning.value = true;
  (e.currentTarget as Element).setPointerCapture(e.pointerId);
}
function onMove(e: PointerEvent) {
  const [sx, sy] = local(e);
  pointer.value = { sx, sy, world: [(sx - view.tx) / view.sc, (sy - view.ty) / view.sc] };
  if (!pan) return;
  touched = true;
  view.tx = pan.tx + (sx - pan.sx);
  view.ty = pan.ty + (sy - pan.sy);
}
function onUp(e: PointerEvent) {
  pan = null;
  panning.value = false;
  try {
    (e.currentTarget as Element).releasePointerCapture(e.pointerId);
  } catch {
    /* the capture was already gone */
  }
}
function onLeave() {
  if (!pan) pointer.value = null;
}

onMounted(() => {
  const measure = () => {
    const r = wrap.value!.getBoundingClientRect();
    size.w = Math.max(1, r.width);
    size.h = Math.max(1, r.height);
    if (!touched && size.w > 40 && size.h > 40) fit();
  };
  ro = new ResizeObserver(measure);
  ro.observe(wrap.value!);
  measure();
});
onBeforeUnmount(() => ro?.disconnect());

// A different well or view starts framed; edits to the same one keep whatever the person zoomed to.
watch(() => [focus.value?.id, active.value?.id], () => requestAnimationFrame(fit), { flush: 'post' });
watch(drawing, () => {
  if (!touched) fit();
});

const xf = computed(() => `translate(${view.tx} ${view.ty}) scale(${view.sc})`);

/* ---------- the table ---------- */

async function copyCsv() {
  const t = table.value;
  if (!t) return;
  const csv = [t.columns, ...t.rows].map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n');
  bc.toast((await copyText(csv)) ? `Copied ${t.rows.length} rows` : 'Could not copy', 'ok');
}

function pickWell(id: string) {
  ui.sectionFocus = id;
  store.select([id]);
}

const viewOptions = computed(() => defs.value.map((d) => ({ value: d.id, label: d.label, ...(d.icon ? { icon: d.icon } : {}) })));
const wellOptions = computed(() => candidates.value.map((e) => ({ id: e.id, label: labelOf(e) })));
const noteText = computed(() => (focus.value ? drawing.value?.note ?? table.value?.note ?? '' : ''));
</script>

<template>
  <div class="flex h-full w-full flex-col bg-canvas">
    <!-- toolbar: which pane, which view, which well -->
    <div class="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-line bg-surface px-3 py-2">
      <PaneSwitch />
      <template v-if="focus">
        <span class="mx-0.5 hidden h-4 w-px bg-line sm:block" aria-hidden="true" />
        <Segmented :model-value="active?.id ?? ''" :options="viewOptions" label="Section view" @update:model-value="ui.section = $event" />
        <label v-if="wellOptions.length > 1" class="relative">
          <span class="sr-only">Well</span>
          <select :value="focus.id" class="h-6 max-w-[160px] cursor-pointer appearance-none rounded-ui border border-line bg-sunken pl-2 pr-6 text-xs text-ink hover:border-line-strong" @change="pickWell(($event.target as HTMLSelectElement).value)">
            <option v-for="w in wellOptions" :key="w.id" :value="w.id">{{ w.label }}</option>
          </select>
          <Icon name="chevrons-up-down" :size="12" class="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-ink-3" />
        </label>
      </template>
      <span class="flex-1" />
      <Btn v-if="table" variant="outline" size="xs" v-tip="'Copy the table as CSV'" @click="copyCsv"><Icon name="copy" :size="13" />Copy CSV</Btn>
    </div>

    <!-- content -->
    <div ref="wrap" class="relative min-h-0 flex-1 overflow-hidden" :class="drawing ? (panning ? 'cursor-grabbing' : 'cursor-grab') : ''">
      <div v-if="!focus" class="grid h-full w-full place-items-center p-8 text-center">
        <div class="max-w-xs">
          <div class="mx-auto mb-3 grid h-10 w-10 place-items-center rounded-full bg-sunken text-ink-3"><Icon name="drill" :size="20" /></div>
          <p class="text-sm font-semibold text-ink">No well in this scene</p>
          <p class="mt-1 text-xs leading-relaxed text-ink-3">Add a well from Insert, under Oil and gas. Its schematic, its path and its survey table appear here.</p>
        </div>
      </div>

      <svg v-else-if="drawing" class="absolute inset-0 h-full w-full touch-none select-none" aria-label="Well section" @wheel="onWheel" @pointerdown="onDown" @pointermove="onMove" @pointerup="onUp" @pointercancel="onUp" @pointerleave="onLeave" @dblclick="fit">
        <g :transform="xf"><PlanShapes :shapes="drawing.shapes" uid="section" /></g>
      </svg>

      <div v-else-if="table" class="absolute inset-0 overflow-auto">
        <table class="w-full border-separate border-spacing-0 text-xs tabular-nums">
          <thead>
            <tr>
              <th v-for="c in table.columns" :key="c" class="sticky top-0 z-10 border-b border-line bg-surface px-2 py-1.5 text-right text-[11px] font-semibold leading-tight text-ink-2">{{ c }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(r, i) in table.rows" :key="i" class="hover:bg-hover" :class="i % 2 ? 'bg-sunken/50' : ''">
              <td v-for="(c, k) in r" :key="k" class="whitespace-nowrap px-2 py-1 text-right text-ink" :class="k === 0 ? 'font-semibold' : ''">{{ c }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-else-if="error" class="grid h-full w-full place-items-center p-8 text-center text-xs text-danger">This view could not be drawn: {{ error }}</div>

      <template v-if="focus && drawing">
        <div class="pointer-events-auto absolute bottom-3 right-3 z-20 flex items-center gap-0.5 rounded-ui border border-line bg-raised p-0.5 shadow-float">
          <Btn icon size="sm" v-tip="{ text: 'Zoom out', keys: '-' }" aria-label="Zoom out" @click="zoomBy(0.8)"><Icon name="minus" :size="15" /></Btn>
          <Btn icon size="sm" v-tip="{ text: 'Zoom in', keys: '+' }" aria-label="Zoom in" @click="zoomBy(1.25)"><Icon name="plus" :size="15" /></Btn>
          <Btn icon size="sm" v-tip="'Fit to the window'" aria-label="Fit to the window" @click="fit"><Icon name="maximize" :size="15" /></Btn>
        </div>
        <span v-if="readout" class="pointer-events-none absolute bottom-3 left-3 z-10 rounded-ui border border-line bg-raised px-2 py-1 text-[11px] font-medium tabular-nums text-ink-2 shadow-float">{{ readout }}</span>
      </template>
    </div>

    <!-- footer: one line about how to read it -->
    <p v-if="noteText" class="shrink-0 border-t border-line bg-surface px-3 py-1.5 text-[11px] leading-snug text-ink-3">{{ noteText }}</p>
  </div>
</template>
