<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import Icon from '../ui/Icon.vue';
import Btn from '../ui/Btn.vue';
import PlanShapes from './PlanShapes.vue';
import { useBc, type PaletteItem } from '../context';
import type { Ctx, Entity, PlanShape, Vec2 } from '../../core/types';
import { getDef, labelOf, makeEntity } from '../../core/registry';
import { hostAt, planBounds, planOf, shapePoints } from '../../core/plan';
import { pickAt, pickInRect } from '../../core/pick';
import { snapPoint } from '../../core/snap';
import { dropSpec, hostParams } from '../../core/drop';
import { describe } from '../../core/bom';
import { add, clamp, dist, fmtLen, niceStep, rotate, round, snapNum } from '../../core/geom';
import { vTip } from '../ui/tooltip';

const ACC = 'var(--bc-accent)';
const ACC_SOFT = 'var(--bc-accent-soft)';
let uidN = 0;
const uid = `p${++uidN}`;
const bc = useBc();
const { store, ui } = bc;
const st = store.state;

const wrap = ref<HTMLElement | null>(null);
const svg = ref<SVGSVGElement | null>(null);
const size = reactive({ w: 600, h: 400 });
const view = reactive({ tx: 300, ty: 200, sc: 60 });
const panning = ref(false);
const marquee = ref<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
const cursor = ref<{ world: Vec2; snapped: Vec2; kind: string; sx: number; sy: number } | null>(null);
const draw = reactive({ pts: [] as Vec2[] });
/** Until the user zooms or pans, the plan re-frames the scene whenever its pane changes size. */
let touched = false;
let ro: ResizeObserver | null = null;

type Handle = { kind: 'end' | 'vertex' | 'rot'; idx: number; p: Vec2 };
type Drag =
  | { t: 'pan'; sx: number; sy: number; tx: number; ty: number; btn: number; moved: boolean }
  | { t: 'move'; ids: string[]; start: Vec2; anchor: Vec2; applied: Vec2; began: boolean; sx: number; sy: number }
  | { t: 'handle'; id: string; h: Handle }
  | { t: 'rotg'; ids: string[]; pivot: Vec2; start: number; applied: number }
  | { t: 'hosted'; id: string; began: boolean; sx: number; sy: number }
  | { t: 'marquee'; x0: number; y0: number; x1: number; y1: number; additive: boolean };
let drag: Drag | null = null;

const w2s = (p: Vec2): Vec2 => [p[0] * view.sc + view.tx, p[1] * view.sc + view.ty];
const s2w = (x: number, y: number): Vec2 => [(x - view.tx) / view.sc, (y - view.ty) / view.sc];
const xf = computed(() => `translate(${view.tx} ${view.ty}) scale(${view.sc})`);
const gridStep = computed(() => niceStep(14 / view.sc));
const readonly = bc.readonly;

function local(e: MouseEvent): Vec2 {
  const r = svg.value!.getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
}

/** Plan coordinates of a client (screen) position. */
function screenToWorld(clientX: number, clientY: number): Vec2 {
  const r = svg.value!.getBoundingClientRect();
  return s2w(clientX - r.left, clientY - r.top);
}

function fit() {
  touched = false;
  let b = store.bounds((e) => store.onActiveLevel(e)) ?? store.bounds();
  const u = st.underlay;
  if (!b && u) b = { minX: u.x, minY: u.y, maxX: u.x + u.w * u.mPerPx, maxY: u.y + u.h * u.mPerPx };
  if (!b) {
    view.sc = 60;
    view.tx = size.w / 2;
    view.ty = size.h / 2;
    return;
  }
  const pad = 56;
  const bw = Math.max(0.3, b.maxX - b.minX);
  const bh = Math.max(0.3, b.maxY - b.minY);
  view.sc = clamp(Math.min((size.w - pad * 2) / bw, (size.h - pad * 2) / bh), 2, 4000);
  view.tx = size.w / 2 - ((b.minX + b.maxX) / 2) * view.sc;
  view.ty = size.h / 2 - ((b.minY + b.maxY) / 2) * view.sc;
}

