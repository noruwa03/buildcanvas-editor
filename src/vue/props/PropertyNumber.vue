<script setup lang="ts">
import { computed } from 'vue';
import PropertyRow from './PropertyRow.vue';

/** A plain typed number with a unit. For values with no sensible slider range, like positions. */
const props = withDefaults(defineProps<{ label?: string; modelValue: number; step?: number; min?: number; max?: number; unit?: string; hint?: string }>(), { step: 0.1 });
const emit = defineEmits<{ 'update:modelValue': [value: number] }>();
const digits = computed(() => Math.min(4, Math.max(0, Math.ceil(-Math.log10(props.step)))));
const shown = computed(() => (Number.isFinite(props.modelValue) ? +props.modelValue.toFixed(digits.value + 1) : 0));
function onChange(e: Event) {
  const input = e.target as HTMLInputElement;
  const n = parseFloat(input.value);
  if (!Number.isFinite(n)) {
    input.value = String(shown.value);
    return;
  }
  const v = Math.min(props.max ?? Infinity, Math.max(props.min ?? -Infinity, n));
  input.value = String(+v.toFixed(digits.value + 2));
  emit('update:modelValue', v);
}
function nudge(dir: 1 | -1, e: KeyboardEvent) {
  e.preventDefault();
  const v = Math.min(props.max ?? Infinity, Math.max(props.min ?? -Infinity, props.modelValue + dir * props.step * (e.shiftKey ? 10 : 1)));
  emit('update:modelValue', +v.toFixed(digits.value + 2));
}
</script>

<template>
  <PropertyRow :label="label" :hint="hint">
    <span class="relative w-full">
      <input :value="shown" type="number" :step="step" :min="min" :max="max" class="h-7 w-full rounded-ui border border-line bg-sunken pl-2 text-xs text-ink hover:border-line-strong" :class="unit ? 'pr-7' : 'pr-2'" :aria-label="label" @change="onChange" @keydown.up="nudge(1, $event)" @keydown.down="nudge(-1, $event)" />
      <span v-if="unit" class="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-ink-3">{{ unit }}</span>
    </span>
  </PropertyRow>
</template>
