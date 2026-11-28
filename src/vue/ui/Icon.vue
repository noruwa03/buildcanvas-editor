<script setup lang="ts">
import { computed } from 'vue';
import { resolveIcon } from '../../icons';

/** A Lucide icon by name, a registered custom icon, or raw inner SVG markup via `raw`. */
const props = withDefaults(defineProps<{ name?: string; raw?: string; size?: number; stroke?: number }>(), { size: 16, stroke: 2 });
const html = computed(() => resolveIcon(props.raw ?? props.name));
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    :stroke-width="stroke"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    class="shrink-0"
    v-html="html"
  />
</template>