function zoomAt(sx: number, sy: number, k: number) {
  touched = true;
  const ns = clamp(view.sc * k, 2, 4000);
  const f = ns / view.sc;
  view.tx = sx - (sx - view.tx) * f;
  view.ty = sy - (sy - view.ty) * f;
  view.sc = ns;
}
const zoomBy = (k: number) => zoomAt(size.w / 2, size.h / 2, k);
/** Zoom about the pointer when it is over the plan, otherwise about the middle. */
function zoomAtCursor(k: number) {
  const c = cursor.value;
  zoomAt(c ? c.sx : size.w / 2, c ? c.sy : size.h / 2, k);
}
function onWheel(e: WheelEvent) {
  const [sx, sy] = local(e);
  zoomAt(sx, sy, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)));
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
watch(() => [ui.layout, ui.compact], () => requestAnimationFrame(fit));
watch(() => st.tool, () => {
  draw.pts = [];
}, { deep: true });

/* ---------- derived drawing data ---------- */

const items = computed(() =>
  store
    .activeList()
    .filter((e) => !e.hidden && getDef(e.type))
    .map((e) => ({ id: e.id, layer: getDef(e.type)!.layer, shapes: planOf(store.ctxFor(e)), look: e.style }))
    .sort((a, b) => a.layer - b.layer),
);
/** The level below, drawn faintly so that walls line up from floor to floor. It cannot be picked. */
const belowItems = computed(() => {
  const below = store.levelBelowId();
  if (!below) return [];
  return store
    .list()
    .filter((e) => !e.hidden && getDef(e.type) && store.levelIdOf(e) === below)
    .map((e) => ({ id: e.id, layer: getDef(e.type)!.layer, shapes: planOf(store.ctxFor(e)).filter((sh) => sh.t !== 'text'), look: e.style }))
    .sort((a, b) => a.layer - b.layer);
});
const selSet = computed(() => new Set(st.selection));
const selItems = computed(() => items.value.filter((i) => selSet.value.has(i.id)));
const hovItem = computed(() => items.value.find((i) => i.id === st.hover && !selSet.value.has(i.id)));
const u = computed(() => st.underlay);

/** Dot grid: one dot every step, a bigger one every fifth. Pure SVG patterns, so it costs nothing to pan. */
const dots = computed(() => {
  const s = gridStep.value * view.sc;
  const mod = (v: number, m: number) => ((v % m) + m) % m;
  return { s, big: s * 5, x: mod(view.tx, s), y: mod(view.ty, s), bx: mod(view.tx, s * 5), by: mod(view.ty, s * 5) };
});

const single = computed(() => (st.selection.length === 1 ? store.get(st.selection[0]!) ?? null : null));
const handles = computed<Handle[]>(() => {
  const e = single.value;
  if (!e || e.locked || readonly.value) return [];
  const def = getDef(e.type);
  if (!def) return [];
  if (def.kind === 'linear' && e.points) return e.points.map((p, i) => ({ kind: 'end' as const, idx: i, p }));
  if (def.kind === 'polygon' && e.points) return e.points.map((p, i) => ({ kind: 'vertex' as const, idx: i, p }));
  if (def.kind === 'point') {
    const o: Vec2 = [e.x, e.y];
    const R = Math.max(0.05, ...planOf(store.ctxFor(e)).flatMap(shapePoints).map((p) => dist(p, o)));
    return [{ kind: 'rot' as const, idx: 0, p: add(o, rotate([0, -(R + 26 / view.sc)], e.rotation)) }];
  }
  return [];
});
/**
 * A rotate handle for anything that is not one point component turning on the spot: a wall, a slab,
 * or several items at once. It sits above the selection and turns the whole selection about its centre.
 */
const groupRot = computed<{ pivot: Vec2; p: Vec2; ids: string[] } | null>(() => {
  if (readonly.value || ui.drag) return null;
  const ids = st.selection.filter((id) => {
    const e = store.get(id);
    return !!e && !e.locked && getDef(e.type)?.kind !== 'hosted';
  });
  if (!ids.length) return null;
  if (ids.length === 1 && getDef(store.get(ids[0]!)!.type)?.kind === 'point') return null;
  const pts = ids.flatMap((id) => {
    const e = store.get(id)!;
    return planOf(store.ctxFor(e)).filter((sh) => sh.t !== 'text').flatMap(shapePoints);
  });
  if (!pts.length) return null;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const pivot: Vec2 = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  return { pivot, p: [pivot[0], Math.min(...ys) - 26 / view.sc], ids };
});
const handleScreen = computed(() => [
  ...handles.value.map((h) => ({ ...h, s: w2s(h.p) })),
  ...(groupRot.value ? [{ kind: 'rotg' as const, idx: 0, p: groupRot.value.p, s: w2s(groupRot.value.p) }] : []),
]);
const rotOrigin = computed<Vec2 | null>(() => {
  if (single.value && getDef(single.value.type)?.kind === 'point' && !readonly.value) return w2s([single.value.x, single.value.y]);
  return groupRot.value ? w2s(groupRot.value.pivot) : null;
});

