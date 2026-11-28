<script setup lang="ts">
import Icon from '../ui/Icon.vue';
import PropertyRow from './PropertyRow.vue';

defineProps<{ label?: string; modelValue: string; options: { value: string; label: string }[]; hint?: string }>();
defineEmits<{ 'update:modelValue': [value: string] }>();
</script>

<template>
  <PropertyRow :label="label" :hint="hint">
    <span class="relative w-full">
      <select :value="modelValue" class="h-7 w-full cursor-pointer appearance-none rounded-ui border border-line bg-sunken pl-2 pr-7 text-xs text-ink hover:border-line-strong" :aria-label="label" @change="$emit('update:modelValue', ($event.target as HTMLSelectElement).value)">
        <option v-for="o in options" :key="o.value" :value="o.value">{{ o.label }}</option>
      </select>
      <Icon name="chevrons-up-down" :size="13" class="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-ink-3" />
    </span>
  </PropertyRow>
</template>
