<script setup lang="ts">
import { computed } from 'vue';
import Icon from '../ui/Icon.vue';
import PropertyRow from './PropertyRow.vue';
import { vTip } from '../ui/tooltip';

/**
 * A number with a slider, a typed field, a unit and a reset button. Dragging the slider is one undo step:
 * `start` fires when the gesture begins and `end` when it finishes.
 */
const props = withDefaults(
  defineProps<{ label?: string; modelValue: number; min: number; max: number; step?: number; unit?: string; reset?: number; hint?: string; precision?: number }>(),
  { step: 1 },
);
const emit = defineEmits<{ 'update:modelValue': [value: number]; start: []; end: [] }>();

const digits = computed(() => props.precision ?? (props.step >= 1 ? 0 : Math.min(4, Math.max(0, Math.ceil(-Math.log10(props.step)) + 0))));
const shown = computed(() => (Number.isFinite(props.modelValue) ? +props.modelValue.toFixed(digits.value) : 0));
const pct = computed(() => (props.max > props.min ? Math.min(100, Math.max(0, ((props.modelValue - props.min) / (props.max - props.min)) * 100)) : 0));
const changed = computed(() => props.reset !== undefined && Math.abs(props.modelValue - props.reset) > 1e-9);
const clamp = (v: number) => Math.min(props.max, Math.max(props.min, v));

function onRange(e: Event) {
  emit('update:modelValue', +(+(e.target as HTMLInputElement).value).toFixed(digits.value + 1));
}
function onType(e: Event) {
  const input = e.target as HTMLInputElement;
  const n = parseFloat(input.value);
  if (!Number.isFinite(n)) {
    input.value = String(shown.value);
    return;
  }
  const v = +clamp(n).toFixed(digits.value + 1);
  input.value = String(v);
  emit('update:modelValue', v);
}
function nudge(dir: 1 | -1, e: KeyboardEvent) {
  e.preventDefault();
  emit('update:modelValue', +clamp(props.modelValue + dir * props.step * (e.shiftKey ? 10 : 1)).toFixed(digits.value + 1));
}
</script>

<template>
  <PropertyRow :label="label" :hint="hint">
    <input
      :value="modelValue"
      type="range"
      :min="min"
      :max="max"
      :step="step"
      class="bc-range min-w-0 flex-1"
      :style="{ '--pct': pct + '%' }"
      :aria-label="label"
      @pointerdown="emit('start')"
      @input="onRange"
      @change="emit('end')"
      @pointerup="emit('end')"
      @keyup="emit('end')"
    />
    <span class="relative w-[62px] shrink-0">
      <input
        :value="shown"
        type="number"
        :min="min"
        :max="max"
        :step="step"
        class="h-7 w-full rounded-ui border border-line bg-sunken pl-1.5 text-xs text-ink hover:border-line-strong"
        :class="unit ? 'pr-6' : 'pr-1.5'"
        :aria-label="label ? label + ' value' : 'Value'"
        @change="onType"
        @keydown.up="nudge(1, $event)"
        @keydown.down="nudge(-1, $event)"
      />
      <span v-if="unit" class="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] text-ink-3">{{ unit }}</span>
    </span>
    <button
      v-if="reset !== undefined"
      type="button"
      class="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-ui text-ink-3 hover:bg-hover hover:text-ink"
      :class="changed ? '' : 'invisible'"
      v-tip="'Reset to the default'"
      aria-label="Reset to the default"
      @click="emit('start'), emit('update:modelValue', reset), emit('end')"
    >
      <Icon name="rotate-ccw" :size="12" />
    </button>
  </PropertyRow>
</template>
