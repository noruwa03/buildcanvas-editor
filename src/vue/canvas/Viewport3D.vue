<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { Vector3 } from 'three';
import Icon from '../ui/Icon.vue';
import Btn from '../ui/Btn.vue';
import Segmented from '../ui/Segmented.vue';
import SelectionBar from './SelectionBar.vue';
import { useBc } from '../context';
import { Engine, type ViewPreset } from '../../three/engine';
import { getDef, labelOf } from '../../core/registry';
import { hostAt } from '../../core/plan';
import { hostParams } from '../../core/drop';
import { snapPoint } from '../../core/snap';
import { paintCss } from '../../core/paint';
import { round } from '../../core/geom';
import { ensureStyles } from '../styles';
import type { Vec2 } from '../../core/types';
import { vTip } from '../ui/tooltip';

const bc = useBc();
const { store } = bc;
const st = store.state;
const host = ref<HTMLElement | null>(null);
const error = ref('');
const tip = ref<{ x: number; y: number; text: string } | null>(null);
const cursor = ref('');
let engine: Engine | null = null;
let down: { x: number; y: number; button: number } | null = null;
let raf = 0;

type Drag =
  | { t: 'move'; ids: string[]; plane: number; grab: Vec2; anchor: Vec2; applied: Vec2; began: boolean; sx: number; sy: number }
  | { t: 'hosted'; id: string; plane: number; began: boolean; sx: number; sy: number }
  | { t: 'rotate'; ids: string[]; pivot: Vec2; plane: number; start: number; applied: number; absolute: boolean }
  | { t: 'lift'; at: Vec2; base: number; px: number; py: number; from: Map<string, number> };
let drag: Drag | null = null;

/** Read the theme's 3D colours from the CSS tokens, so light and dark are defined in one place. */
function applyPalette() {
  if (!engine || !host.value) return;
  const cs = getComputedStyle(host.value);
  engine.setPalette({
    dark: bc.dark.value,
    grid: cs.getPropertyValue('--bc-3d-grid').trim() || '#c9ced6',
    edge: cs.getPropertyValue('--bc-3d-edge').trim() || '#1f2937',
    accent: cs.getPropertyValue('--bc-accent').trim() || '#2383e2',
    ground: cs.getPropertyValue('--bc-3d-ground').trim() || '#eef0f3',
  });
}

