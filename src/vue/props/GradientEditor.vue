<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Icon from '../ui/Icon.vue';
import ColorPicker from './ColorPicker.vue';
import { type Gradient, MAX_STOPS, paintCss, sampleGradient } from '../../core/paint';
import { toHex } from '../../core/color';
import { vTip } from '../ui/tooltip';

/** Edits a gradient: drag stops along the bar, click the bar to add one, pick each stop's colour, set the angle. */
const props = defineProps<{ modelValue: Gradient }>();
const emit = defineEmits<{ 'update:modelValue': [value: Gradient]; start: []; end: [] }>();

const sel = ref(0);
const bar = ref<HTMLElement | null>(null);
watch(() => props.modelValue.stops.length, (n) => { if (sel.value >= n) sel.value = n - 1; });

const stops = computed(() => props.modelValue.stops);
const barCss = computed(() => paintCss({ type: 'linear', angle: 90, stops: stops.value }));
const current = computed(() => stops.value[Math.min(sel.value, stops.value.length - 1)]!);

function set(next: Gradient) {
  emit('update:modelValue', next);
}
function withStops(list: { at: number; color: string }[]): Gradient {
  const g = props.modelValue;
  return g.type === 'linear' ? { type: 'linear', angle: g.angle, stops: list } : { type: 'radial', stops: list };
}
function setColor(color: string) {
  set(withStops(stops.value.map((s, i) => (i === sel.value ? { ...s, color } : s))));
}
function setAt(at: number) {
  const v = Math.min(1, Math.max(0, at));
  const moved = stops.value.map((s, i) => (i === sel.value ? { ...s, at: v } : s));
  const target = moved[sel.value]!;
  const sorted = [...moved].sort((a, b) => a.at - b.at);
  sel.value = sorted.indexOf(target);
  set(withStops(sorted));
}
function remove() {
  if (stops.value.length <= 2) return;
  set(withStops(stops.value.filter((_, i) => i !== sel.value)));
}
function setAngle(a: number) {
  if (props.modelValue.type === 'linear') set({ type: 'linear', angle: ((Math.round(a) % 360) + 360) % 360, stops: stops.value });
}

/* dragging a stop along the bar */
function dragStop(e: PointerEvent, i: number) {
  sel.value = i;
  const el = e.currentTarget as HTMLElement;
  el.setPointerCapture(e.pointerId);
  emit('start');
  const move = (ev: PointerEvent) => {
    const r = bar.value!.getBoundingClientRect();
    setAt(Math.round(((ev.clientX - r.left) / r.width) * 100) / 100);
  };
  const up = () => {
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', up);
    emit('end');
  };
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
}
function addAt(e: PointerEvent) {
  if (stops.value.length >= MAX_STOPS) return;
  const r = bar.value!.getBoundingClientRect();
  const at = Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * 100) / 100;
  const color = toHex(sampleGradient(props.modelValue, at));
  const list = [...stops.value, { at, color }].sort((a, b) => a.at - b.at);
  sel.value = list.findIndex((s) => s.at === at && s.color === color);
  emit('start');
  set(withStops(list));
  emit('end');
}
function stopKey(e: KeyboardEvent, i: number) {
  sel.value = i;
  if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault();
    remove();
  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault();
    setAt(stops.value[i]!.at + (e.key === 'ArrowRight' ? 0.01 : -0.01) * (e.shiftKey ? 10 : 1));
  }
}

const dirs = [0, 45, 90, 135, 180, 225, 270, 315];
const angle = computed(() => (props.modelValue.type === 'linear' ? props.modelValue.angle : 0));
</script>

<template>
  <div class="flex w-[248px] flex-col gap-2 p-3">
    <div class="relative pb-3 pt-1">
      <div ref="bar" class="bc-checker relative h-6 w-full cursor-copy rounded-md border border-line-strong" v-tip="'Click to add a colour stop'" @pointerdown.self="addAt">
        <span class="pointer-events-none absolute inset-0 rounded-[5px]" :style="{ background: barCss }" />
      </div>
      <button
        v-for="(s, i) in stops"
        :key="i"
        type="button"
        class="absolute top-[22px] h-4 w-3 -translate-x-1/2 cursor-grab touch-none rounded-[3px] border-2 shadow-[0_1px_3px_rgb(0_0_0/0.4)]"
        :class="i === sel ? 'z-10 border-accent' : 'border-white'"
        :style="{ left: s.at * 100 + '%', background: s.color }"
        :aria-label="`Colour stop ${i + 1} at ${Math.round(s.at * 100)}%`"
        @pointerdown.prevent="dragStop($event, i)"
        @keydown="stopKey($event, i)"
        @focus="sel = i"
      />
    </div>

    <div class="flex items-center gap-2">
      <label class="flex flex-1 items-center gap-1.5 text-xs text-ink-2">
        Position
        <span class="relative flex-1">
          <input :value="Math.round(current.at * 100)" type="number" min="0" max="100" class="h-7 w-full rounded-ui border border-line bg-sunken pl-2 pr-5 text-xs text-ink" @change="setAt(+($event.target as HTMLInputElement).value / 100)" />
          <span class="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-ink-3">%</span>
        </span>
      </label>
      <button type="button" class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-ui text-ink-2 hover:bg-hover hover:text-danger disabled:pointer-events-none disabled:opacity-35" :disabled="stops.length <= 2" v-tip="'Remove this stop'" aria-label="Remove this stop" @click="emit('start'), remove(), emit('end')"><Icon name="trash" :size="14" /></button>
    </div>

    <div v-if="modelValue.type === 'linear'" class="flex flex-col gap-1.5">
      <div class="flex items-center gap-2">
        <span class="w-12 text-xs text-ink-2">Angle</span>
        <input :value="angle" type="range" min="0" max="360" step="1" class="bc-range flex-1" :style="{ '--pct': (angle / 360) * 100 + '%' }" aria-label="Gradient angle" @pointerdown="emit('start')" @input="setAngle(+($event.target as HTMLInputElement).value)" @change="emit('end')" @pointerup="emit('end')" />
        <span class="relative w-14">
          <input :value="angle" type="number" min="0" max="360" class="h-7 w-full rounded-ui border border-line bg-sunken pl-2 pr-4 text-xs text-ink" aria-label="Gradient angle in degrees" @change="setAngle(+($event.target as HTMLInputElement).value)" />
          <span class="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-[11px] text-ink-3">°</span>
        </span>
      </div>
      <div class="flex justify-between">
        <button v-for="d in dirs" :key="d" type="button" class="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-ui text-ink-2 hover:bg-hover hover:text-ink" :class="angle === d ? 'bg-active text-ink' : ''" v-tip="`${d}°`" :aria-label="`${d} degrees`" @click="emit('start'), setAngle(d), emit('end')">
          <span class="inline-flex" :style="{ transform: `rotate(${d}deg)` }"><Icon name="arrow-up" :size="14" /></span>
        </button>
      </div>
    </div>

    <div class="-mx-3 border-t border-line" />
    <div class="-mx-3 -mb-3">
      <ColorPicker :model-value="current.color" :presets="false" @update:model-value="setColor" @start="emit('start')" @end="emit('end')" />
    </div>
  </div>
</template>
