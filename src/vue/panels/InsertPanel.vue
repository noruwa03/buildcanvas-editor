<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Icon from '../ui/Icon.vue';
import { useBc, type PaletteItem } from '../context';
import { vTip } from '../ui/tooltip';

/** Everything that can be added to the scene. Click to arm a tool, or drag onto the plan or the 3D view. */
const emit = defineEmits<{ drop: [item: PaletteItem, x: number, y: number]; arm: [item: PaletteItem] }>();
const bc = useBc();
const { store, ui } = bc;

const packId = ref('all');
const query = ref('');
watch(
  () => bc.packs.value,
  (p) => {
    if (packId.value !== 'all' && !p.some((x) => x.id === packId.value)) packId.value = 'all';
  },
  { immediate: true },
);

const chips = computed(() => [{ id: 'all', label: 'All' }, ...bc.packs.value.map((p) => ({ id: p.id, label: p.label }))]);

interface Group { key: string; title: string; pack: string; items: PaletteItem[] }
const groups = computed<Group[]>(() => {
  const q = query.value.trim().toLowerCase();
  const out: Group[] = [];
  const index = new Map<string, Group>();
  const put = (packLabel: string, cat: string, item: PaletteItem, hay: string) => {
    if (q && !hay.toLowerCase().includes(q)) return;
    const key = `${packLabel}/${cat}`;
    let g = index.get(key);
    if (!g) {
      g = { key, title: cat, pack: packLabel, items: [] };
      index.set(key, g);
      out.push(g);
    }
    g.items.push(item);
  };
  for (const p of bc.packs.value) {
    if (packId.value !== 'all' && p.id !== packId.value) continue;
    for (const tpl of p.templates ?? []) put(p.label, tpl.category, { kind: 'tpl', tpl }, `${tpl.label} ${tpl.category} ${p.label}`);
    for (const def of p.components) put(p.label, def.category, { kind: 'def', def }, `${def.label} ${def.category} ${p.label} ${(def.tags ?? []).join(' ')}`);
  }
  // Starter layouts read best first: one drop places a whole assembly.
  return out.sort((a, b) => Number(b.title === 'Templates') - Number(a.title === 'Templates'));
});

const labelOf = (i: PaletteItem) => (i.kind === 'def' ? i.def.label : i.tpl.label);
const iconOf = (i: PaletteItem) => (i.kind === 'def' ? i.def.icon : i.tpl.icon);
const keyOf = (i: PaletteItem) => (i.kind === 'def' ? i.def.type : i.tpl.id);
const armed = (i: PaletteItem) => {
  const t = store.state.tool;
  return (t.mode === 'draw' && i.kind === 'def' && t.type === i.def.type) || (t.mode === 'template' && i.kind === 'tpl' && t.id === i.tpl.id);
};

let start: { x: number; y: number; item: PaletteItem; moved: boolean } | null = null;
function down(e: PointerEvent, item: PaletteItem) {
  if (e.button !== 0 || bc.readonly.value) return;
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  start = { x: e.clientX, y: e.clientY, item, moved: false };
}
function move(e: PointerEvent) {
  if (!start) return;
  if (!start.moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5) start.moved = true;
  if (start.moved) ui.drag = { item: start.item, x: e.clientX, y: e.clientY };
}
function up(e: PointerEvent) {
  const s = start;
  start = null;
  try {
    (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
  } catch {
    /* already released */
  }
  if (!s) return;
  if (s.moved) {
    ui.drag = null;
    emit('drop', s.item, e.clientX, e.clientY);
  } else emit('arm', s.item);
}
function cancel() {
  start = null;
  ui.drag = null;
}
function key(e: KeyboardEvent, item: PaletteItem) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    emit('arm', item);
  }
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <div class="flex flex-col gap-2 border-b border-line p-2.5">
      <label class="relative block">
        <Icon name="search" :size="14" class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
        <input v-model="query" type="search" placeholder="Search components" class="h-8 w-full rounded-ui border border-line bg-sunken pl-8 pr-2 text-[13px] text-ink placeholder:text-ink-3 hover:border-line-strong" aria-label="Search components" />
      </label>
      <div class="flex flex-wrap gap-1" role="tablist" aria-label="Domain">
        <button
          v-for="c in chips"
          :key="c.id"
          type="button"
          role="tab"
          :aria-selected="packId === c.id"
          class="h-6 shrink-0 cursor-pointer rounded-full px-2.5 text-xs font-medium transition-colors"
          :class="packId === c.id ? 'bg-ink text-bg' : 'bg-hover text-ink-2 hover:bg-active hover:text-ink'"
          @click="packId = c.id"
        >{{ c.label }}</button>
      </div>
    </div>

    <div class="bc-scroll min-h-0 flex-1 overflow-y-auto p-2.5">
      <p v-if="!groups.length" class="px-1 py-6 text-center text-xs text-ink-3">Nothing matches "{{ query }}".</p>
      <section v-for="g in groups" :key="g.key" class="mb-4">
        <h3 class="mb-1.5 flex items-baseline gap-1.5 px-0.5 text-[11px] font-semibold uppercase tracking-wide text-ink-3">
          {{ g.title }}<span v-if="packId === 'all'" class="font-normal normal-case tracking-normal text-ink-3/70">{{ g.pack }}</span>
        </h3>
        <div class="grid grid-cols-2 gap-1.5">
          <div
            v-for="item in g.items"
            :key="keyOf(item)"
            class="group flex cursor-grab touch-none select-none items-center gap-2 rounded-lg border bg-raised px-2 py-1.5 text-left transition-colors hover:border-line-strong hover:bg-hover active:cursor-grabbing"
            :class="armed(item) ? 'border-accent ring-1 ring-accent' : 'border-line'"
            role="button"
            tabindex="0"
            :aria-pressed="armed(item)"
            v-tip="item.kind === 'tpl' ? 'Starter layout. Click or drag it onto the canvas.' : 'Click, then draw or place it. Or drag it onto the canvas.'"
            @pointerdown="down($event, item)"
            @pointermove="move"
            @pointerup="up"
            @pointercancel="cancel"
            @keydown="key($event, item)"
          >
            <span class="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-sunken text-ink-2 group-hover:text-ink" :class="armed(item) ? '!bg-accent-soft !text-accent' : ''"><Icon :name="iconOf(item)" :size="16" /></span>
            <span class="line-clamp-2 min-w-0 flex-1 break-words text-xs font-medium leading-[1.2] text-ink">{{ labelOf(item) }}</span>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>