onMounted(() => {
  ensureStyles(host.value!);
  try {
    engine = new Engine(store, host.value!);
    engine.gizmoEnabled = !bc.readonly.value;
    applyPalette();
    engine.applyView();
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
});

onBeforeUnmount(() => {
  cancelAnimationFrame(raf);
  engine?.dispose();
  engine = null;
});

watch(() => [st.rev, st.settings], () => engine?.sync(), { deep: true });
watch(
  () => [st.selection.slice(), st.hover, st.hoverPart, st.hiddenParts.slice(), { ...st.view }, st.activeLevel],
  () => engine?.applyView(),
  { deep: true },
);
watch(() => st.view.zone, () => {
  engine?.applyView();
  engine?.fit();
});
watch(() => bc.readonly.value, (r) => {
  if (engine) engine.gizmoEnabled = !r;
  engine?.applyView();
});
// The accent colour can be changed from the theme editor.
watch(() => [bc.dark.value, bc.themeVersion.value], applyPalette, { flush: 'post' });

const background = computed(() =>
  st.settings.background !== undefined ? paintCss(st.settings.background) : 'linear-gradient(to bottom, var(--bc-3d-top), var(--bc-3d-bottom))',
);

const anchorOf = (id: string): Vec2 => {
  const e = store.get(id)!;
  return getDef(e.type)?.kind === 'point' ? [e.x, e.y] : (e.points?.[0] ?? [0, 0]);
};

/** The point the selection turns about: its own position for one point component, else the middle of its footprint. */
function pivotOf(ids: string[]): Vec2 {
  const pts: Vec2[] = ids.flatMap((id) => {
    const e = store.get(id)!;
    return getDef(e.type)?.kind === 'point' ? [[e.x, e.y] as Vec2] : (e.points ?? []);
  });
  if (!pts.length) return [0, 0];
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
}
const movableIds = () => st.selection.filter((id) => {
  const e = store.get(id);
  return !!e && !e.locked && getDef(e.type)?.kind !== 'hosted';
});

function startDrag(e: PointerEvent): boolean {
  if (!engine || e.button !== 0 || bc.readonly.value || bc.ui.drag || !host.value) return false;
  const handle = engine.gizmoAt(e.clientX, e.clientY);
  if (handle) {
    const ids = movableIds();
    if (!ids.length) return false;
    if (handle === 'rotate') {
      const lone = ids.length === 1 && getDef(store.get(ids[0]!)!.type)?.kind === 'point';
      const pivot = pivotOf(ids);
      const plane = engine.bounds(ids).min.y;
      const p = engine.groundAt(e.clientX, e.clientY, plane);
      if (!p) return false;
      store.begin();
      drag = { t: 'rotate', ids, pivot, plane, start: Math.atan2(p[1] - pivot[1], p[0] - pivot[0]), applied: 0, absolute: lone };
    } else {
      const c = engine.bounds(ids).getCenter(new Vector3());
      const at: Vec2 = [c.x, c.z];
      store.begin();
      drag = { t: 'lift', at, base: engine.bounds(ids).min.y, px: e.clientX, py: e.clientY, from: new Map(ids.map((id) => [id, store.get(id)!.z])) };
    }
  } else if (!e.shiftKey) {
    // Pressing on something that is already selected picks it up. Anything else orbits the camera.
    const hit = engine.pick(e.clientX, e.clientY);
    if (!hit || !st.selection.includes(hit.id)) return false;
    const ent = store.get(hit.id);
    if (!ent || ent.locked) return false;
    const grab = engine.groundAt(e.clientX, e.clientY, hit.y);
    if (!grab) return false;
    if (getDef(ent.type)?.kind === 'hosted') drag = { t: 'hosted', id: hit.id, plane: hit.y, began: false, sx: e.clientX, sy: e.clientY };
    else drag = { t: 'move', ids: movableIds(), plane: hit.y, grab, anchor: anchorOf(hit.id), applied: [0, 0], began: false, sx: e.clientX, sy: e.clientY };
  } else return false;
  engine.controls.enabled = false;
  try {
    host.value.setPointerCapture(e.pointerId);
  } catch {
    /* the pointer may already be gone */
  }
  tip.value = null;
  return true;
}

/** Capture phase: runs before the orbit controls see the press, so a drag on a handle never orbits. */
function onDownCapture(e: PointerEvent) {
  down = { x: e.clientX, y: e.clientY, button: e.button };
  tip.value = null;
  drag = null;
  if (startDrag(e)) e.stopPropagation();
}

function moveDrag(e: PointerEvent) {
  const d = drag;
  if (!d || !engine) return;
  if (d.t === 'move') {
    if (!d.began) {
      if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 4) return;
      d.began = true;
      store.begin();
    }
    const p = engine.groundAt(e.clientX, e.clientY, d.plane);
    if (!p) return;
    const step = engine.snapStep();
    const want: Vec2 = [d.anchor[0] + p[0] - d.grab[0], d.anchor[1] + p[1] - d.grab[1]];
    const target = snapPoint(store, want, { step, grid: st.view.snap, reach: Math.min(0.3, step), exclude: d.ids }).p;
    const dx = target[0] - d.anchor[0];
    const dy = target[1] - d.anchor[1];
    if (dx !== d.applied[0] || dy !== d.applied[1]) {
      store.moveBy(d.ids, dx - d.applied[0], dy - d.applied[1]);
      d.applied = [dx, dy];
    }
  } else if (d.t === 'hosted') {
    if (!d.began) {
      if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 4) return;
      d.began = true;
      store.begin();
    }
    const p = engine.groundAt(e.clientX, e.clientY, d.plane);
    if (!p) return;
    const h = hostAt(store.activeList(), p, 0.8);
    if (!h) return;
    if (store.get(d.id)?.parentId !== h.wall.id) store.update(d.id, { parentId: h.wall.id });
    const hd = getDef(store.get(d.id)?.type ?? '');
    const off = round(st.view.snap ? Math.round(h.offset / 0.05) * 0.05 : h.offset, 3);
    store.setParams(d.id, hd ? hostParams(hd, h, off) : { offset: off });
  } else if (d.t === 'rotate') {
    const p = engine.groundAt(e.clientX, e.clientY, d.plane);
    if (!p) return;
    const ang = Math.atan2(p[1] - d.pivot[1], p[0] - d.pivot[0]);
    if (d.absolute) {
      const deg = (ang * 180) / Math.PI + 90;
      const r = e.altKey ? deg : Math.round(deg / 15) * 15;
      store.update(d.ids[0]!, { rotation: round(((r % 360) + 360) % 360, 2) });
    } else {
      const delta = ((ang - d.start) * 180) / Math.PI;
      const snapped = e.altKey ? delta : Math.round(delta / 15) * 15;
      if (snapped !== d.applied) {
        store.rotateBy(d.ids, snapped - d.applied, d.pivot);
        d.applied = snapped;
      }
    }
  } else if (d.t === 'lift') {
    let dz = engine.heightDelta(e.clientX - d.px, e.clientY - d.py, d.at, d.base);
    if (st.view.snap) dz = Math.round(dz / 0.05) * 0.05;
    for (const [id, z] of d.from) store.update(id, { z: round(z + dz, 3) });
  }
}

