<script setup lang="ts">
import Switch from '../ui/Switch.vue';
import PropertyRow from './PropertyRow.vue';

defineProps<{ label?: string; modelValue: boolean; hint?: string }>();
defineEmits<{ 'update:modelValue': [value: boolean] }>();
</script>

<template>
  <PropertyRow :label="label" :hint="hint"><Switch :model-value="modelValue" :label="label" @update:model-value="$emit('update:modelValue', $event)" /></PropertyRow>
</template>