/* ---------- snapping and ghosts ---------- */

function snapAt(wp: Vec2, from?: Vec2, ortho = false, exclude: string[] = []) {
  return snapPoint(store, wp, { step: gridStep.value, grid: st.view.snap, reach: 9 / view.sc, from, ortho, exclude });
}

function armedItem(): PaletteItem | null {
  const t = st.tool;
  if (t.mode === 'draw') {
    const def = getDef(t.type);
    return def ? { kind: 'def', def } : null;
  }
  if (t.mode === 'template') {
    const tpl = bc.packs.value.flatMap((p) => p.templates ?? []).find((x) => x.id === t.id);
    return tpl ? { kind: 'tpl', tpl } : null;
  }
  return null;
}

const tmpCtx = (entity: Entity): Ctx => ({ entity, get: store.get, childrenOf: () => [] });
const tmpShapes = (spec: Partial<Entity> & { type: string }) => planOf(tmpCtx(makeEntity(spec, '__ghost')));

function ghostShapes(item: PaletteItem, wp: Vec2): PlanShape[] {
  const from = draw.pts[draw.pts.length - 1];
  const sp = snapAt(wp, from, false).p;
  if (item.kind === 'tpl') {
    const [w, h] = item.tpl.size;
    return [
      { t: 'poly', closed: true, pts: [[sp[0] - w / 2, sp[1] - h / 2], [sp[0] + w / 2, sp[1] - h / 2], [sp[0] + w / 2, sp[1] + h / 2], [sp[0] - w / 2, sp[1] + h / 2]], fill: ACC_SOFT, stroke: ACC, sw: 1.5, dash: '6 4' },
      { t: 'text', p: sp, text: item.tpl.label, size: Math.max(0.12, 13 / view.sc), fill: ACC },
    ];
  }
  const def = item.def;
  switch (def.kind) {
    case 'point': {
      const spec = dropSpec(def, sp, (v) => v, null, { entities: store.activeList(), levelHeight: store.levelById(st.activeLevel)?.height ?? 3 });
      return tmpShapes(spec ?? { type: def.type, x: sp[0], y: sp[1] });
    }
    case 'hosted': {
      const h = hostAt(store.activeList(), wp, 0.8);
      if (!h) {
        const r = 10 / view.sc;
        return [{ t: 'line', a: [wp[0] - r, wp[1] - r], b: [wp[0] + r, wp[1] + r], stroke: 'var(--bc-danger)', sw: 2 }, { t: 'line', a: [wp[0] - r, wp[1] + r], b: [wp[0] + r, wp[1] - r], stroke: 'var(--bc-danger)', sw: 2 }];
      }
      return tmpShapes({ type: def.type, parentId: h.wall.id, params: hostParams(def, h, h.offset) });
    }
    case 'linear': {
      if (from) return tmpShapes({ type: def.type, points: [from, sp] });
      const spec = dropSpec(def, sp, (v) => v);
      return spec ? tmpShapes(spec) : [];
    }
    case 'polygon': {
      if (draw.pts.length) return [{ t: 'poly', pts: [...draw.pts, sp], closed: draw.pts.length >= 2, fill: ACC_SOFT, stroke: ACC, sw: 1.5, dash: '5 3' }];
      const spec = dropSpec(def, sp, (v) => v);
      return spec ? tmpShapes(spec) : [];
    }
  }
}

const ghost = computed<PlanShape[]>(() => {
  let item: PaletteItem | null = null;
  let wp: Vec2 | null = null;
  if (ui.drag) {
    const r = svg.value?.getBoundingClientRect();
    const d = ui.drag;
    if (r && d.x >= r.left && d.x <= r.right && d.y >= r.top && d.y <= r.bottom) {
      item = d.item;
      wp = s2w(d.x - r.left, d.y - r.top);
    }
  } else if (cursor.value && st.tool.mode !== 'select') {
    item = armedItem();
    wp = cursor.value.world;
  }
  return item && wp ? ghostShapes(item, wp) : [];
});

