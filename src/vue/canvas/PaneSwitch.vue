<script setup lang="ts">
import Segmented from '../ui/Segmented.vue';
import { useBc } from '../context';

/** Plan or Well section: what the left pane shows. Only offered when the editor has components that live underground. */
const { ui } = useBc();
const options = [
  { value: 'plan', label: 'Plan', icon: 'layout-dashboard' },
  { value: 'section', label: 'Well section', icon: 'drill' },
];
</script>

<template>
  <Segmented :model-value="ui.pane" :options="options" label="Left view" @update:model-value="ui.pane = $event as 'plan' | 'section'" />
</template>
