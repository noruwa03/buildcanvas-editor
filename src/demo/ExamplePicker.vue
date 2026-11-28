<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import Icon from '../vue/ui/Icon.vue';
import type { Starter } from '../starters';

/**
 * The demo's example chooser: a dropdown of the starters, grouped by discipline, each with a line about what it shows.
 * Arrow keys, Home, End and typing a letter move through it; Enter picks; Escape closes and returns to the button.
 */
const props = withDefaults(defineProps<{ starters: Starter[]; modelValue: string; blankLabel?: string; /** Whether the editor is keeping the scene in this browser, which decides what the note under the list promises. */ saving?: boolean }>(), { saving: true });
const emit = defineEmits<{ 'update:modelValue': [id: string] }>();

interface Row {
  id: string;
  label: string;
  blurb: string;
  icon: string;
}
const groups = computed(() => {
  const out: { name: string; rows: Row[] }[] = [];
  for (const s of props.starters) {
    let g = out.find((x) => x.name === s.group);
    if (!g) out.push((g = { name: s.group, rows: [] }));
    g.rows.push({ id: s.id, label: s.label, blurb: s.blurb, icon: s.icon });
  }
  out.push({ name: 'Start from scratch', rows: [{ id: '', label: props.blankLabel ?? 'Blank scene', blurb: 'An empty scene. Drag components in, or import a floor plan.', icon: 'file-plus' }] });
  return out;
});
const flat = computed(() => groups.value.flatMap((g) => g.rows));
const current = computed(() => flat.value.find((r) => r.id === props.modelValue) ?? flat.value[flat.value.length - 1]!);

const open = ref(false);
const active = ref(0);
const wrap = ref<HTMLElement | null>(null);
const trigger = ref<HTMLButtonElement | null>(null);
const list = ref<HTMLElement | null>(null);
const optionEls = (): HTMLElement[] => [...(list.value?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];

function focusActive(scroll = true) {
  const el = optionEls()[active.value];
  el?.focus({ preventScroll: true });
  if (scroll) el?.scrollIntoView({ block: 'nearest' });
}
async function show() {
  open.value = true;
  active.value = Math.max(0, flat.value.findIndex((r) => r.id === props.modelValue));
  await nextTick();
  focusActive();
}
function close(refocus = true) {
  open.value = false;
  if (refocus) trigger.value?.focus();
}
function pick(i: number) {
  const r = flat.value[i];
  if (!r) return;
  close();
  emit('update:modelValue', r.id);
}
function move(to: number) {
  active.value = (to + flat.value.length) % flat.value.length;
  focusActive();
}
let typed = '';
let typedAt = 0;
function onListKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') (e.preventDefault(), move(active.value + 1));
  else if (e.key === 'ArrowUp') (e.preventDefault(), move(active.value - 1));
  else if (e.key === 'Home') (e.preventDefault(), move(0));
  else if (e.key === 'End') (e.preventDefault(), move(flat.value.length - 1));
  else if (e.key === 'Enter' || e.key === ' ') (e.preventDefault(), pick(active.value));
  else if (e.key === 'Escape') (e.preventDefault(), e.stopPropagation(), close());
  else if (e.key === 'Tab') close(false);
  else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
    // type-ahead: "ga" jumps to "Garden and pool"
    const now = Date.now();
    typed = now - typedAt > 700 ? e.key.toLowerCase() : typed + e.key.toLowerCase();
    typedAt = now;
    const from = typed.length === 1 ? active.value + 1 : active.value;
    const n = flat.value.length;
    for (let k = 0; k < n; k++) {
      const i = (from + k) % n;
      if (flat.value[i]!.label.toLowerCase().startsWith(typed)) return void move(i);
    }
  }
}
function onTriggerKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') (e.preventDefault(), void show());
}
function onDocDown(e: PointerEvent) {
  if (!open.value) return;
  if (!e.composedPath().includes(wrap.value as EventTarget)) close(false);
}
watch(open, (o) => {
  if (o) document.addEventListener('pointerdown', onDocDown, true);
  else document.removeEventListener('pointerdown', onDocDown, true);
});
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocDown, true));
</script>

<template>
  <div ref="wrap" class="relative">
    <button
      ref="trigger"
      type="button"
      class="flex h-8 max-w-[min(320px,60vw)] cursor-pointer items-center gap-2 rounded-ui border border-line-strong bg-raised pl-2 pr-1.5 text-[13px] text-ink shadow-sm transition-colors hover:bg-hover"
      aria-haspopup="listbox"
      :aria-expanded="open"
      aria-label="Choose an example"
      @click="open ? close() : show()"
      @keydown="onTriggerKey"
    >
      <Icon :name="current.icon" :size="15" class="text-ink-2" />
      <span class="hidden text-ink-3 sm:inline">Example</span>
      <span class="min-w-0 truncate font-semibold">{{ current.label }}</span>
      <Icon name="chevron-down" :size="14" class="shrink-0 text-ink-3 transition-transform" :class="open ? 'rotate-180' : ''" />
    </button>

    <div v-if="open" class="animate-pop absolute left-0 top-full z-[60] mt-1.5 w-[392px] max-w-[calc(100vw-20px)] overflow-hidden rounded-xl border border-line bg-raised shadow-pop">
      <div ref="list" class="bc-scroll max-h-[min(64vh,560px)] overflow-y-auto p-1.5" role="listbox" aria-label="Examples" @keydown="onListKey">
        <template v-for="g in groups" :key="g.name">
          <div class="px-2 pb-1 pt-2.5 text-[11px] font-semibold uppercase tracking-wide text-ink-3 first:pt-1">{{ g.name }}</div>
          <button
            v-for="r in g.rows"
            :id="'bc-ex-' + (r.id || 'blank')"
            :key="r.id || 'blank'"
            type="button"
            role="option"
            :aria-selected="r.id === modelValue"
            :tabindex="flat.indexOf(r) === active ? 0 : -1"
            class="flex w-full cursor-pointer items-start gap-2.5 rounded-lg px-2 py-1.5 text-left outline-none transition-colors hover:bg-hover focus-visible:bg-hover"
            :class="r.id === modelValue ? 'bg-accent-soft hover:bg-accent-soft' : ''"
            @click="pick(flat.indexOf(r))"
            @pointermove="active = flat.indexOf(r)"
          >
            <span class="mt-px grid h-7 w-7 shrink-0 place-items-center rounded-md bg-sunken text-ink-2"><Icon :name="r.icon" :size="15" /></span>
            <span class="min-w-0 flex-1">
              <span class="block truncate text-[13px] font-semibold text-ink">{{ r.label }}</span>
              <span class="line-clamp-2 text-xs leading-snug text-ink-3">{{ r.blurb }}</span>
            </span>
            <Icon v-if="r.id === modelValue" name="check" :size="15" class="mt-1 shrink-0 text-accent" />
          </button>
        </template>
      </div>
      <div class="flex items-start gap-2 border-t border-line bg-sunken px-3 py-2 text-[11px] leading-snug text-ink-3">
        <Icon :name="saving ? 'cloud-check' : 'cloud-off'" :size="13" class="mt-px shrink-0" />
        <span v-if="saving">Your work is saved in this browser for 30 days. Opening another example replaces the saved scene, and Ctrl+Z brings the last one back.</span>
        <span v-else>Nothing is saved in this browser right now. Opening another example replaces the scene on screen.</span>
      </div>
    </div>
  </div>
</template>
