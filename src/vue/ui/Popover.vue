<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { useBc } from '../context';

/**
 * A floating panel anchored to an element. It is placed inside the editor root (not on document.body), so
 * it picks up the editor's theme and styles, works inside a shadow root, and never escapes the embed.
 */
const props = withDefaults(
  defineProps<{
    open: boolean;
    anchor: HTMLElement | null;
    placement?: 'bottom-start' | 'bottom-end' | 'right-start' | 'left-start' | 'top-start';
    gap?: number;
    /** Extra elements that count as "inside" for outside-click purposes. */
    keepOpenFor?: (HTMLElement | null)[];
  }>(),
  { placement: 'bottom-start', gap: 6 },
);
const emit = defineEmits<{ 'update:open': [open: boolean] }>();

const bc = useBc();
const el = ref<HTMLElement | null>(null);
const pos = ref({ left: -9999, top: -9999 });
let ro: ResizeObserver | null = null;

function place() {
  const a = props.anchor, p = el.value, root = bc.root.value;
  if (!a || !p || !root) return;
  const ar = a.getBoundingClientRect();
  const rr = root.getBoundingClientRect();
  const pw = p.offsetWidth, ph = p.offsetHeight;
  const g = props.gap;
  const pl = props.placement;
  let left = ar.left - rr.left, top = ar.bottom - rr.top + g;
  if (pl === 'bottom-end') left = ar.right - rr.left - pw;
  else if (pl === 'right-start') { left = ar.right - rr.left + g; top = ar.top - rr.top; }
  else if (pl === 'left-start') { left = ar.left - rr.left - pw - g; top = ar.top - rr.top; }
  else if (pl === 'top-start') top = ar.top - rr.top - ph - g;
  // Flip to the other side when it does not fit, then clamp inside the editor.
  if (pl.startsWith('bottom') && top + ph > rr.height - 8 && ar.top - rr.top - ph - g > 8) top = ar.top - rr.top - ph - g;
  if (pl === 'right-start' && left + pw > rr.width - 8) left = ar.left - rr.left - pw - g;
  if (pl === 'left-start' && left < 8) left = ar.right - rr.left + g;
  left = Math.max(8, Math.min(left, rr.width - pw - 8));
  top = Math.max(8, Math.min(top, rr.height - ph - 8));
  pos.value = { left, top };
}

function inside(e: Event) {
  const path = e.composedPath();
  if (el.value && path.includes(el.value)) return true;
  if (props.anchor && path.includes(props.anchor)) return true;
  return (props.keepOpenFor ?? []).some((k) => k && path.includes(k));
}
function onDoc(e: PointerEvent) {
  if (!inside(e)) emit('update:open', false);
}
function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape') return;
  e.stopPropagation();
  emit('update:open', false);
  props.anchor?.focus({ preventScroll: true });
}

watch(
  () => props.open,
  async (o) => {
    if (typeof document === 'undefined') return; // rendering on a server
    if (o) {
      await nextTick();
      place();
      document.addEventListener('pointerdown', onDoc, true);
      document.addEventListener('keydown', onKey, true);
      window.addEventListener('resize', place);
      if (el.value) {
        ro = new ResizeObserver(place);
        ro.observe(el.value);
      }
    } else cleanup();
  },
  { immediate: true },
);
function cleanup() {
  if (typeof document === 'undefined') return;
  document.removeEventListener('pointerdown', onDoc, true);
  document.removeEventListener('keydown', onKey, true);
  window.removeEventListener('resize', place);
  ro?.disconnect();
  ro = null;
}
onBeforeUnmount(cleanup);
</script>

<template>
  <Teleport v-if="open && bc.root.value" :to="bc.root.value">
    <div
      ref="el"
      class="animate-pop absolute z-50 max-h-[calc(100%-16px)] overflow-auto rounded-lg border border-line bg-raised text-ink shadow-pop bc-scroll"
      :style="{ left: pos.left + 'px', top: pos.top + 'px' }"
      role="dialog"
    >
      <slot />
    </div>
  </Teleport>
</template>
