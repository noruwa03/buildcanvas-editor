<script setup lang="ts">
import { computed } from 'vue';

const props = withDefaults(
  defineProps<{
    variant?: 'ghost' | 'soft' | 'solid' | 'outline' | 'danger';
    size?: 'xs' | 'sm' | 'md';
    /** Square button for a single icon. */
    icon?: boolean;
    /** Shown as pressed or selected. */
    active?: boolean;
  }>(),
  { variant: 'ghost', size: 'sm', active: undefined },
);

const cls = computed(() => {
  const v = {
    ghost: props.active ? 'bg-active text-ink' : 'text-ink-2 hover:bg-hover hover:text-ink',
    soft: 'bg-hover text-ink hover:bg-active',
    solid: 'bg-accent text-on-accent hover:opacity-90',
    outline: 'border border-line-strong text-ink hover:bg-hover',
    danger: 'text-danger hover:bg-hover',
  }[props.variant];
  const s = {
    xs: props.icon ? 'h-6 w-6 text-[11px]' : 'h-6 px-1.5 text-[11px]',
    sm: props.icon ? 'h-7 w-7 text-xs' : 'h-7 px-2 text-xs',
    md: props.icon ? 'h-8 w-8 text-[13px]' : 'h-8 px-3 text-[13px]',
  }[props.size];
  return `inline-flex shrink-0 cursor-pointer select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-ui font-medium transition-colors disabled:pointer-events-none disabled:opacity-40 ${v} ${s}`;
});
</script>

<template>
  <button type="button" :class="cls" :aria-pressed="active === undefined ? undefined : active"><slot /></button>
</template>