const dim = computed(() => {
  if (st.tool.mode !== 'draw' || !cursor.value || !draw.pts.length) return null;
  const a = draw.pts[draw.pts.length - 1]!;
  const b = cursor.value.snapped;
  const d = dist(a, b);
  if (d < 0.01) return null;
  const m = w2s([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
  return { x: m[0], y: m[1] - 12, text: fmtLen(d) };
});

const status = computed(() => {
  const t = st.tool;
  if (t.mode === 'template') return { main: 'Click to place it. Esc cancels.', detail: '' };
  if (t.mode === 'draw') {
    const def = getDef(t.type);
    if (!def) return { main: '', detail: '' };
    const n = def.label.toLowerCase();
    if (def.kind === 'linear') return { main: draw.pts.length ? 'Click the next point. Shift locks the angle. Esc finishes.' : `Click to start the ${n}.`, detail: '' };
    if (def.kind === 'polygon') return { main: draw.pts.length ? 'Click the corners, then the first corner or Enter to close.' : `Click the first corner of the ${n}.`, detail: '' };
    if (def.kind === 'hosted') return { main: `Click a wall to place the ${n}.`, detail: '' };
    return { main: `Click to place the ${n}. Shift keeps placing. Esc stops.`, detail: '' };
  }
  const h = st.hover ? store.get(st.hover) : null;
  if (h) return { main: labelOf(h), detail: describe(h) };
  return { main: '', detail: '' };
});

const coords = computed(() => (cursor.value ? `x ${round(cursor.value.world[0], 2)} m, y ${round(cursor.value.world[1], 2)} m` : ''));
const rest = computed(() => [status.value.detail, coords.value].filter(Boolean).join('\u00a0·\u00a0'));
const scaleBar = computed(() => {
  const l = niceStep(90 / view.sc);
  return { px: l * view.sc, label: fmtLen(l) };
});
const cursorClass = computed(() => ({ draw: st.tool.mode !== 'select', pan: ui.space || ui.hand || panning.value, over: !!st.hover && st.tool.mode === 'select' }));

/* ---------- pointer handling ---------- */

function startPan(e: PointerEvent, sx: number, sy: number) {
  touched = true;
  svg.value!.setPointerCapture(e.pointerId);
  drag = { t: 'pan', sx, sy, tx: view.tx, ty: view.ty, btn: e.button, moved: false };
  panning.value = true;
}

const anchorOf = (e: Entity): Vec2 => (getDef(e.type)?.kind === 'point' ? [e.x, e.y] : (e.points?.[0] ?? [0, 0]));

function onDown(e: PointerEvent) {
  if (!svg.value) return;
  const [sx, sy] = local(e);
  const wp = s2w(sx, sy);
  if (e.button === 1 || e.button === 2 || (e.button === 0 && (ui.space || ui.hand))) {
    startPan(e, sx, sy);
    return;
  }
  if (e.button !== 0) return;
  svg.value.setPointerCapture(e.pointerId);
  if (st.tool.mode !== 'select') {
    if (!readonly.value) drawClick(wp, e);
    return;
  }
  for (const h of handles.value) {
    const [hx, hy] = w2s(h.p);
    if (Math.hypot(hx - sx, hy - sy) <= 10) {
      store.begin();
      drag = { t: 'handle', id: single.value!.id, h };
      return;
    }
  }
  const gr = groupRot.value;
  if (gr) {
    const [hx, hy] = w2s(gr.p);
    if (Math.hypot(hx - sx, hy - sy) <= 10) {
      store.begin();
      drag = { t: 'rotg', ids: gr.ids, pivot: gr.pivot, start: Math.atan2(wp[1] - gr.pivot[1], wp[0] - gr.pivot[0]), applied: 0 };
      return;
    }
  }
  const hit = pickAt(store, wp, 7 / view.sc);
  if (hit) {
    if (e.shiftKey) {
      store.toggleSelect(hit);
      return;
    }
    if (!st.selection.includes(hit)) store.select([hit]);
    if (readonly.value) return;
    const ent = store.get(hit)!;
    if (ent.locked) return;
    if (getDef(ent.type)?.kind === 'hosted') {
      drag = { t: 'hosted', id: hit, began: false, sx, sy };
    } else {
      const ids = st.selection.filter((id) => !store.get(id)?.locked);
      drag = { t: 'move', ids, start: wp, anchor: anchorOf(ent), applied: [0, 0], began: false, sx, sy };
    }
  } else {
    drag = { t: 'marquee', x0: sx, y0: sy, x1: sx, y1: sy, additive: e.shiftKey };
  }
}

function onMove(e: PointerEvent) {
  if (!svg.value) return;
  const [sx, sy] = local(e);
  const wp = s2w(sx, sy);
  const d = drag;
  if (d) {
    if (d.t === 'pan') {
      if (!d.moved && Math.hypot(sx - d.sx, sy - d.sy) > 4) d.moved = true;
      view.tx = d.tx + (sx - d.sx);
      view.ty = d.ty + (sy - d.sy);
    } else if (d.t === 'move') {
      if (!d.began) {
        if (Math.hypot(sx - d.sx, sy - d.sy) < 4) return;
        d.began = true;
        store.begin();
      }
      const want: Vec2 = [d.anchor[0] + wp[0] - d.start[0], d.anchor[1] + wp[1] - d.start[1]];
      const target = snapAt(want, undefined, false, d.ids).p;
      const dx = target[0] - d.anchor[0];
      const dy = target[1] - d.anchor[1];
      if (dx !== d.applied[0] || dy !== d.applied[1]) {
        store.moveBy(d.ids, dx - d.applied[0], dy - d.applied[1]);
        d.applied = [dx, dy];
      }
    } else if (d.t === 'rotg') {
      const delta = ((Math.atan2(wp[1] - d.pivot[1], wp[0] - d.pivot[0]) - d.start) * 180) / Math.PI;
      const snapped = e.altKey ? delta : Math.round(delta / 15) * 15;
      if (snapped !== d.applied) {
        store.rotateBy(d.ids, snapped - d.applied, d.pivot);
        d.applied = snapped;
      }
    } else if (d.t === 'handle') {
      const ent = store.get(d.id);
      if (!ent) return;
      if (d.h.kind === 'rot') {
        const ang = (Math.atan2(wp[1] - ent.y, wp[0] - ent.x) * 180) / Math.PI + 90;
        const r = e.altKey ? ang : Math.round(ang / 15) * 15;
        store.update(d.id, { rotation: round(((r % 360) + 360) % 360, 2) });
      } else {
        const pts = ent.points!;
        const from = d.h.kind === 'end' ? pts[1 - d.h.idx] : pts[(d.h.idx + pts.length - 1) % pts.length];
        const p = snapAt(wp, from, e.shiftKey, [d.id]).p;
        store.setPoints(d.id, pts.map((q, i) => (i === d.h.idx ? p : q)));
      }
    } else if (d.t === 'hosted') {
      if (!d.began) {
        if (Math.hypot(sx - d.sx, sy - d.sy) < 4) return;
        d.began = true;
        store.begin();
      }
      const h = hostAt(store.activeList(), wp, 0.8);
      if (!h) return;
      if (store.get(d.id)?.parentId !== h.wall.id) store.update(d.id, { parentId: h.wall.id });
      const hd = getDef(store.get(d.id)?.type ?? '');
      store.setParams(d.id, hd ? hostParams(hd, h, round(st.view.snap ? snapNum(h.offset, 0.05) : h.offset, 3)) : { offset: round(st.view.snap ? snapNum(h.offset, 0.05) : h.offset, 3) });
    } else if (d.t === 'marquee') {
      d.x1 = sx;
      d.y1 = sy;
      marquee.value = { x0: d.x0, y0: d.y0, x1: sx, y1: sy };
    }
    return;
  }
  const from = draw.pts[draw.pts.length - 1];
  const s = snapAt(wp, st.tool.mode === 'select' ? undefined : from, e.shiftKey && st.tool.mode !== 'select');
  cursor.value = { world: wp, snapped: s.p, kind: s.kind, sx, sy };
  if (st.tool.mode === 'select' && !ui.drag) {
    const h = pickAt(store, wp, 7 / view.sc);
    if (h !== st.hover) st.hover = h;
  }
}

function endDrag(e: PointerEvent, finalize: boolean) {
  try {
    svg.value?.releasePointerCapture(e.pointerId);
  } catch {
    /* capture may already be gone */
  }
  const d = drag;
  drag = null;
  panning.value = false;
  if (!d) return;
  if (d.t === 'pan') {
    // A right-click that did not move cancels what is being drawn. This is decided here, not in the context menu event,
    // because browsers disagree on whether that event comes before or after the button is released.
    if (finalize && d.btn === 2 && !d.moved) cancelDraw();
  } else if (d.t === 'move' || d.t === 'hosted') {
    if (d.began) store.commit();
  } else if (d.t === 'handle' || d.t === 'rotg') store.commit();
  else if (d.t === 'marquee') {
    marquee.value = null;
    if (!finalize) return;
    if (Math.hypot(d.x1 - d.x0, d.y1 - d.y0) > 4) {
      const a = s2w(Math.min(d.x0, d.x1), Math.min(d.y0, d.y1));
      const b = s2w(Math.max(d.x0, d.x1), Math.max(d.y0, d.y1));
      store.select(pickInRect(store, { minX: a[0], minY: a[1], maxX: b[0], maxY: b[1] }), d.additive);
    } else if (!d.additive) store.clearSelection();
  }
}
const onUp = (e: PointerEvent) => endDrag(e, true);
const onCancel = (e: PointerEvent) => endDrag(e, false);
function onLeave() {
  if (!drag) {
    cursor.value = null;
    if (st.hover) st.hover = null;
  }
}

/* ---------- drawing ---------- */

function drawClick(wp: Vec2, e: PointerEvent) {
  const t = st.tool;
  const from = draw.pts[draw.pts.length - 1];
  const sp = snapAt(wp, from, e.shiftKey).p;
  if (t.mode === 'template') {
    const item = armedItem();
    if (item && bc.place(item, sp, { step: gridStep.value })) st.tool = { mode: 'select' };
    return;
  }
  if (t.mode !== 'draw') return;
  const def = getDef(t.type);
  if (!def) return;
  switch (def.kind) {
    case 'point':
    case 'hosted': {
      const ids = bc.place({ kind: 'def', def }, def.kind === 'hosted' ? wp : sp, { step: gridStep.value });
      if (ids && !e.shiftKey) st.tool = { mode: 'select' };
      break;
    }
    case 'linear': {
      if (!draw.pts.length) {
        draw.pts = [sp];
        break;
      }
      const a = draw.pts[0]!;
      if (dist(a, sp) < 0.02) break;
      const made = store.add({ type: def.type, points: [a, sp] });
      store.select([made.id]);
      if (def.chain) draw.pts = [sp];
      else {
        draw.pts = [];
        st.tool = { mode: 'select' };
      }
      break;
    }
    case 'polygon': {
      const first = draw.pts[0];
      if (draw.pts.length >= 3 && first && dist(first, sp) < 12 / view.sc) {
        finishDraw();
        break;
      }
      const last = draw.pts[draw.pts.length - 1];
      if (!last || dist(last, sp) >= 0.02) draw.pts.push(sp);
      break;
    }
  }
}

/** Finish what is being drawn. Returns true when there was something to finish. */
function finishDraw(): boolean {
  const t = st.tool;
  if (t.mode !== 'draw') return false;
  const def = getDef(t.type);
  if (!def) return false;
  if (def.kind === 'polygon' && draw.pts.length >= 3) {
    const made = store.add({ type: def.type, points: [...draw.pts] });
    store.select([made.id]);
    draw.pts = [];
    st.tool = { mode: 'select' };
    return true;
  }
  if (def.kind === 'linear' && def.chain) {
    draw.pts = [];
    st.tool = { mode: 'select' };
    return true;
  }
  return false;
}

/** Esc: drop the segment in progress; a second Esc leaves the tool. Returns true if it did anything. */
function cancelDraw(): boolean {
  if (draw.pts.length) {
    draw.pts = [];
    return true;
  }
  if (st.tool.mode !== 'select') {
    st.tool = { mode: 'select' };
    return true;
  }
  return false;
}

function onDbl(e: MouseEvent) {
  if (st.tool.mode === 'draw' && !readonly.value) {
    e.preventDefault();
    finishDraw();
  }
}
/** Right-click is handled on release (see endDrag). This only keeps the browser's own menu from opening over the canvas. */
function onContext() {}

defineExpose({ screenToWorld, fit, finishDraw, cancelDraw, gridStep: () => gridStep.value, zoomBy, zoomAtCursor });
</script>

<template>
  <div ref="wrap" class="relative h-full w-full overflow-hidden bg-[var(--bc-canvas)]" @wheel.prevent="onWheel">
    <svg
      ref="svg"
      class="absolute inset-0 block h-full w-full touch-none select-none"
      :class="cursorClass.pan ? (panning ? 'cursor-grabbing' : 'cursor-grab') : cursorClass.draw ? 'cursor-crosshair' : cursorClass.over ? 'cursor-pointer' : 'cursor-default'"
      role="application"
      aria-label="Plan view"
      @pointerdown="onDown"
      @pointermove="onMove"
      @pointerup="onUp"
      @pointercancel="onCancel"
      @pointerleave="onLeave"
      @dblclick="onDbl"
      @contextmenu.prevent="onContext"
    >
      <defs>
        <pattern :id="uid + '-m'" :x="dots.x - dots.s / 2" :y="dots.y - dots.s / 2" :width="dots.s" :height="dots.s" patternUnits="userSpaceOnUse">
          <circle :cx="dots.s / 2" :cy="dots.s / 2" r="0.9" style="fill: var(--bc-dot)" />
        </pattern>
        <pattern :id="uid + '-M'" :x="dots.bx - dots.big / 2" :y="dots.by - dots.big / 2" :width="dots.big" :height="dots.big" patternUnits="userSpaceOnUse">
          <circle :cx="dots.big / 2" :cy="dots.big / 2" r="1.5" style="fill: var(--bc-dot-major)" />
        </pattern>
      </defs>
      <template v-if="st.view.grid">
        <rect width="100%" height="100%" :fill="`url(#${uid}-m)`" :opacity="Math.min(1, Math.max(0, (dots.s - 5) / 8))" />
        <rect width="100%" height="100%" :fill="`url(#${uid}-M)`" />
      </template>
      <g :transform="xf">
        <image v-if="u && u.visible" :href="u.src" :x="u.x" :y="u.y" :width="u.w * u.mPerPx" :height="u.h * u.mPerPx" :opacity="u.opacity" preserveAspectRatio="none" />
        <g v-if="belowItems.length" class="bc-below" opacity="0.28" pointer-events="none">
          <PlanShapes v-for="it in belowItems" :key="'b' + it.id" :shapes="it.shapes" :uid="uid + 'b' + it.id" :look="it.look" no-text />
        </g>
        <PlanShapes v-for="it in items" :key="it.id" :shapes="it.shapes" :uid="uid + it.id" :look="it.look" />
        <g v-if="hovItem" pointer-events="none"><PlanShapes :shapes="hovItem.shapes" :stroke="ACC" :sw="2" no-text /></g>
        <g v-for="it in selItems" :key="'s' + it.id" pointer-events="none"><PlanShapes :shapes="it.shapes" :stroke="ACC" :fill="ACC_SOFT" :sw="2.4" dash="none" no-text /></g>
        <g opacity="0.65" pointer-events="none"><PlanShapes :shapes="ghost" uid="ghost" /></g>
      </g>
      <g pointer-events="none">
        <line v-if="rotOrigin && handleScreen[0]" :x1="rotOrigin[0]" :y1="rotOrigin[1]" :x2="handleScreen[0].s[0]" :y2="handleScreen[0].s[1]" :style="{ stroke: ACC }" stroke-width="1.5" />
        <rect v-if="marquee" :x="Math.min(marquee.x0, marquee.x1)" :y="Math.min(marquee.y0, marquee.y1)" :width="Math.abs(marquee.x1 - marquee.x0)" :height="Math.abs(marquee.y1 - marquee.y0)" :style="{ fill: ACC_SOFT, stroke: ACC }" stroke-dasharray="4 3" />
        <template v-if="st.tool.mode !== 'select' && cursor && !ui.drag">
          <rect v-if="cursor.kind === 'point'" :x="w2s(cursor.snapped)[0] - 5" :y="w2s(cursor.snapped)[1] - 5" width="10" height="10" :style="{ fill: 'none', stroke: 'var(--bc-ok)' }" stroke-width="2" />
          <circle v-else :cx="w2s(cursor.snapped)[0]" :cy="w2s(cursor.snapped)[1]" r="3.5" :style="{ fill: ACC }" />
        </template>
        <g v-if="dim">
          <rect :x="dim.x - 30" :y="dim.y - 10" width="60" height="18" rx="4" style="fill: #101828" />
          <text :x="dim.x" :y="dim.y" text-anchor="middle" dominant-baseline="central" font-size="11" style="fill: #fff">{{ dim.text }}</text>
        </g>
        <g v-for="(h, i) in handleScreen" :key="i">
          <circle :cx="h.s[0]" :cy="h.s[1]" :r="h.kind === 'rot' || h.kind === 'rotg' ? 10 : 5" style="fill: var(--bc-raised); stroke: var(--bc-accent)" stroke-width="2" />
          <g v-if="h.kind === 'rot' || h.kind === 'rotg'" :transform="`translate(${h.s[0] - 6} ${h.s[1] - 6}) scale(0.5)`" style="stroke: var(--bc-accent)" fill="none" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" /><path d="M21 3v5h-5" />
          </g>
        </g>
      </g>
      <g v-if="draw.pts.length" pointer-events="none">
        <circle v-for="(p, i) in draw.pts" :key="i" :cx="w2s(p)[0]" :cy="w2s(p)[1]" r="3.5" :style="{ fill: ACC }" />
      </g>
    </svg>

    <div class="pointer-events-none absolute right-3 top-3 flex items-start gap-1.5">
      <div v-if="u" class="pointer-events-auto flex items-center gap-1 rounded-lg border border-line bg-raised p-0.5 shadow-float">
        <Btn icon :active="u.visible" v-tip="'Show the imported drawing underneath'" aria-label="Toggle underlay" @click="u.visible = !u.visible"><Icon name="image" /></Btn>
        <input v-model.number="u.opacity" type="range" min="0.1" max="1" step="0.05" class="bc-range w-16" :style="{ '--pct': ((u.opacity - 0.1) / 0.9) * 100 + '%' }" v-tip="'Underlay opacity'" aria-label="Underlay opacity" />
        <Btn icon v-tip="'Remove the underlay'" aria-label="Remove underlay" @click="st.underlay = null"><Icon name="x" /></Btn>
      </div>
      <div class="pointer-events-auto flex items-center gap-0.5 rounded-lg border border-line bg-raised p-0.5 shadow-float">
        <Btn icon :active="ui.hand" v-tip="{ text: 'Pan', keys: 'H', desc: 'Or hold Space and drag.' }" aria-label="Pan tool" @click="ui.hand = !ui.hand"><Icon name="hand" /></Btn>
        <Btn icon :active="st.view.grid" v-tip="'Show the dot grid'" aria-label="Show grid" @click="st.view.grid = !st.view.grid"><Icon name="grid-3x3" /></Btn>
        <Btn icon :active="st.view.snap" v-tip="'Snap to the grid and to points'" aria-label="Snap" @click="st.view.snap = !st.view.snap"><Icon name="magnet" /></Btn>
      </div>
    </div>

    <div class="pointer-events-none absolute bottom-3 right-3 flex flex-col rounded-lg border border-line bg-raised p-0.5 shadow-float">
      <Btn class="pointer-events-auto" icon v-tip="{ text: 'Zoom in', keys: '+' }" aria-label="Zoom in" @click="zoomBy(1.25)"><Icon name="plus" /></Btn>
      <Btn class="pointer-events-auto" icon v-tip="{ text: 'Zoom out', keys: '-' }" aria-label="Zoom out" @click="zoomBy(0.8)"><Icon name="minus" /></Btn>
      <Btn class="pointer-events-auto" icon v-tip="{ text: 'Fit the scene', keys: 'F' }" aria-label="Fit" @click="fit"><Icon name="maximize" /></Btn>
    </div>

    <div v-if="status.main || rest" class="pointer-events-none absolute bottom-3 left-1/2 max-w-[62%] -translate-x-1/2 truncate rounded-full border border-line bg-raised px-3 py-1 text-xs shadow-float">
      <b v-if="status.main" class="font-semibold">{{ status.main }}</b>
      <span v-if="rest" class="text-ink-3">{{ status.main ? '\u00a0·\u00a0' : '' }}{{ rest }}</span>
    </div>
    <div class="pointer-events-none absolute bottom-3 left-3 text-[10px] text-ink-3">
      <div class="h-1.5 border-b border-l border-r border-ink-3" :style="{ width: scaleBar.px + 'px' }" />
      <div class="mt-0.5">{{ scaleBar.label }}</div>
    </div>
  </div>
</template>