/** Returns true when the press was a drag, so it must not also count as a click. */
function endDrag(e: PointerEvent): boolean {
  const d = drag;
  if (!d) return false;
  drag = null;
  if (engine) engine.controls.enabled = true;
  try {
    host.value?.releasePointerCapture(e.pointerId);
  } catch {
    /* capture may already be gone */
  }
  if (d.t === 'move' || d.t === 'hosted') {
    if (!d.began) return false;
    store.commit();
    return true;
  }
  store.commit();
  return true;
}

function onUp(e: PointerEvent) {
  const wasDrag = endDrag(e);
  const d = down;
  down = null;
  if (wasDrag || !engine || !d || d.button !== 0 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) return;
  const hit = engine.pick(e.clientX, e.clientY);
  if (!hit) {
    if (!e.shiftKey) store.clearSelection();
  } else if (e.shiftKey) store.toggleSelect(hit.id);
  else store.select([hit.id]);
}
function onCancel(e: PointerEvent) {
  endDrag(e);
  down = null;
}

function onMove(e: PointerEvent) {
  if (drag) {
    moveDrag(e);
    return;
  }
  if (!engine || e.buttons) return;
  const { clientX, clientY } = e;
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(() => {
    if (!engine || !host.value || bc.ui.drag) return;
    const grip = engine.gizmoAt(clientX, clientY);
    const hit = grip ? null : engine.pick(clientX, clientY);
    const id = hit?.id ?? null;
    if (id !== st.hover) st.hover = id;
    const r = host.value.getBoundingClientRect();
    const ent = id ? store.get(id) : null;
    tip.value = hit && ent ? { x: clientX - r.left, y: clientY - r.top, text: `${labelOf(ent)} · ${hit.part}` } : null;
    if (grip) cursor.value = grip === 'lift' ? 'ns-resize' : 'grab';
    else if (id && st.selection.includes(id) && !ent?.locked && !bc.readonly.value) cursor.value = 'move';
    else cursor.value = '';
  });
}
function onLeave() {
  tip.value = null;
  cursor.value = '';
  if (st.hover) st.hover = null;
}

const presets: { id: ViewPreset; label: string }[] = [
  { id: 'iso', label: 'Iso' },
  { id: 'top', label: 'Top' },
  { id: 'front', label: 'Front' },
  { id: 'right', label: 'Side' },
];
const zones = [
  { value: 'all', label: 'All' },
  { value: 'surface', label: 'Surface' },
  { value: 'subsurface', label: 'Subsurface' },
];
const levelModes = [
  { value: 'all', label: 'All floors', title: 'Show every level' },
  { value: 'upto', label: 'To here', title: 'Show the level you are editing and those below it' },
  { value: 'only', label: 'Only here', title: 'Show only the level you are editing' },
];
const showZones = computed(() => bc.packs.value.some((p) => p.components.some((c) => c.zone === 'subsurface')));

function groundAt(x: number, y: number): Vec2 | null {
  return engine?.groundAt(x, y) ?? null;
}
/** Where a screen position lands on the model: the plan point and the height. The ground if it hits nothing. */
function surfaceHit(x: number, y: number): { at: Vec2; y: number } | null {
  const hit = engine?.pick(x, y);
  if (hit) return { at: hit.at, y: hit.y };
  const g = engine?.groundAt(x, y);
  return g ? { at: g, y: 0 } : null;
}
const surfaceAt = (x: number, y: number): Vec2 | null => surfaceHit(x, y)?.at ?? null;
function focusSelection() {
  engine?.fit(st.selection.length ? [...st.selection] : undefined);
}

defineExpose({
  groundAt,
  surfaceAt,
  surfaceHit,
  zoomBy: (k: number) => engine?.zoomBy(k),
  fit: () => engine?.fit(),
  focusSelection,
  exportGLB: () => engine?.exportGLB() ?? Promise.reject(new Error('3D view is not available.')),
  stats: () => engine?.stats(),
  engine: () => engine,
});
</script>

