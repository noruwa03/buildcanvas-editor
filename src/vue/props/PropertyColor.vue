<script setup lang="ts">
import { ref } from 'vue';
import Popover from '../ui/Popover.vue';
import ColorPicker from './ColorPicker.vue';
import PropertyRow from './PropertyRow.vue';
import { normalizeColor, parseColor } from '../../core/color';

/** One solid colour: a swatch that opens the full picker, and a hex field to type any colour. */
const props = defineProps<{ label?: string; modelValue: string; alpha?: boolean; hint?: string }>();
const emit = defineEmits<{ 'update:modelValue': [value: string]; start: []; end: [] }>();

const open = ref(false);
const btn = ref<HTMLElement | null>(null);
function commit(e: Event) {
  const input = e.target as HTMLInputElement;
  const c = parseColor(input.value);
  if (!c) {
    input.value = props.modelValue;
    return;
  }
  const v = normalizeColor(input.value);
  input.value = v;
  emit('start');
  emit('update:modelValue', v);
  emit('end');
}
</script>

<template>
  <PropertyRow :label="label" :hint="hint">
    <button
      ref="btn"
      type="button"
      class="bc-checker relative h-7 w-9 shrink-0 cursor-pointer overflow-hidden rounded-ui border border-line-strong"
      :aria-label="(label ?? 'Colour') + ': ' + modelValue"
      :aria-expanded="open"
      @click="open = !open"
    >
      <span class="absolute inset-0" :style="{ background: modelValue }" />
    </button>
    <input :value="modelValue.toUpperCase()" type="text" spellcheck="false" class="h-7 min-w-0 flex-1 rounded-ui border border-line bg-sunken px-2 font-mono text-xs uppercase text-ink hover:border-line-strong" :aria-label="(label ?? 'Colour') + ' hex value'" @change="commit" />
    <Popover v-model:open="open" :anchor="btn" placement="left-start">
      <ColorPicker :model-value="modelValue" :alpha="alpha ?? true" @update:model-value="emit('update:modelValue', $event)" @start="emit('start')" @end="emit('end')" />
    </Popover>
  </PropertyRow>
</template>
