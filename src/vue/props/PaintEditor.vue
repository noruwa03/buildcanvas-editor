<script setup lang="ts">
import { computed } from 'vue';
import Segmented from '../ui/Segmented.vue';
import ColorPicker from './ColorPicker.vue';
import GradientEditor from './GradientEditor.vue';
import { type Gradient, type Paint, defaultGradient, isGradient, paintMain } from '../../core/paint';

/** The body of a fill popover: pick solid, linear or radial, then edit it. Used by every fill field. */
const props = withDefaults(defineProps<{ modelValue: Paint | undefined; fallback?: string; gradients?: boolean; alpha?: boolean }>(), { fallback: '#9aa3af', gradients: true, alpha: true });
const emit = defineEmits<{ 'update:modelValue': [value: Paint | undefined]; start: []; end: [] }>();

const kind = computed<'solid' | 'linear' | 'radial'>(() => (isGradient(props.modelValue) ? props.modelValue.type : 'solid'));
const solid = computed(() => (typeof props.modelValue === 'string' ? props.modelValue : paintMain(props.modelValue, props.fallback)));
const kinds = computed(() => [{ value: 'solid', label: 'Solid' }, ...(props.gradients ? [{ value: 'linear', label: 'Linear' }, { value: 'radial', label: 'Radial' }] : [])]);

function setKind(k: string) {
  emit('start');
  if (k === 'solid') emit('update:modelValue', solid.value);
  else if (isGradient(props.modelValue)) emit('update:modelValue', { ...props.modelValue, type: k } as Gradient);
  else emit('update:modelValue', defaultGradient(solid.value, k as 'linear' | 'radial'));
  emit('end');
}
</script>

<template>
  <div>
    <div v-if="gradients" class="border-b border-line p-2"><Segmented :model-value="kind" :options="kinds" full label="Fill type" @update:model-value="setKind" /></div>
    <ColorPicker v-if="kind === 'solid'" :model-value="solid" :alpha="alpha" @update:model-value="emit('update:modelValue', $event)" @start="emit('start')" @end="emit('end')" />
    <GradientEditor v-else :model-value="modelValue as Gradient" @update:model-value="emit('update:modelValue', $event)" @start="emit('start')" @end="emit('end')" />
  </div>
</template>
