<script setup lang="ts">
import { computed, ref } from 'vue';
import Icon from '../ui/Icon.vue';
import Popover from '../ui/Popover.vue';
import PaintEditor from './PaintEditor.vue';
import PropertyRow from './PropertyRow.vue';
import { type Paint, isGradient, paintCss, paintMain } from '../../core/paint';
import { vTip } from '../ui/tooltip';

/**
 * A fill: nothing (the component's own colour), a solid colour of any value, or a linear or radial gradient.
 * `fallback` is the colour to start from when the person first picks something.
 */
const props = withDefaults(
  defineProps<{ label?: string; modelValue: Paint | undefined; fallback?: string; gradients?: boolean; alpha?: boolean; clearable?: boolean; hint?: string }>(),
  { fallback: '#9aa3af', gradients: true, alpha: true, clearable: true },
);
const emit = defineEmits<{ 'update:modelValue': [value: Paint | undefined]; start: []; end: [] }>();

const open = ref(false);
const btn = ref<HTMLElement | null>(null);

const solid = computed(() => (typeof props.modelValue === 'string' ? props.modelValue : paintMain(props.modelValue, props.fallback)));
const css = computed(() => (props.modelValue === undefined ? 'transparent' : paintCss(props.modelValue)));
const text = computed(() => {
  const v = props.modelValue;
  if (v === undefined) return 'Default';
  if (typeof v === 'string') return v.toUpperCase();
  return `${v.type === 'linear' ? 'Linear' : 'Radial'} · ${v.stops.length} stops`;
});

function clear() {
  emit('start');
  emit('update:modelValue', undefined);
  emit('end');
}
</script>

<template>
  <PropertyRow :label="label" :hint="hint">
    <button
      ref="btn"
      type="button"
      class="flex h-7 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-ui border border-line bg-sunken pl-1 pr-2 text-left hover:border-line-strong"
      :aria-label="(label ?? 'Fill') + ': ' + text"
      :aria-expanded="open"
      @click="open = !open"
    >
      <span class="bc-checker relative h-5 w-7 shrink-0 overflow-hidden rounded border border-line-strong">
        <span class="absolute inset-0" :style="{ background: css }" />
      </span>
      <span class="min-w-0 flex-1 truncate font-mono text-[11px]" :class="modelValue === undefined ? 'font-sans text-ink-3' : 'text-ink'">{{ text }}</span>
    </button>
    <button v-if="clearable && modelValue !== undefined" type="button" class="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-ui text-ink-3 hover:bg-hover hover:text-ink" v-tip="'Use the default colour'" aria-label="Use the default colour" @click="clear"><Icon name="x" :size="13" /></button>

    <Popover v-model:open="open" :anchor="btn" placement="left-start">
      <PaintEditor :model-value="modelValue" :fallback="fallback" :gradients="gradients" :alpha="alpha" @update:model-value="emit('update:modelValue', $event)" @start="emit('start')" @end="emit('end')" />
    </Popover>
  </PropertyRow>
</template>
