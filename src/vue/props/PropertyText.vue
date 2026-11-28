<script setup lang="ts">
import PropertyRow from './PropertyRow.vue';

defineProps<{ label?: string; modelValue: string; placeholder?: string; hint?: string; multiline?: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: string] }>();
</script>

<template>
  <PropertyRow :label="label" :hint="hint" :wide="multiline">
    <textarea v-if="multiline" :value="modelValue" rows="4" spellcheck="false" :placeholder="placeholder" class="w-full resize-y rounded-ui border border-line bg-sunken p-2 font-mono text-xs text-ink hover:border-line-strong" :aria-label="label" @change="emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)" />
    <input v-else :value="modelValue" type="text" :placeholder="placeholder" class="h-7 w-full rounded-ui border border-line bg-sunken px-2 text-xs text-ink hover:border-line-strong" :aria-label="label" @change="emit('update:modelValue', ($event.target as HTMLInputElement).value)" />
  </PropertyRow>
</template>