<template>
  <div
    ref="host"
    class="relative h-full w-full overflow-hidden"
    :style="{ background, cursor: cursor || undefined }"
    @pointerdown.capture="onDownCapture"
    @pointerup="onUp"
    @pointercancel="onCancel"
    @pointermove="onMove"
    @pointerleave="onLeave"
  >
    <div v-if="error" class="absolute inset-0 grid place-items-center p-6 text-center text-ink-2">
      <div class="max-w-xs">
        <strong class="block text-ink">The 3D view could not start.</strong>
        <p class="mt-1 text-xs">{{ error }}</p>
        <p class="mt-1 text-xs">Your browser or device may have WebGL turned off. The plan view still works.</p>
      </div>
    </div>
    <template v-else>
      <div class="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-2" @pointerdown.stop @pointerup.stop @pointermove.stop>
        <div class="pointer-events-auto flex items-center gap-0.5 rounded-lg border border-line bg-raised p-0.5 shadow-float">
          <Btn v-for="p in presets" :key="p.id" size="sm" v-tip="p.label + ' view'" @click="engine?.preset(p.id)">{{ p.label }}</Btn>
          <span class="mx-0.5 h-4 w-px bg-line" />
          <Btn icon v-tip="{ text: 'Frame the selection, or everything', keys: 'F' }" aria-label="Frame" @click="focusSelection"><Icon name="focus" /></Btn>
        </div>
        <div v-if="st.levels.length > 1" class="pointer-events-auto flex items-center gap-1 rounded-lg border border-line bg-raised p-0.5 shadow-float">
          <Icon name="layers" :size="14" class="ml-1.5 text-ink-3" />
          <Segmented :model-value="st.view.levels" :options="levelModes" label="Levels shown" @update:model-value="st.view.levels = $event as 'all' | 'upto' | 'only'" />
        </div>
        <div v-if="showZones" class="pointer-events-auto rounded-lg border border-line bg-raised p-0.5 shadow-float">
          <Segmented :model-value="st.view.zone" :options="zones" label="Show" @update:model-value="st.view.zone = $event as 'all' | 'surface' | 'subsurface'" />
        </div>
        <div class="pointer-events-auto flex items-center gap-0.5 rounded-lg border border-line bg-raised p-0.5 shadow-float">
          <Btn icon v-tip="{ text: 'Zoom in', keys: '+' }" aria-label="Zoom in" @click="engine?.zoomBy(1.25)"><Icon name="plus" /></Btn>
          <Btn icon v-tip="{ text: 'Zoom out', keys: '-' }" aria-label="Zoom out" @click="engine?.zoomBy(0.8)"><Icon name="minus" /></Btn>
          <span class="mx-0.5 h-4 w-px bg-line" />
          <Btn icon :active="!st.view.overlays" v-tip="st.view.overlays ? 'Hide roofs and ceilings to see inside' : 'Show roofs and ceilings'" aria-label="Roofs and ceilings" @click="st.view.overlays = !st.view.overlays"><Icon :name="st.view.overlays ? 'house' : 'warehouse'" /></Btn>
          <Btn icon :active="st.view.xray" v-tip="'X-ray: see through everything'" aria-label="X-ray" @click="st.view.xray = !st.view.xray"><Icon name="scan-eye" /></Btn>
          <Btn icon :active="st.view.isolate" v-tip="'Isolate the selection'" aria-label="Isolate" @click="st.view.isolate = !st.view.isolate"><Icon name="box-dashed" /></Btn>
          <Btn icon :active="st.view.edges" v-tip="'Outline edges'" aria-label="Edges" @click="st.view.edges = !st.view.edges"><Icon name="cuboid" /></Btn>
          <Btn icon :active="st.view.grid" v-tip="'Ground grid'" aria-label="Grid" @click="st.view.grid = !st.view.grid"><Icon name="grid-3x3" /></Btn>
        </div>
      </div>

      <div class="pointer-events-none absolute inset-x-0 bottom-14 flex justify-center"><SelectionBar /></div>

      <div class="pointer-events-auto absolute bottom-3 left-3 flex items-center gap-2 rounded-lg border border-line bg-raised px-2.5 py-1.5 text-xs text-ink-2 shadow-float" v-tip="{ text: 'Explode', desc: 'Pull the parts and layers of the scene apart.' }" @pointerdown.stop @pointerup.stop @pointermove.stop>
        <Icon name="boxes" :size="14" />
        <span>Exploded</span>
        <input v-model.number="st.view.explode" type="range" min="0" max="1" step="0.01" class="bc-range w-28" :style="{ '--pct': st.view.explode * 100 + '%' }" aria-label="Exploded view" />
      </div>
      <div v-if="tip" class="pointer-events-none absolute z-10 -translate-y-full whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[11px] font-medium text-bg shadow-float" :style="{ left: tip.x + 10 + 'px', top: tip.y - 8 + 'px' }">{{ tip.text }}</div>
    </template>
  </div>
</template>
